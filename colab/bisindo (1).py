"""BISINDO word recogniser trained on WL-BISINDO (CC BY-NC 4.0, non-commercial).

  python bisindo.py download                 # dataset + MediaPipe models
  python bisindo.py extract --videos DIR     # videos -> landmarks.npz
  python bisindo.py train                    # test on unseen signers, save bisindo.onnx
  python bisindo.py live                     # webcam demo (run on your own computer)
"""
import argparse, json, re, sys, urllib.request
from pathlib import Path
import numpy as np

GLOSSES = ["air","belajar","cari","hari","ingat","lagi","maaf","makan","motor","saya",
 "terima kasih","tuli","apa","siapa","kapan","di mana","mengapa","bagaimana","merah",
 "kuning","hijau","hitam","dengar","berangkat","datang","teman","keluarga","rumah",
 "pagi","siang","sore","malam"]
FRAMES = 32
FEATS = 2*21*3 + 2*21*3 + 7*2   # hand shape, hand position on body, upper body
BASE = "https://storage.googleapis.com/mediapipe-models/"
MODELS = {"hand_landmarker.task": BASE+"hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
          "pose_landmarker.task": BASE+"pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task"}

def get_models():
    for name, url in MODELS.items():
        if not Path(name).exists():
            urllib.request.urlretrieve(url, name)

def download(_):
    import kagglehub
    get_models()
    print("Videos are in:", kagglehub.dataset_download("glennleonali/wl-bisindo"))

# ---------- landmarks ----------
def frame_features(hands, pose, aspect):
    """hands: list of (side, 21x3 array). pose: 33x3 array or None. Image coords 0..1."""
    out = np.zeros(FEATS, np.float32)
    if pose is None:
        return out
    scale = np.array([aspect, 1.0, aspect], np.float32)
    pose = pose*scale
    mid = (pose[11, :2] + pose[12, :2]) / 2
    width = np.linalg.norm(pose[11, :2] - pose[12, :2]) + 1e-6
    for side, pts in hands:
        i = 0 if side == "Left" else 1
        pts = pts*scale
        shape = pts - pts[0]
        shape /= np.abs(shape).max() + 1e-6
        place = pts.copy()
        place[:, :2] = (place[:, :2] - mid) / width
        place[:, 2] /= width
        out[i*63:(i+1)*63] = shape.ravel()
        out[126+i*63:126+(i+1)*63] = place.ravel()
    out[252:] = ((pose[[0, 11, 12, 13, 14, 15, 16], :2] - mid) / width).ravel()
    return out

class Tracker:
    def __init__(self):
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision
        get_models()
        self.mp = mp
        mode = vision.RunningMode.IMAGE
        self.hand = vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
            base_options=BaseOptions(model_asset_path="hand_landmarker.task"),
            running_mode=mode, num_hands=2))
        self.pose = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(
            base_options=BaseOptions(model_asset_path="pose_landmarker.task"), running_mode=mode))

    def __call__(self, bgr):
        img = self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=bgr[:, :, ::-1].copy())
        h = self.hand.detect(img)
        p = self.pose.detect(img)
        arr = lambda lm: np.array([[q.x, q.y, q.z] for q in lm], np.float32)
        hands = [(c[0].category_name, arr(lm)) for lm, c in zip(h.hand_landmarks, h.handedness)]
        pose = arr(p.pose_landmarks[0]) if p.pose_landmarks else None
        return frame_features(hands, pose, bgr.shape[1]/bgr.shape[0])

def resample(seq):
    idx = np.linspace(0, len(seq)-1, FRAMES).round().astype(int)
    return np.stack([seq[i] for i in idx])

def extract(a):
    import cv2
    tracker = Tracker()
    X, y, signer, missed = [], [], [], []
    files = sorted(Path(a.videos).rglob("*.mp4"))
    for n, f in enumerate(files, 1):
        m = re.fullmatch(r"signer(\d+)_label(\d+)_sample(\d+)", f.stem)
        if not m:
            continue
        cap, seq = cv2.VideoCapture(str(f)), []
        while True:
            ok, img = cap.read()
            if not ok:
                break
            seq.append(img)
        cap.release()
        if not seq:
            missed.append(f.name); continue
        feats = resample([tracker(seq[i]) for i in np.linspace(0, len(seq)-1, FRAMES).round().astype(int)])
        if not np.any(feats[:, :126]):
            missed.append(f.name); continue
        X.append(feats); signer.append(int(m[1])); y.append(int(m[2]))
        if n % 50 == 0:
            print(f"{n}/{len(files)}", flush=True)
    if not X:
        sys.exit("No usable videos found. Check --videos.")
    np.savez_compressed("landmarks.npz", X=np.stack(X), y=y, signer=signer)
    print(f"Saved {len(X)} clips to landmarks.npz. No hands found in {len(missed)}: {missed[:10]}")

