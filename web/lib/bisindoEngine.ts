import { BISINDO_WORDS, type WordGuess } from "./words";

export const FRAMES = 32;
export const FEATS = 266; // 2*21*3 (shape) + 2*21*3 (place) + 7*2 (upper body)

const UPPER_BODY_INDICES = [0, 11, 12, 13, 14, 15, 16] as const;

// 100% local static paths (served directly from public/ -> loads in <1s, never hangs on CDN!)
const MEDIAPIPE_WASM_DIR = "/wasm/mediapipe";
const ORT_WASM_DIR = "/wasm/ort/";
const HAND_MODEL_URL = "/models/hand_landmarker.task";
const POSE_MODEL_URL = "/models/pose_landmarker_lite.task";

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
}

export interface FrameExtraction {
  features: Float32Array;
  hasRaisedHand: boolean;
  handCount: number;
  handLandmarks: Landmark3D[][];
}

// Standard 21-point MediaPipe hand bone connections for live visual overlay
export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

/**
 * Draws glowing green hand-tracking landmarks & bones onto a mirrored overlay canvas
 * so the signer immediately sees the AI tracking their hands.
 */
export function drawHandOverlay(
  canvas: HTMLCanvasElement | null,
  handLandmarks: Landmark3D[][],
  isSigning: boolean
) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (handLandmarks.length === 0) return;

  const w = canvas.width;
  const h = canvas.height;
  const lineColor = isSigning ? "#34d399" : "#38bdf8";
  const dotColor = isSigning ? "#a7f3d0" : "#bae6fd";

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = lineColor;
  ctx.fillStyle = dotColor;

  for (const lm of handLandmarks) {
    // Draw bone lines (mirrored X to match CSS scale-x-[-1] preview)
    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = lm[a];
      const pb = lm[b];
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo((1 - pa.x) * w, pa.y * h);
      ctx.lineTo((1 - pb.x) * w, pb.y * h);
      ctx.stroke();
    }
    // Draw joint dots
    for (const pt of lm) {
      ctx.beginPath();
      ctx.arc((1 - pt.x) * w, pt.y * h, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Exact TypeScript port of `frame_features(hands, pose, aspect)` from bisindo.py.
 * Produces 266 float32 features per frame matching bisindo.onnx training data.
 */
export function computeFrameFeatures(
  hands: { side: string; landmarks: Landmark3D[] }[],
  pose: Landmark3D[] | null,
  aspect: number
): Float32Array {
  const out = new Float32Array(FEATS);
  if (!pose || pose.length < 17) {
    return out;
  }

  const p11x = pose[11].x * aspect;
  const p11y = pose[11].y;
  const p12x = pose[12].x * aspect;
  const p12y = pose[12].y;

  const midX = (p11x + p12x) / 2;
  const midY = (p11y + p12y) / 2;
  const dx = p11x - p12x;
  const dy = p11y - p12y;
  const width = Math.hypot(dx, dy) + 1e-6;

  for (const { side, landmarks } of hands) {
    if (landmarks.length < 21) continue;
    const i = side === "Left" ? 0 : 1;

    const sx = new Float32Array(21);
    const sy = new Float32Array(21);
    const sz = new Float32Array(21);
    for (let k = 0; k < 21; k += 1) {
      sx[k] = landmarks[k].x * aspect;
      sy[k] = landmarks[k].y;
      sz[k] = landmarks[k].z * aspect;
    }

    const shapeOffset = i * 63;
    let maxAbs = 0;
    const sh = new Float32Array(63);
    for (let k = 0; k < 21; k += 1) {
      const rx = sx[k] - sx[0];
      const ry = sy[k] - sy[0];
      const rz = sz[k] - sz[0];
      sh[k * 3] = rx;
      sh[k * 3 + 1] = ry;
      sh[k * 3 + 2] = rz;
      maxAbs = Math.max(maxAbs, Math.abs(rx), Math.abs(ry), Math.abs(rz));
    }
    const denom = maxAbs + 1e-6;
    for (let j = 0; j < 63; j += 1) {
      out[shapeOffset + j] = sh[j] / denom;
    }

    const placeOffset = 126 + i * 63;
    for (let k = 0; k < 21; k += 1) {
      out[placeOffset + k * 3] = (sx[k] - midX) / width;
      out[placeOffset + k * 3 + 1] = (sy[k] - midY) / width;
      out[placeOffset + k * 3 + 2] = sz[k] / width;
    }
  }

  for (let idx = 0; idx < UPPER_BODY_INDICES.length; idx += 1) {
    const lm = pose[UPPER_BODY_INDICES[idx]];
    out[252 + idx * 2] = (lm.x * aspect - midX) / width;
    out[252 + idx * 2 + 1] = (lm.y - midY) / width;
  }

  return out;
}

export function resampleSequence(seq: Float32Array[]): Float32Array {
  const flat = new Float32Array(FRAMES * FEATS);
  if (seq.length === 0) return flat;

  const last = seq.length - 1;
  for (let f = 0; f < FRAMES; f += 1) {
    const srcIdx = Math.round((f * last) / (FRAMES - 1));
    flat.set(seq[srcIdx], f * FEATS);
  }
  return flat;
}

function softmax(logits: Float32Array): number[] {
  let maxVal = -Infinity;
  for (let i = 0; i < logits.length; i += 1) {
    if (logits[i] > maxVal) maxVal = logits[i];
  }
  const exps = new Array<number>(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i += 1) {
    const e = Math.exp(logits[i] - maxVal);
    exps[i] = e;
    sum += e;
  }
  return exps.map((e) => e / (sum || 1));
}

export class BisindoOnnxEngine {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private handLandmarker: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private poseLandmarker: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private ort: any = null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private session: any = null;
  private labels: string[] = [...BISINDO_WORDS];
  private loadingPromise: Promise<void> | null = null;
  public isReady = false;

  async init(onProgress?: (status: string) => void): Promise<void> {
    if (this.isReady) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      onProgress?.("1/3 Loading MediaPipe WASM…");
      const vision = await import("@mediapipe/tasks-vision");
      const fileset = await vision.FilesetResolver.forVisionTasks(
        MEDIAPIPE_WASM_DIR
      );

      // Initialize sequentially (concurrent Promise.all deadlocks MediaPipe's Emscripten loader!)
      onProgress?.("2/3 Loading hand & pose trackers…");
      const hand = await vision.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: "CPU" },
        runningMode: "IMAGE",
        numHands: 2,
        minHandDetectionConfidence: 0.35,
        minHandPresenceConfidence: 0.35,
      });

      const pose = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate: "CPU" },
        runningMode: "IMAGE",
      });

      this.handLandmarker = hand;
      this.poseLandmarker = pose;

      onProgress?.("3/3 Loading bisindo.onnx…");
      const ort = await import("onnxruntime-web");
      ort.env.wasm.wasmPaths = ORT_WASM_DIR;
      ort.env.wasm.numThreads = 1;
      this.ort = ort;

      const [session, labelsRes] = await Promise.all([
        ort.InferenceSession.create("/models/bisindo.onnx", {
          executionProviders: ["wasm"],
        }),
        fetch("/models/labels.json").then((r) => (r.ok ? r.json() : null)),
      ]);

      this.session = session;
      if (Array.isArray(labelsRes) && labelsRes.length === 32) {
        this.labels = labelsRes;
      }

      this.isReady = true;
      onProgress?.("BISINDO AI ready");
    })();

    try {
      await this.loadingPromise;
    } catch (err) {
      this.loadingPromise = null;
      throw err;
    }
  }

  /**
   * Runs MediaPipe Hand + Pose on an UN-MIRRORED HTMLVideoElement frame.
   */
  extractFrame(video: HTMLVideoElement): FrameExtraction {
    if (!this.isReady || !this.handLandmarker || !this.poseLandmarker) {
      return {
        features: new Float32Array(FEATS),
        hasRaisedHand: false,
        handCount: 0,
        handLandmarks: [],
      };
    }

    const aspect =
      video.videoWidth && video.videoHeight
        ? video.videoWidth / video.videoHeight
        : 640 / 480;

    const handResult = this.handLandmarker.detect(video);
    const poseResult = this.poseLandmarker.detect(video);

    const hands: { side: string; landmarks: Landmark3D[] }[] = [];
    const handLandmarks = (handResult?.landmarks ?? []) as Landmark3D[][];
    const handedness = handResult?.handedness ?? [];

    let hasRaisedHand = false;
    for (let i = 0; i < handLandmarks.length; i += 1) {
      const lm = handLandmarks[i];
      const side = handedness[i]?.[0]?.categoryName || "Right";
      hands.push({ side, landmarks: lm });
      if (lm[0] && lm[0].y < 0.96) {
        hasRaisedHand = true;
      }
    }

    const pose: Landmark3D[] | null =
      poseResult?.landmarks?.[0] ? (poseResult.landmarks[0] as Landmark3D[]) : null;

    const features = computeFrameFeatures(hands, pose, aspect);
    return {
      features,
      hasRaisedHand,
      handCount: hands.length,
      handLandmarks,
    };
  }

  async predict(sequence: Float32Array[]): Promise<WordGuess[]> {
    if (!this.isReady || !this.session || !this.ort || sequence.length === 0) {
      return [];
    }

    const inputData = resampleSequence(sequence);
    const tensor = new this.ort.Tensor("float32", inputData, [1, FRAMES, FEATS]);
    const results = await this.session.run({ landmarks: tensor });
    const logits = results.logits?.data as Float32Array | undefined;
    if (!logits) return [];

    const probs = softmax(logits);
    const ranked = probs
      .map((score, idx) => ({
        word: this.labels[idx] ?? BISINDO_WORDS[idx] ?? `word_${idx}`,
        score,
      }))
      .sort((a, b) => b.score - a.score);

    return ranked.slice(0, 3);
  }
}

export const bisindoEngine = new BisindoOnnxEngine();
