"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Globe,
  Hand,
  Mic,
  MicOff,
  Send,
  Trash2,
  Users,
  Video,
  Volume2,
  X,
} from "lucide-react";
import type { AuthSession } from "./AuthGate";
import { HumanHandAvatar } from "./HumanHandAvatar";
import {
  type WordGuess,
  localMapTextToGlosses,
  localWordsToSentence,
} from "@/lib/words";
import { startPythonSignStream } from "@/lib/signWsClient";

interface RoomParticipant {
  id: string;
  name: string;
  role: string;
  isHost: boolean;
}

interface RoomMessage {
  id: string;
  senderName: string;
  senderRole: string;
  text: string;
  glosses: string[];
  unmatched: string[];
  createdAt: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface DualVideoModalProps {
  open: boolean;
  session: AuthSession;
  onClose: () => void;
}

export function DualVideoModal({
  open,
  session,
  onClose,
}: DualVideoModalProps) {
  const deafVideoRef = useRef<HTMLVideoElement | null>(null);
  const deafOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const deafStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastProcessedMsgIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Room sync state (Prisma SQLite)
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [copiedRoom, setCopiedRoom] = useState(false);

  // Deaf side: Avatar displaying what Hearing person said
  const [activeGesture, setActiveGesture] = useState<string>("idle");
  const [gestureQueue, setGestureQueue] = useState<string[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [avatarCaption, setAvatarCaption] = useState<string>(
    "Waiting for speaker…"
  );
  const [avatarUnmatched, setAvatarUnmatched] = useState<string[]>([]);

  // Deaf side: Open Camera running bisindo.onnx
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<string | null>(null);
  const [aiSigning, setAiSigning] = useState(false);
  const [handsSeen, setHandsSeen] = useState(0);
  const [liveGuesses, setLiveGuesses] = useState<WordGuess[]>([]);
  const [signedWords, setSignedWords] = useState<string[]>([]);
  const [liveDraftSentence, setLiveDraftSentence] = useState<string>("");
  const [sendingSign, setSendingSign] = useState(false);

  // Auto-translate the Deaf person's signed words into a ready-to-send Indonesian sentence via Gemini
  useEffect(() => {
    if (signedWords.length === 0) {
      setLiveDraftSentence("");
      return;
    }
    setLiveDraftSentence(localWordsToSentence(signedWords));
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/sentence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ words: signedWords }),
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && data.sentence) {
          setLiveDraftSentence(data.sentence);
        }
      } catch {
        // Keep local draft
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [signedWords]);

  const segRef = useRef<Float32Array[]>([]);
  const raisedRef = useRef(0);
  const loweredRef = useRef(0);
  const capRef = useRef(false);
  const inferRef = useRef(false);

