"""SignBridge Real-Time BISINDO Sign Recognition Server (FastAPI + MediaPipe + ONNX).

Uses the exact 266-feature MediaPipe Hand + Pose extractor from bisindo.py
and runs inference on the trained bisindo.onnx model (91.5% unseen-signer top-3).

Run:
  uvicorn server:app --host 0.0.0.0 --port 8000
"""
from __future__ import annotations

import asyncio
import json
import threading
from pathlib import Path
from typing import Any

import cv2
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions, vision
import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent
FRAMES = 32
FEATS = 2 * 21 * 3 + 2 * 21 * 3 + 7 * 2  # 266

START_FRAMES = 2
END_FRAMES = 4
MIN_SEGMENT_FRAMES = 4
MAX_SEGMENT_FRAMES = 45  # ~4 seconds at ~10-12 fps

# Load labels
labels_path = BASE_DIR / "labels.json"
GLOSSES: list[str] = json.loads(labels_path.read_text(encoding="utf-8"))

# Serialize all MediaPipe C++ calls (MediaPipe graphs are not re-entrant across concurrent connections)
cv_lock = threading.Lock()

# Load ONNX model
onnx_path = BASE_DIR / "bisindo.onnx"
sess_opts = ort.SessionOptions()
sess_opts.intra_op_num_threads = 2
ort_session = ort.InferenceSession(
    str(onnx_path), sess_options=sess_opts, providers=["CPUExecutionProvider"]
)

# Load MediaPipe Hand + Pose Landmarkers (local .task files)
hand_landmarker = vision.HandLandmarker.create_from_options(
    vision.HandLandmarkerOptions(
        base_options=BaseOptions(
            model_asset_path=str(BASE_DIR / "hand_landmarker.task")
        ),
        running_mode=vision.RunningMode.IMAGE,
        num_hands=2,
        min_hand_detection_confidence=0.35,
        min_hand_presence_confidence=0.35,
    )
)

pose_landmarker = vision.PoseLandmarker.create_from_options(
    vision.PoseLandmarkerOptions(
        base_options=BaseOptions(
            model_asset_path=str(BASE_DIR / "pose_landmarker_lite.task")
        ),
        running_mode=vision.RunningMode.IMAGE,
    )
)


def frame_features(
    hands: list[tuple[str, np.ndarray]],
    pose: np.ndarray | None,
    aspect: float,
) -> np.ndarray:
    """Exact port of frame_features(hands, pose, aspect) from bisindo.py."""
    out = np.zeros(FEATS, np.float32)
    if pose is None:
        return out
    scale = np.array([aspect, 1.0, aspect], np.float32)
    pose_scaled = pose * scale
    mid = (pose_scaled[11, :2] + pose_scaled[12, :2]) / 2.0
    width = float(np.linalg.norm(pose_scaled[11, :2] - pose_scaled[12, :2])) + 1e-6
    for side, pts in hands:
        i = 0 if side == "Left" else 1
        pts_scaled = pts * scale
        shape = pts_scaled - pts_scaled[0]
        shape /= float(np.abs(shape).max()) + 1e-6
        place = pts_scaled.copy()
        place[:, :2] = (place[:, :2] - mid) / width
        place[:, 2] /= width
        out[i * 63 : (i + 1) * 63] = shape.ravel()
        out[126 + i * 63 : 126 + (i + 1) * 63] = place.ravel()
    out[252:] = (
        (pose_scaled[[0, 11, 12, 13, 14, 15, 16], :2] - mid) / width
    ).ravel()
    return out


def resample(seq: list[np.ndarray]) -> np.ndarray:
    idx = np.linspace(0, len(seq) - 1, FRAMES).round().astype(int)
    return np.stack([seq[i] for i in idx]).astype(np.float32)


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exps = np.exp(shifted)
    return exps / (np.sum(exps) + 1e-9)


