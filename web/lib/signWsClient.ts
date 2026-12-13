import type { WordGuess } from "./words";
import { drawHandOverlay, type Landmark3D } from "./bisindoEngine";

export interface LiveServerReply {
  state: "idle" | "signing" | "result";
  hands?: number;
  landmarks?: number[][][]; // [hand][21][x, y]
  guesses?: WordGuess[];
}

export interface LiveSignConnectionOptions {
  video: HTMLVideoElement;
  overlayCanvas: HTMLCanvasElement | null;
  onStatus: (status: string | null) => void;
  onState: (state: "idle" | "signing" | "result", hands: number) => void;
  onResult: (guesses: WordGuess[]) => void;
  onConnectionChange?: (status: "disconnected" | "connecting" | "connected") => void;
}

/**
 * Streams un-mirrored 640x480 JPEG frames one-at-a-time over WebSocket
 * to the local Python FastAPI + MediaPipe + bisindo.onnx server (ws://localhost:8000/live).
 * Sends the next frame only after the server replies so no backlog ever builds.
 */
export function startPythonSignStream(opts: LiveSignConnectionOptions): () => void {
  const wsUrl =
    process.env.NEXT_PUBLIC_SIGN_WS_URL || "ws://localhost:8000/live";

  const captureCanvas = document.createElement("canvas");
  captureCanvas.width = 640;
  captureCanvas.height = 480;
  const captureCtx = captureCanvas.getContext("2d");

  let stopped = false;
  let awaitingReply = false;
  let ws: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const sendNextFrame = () => {
    if (
      stopped ||
      !ws ||
      ws.readyState !== WebSocket.OPEN ||
      awaitingReply ||
      !captureCtx
    ) {
      return;
    }

    if (opts.video.readyState < 2) {
      setTimeout(sendNextFrame, 80);
      return;
    }

    // Draw UN-MIRRORED frame (only on-screen preview is mirrored)
    captureCtx.drawImage(opts.video, 0, 0, 640, 480);
    awaitingReply = true;
    captureCanvas.toBlob(
      (blob) => {
        if (!stopped && blob && ws && ws.readyState === WebSocket.OPEN) {
          ws.send(blob);
        } else {
          awaitingReply = false;
        }
      },
      "image/jpeg",
      0.72
    );
  };

  const connect = () => {
    if (stopped) return;
    opts.onConnectionChange?.("connecting");
    opts.onStatus("Connecting to Python CV server…");

    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      if (stopped) return;
      opts.onConnectionChange?.("connected");
      opts.onStatus(null);
      awaitingReply = false;
      sendNextFrame();
    };

    ws.onmessage = (event) => {
      awaitingReply = false;
      if (stopped) return;
      try {
        const reply = JSON.parse(event.data) as LiveServerReply;
        const hands = reply.hands ?? 0;

        // Convert server [[x,y], ...] to Landmark3D[][] and draw live green skeleton
        const lm3d: Landmark3D[][] = (reply.landmarks ?? []).map((hand) =>
          hand.map(([x, y]) => ({ x, y, z: 0 }))
        );
        drawHandOverlay(opts.overlayCanvas, lm3d, reply.state === "signing");

        opts.onState(reply.state, hands);

        if (reply.state === "result" && reply.guesses && reply.guesses.length > 0) {
          opts.onResult(reply.guesses.slice(0, 3));
        }
      } catch {
        // Ignore malformed packet
      }

      // Send next frame after a brief ~40ms pace (~20-25 fps max)
      setTimeout(sendNextFrame, 40);
    };

    ws.onerror = () => {
      opts.onConnectionChange?.("disconnected");
      opts.onStatus("Python CV server offline (port 8000)");
    };

    ws.onclose = () => {
      awaitingReply = false;
      opts.onConnectionChange?.("disconnected");
      if (!stopped) {
        opts.onStatus("Reconnecting to Python CV server…");
        retryTimer = setTimeout(connect, 2000);
      }
    };
  };

  connect();

  return () => {
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    ws?.close();
    ws = null;
    drawHandOverlay(opts.overlayCanvas, [], false);
    opts.onConnectionChange?.("disconnected");
  };
}