# ---------- model ----------
def build(classes):
    import torch.nn as nn
    class Net(nn.Module):
        def __init__(self):
            super().__init__()
            self.inp = nn.Sequential(nn.Linear(FEATS*2, 128), nn.LayerNorm(128), nn.GELU(), nn.Dropout(0.3))
            self.gru = nn.GRU(128, 96, 2, batch_first=True, bidirectional=True, dropout=0.3)
            self.out = nn.Sequential(nn.Dropout(0.4), nn.Linear(192, classes))
        def forward(self, x):                       # x: batch, FRAMES, FEATS
            import torch
            d = torch.cat([x[:, :1]*0, x[:, 1:]-x[:, :-1]], 1)   # motion
            h, _ = self.gru(self.inp(torch.cat([x, d], 2)))
            return self.out(h.mean(1))
    return Net()

def augment(x):
    import torch
    B, T, _ = x.shape
    t = torch.linspace(0, 1, T, device=x.device)
    start = torch.rand(B, 1, device=x.device)*0.15
    length = 0.85 + torch.rand(B, 1, device=x.device)*0.15 - start*0.5
    idx = ((start + t*length).clamp(0, 1)*(T-1)).round().long()
    x = x.gather(1, idx[..., None].expand_as(x))
    size = 1 + (torch.rand(B, 1, 1, device=x.device)-0.5)*0.3
    present = (x != 0).float()
    return (x*size + torch.randn_like(x)*0.01)*present

def fit(X, y, classes, epochs, seed=0):
    import torch
    torch.manual_seed(seed)
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    net = build(classes).to(dev)
    X, y = torch.tensor(X, device=dev), torch.tensor(y, device=dev)
    opt = torch.optim.AdamW(net.parameters(), lr=2e-3, weight_decay=0.02)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, 2e-3, total_steps=epochs*((len(X)+63)//64))
    loss_fn = torch.nn.CrossEntropyLoss(label_smoothing=0.1)
    for _ in range(epochs):
        net.train()
        for b in torch.randperm(len(X), device=dev).split(64):
            opt.zero_grad()
            loss_fn(net(augment(X[b])), y[b]).backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            opt.step(); sch.step()
    return net.eval().cpu()

def train(a):
    import torch
    d = np.load("landmarks.npz")
    X, y, s = d["X"].astype(np.float32), d["y"].astype(np.int64), d["signer"]
    signers = sorted(set(s.tolist()))
    scores = {}
    if len(signers) > 1:
        for held in signers:               # leave one signer out
            te = s == held
            net = fit(X[~te], y[~te], len(GLOSSES), a.epochs)
            with torch.no_grad():
                top = net(torch.tensor(X[te])).topk(3, 1).indices.numpy()
            scores[str(held)] = {"top1": float((top[:, 0] == y[te]).mean()),
                                 "top3": float((top == y[te][:, None]).any(1).mean()),
                                 "clips": int(te.sum())}
            print(f"unseen signer {held}: {scores[str(held)]}", flush=True)
        for k in ("top1", "top3"):
            print(f"mean {k} on unseen signers: {np.mean([v[k] for v in scores.values()]):.1%}")
    net = fit(X, y, len(GLOSSES), a.epochs)      # final model uses everyone
    torch.save(net.state_dict(), "bisindo.pt")
    torch.onnx.export(net, (torch.zeros(1, FRAMES, FEATS),), "bisindo.onnx",
                      input_names=["landmarks"], output_names=["logits"], dynamo=False)
    Path("labels.json").write_text(json.dumps(GLOSSES))
    Path("scores.json").write_text(json.dumps(scores, indent=2))
    print("Saved bisindo.pt, bisindo.onnx, labels.json, scores.json")

def live(_):
    import cv2, torch
    net = build(len(GLOSSES)); net.load_state_dict(torch.load("bisindo.pt", map_location="cpu")); net.eval()
    tracker, cap = Tracker(), cv2.VideoCapture(0)
    seq, rec, text = [], False, "SPACE: start/stop one sign, Q: quit"
    while True:
        ok, img = cap.read()
        if not ok:
            break
        if rec:
            seq.append(tracker(img))
        view = img.copy()
        cv2.putText(view, "REC" if rec else text, (10, 30), 0, 0.7, (0, 255, 0), 2)
        cv2.imshow("BISINDO", view)
        key = cv2.waitKey(1) & 0xFF
        if key == ord("q"):
            break
        if key == ord(" "):
            if rec and seq:
                with torch.no_grad():
                    p = net(torch.tensor(resample(seq))[None]).softmax(1)[0]
                v, i = p.topk(3)
                text = "  ".join(f"{GLOSSES[j]} {q:.0%}" for q, j in zip(v.tolist(), i.tolist()))
                print(text)
            rec, seq = not rec, []
    cap.release(); cv2.destroyAllWindows()

if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(required=True)
    for name, fn in (("download", download), ("extract", extract), ("train", train), ("live", live)):
        q = sub.add_parser(name); q.set_defaults(fn=fn)
        if name == "extract": q.add_argument("--videos", required=True)
        if name == "train": q.add_argument("--epochs", type=int, default=80)
    args = p.parse_args(); args.fn(args)