def predict_top3(seq: list[np.ndarray]) -> list[dict[str, Any]]:
    x = resample(seq)[None, :, :]  # [1, 32, 266]
    logits = ort_session.run(["logits"], {"landmarks": x})[0][0]
    probs = softmax(logits)
    top_idx = np.argsort(probs)[::-1][:3]
    return [
        {"word": GLOSSES[int(i)], "score": round(float(probs[int(i)]), 4)}
        for i in top_idx
    ]


def analyze_jpeg(jpeg_bytes: bytes) -> tuple[np.ndarray, bool, int, list[list[list[float]]]]:
    arr = np.frombuffer(jpeg_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is None:
        return np.zeros(FEATS, np.float32), False, 0, []

    rgb = np.ascontiguousarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))
    mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

    with cv_lock:
        h_res = hand_landmarker.detect(mp_img)
        p_res = pose_landmarker.detect(mp_img)

    hands: list[tuple[str, np.ndarray]] = []
    landmarks_2d: list[list[list[float]]] = []
    has_raised_hand = False

    for lm_list, handed in zip(h_res.hand_landmarks, h_res.handedness):
        pts = np.array([[q.x, q.y, q.z] for q in lm_list], np.float32)
        side = handed[0].category_name if handed else "Right"
        hands.append((side, pts))
        landmarks_2d.append([[round(q.x, 4), round(q.y, 4)] for q in lm_list])
        # Any detected hand visible in frame counts as active signing
        has_raised_hand = True

    pose = (
        np.array([[q.x, q.y, q.z] for q in p_res.pose_landmarks[0]], np.float32)
        if p_res.pose_landmarks
        else None
    )
    aspect = float(bgr.shape[1]) / float(bgr.shape[0])
    feats = frame_features(hands, pose, aspect)
    return feats, has_raised_hand, len(hands), landmarks_2d


app = FastAPI(title="SignBridge BISINDO CV Server")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "model": "bisindo.onnx", "words": len(GLOSSES)}


@app.websocket("/live")
async def live_recognition(ws: WebSocket) -> None:
    await ws.accept()
    segment: list[np.ndarray] = []
    raised_count = 0
    lowered_count = 0
    capturing = False

    try:
        while True:
            frame_bytes = await ws.receive_bytes()
            try:
                feats, has_raised, hand_count, lm_2d = await asyncio.to_thread(
                    analyze_jpeg, frame_bytes
                )
            except Exception:
                await ws.send_json({"state": "idle", "hands": 0, "landmarks": []})
                continue

            if not capturing:
                if has_raised:
                    raised_count += 1
                    segment.append(feats)
                    if raised_count >= START_FRAMES:
                        capturing = True
                        lowered_count = 0
                        await ws.send_json(
                            {
                                "state": "signing",
                                "hands": hand_count,
                                "landmarks": lm_2d,
                            }
                        )
                        continue
                else:
                    raised_count = 0
                    segment.clear()

                await ws.send_json(
                    {
                        "state": "idle",
                        "hands": hand_count,
                        "landmarks": lm_2d,
                    }
                )
            else:
                segment.append(feats)
                if has_raised:
                    lowered_count = 0
                else:
                    lowered_count += 1

                ended = (
                    lowered_count >= END_FRAMES
                    or len(segment) >= MAX_SEGMENT_FRAMES
                )

                if ended:
                    trim_end = max(0, len(segment) - lowered_count)
                    captured = segment[:trim_end]
                    capturing = False
                    raised_count = 0
                    lowered_count = 0
                    segment = []

                    if len(captured) >= MIN_SEGMENT_FRAMES:
                        guesses = predict_top3(captured)
                        print(f"[BISINDO] {len(captured)} frames -> {guesses}", flush=True)
                        await ws.send_json(
                            {
                                "state": "result",
                                "hands": hand_count,
                                "landmarks": lm_2d,
                                "guesses": guesses,
                            }
                        )
                    else:
                        await ws.send_json(
                            {
                                "state": "idle",
                                "hands": hand_count,
                                "landmarks": lm_2d,
                            }
                        )
                else:
                    await ws.send_json(
                        {
                            "state": "signing",
                            "hands": hand_count,
                            "landmarks": lm_2d,
                        }
                    )
    except WebSocketDisconnect:
        pass
