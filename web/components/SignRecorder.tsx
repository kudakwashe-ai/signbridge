"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Check,
  Hand,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  BISINDO_WORDS,
  DEMO_SIGN_PRESETS,
  type WordGuess,
  localWordsToSentence,
} from "@/lib/words";
import { startPythonSignStream } from "@/lib/signWsClient";

interface SignRecorderProps {
  demoMode: boolean;
  autoDetect: boolean;
  onWsStatusChange: (status: "disconnected" | "connecting" | "connected") => void;
}

type DetectionState = "idle" | "signing" | "result";

export function SignRecorder({
  demoMode,
  autoDetect,
  onWsStatusChange,
}: SignRecorderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [modelStatus, setModelStatus] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [handsSeen, setHandsSeen] = useState(0);

  const [manualRecording, setManualRecording] = useState(false);
  const [detectionState, setDetectionState] = useState<DetectionState>("idle");
  const [guesses, setGuesses] = useState<WordGuess[]>([]);

  const [selectedWords, setSelectedWords] = useState<string[]>([]);
  const [predictedNextWords, setPredictedNextWords] = useState<string[]>([]);
  const [predictedSentence, setPredictedSentence] = useState<string>("");
  const [sentence, setSentence] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Ask Gemini to predict what the signer is going to say next whenever selectedWords changes
  useEffect(() => {
    if (selectedWords.length === 0) {
      setPredictedNextWords([]);
      setPredictedSentence("");
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/predict-next", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ words: selectedWords }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setPredictedNextWords(data.nextWords ?? []);
          setPredictedSentence(data.predictedSentence ?? "");
        }
      } catch {
        // Ignore transient errors
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedWords]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user",
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError("Camera unavailable. Check browser permissions.");
      setCameraActive(false);
    }
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Connect live webcam to the native Python FastAPI + MediaPipe + bisindo.onnx server
  useEffect(() => {
    if (!cameraActive || !videoRef.current) {
      setModelReady(false);
      setModelStatus(null);
      setHandsSeen(0);
      onWsStatusChange("disconnected");
      return;
    }

    const cleanup = startPythonSignStream({
      video: videoRef.current,
      overlayCanvas: overlayCanvasRef.current,
      onStatus: (status) => setModelStatus(status),
      onConnectionChange: (st) => {
        setModelReady(st === "connected");
        onWsStatusChange(st);
      },
      onState: (state, hands) => {
        setHandsSeen(hands);
        if (state === "signing") {
          setDetectionState("signing");
        } else if (state === "idle") {
          setDetectionState((prev) => (prev === "result" ? "result" : "idle"));
        }
      },
      onResult: (top3) => {
        setGuesses(top3);
        setDetectionState("result");
      },
    });

    return cleanup;
  }, [cameraActive, onWsStatusChange]);

  // Demo sign simulation (idle -> signing -> top 3 guesses)
  const triggerDemoSign = useCallback((targetWord: string, presetGuesses?: WordGuess[]) => {
    setDetectionState("signing");
    setGuesses([]);
    setTimeout(() => {
      if (presetGuesses) {
        setGuesses(presetGuesses);
      } else {
        const others = BISINDO_WORDS.filter((w) => w !== targetWord);
        const alt1 = others[Math.floor(Math.random() * others.length)];
        const alt2 =
          others.find((w) => w !== alt1) ?? BISINDO_WORDS[0];
        setGuesses([
          { word: targetWord, score: 0.84 },
          { word: alt1, score: 0.11 },
          { word: alt2, score: 0.05 },
        ]);
      }
      setDetectionState("result");
    }, 650);
  }, []);

  const pickGuess = useCallback((word: string) => {
    setSelectedWords((prev) => [...prev, word]);
    setGuesses([]);
    setDetectionState("idle");
    setErrorMsg(null);
  }, []);

  const dismissGuesses = useCallback(() => {
    setGuesses([]);
    setDetectionState("idle");
  }, []);

  const removeWordAt = useCallback((index: number) => {
    setSelectedWords((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearQueue = useCallback(() => {
    setSelectedWords([]);
    setSentence("");
    setErrorMsg(null);
    setGuesses([]);
    setDetectionState("idle");
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  const speakBrowserFallback = useCallback((text: string) => {
    if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "id-ID";
    utterance.rate = 0.95;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const speakOutLoud = useCallback(
    async (text: string) => {
      if (!text) return;
      setIsSpeaking(true);

      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sentence: text }),
        });
        const data = await res.json();

        if (res.ok && data.audioDataUrl) {
          if (audioRef.current) {
            audioRef.current.pause();
          }
          const audio = new Audio(data.audioDataUrl);
          audioRef.current = audio;
          audio.onended = () => setIsSpeaking(false);
          audio.onerror = () => {
            setIsSpeaking(false);
            speakBrowserFallback(text);
          };
          await audio.play();
          return;
        }
      } catch {
        // Fall through to browser speechSynthesis
      }

      speakBrowserFallback(text);
    },
    [speakBrowserFallback]
  );

  const handleGenerateAndSpeak = useCallback(async () => {
    if (selectedWords.length === 0) return;
    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/sentence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ words: selectedWords }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Could not generate sentence.");
      }

      const finalSentence = data.sentence || localWordsToSentence(selectedWords);
      setSentence(finalSentence);
      speakOutLoud(finalSentence);
    } catch (err) {
      const fallback = localWordsToSentence(selectedWords);
      setSentence(fallback);
      setErrorMsg(
        err instanceof Error ? err.message : "Could not reach server."
      );
      speakOutLoud(fallback);
    } finally {
      setIsGenerating(false);
    }
  }, [selectedWords, speakOutLoud]);

  // Keyboard shortcuts for Signer side: 1/2/3 pick word, 0 none, Enter speak, Esc clear
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (guesses.length > 0) {
        if (e.key === "1" && guesses[0]) {
          e.preventDefault();
          pickGuess(guesses[0].word);
        } else if (e.key === "2" && guesses[1]) {
          e.preventDefault();
          pickGuess(guesses[1].word);
        } else if (e.key === "3" && guesses[2]) {
          e.preventDefault();
          pickGuess(guesses[2].word);
        } else if (e.key === "0") {
          e.preventDefault();
          dismissGuesses();
        }
      }

      if (e.key === "Enter" && selectedWords.length > 0 && !isGenerating) {
        e.preventDefault();
        handleGenerateAndSpeak();
      } else if (e.key === "Escape") {
        clearQueue();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    guesses,
    selectedWords.length,
    isGenerating,
    pickGuess,
    dismissGuesses,
    handleGenerateAndSpeak,
    clearQueue,
  ]);

  return (
    <section
      aria-labelledby="signer-panel-heading"
      className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Clean Panel Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-sky-950 dark:text-sky-300">
            <Hand className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2
            id="signer-panel-heading"
            className="text-base font-extrabold text-slate-950 dark:text-white"
          >
            Signer
          </h2>
        </div>

        <span
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
            detectionState === "signing"
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : detectionState === "result"
                ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              detectionState === "signing"
                ? "animate-ping bg-emerald-500"
                : detectionState === "result"
                  ? "bg-amber-500"
                  : "bg-slate-400"
            }`}
          />
          {detectionState === "signing"
            ? "Signing…"
            : detectionState === "result"
              ? "Choose word"
              : "Ready"}
        </span>
      </div>

      {/* Camera Viewport */}
      <div className="relative aspect-4/3 w-full overflow-hidden rounded-2xl bg-slate-950">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full scale-x-[-1] object-cover ${
            cameraActive ? "block" : "hidden"
          }`}
        />
        <canvas
          ref={overlayCanvasRef}
          width={640}
          height={480}
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
            cameraActive ? "block" : "hidden"
          }`}
        />

        {cameraActive && modelReady && (
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-extrabold text-white backdrop-blur-xs">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                handsSeen > 0
                  ? "animate-pulse bg-emerald-400"
                  : "bg-slate-400"
              }`}
            />
            {handsSeen > 0
              ? `Hands detected (${handsSeen})`
              : "Show hands to sign"}
          </div>
        )}

        {cameraActive && modelStatus && (
          <div className="absolute bottom-3 left-3 z-10 rounded-xl bg-slate-950/85 px-3 py-1.5 text-xs font-bold text-sky-300 backdrop-blur-xs">
            {modelStatus}
          </div>
        )}

        {cameraActive && (
          <button
            type="button"
            onClick={stopCamera}
            className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-xl bg-slate-950/75 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-slate-900"
          >
            <CameraOff className="h-4 w-4" aria-hidden="true" />
            Stop
          </button>
        )}

        {!cameraActive && (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-white">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-800 text-sky-400">
              <Camera className="h-6 w-6" aria-hidden="true" />
            </div>
            {cameraError && (
              <p className="mb-3 max-w-xs rounded-lg bg-red-950/90 px-3 py-1.5 text-xs font-semibold text-red-200">
                {cameraError}
              </p>
            )}
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-400 px-5 py-2 text-sm font-extrabold text-slate-950 transition hover:bg-sky-300"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Start Camera
            </button>
          </div>
        )}

        {!autoDetect && cameraActive && (
          <div className="absolute inset-x-0 bottom-3 flex justify-center">
            <button
              type="button"
              onClick={() => {
                if (manualRecording) {
                  setManualRecording(false);
                  if (demoMode) {
                    triggerDemoSign("saya");
                  } else {
                    setDetectionState("idle");
                  }
                } else {
                  setGuesses([]);
                  setManualRecording(true);
                  setDetectionState("signing");
                }
              }}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2 text-sm font-extrabold shadow-lg transition ${
                manualRecording
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "bg-white text-slate-950 hover:bg-slate-100"
              }`}
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  manualRecording ? "animate-pulse bg-white" : "bg-red-600"
                }`}
              />
              {manualRecording ? "Stop" : "Record"}
            </button>
          </div>
        )}
      </div>

      {/* Compact Quick-Sign Chips in Demo Mode */}
      {demoMode && (
        <div className="flex flex-wrap items-center gap-1.5">
          {DEMO_SIGN_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => triggerDemoSign(preset.label, preset.guesses)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 capitalize transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-sky-500"
            >
              + {preset.label}
            </button>
          ))}
        </div>
      )}

      {/* Top 3 Word Guesses (only takes full space when active) */}
      {guesses.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {guesses.map((g, idx) => (
              <button
                key={`${g.word}-${idx}`}
                type="button"
                onClick={() => pickGuess(g.word)}
                className="flex min-h-14 flex-col justify-between rounded-xl border-2 border-slate-900 bg-white p-2.5 text-left transition hover:bg-blue-50 dark:border-sky-400 dark:bg-slate-900 dark:hover:bg-sky-950"
              >
                <span className="text-base font-extrabold text-slate-950 capitalize dark:text-white">
                  {g.word}
                </span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {Math.round(g.score * 100)}%
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={dismissGuesses}
            className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <X className="h-3.5 w-3.5" />
            None of these
          </button>
        </div>
      )}

      {/* Selected Words + Speak */}
      <div className="space-y-2.5">
        {selectedWords.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedWords.map((word, idx) => (
              <button
                key={`${word}-${idx}`}
                type="button"
                onClick={() => removeWordAt(idx)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1 text-sm font-extrabold text-blue-900 hover:bg-red-50 hover:text-red-800 dark:bg-sky-950 dark:text-sky-200 dark:hover:bg-red-950"
              >
                <Check className="h-3.5 w-3.5" />
                {word}
                <X className="h-3 w-3 opacity-60" />
              </button>
            ))}
            <button
              type="button"
              onClick={clearQueue}
              aria-label="Clear words"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Gemini Next-Word & Sentence Prediction */}
        {(predictedNextWords.length > 0 || predictedSentence) && (
          <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 dark:border-sky-800 dark:bg-sky-950/40">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-800 dark:text-sky-300">
                <Sparkles className="h-3 w-3" />
                Gemini predicts next:
              </span>
              {predictedNextWords.map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => pickGuess(w)}
                  className="rounded-lg bg-white px-2.5 py-1 text-xs font-extrabold text-blue-900 capitalize shadow-2xs hover:bg-blue-100 dark:bg-slate-900 dark:text-sky-200 dark:hover:bg-sky-900"
                >
                  + {w}
                </button>
              ))}
            </div>
            {predictedSentence && (
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Likely sentence: &ldquo;{predictedSentence}&rdquo;
              </p>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={selectedWords.length === 0 || isGenerating}
          onClick={handleGenerateAndSpeak}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 text-sm font-extrabold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300"
        >
          <Volume2 className="h-4 w-4" aria-hidden="true" />
          {isGenerating ? "Speaking…" : "Speak"}
        </button>
      </div>

      {/* Large Sentence Output */}
      <div
        className="rounded-2xl bg-slate-950 p-4 text-white"
        aria-live="polite"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
            Output
          </span>
          {sentence && (
            <div className="flex items-center gap-1.5">
              {errorMsg && (
                <button
                  type="button"
                  onClick={handleGenerateAndSpeak}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-amber-300 hover:bg-white/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => speakOutLoud(sentence)}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isSpeaking ? "Speaking…" : "Replay"}
              </button>
            </div>
          )}
        </div>

        <p className="mt-1.5 min-h-10 text-2xl leading-snug font-extrabold text-white">
          {sentence || <span className="text-slate-600">—</span>}
        </p>
      </div>
    </section>
  );
}