  // Hearing side: Received text from Signer + Mic & Text input
  const [latestFromSigner, setLatestFromSigner] = useState<string>("");
  const [isSpeakingAudio, setIsSpeakingAudio] = useState(false);
  const [speakerInput, setSpeakerInput] = useState("");
  const [sendingSpeech, setSendingSpeech] = useState(false);
  const [isHoldingMic, setIsHoldingMic] = useState(false);
  const [englishTranslate, setEnglishTranslate] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    deafStreamRef.current?.getTracks().forEach((t) => t.stop());
    deafStreamRef.current = null;
    if (deafVideoRef.current) {
      deafVideoRef.current.srcObject = null;
    }
    setCameraOn(false);
    setAiSigning(false);
    setAiStatus(null);
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, stopCamera]);

  // Play Indonesian TTS via Gemini (/api/speak) with browser fallback
  const speakIndonesian = useCallback(async (text: string) => {
    if (!text) return;
    setIsSpeakingAudio(true);
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sentence: text }),
      });
      const data = await res.json();
      if (res.ok && data.audioDataUrl) {
        audioRef.current?.pause();
        const audio = new Audio(data.audioDataUrl);
        audioRef.current = audio;
        audio.onended = () => setIsSpeakingAudio(false);
        audio.onerror = () => setIsSpeakingAudio(false);
        await audio.play();
        return;
      }
    } catch {
      // Fallback below
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "id-ID";
      u.onend = () => setIsSpeakingAudio(false);
      u.onerror = () => setIsSpeakingAudio(false);
      window.speechSynthesis.speak(u);
    } else {
      setIsSpeakingAudio(false);
    }
  }, []);

  // Poll Prisma-backed room every 1.2s for real-time two-way conversation
  useEffect(() => {
    if (!open || !session.roomCode) return;
    let active = true;

    const poll = async () => {
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(session.roomCode)}`,
          { cache: "no-store" }
        );
        if (!res.ok || !active) return;
        const data = await res.json();
        setParticipants(data.participants ?? []);
        const incoming: RoomMessage[] = data.messages ?? [];
        setMessages((prev) => {
          // Keep any still-pending local optimistic messages that haven't landed in DB yet
          const pending = prev.filter(
            (m) =>
              m.id.startsWith("local-") &&
              !incoming.some(
                (dbMsg) =>
                  dbMsg.text === m.text && dbMsg.senderName === m.senderName
              )
          );
          return [...incoming, ...pending];
        });

        if (incoming.length > 0) {
          const latest = incoming[incoming.length - 1];
          if (latest.id !== lastProcessedMsgIdRef.current) {
            lastProcessedMsgIdRef.current = latest.id;

            if (latest.senderRole === "hearing") {
              // Hearing person spoke/typed -> Animate Avatar on Deaf person's side!
              setAvatarCaption(latest.text);
              setAvatarUnmatched(latest.unmatched ?? []);
              const seq =
                latest.glosses && latest.glosses.length > 0
                  ? latest.glosses
                  : latest.text.split(/\s+/).filter(Boolean).slice(0, 6);
              if (seq.length > 0) {
                setGestureQueue(seq);
                setQueueIndex(0);
              }
            } else {
              // Deaf signer signed -> Show large text on Hearing person's side!
              setLatestFromSigner(latest.text);
              if (session.role === "hearing") {
                speakIndonesian(latest.text);
              }
            }

            requestAnimationFrame(() => {
              chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
            });
          }
        }
      } catch {
        // Ignore transient poll errors
      }
    };

    poll();
    const id = setInterval(poll, 1200);

    // Instant <10ms cross-tab sync for call acceptance and live messages
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("signbridge-calls");
      channel.onmessage = (event) => {
        const msg = event.data;
        if (msg?.code !== session.roomCode) return;
        if (msg.type === "accepted" && msg.participant) {
          setParticipants((prev) =>
            prev.some((p) => p.name === msg.participant.name)
              ? prev
              : [...prev, msg.participant]
          );
          poll();
        } else if (msg.type === "message") {
          if (msg.message) {
            const m = msg.message as RoomMessage;
            setMessages((prev) =>
              prev.some((x) => x.id === m.id) ? prev : [...prev, m]
            );
            lastProcessedMsgIdRef.current = m.id;
            if (m.senderRole === "hearing") {
              setAvatarCaption(m.text);
              setAvatarUnmatched(m.unmatched ?? []);
              const seq =
                m.glosses && m.glosses.length > 0
                  ? m.glosses
                  : m.text.split(/\s+/).filter(Boolean).slice(0, 6);
              if (seq.length > 0) {
                setGestureQueue(seq);
                setQueueIndex(0);
              }
            } else {
              setLatestFromSigner(m.text);
              if (session.role === "hearing") {
                speakIndonesian(m.text);
              }
            }
            requestAnimationFrame(() => {
              chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
            });
          }
          poll();
        }
      };
    }

    return () => {
      active = false;
      clearInterval(id);
      channel?.close();
    };
  }, [open, session.roomCode, session.role, speakIndonesian]);

  // Step through queued BISINDO gestures on the Avatar
  useEffect(() => {
    if (gestureQueue.length === 0) return;
    setActiveGesture(gestureQueue[queueIndex] ?? "idle");

    const timer = setTimeout(() => {
      if (queueIndex + 1 < gestureQueue.length) {
        setQueueIndex((i) => i + 1);
      } else {
        setGestureQueue([]);
        setQueueIndex(0);
      }
    }, 1700);

    return () => clearTimeout(timer);
  }, [gestureQueue, queueIndex]);

  // Live Python CV (MediaPipe + bisindo.onnx) WebSocket stream when Open Camera is active
  useEffect(() => {
    if (!open || !cameraOn || !deafVideoRef.current) {
      setAiStatus(null);
      setAiSigning(false);
      setHandsSeen(0);
      return;
    }

    const cleanup = startPythonSignStream({
      video: deafVideoRef.current,
      overlayCanvas: deafOverlayRef.current,
      onStatus: (status) => setAiStatus(status),
      onState: (state, hands) => {
        setHandsSeen(hands);
        setAiSigning(state === "signing");
      },
      onResult: (top3) => {
        if (top3.length > 0) {
          setLiveGuesses(top3);
          setSignedWords((prev) => [...prev, top3[0].word]);
        }
      },
    });

    return cleanup;
  }, [open, cameraOn]);

  const toggleCamera = async () => {
    setCameraError(null);
    if (cameraOn) {
      stopCamera();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: false,
      });
      deafStreamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(() => {
        if (deafVideoRef.current) {
          deafVideoRef.current.srcObject = stream;
          deafVideoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError("Camera permission denied or unavailable.");
      setCameraOn(false);
    }
  };

  // Deaf Signer -> Sends signed words to Gemini (/api/sentence) -> Persists to Room -> Hearing Person sees text & hears voice!
  const handleSendSignedSentence = async () => {
    if (signedWords.length === 0) return;
    const wordsToSend = [...signedWords];
    const draftText = liveDraftSentence.trim() || localWordsToSentence(wordsToSend);
    const localId = `local-${Date.now()}`;

    // Show immediately in the chat & From Signer card (0ms!)
    setSignedWords([]);
    setLiveDraftSentence("");
    setLiveGuesses([]);
    setLatestFromSigner(draftText);
    setMessages((prev) => [
      ...prev,
      {
        id: localId,
        senderName: session.name,
        senderRole: "deaf",
        text: draftText,
        glosses: wordsToSend,
        unmatched: [],
        createdAt: new Date().toISOString(),
      },
    ]);
    requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });

    setSendingSign(true);
    try {
      let sentence = draftText;
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const res = await fetch("/api/sentence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ words: wordsToSend }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        const data = await res.json();
        if (res.ok && data.sentence) {
          sentence = data.sentence;
        }
      } catch {
        // Keep plain-word sentence
      }

      setLatestFromSigner(sentence);
      setMessages((prev) =>
        prev.map((m) => (m.id === localId ? { ...m, text: sentence } : m))
      );

      const saveRes = await fetch(
        `/api/rooms/${encodeURIComponent(session.roomCode)}/messages`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            senderName: session.name,
            senderRole: "deaf",
            text: sentence,
            glosses: wordsToSend,
            unmatched: [],
          }),
        }
      );
      let savedMsg: RoomMessage | null = null;
      if (saveRes.ok) {
        const saved = await saveRes.json();
        if (saved?.message) {
          savedMsg = saved.message;
          lastProcessedMsgIdRef.current = saved.message.id;
          setMessages((prev) =>
            prev.map((m) => (m.id === localId ? saved.message : m))
          );
        }
      }
      if (typeof BroadcastChannel !== "undefined") {
        const ch = new BroadcastChannel("signbridge-calls");
        ch.postMessage({
          type: "message",
          code: session.roomCode,
          message: savedMsg ?? {
            id: localId,
            senderName: session.name,
            senderRole: "deaf",
            text: sentence,
            glosses: wordsToSend,
            unmatched: [],
            createdAt: new Date().toISOString(),
          },
        });
        ch.close();
      }
    } finally {
      setSendingSign(false);
    }
  };

  // Hearing Person -> Speaks or Types -> Gemini (/api/glosses) -> Persists to Room -> Deaf Signer's Avatar signs it!
  const handleHearingSend = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const localId = `local-${Date.now()}`;
      const immediateLocal = localMapTextToGlosses(trimmed);
      const immediateSeq =
        immediateLocal.words.length > 0
          ? immediateLocal.words
          : trimmed.split(/\s+/).filter(Boolean).slice(0, 6);

      // 1. Show message immediately in the chat & animate Avatar right away (0ms!)
      setMessages((prev) => [
        ...prev,
        {
          id: localId,
          senderName: session.name,
          senderRole: "hearing",
          text: trimmed,
          glosses: immediateLocal.words,
          unmatched: immediateLocal.unmatched,
          createdAt: new Date().toISOString(),
        },
      ]);
      setAvatarCaption(trimmed);
      setAvatarUnmatched(immediateLocal.unmatched);
      if (immediateSeq.length > 0) {
        setGestureQueue(immediateSeq);
        setQueueIndex(0);
      }
      requestAnimationFrame(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      });

      setSendingSpeech(true);
      try {
        let translatedText = trimmed;
        let words: string[] = immediateLocal.words;
        let unmatched: string[] = immediateLocal.unmatched;

        // Try Gemini translation/gloss mapping with a quick 2.5s timeout so chat is NEVER blocked
        try {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 2500);
          const res = await fetch("/api/glosses", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: trimmed,
              translateFromEnglish: englishTranslate,
            }),
            signal: controller.signal,
          });
          clearTimeout(timeout);
          const data = await res.json();
          if (res.ok) {
            translatedText = data.translatedText || trimmed;
            words = data.words ?? immediateLocal.words;
            unmatched = data.unmatched ?? immediateLocal.unmatched;
          }
        } catch {
          // Keep immediate local 32-word matches
        }

        const finalSeq =
          words.length > 0
            ? words
            : translatedText.split(/\s+/).filter(Boolean).slice(0, 6);

        setAvatarCaption(translatedText);
        setAvatarUnmatched(unmatched);
        if (finalSeq.length > 0) {
          setGestureQueue(finalSeq);
          setQueueIndex(0);
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === localId
              ? { ...m, text: translatedText, glosses: words, unmatched }
              : m
          )
        );

        // Persist immediately to Prisma SQLite so the other user receives it!
        const saveRes = await fetch(
          `/api/rooms/${encodeURIComponent(session.roomCode)}/messages`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              senderName: session.name,
              senderRole: "hearing",
              text: translatedText,
              glosses: words,
              unmatched,
            }),
          }
        );
        let savedMsg: RoomMessage | null = null;
        if (saveRes.ok) {
          const saved = await saveRes.json();
          if (saved?.message) {
            savedMsg = saved.message;
            lastProcessedMsgIdRef.current = saved.message.id;
            setMessages((prev) =>
              prev.map((m) => (m.id === localId ? saved.message : m))
            );
          }
        }
        if (typeof BroadcastChannel !== "undefined") {
          const ch = new BroadcastChannel("signbridge-calls");
          ch.postMessage({
            type: "message",
            code: session.roomCode,
            message: savedMsg ?? {
              id: localId,
              senderName: session.name,
              senderRole: "hearing",
              text: translatedText,
              glosses: words,
              unmatched,
              createdAt: new Date().toISOString(),
            },
          });
          ch.close();
        }
      } finally {
        setSendingSpeech(false);
      }
    },
    [englishTranslate, session.name, session.roomCode]
  );

  // Hold-to-Talk Audio Mic for Hearing Person
  const startMic = () => {
    setIsHoldingMic(true);
    setMicNote(null);
    if (typeof window === "undefined") return;

    const Ctor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;

    if (!Ctor) {
      setMicNote("Voice mic not supported in this browser—type below instead.");
      setIsHoldingMic(false);
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = englishTranslate ? "en-US" : "id-ID";
      rec.continuous = true;
      rec.interimResults = true;
      let latest = "";
      rec.onresult = (e) => {
        const parts: string[] = [];
        for (let i = 0; i < e.results.length; i += 1) {
          parts.push(e.results[i][0].transcript);
        }
        latest = parts.join(" ").trim();
        setSpeakerInput(latest);
      };
      rec.onerror = () => {
        setMicNote("Mic unavailable—type your message below.");
        setIsHoldingMic(false);
      };
      rec.onend = () => {
        setIsHoldingMic(false);
        if (latest) {
          handleHearingSend(latest);
          setSpeakerInput("");
        }
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsHoldingMic(false);
    }
  };

  const stopMic = () => {
    setIsHoldingMic(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
  };

  const handleCopyInvite = () => {
    if (typeof window !== "undefined" && navigator.clipboard) {
      navigator.clipboard
        .writeText(`${window.location.origin}/?room=${session.roomCode}`)
        .catch(() => {});
    }
    setCopiedRoom(true);
    setTimeout(() => setCopiedRoom(false), 1800);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/85 p-2.5 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dual-video-modal-title"
    >
      <div className="my-auto flex w-full max-w-[1400px] flex-col gap-4 rounded-3xl border border-slate-700 bg-slate-900 p-4 text-white shadow-2xl sm:p-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-400 text-slate-950">
              <Video className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="dual-video-modal-title"
                className="text-base font-extrabold text-white sm:text-lg"
              >
                Live Conversation · {session.roomCode}
              </h2>
              <p
                translate="no"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-300"
              >
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                {participants.length > 0
                  ? participants
                      .map(
                        (p) =>
                          `${p.name} (${p.role === "deaf" ? "Signer" : "Speaker"})`
                      )
                      .join("  ·  ")
                  : `${session.name} (${session.role === "deaf" ? "Signer" : "Speaker"})`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-sky-400 px-3 text-xs font-extrabold text-slate-950 hover:bg-sky-300"
            >
              {copiedRoom ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Invite Link
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-white hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
        </div>

        {/* MAIN TWO-WAY CONVERSATION GRID */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* LEFT (7 cols): DEAF SIGNER SECTION — AVATAR + OPEN CAMERA SIDE BY SIDE */}
          <div
            className={`flex flex-col gap-3 rounded-2xl border-2 bg-slate-950 p-3.5 xl:col-span-7 ${
              session.role === "deaf"
                ? "border-sky-400/80"
                : "border-slate-800"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Hand className="h-4 w-4 text-sky-400" />
                <span className="text-sm font-extrabold text-white">
                  Deaf Signer · Avatar &amp; Sign Camera
                </span>
                {session.role === "deaf" && (
                  <span className="rounded-full bg-sky-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                    YOU
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={toggleCamera}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                  cameraOn
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-sky-400 text-slate-950 hover:bg-sky-300"
                }`}
              >
                {cameraOn ? (
                  <>
                    <CameraOff className="h-3.5 w-3.5" />
                    Stop Camera
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5" />
                    Open Sign Camera
                  </>
                )}
              </button>
            </div>

            {/* SIDE-BY-SIDE: Sign Avatar (Left) + Open Sign Camera (Right) */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* 1. Sign Avatar — Shows what the Hearing person said */}
              <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-[#050914]">
                <div className="relative aspect-4/3 w-full">
                  <HumanHandAvatar
                    word={activeGesture}
                    isSigning={
                      gestureQueue.length > 0 || activeGesture !== "idle"
                    }
                  />
                  <div className="absolute top-2.5 left-2.5 rounded-full bg-slate-950/80 px-2.5 py-1 text-[10px] font-extrabold text-emerald-300 backdrop-blur-xs">
                    {gestureQueue.length > 0
                      ? `Translating ${queueIndex + 1}/${gestureQueue.length}: ${activeGesture}`
                      : "Sign Avatar"}
                  </div>
                </div>
                <div className="border-t border-slate-800 bg-slate-900/90 p-2.5">
                  <p className="text-xs font-extrabold text-white">
                    {avatarCaption}
                  </p>
                  {avatarUnmatched.length > 0 && (
                    <p className="mt-0.5 text-[11px] font-semibold text-amber-300">
                      Text: {avatarUnmatched.join(", ")}
                    </p>
                  )}
                </div>
              </div>

              {/* 2. Open Sign Camera — Runs bisindo.onnx -> Sends text to Hearing person */}
              <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
                <div className="relative aspect-4/3 w-full bg-slate-950">
                  <video
                    ref={deafVideoRef}
                    playsInline
                    muted
                    className={`h-full w-full scale-x-[-1] object-cover ${
                      cameraOn ? "block" : "hidden"
                    }`}
                  />
                  <canvas
                    ref={deafOverlayRef}
                    width={640}
                    height={480}
                    className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${
                      cameraOn ? "block" : "hidden"
                    }`}
                  />

                  {!cameraOn && (
                    <div className="flex h-full flex-col items-center justify-center p-4 text-center">
                      <Camera className="mb-2 h-8 w-8 text-sky-400" />
                      <p className="text-xs font-bold text-slate-300">
                        Open camera to sign
                      </p>
                      {cameraError && (
                        <p className="mt-1.5 text-[11px] font-semibold text-red-300">
                          {cameraError}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={toggleCamera}
                        className="mt-3 rounded-xl bg-sky-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-300"
                      >
                        Start Camera
                      </button>
                    </div>
                  )}

                  {cameraOn && (
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 rounded-full bg-slate-950/85 px-2.5 py-1 text-[10px] font-extrabold text-sky-200 backdrop-blur-xs">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          aiSigning
                            ? "animate-ping bg-emerald-400"
                            : "bg-sky-400"
                        }`}
                      />
                      {aiStatus
                        ? aiStatus
                        : aiSigning
                          ? `Signing (${handsSeen} hand${handsSeen === 1 ? "" : "s"})…`
                          : handsSeen > 0
                            ? `Hands seen (${handsSeen})`
                            : "AI Ready — raise hands"}
                    </div>
                  )}
                </div>

                {/* Live Top-3 Recognised Sign Chips (top-1 auto-added; tap 2nd/3rd to swap!) */}
                <div className="flex flex-1 flex-col justify-between gap-2 border-t border-slate-800 p-2.5">
                  {liveGuesses.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold text-slate-400">
                        Swap:
                      </span>
                      {liveGuesses.map((g, idx) => (
                        <button
                          key={`${g.word}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSignedWords((prev) =>
                              prev.length > 0
                                ? [...prev.slice(0, -1), g.word]
                                : [g.word]
                            );
                            setLiveGuesses([]);
                          }}
                          className={`rounded-lg px-2.5 py-1 text-xs font-extrabold capitalize ${
                            idx === 0
                              ? "bg-sky-400 text-slate-950"
                              : "bg-slate-800 text-sky-200 hover:bg-slate-700"
                          }`}
                        >
                          {g.word} ({Math.round(g.score * 100)}%)
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] font-semibold text-slate-400">
                      {cameraOn
                        ? "Sign on camera—words auto-translate below; just press Send."
                        : "Turn on camera to sign and auto-translate into a sentence."}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Auto-Translated Sentence Ready Bar -> Deaf Person Only Presses Send! */}
            <div className="flex flex-col gap-2 rounded-xl border border-slate-800 bg-slate-900/90 p-2.5">
              {liveDraftSentence && (
                <div className="rounded-lg bg-sky-950/60 px-3 py-1.5 text-sm font-extrabold text-sky-100">
                  {liveDraftSentence}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-h-8 flex-1 flex-wrap items-center gap-1.5">
                  {signedWords.length === 0 ? (
                    <span className="text-xs font-medium text-slate-400">
                      Sign on camera — your translated sentence will appear here…
                    </span>
                  ) : (
                    signedWords.map((w, i) => (
                      <button
                        key={`${w}-${i}`}
                        type="button"
                        onClick={() =>
                          setSignedWords((prev) =>
                            prev.filter((_, idx) => idx !== i)
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-extrabold text-sky-200 capitalize hover:bg-red-500/30"
                      >
                        {w}
                        <X className="h-3 w-3 opacity-70" />
                      </button>
                    ))
                  )}
                </div>

                {signedWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSignedWords([]);
                      setLiveDraftSentence("");
                    }}
                    aria-label="Clear signed words"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={signedWords.length === 0 || sendingSign}
                  onClick={handleSendSignedSentence}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-sky-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-sky-300 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingSign ? "Sending…" : "Send"}
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT (5 cols): HEARING PERSON SECTION — LARGE TEXT FROM SIGNER + AUDIO MIC & CHAT */}
          <div
            className={`flex flex-col justify-between gap-3 rounded-2xl border-2 bg-slate-950 p-3.5 xl:col-span-5 ${
              session.role === "hearing"
                ? "border-emerald-400/80"
                : "border-slate-800"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="h-4 w-4 text-emerald-400" />
                <span className="text-sm font-extrabold text-white">
                  Hearing Speaker · Text &amp; Voice
                </span>
                {session.role === "hearing" && (
                  <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                    YOU
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setEnglishTranslate((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  englishTranslate
                    ? "bg-emerald-400 text-slate-950"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                <Globe className="h-3 w-3" />
                {englishTranslate ? "EN → ID" : "ID"}
              </button>
            </div>

            {/* Large Received Text from Deaf Signer + Replay Gemini Voice */}
            <div className="rounded-2xl border border-sky-400/30 bg-slate-900 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold tracking-wider text-sky-300 uppercase">
                  From Signer
                </span>
                {latestFromSigner && (
                  <button
                    type="button"
                    onClick={() => speakIndonesian(latestFromSigner)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/20"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {isSpeakingAudio ? "Speaking…" : "Speak"}
                  </button>
                )}
              </div>
              <p className="mt-1.5 min-h-10 text-xl leading-snug font-extrabold text-white">
                {latestFromSigner || (
                  <span className="text-sm font-semibold text-slate-500">
                    Signed sentences appear here as large text…
                  </span>
                )}
              </p>
            </div>

            {/* Live Conversation Thread */}
            <div className="flex max-h-48 min-h-36 flex-1 flex-col gap-2 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900/60 p-3">
              {messages.length === 0 ? (
                <p className="my-auto text-center text-xs font-medium text-slate-500">
                  Conversation messages will appear here in real time.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[88%] rounded-xl px-3 py-2 text-xs ${
                      m.senderRole === "deaf"
                        ? "self-start bg-sky-500/20 text-sky-100"
                        : "self-end bg-emerald-500/20 text-emerald-100"
                    }`}
                  >
                    <span className="block text-[10px] font-extrabold opacity-75">
                      {m.senderName} ·{" "}
                      {m.senderRole === "deaf" ? "Signed" : "Spoke/Typed"}
                    </span>
                    <span className="mt-0.5 block font-bold text-white">
                      {m.text}
                    </span>
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Hold-to-Talk Audio Mic + Type Input -> Animates Avatar on Left! */}
            <div className="space-y-2">
              <button
                type="button"
                onMouseDown={startMic}
                onMouseUp={stopMic}
                onMouseLeave={() => {
                  if (isHoldingMic) stopMic();
                }}
                onTouchStart={(e) => {
                  e.preventDefault();
                  startMic();
                }}
                onTouchEnd={stopMic}
                className={`flex min-h-12 w-full select-none items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition ${
                  isHoldingMic
                    ? "bg-red-600 text-white ring-4 ring-red-500/30"
                    : "bg-emerald-400 text-slate-950 hover:bg-emerald-300"
                }`}
              >
                {isHoldingMic ? (
                  <>
                    <MicOff className="h-4 w-4 animate-pulse" />
                    Listening… Release to Sign on Avatar
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" />
                    Hold to Speak Audio
                  </>
                )}
              </button>

              {micNote && (
                <p className="text-[11px] font-semibold text-amber-300">
                  {micNote}
                </p>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (speakerInput.trim()) {
                    handleHearingSend(speakerInput);
                    setSpeakerInput("");
                  }
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  maxLength={300}
                  value={speakerInput}
                  onChange={(e) => setSpeakerInput(e.target.value)}
                  placeholder={
                    englishTranslate
                      ? "Type in English…"
                      : "Type a message to animate avatar…"
                  }
                  className="min-h-10 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-white placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!speakerInput.trim() || sendingSpeech}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-extrabold text-slate-950 hover:bg-slate-200 disabled:opacity-40"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingSpeech ? "…" : "Send"}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
