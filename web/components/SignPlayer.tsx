"use client";

import { useEffect, useRef, useState } from "react";
import {
  FileText,
  Film,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import { getSignVideoPath } from "@/lib/words";
import { HumanHandAvatar } from "./HumanHandAvatar";

interface SignPlayerProps {
  words: string[];
  unmatched: string[];
  caption: string;
  playTrigger: number;
}

export function SignPlayer({
  words,
  unmatched,
  caption,
  playTrigger,
}: SignPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.75 | 1>(1);
  const [missingVideos, setMissingVideos] = useState<Record<string, boolean>>({});

  const currentWord = words[currentIndex] ?? null;
  const isCurrentMissing = currentWord ? Boolean(missingVideos[currentWord]) : false;

  // Reset & autoplay whenever playTrigger increments
  useEffect(() => {
    if (playTrigger === 0 || words.length === 0) return;
    setCurrentIndex(0);
    setIsPlaying(true);
  }, [playTrigger, words.length]);

  // Clamp index if words shrink
  useEffect(() => {
    if (currentIndex >= words.length && words.length > 0) {
      setCurrentIndex(0);
    }
    if (words.length === 0) {
      setIsPlaying(false);
    }
  }, [words.length, currentIndex]);

  // Sync video playback when video file exists
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentWord || isCurrentMissing) return;
    video.playbackRate = playbackRate;
    if (isPlaying) {
      video.play().catch(() => {
        // Autoplay or missing codec fallback handled gracefully
      });
    } else {
      video.pause();
    }
  }, [currentWord, isPlaying, playbackRate, isCurrentMissing]);

  // When a sign video is missing (e.g., before clips are copied to public/signs/),
  // step through the text card smoothly so the sequence flow can still be tested.
  useEffect(() => {
    if (!isPlaying || !currentWord || !isCurrentMissing) return;
    const durationMs = playbackRate === 0.75 ? 2000 : 1400;
    const timer = setTimeout(() => {
      if (currentIndex + 1 < words.length) {
        setCurrentIndex((i) => i + 1);
      } else {
        setIsPlaying(false);
      }
    }, durationMs);
    return () => clearTimeout(timer);
  }, [isPlaying, currentWord, isCurrentMissing, currentIndex, words.length, playbackRate]);

  const handleVideoEnded = () => {
    if (currentIndex + 1 < words.length) {
      setCurrentIndex((i) => i + 1);
    } else {
      setIsPlaying(false);
    }
  };

  const handleReplay = () => {
    if (words.length === 0) return;
    setCurrentIndex(0);
    setIsPlaying(true);
    if (videoRef.current && !isCurrentMissing) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-slate-950 p-4 text-white">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Film className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span className="text-[11px] font-extrabold tracking-wider text-slate-400 uppercase">
            Sign Playback
          </span>
        </div>

        {words.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPlaybackRate((r) => (r === 1 ? 0.75 : 1))}
              className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-extrabold text-slate-200 hover:bg-slate-700"
            >
              {playbackRate}x
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-emerald-300"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Play
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-white hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Video / Text-Fallback Stage */}
      <div className="relative flex aspect-16/10 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-900">
        {!currentWord ? (
          <HumanHandAvatar word="idle" isSigning={false} />
        ) : isCurrentMissing ? (
          <HumanHandAvatar word={currentWord} isSigning={isPlaying} />
        ) : (
          <>
            <video
              ref={videoRef}
              key={currentWord}
              src={getSignVideoPath(currentWord)}
              playsInline
              muted
              onEnded={handleVideoEnded}
              onError={() =>
                setMissingVideos((prev) => ({ ...prev, [currentWord]: true }))
              }
              className="h-full w-full object-contain"
            />
            <div className="absolute bottom-3 left-3 rounded-xl bg-slate-950/80 px-3 py-1 text-base font-extrabold text-emerald-300 capitalize backdrop-blur-xs">
              {currentWord}
            </div>
            <div className="absolute top-3 right-3 rounded-full bg-slate-950/80 px-2.5 py-0.5 text-xs font-bold text-slate-200">
              {currentIndex + 1} / {words.length}
            </div>
          </>
        )}
      </div>

      {/* Sequence Step Pills */}
      {words.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="list" aria-label="Sign sequence">
          {words.map((word, idx) => {
            const active = idx === currentIndex;
            return (
              <button
                key={`${word}-${idx}`}
                type="button"
                onClick={() => {
                  setCurrentIndex(idx);
                  setIsPlaying(true);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-extrabold capitalize transition ${
                  active
                    ? "bg-emerald-400 text-slate-950"
                    : "bg-slate-900 text-slate-300 hover:bg-slate-800"
                }`}
              >
                {word}
              </button>
            );
          })}
        </div>
      )}

      {/* Unmatched words — strictly shown as text */}
      {unmatched.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <FileText className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
          <span className="font-bold text-amber-200">Text only:</span>
          {unmatched.map((word, idx) => (
            <span
              key={`${word}-${idx}`}
              className="rounded-md bg-amber-900/50 px-2 py-0.5 font-bold text-amber-100"
            >
              {word}
            </span>
          ))}
        </div>
      )}

      {/* Full Caption — ALWAYS VISIBLE */}
      <div className="rounded-xl bg-slate-900 p-3">
        <span className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
          Caption
        </span>
        <p className="mt-0.5 text-lg leading-snug font-extrabold text-white sm:text-xl">
          {caption || <span className="text-slate-600">—</span>}
        </p>
      </div>
    </div>
  );
}
