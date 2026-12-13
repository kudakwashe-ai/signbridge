"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Globe,
  Image as ImageIcon,
  Mic,
  MicOff,
  Play,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { DEMO_SPOKEN_SAMPLES, localMapTextToGlosses } from "@/lib/words";
import { SignPlayer } from "./SignPlayer";

const DEMO_ENGLISH_SAMPLES = [
  "Sorry, where is my friend's house?",
  "Good morning, I am looking for food and water.",
];

interface SpeechPanelProps {
  demoMode: boolean;
}

// Minimal browser SpeechRecognition type for optional local mic captions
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

export function SpeechPanel({ demoMode }: SpeechPanelProps) {
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [isHoldingMic, setIsHoldingMic] = useState(false);
  const [englishTranslate, setEnglishTranslate] = useState(false);
  const [caption, setCaption] = useState("");
  const [draftInput, setDraftInput] = useState("");

  const [mappedWords, setMappedWords] = useState<string[]>([]);
  const [unmatchedWords, setUnmatchedWords] = useState<string[]>([]);
  const [confirmedWords, setConfirmedWords] = useState<string[]>([]);
  const [playTrigger, setPlayTrigger] = useState(0);

  const [isMapping, setIsMapping] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [originalEnglish, setOriginalEnglish] = useState<string | null>(null);

  // Gemini Embedding suggestion (speaker MUST confirm) & Picture Card state
  const [suggestion, setSuggestion] = useState<{
    sourceWord: string;
    gloss: string;
    score: number;
  } | null>(null);
  const [suggestLoadingWord, setSuggestLoadingWord] = useState<string | null>(null);
  const [pictureCard, setPictureCard] = useState<{
    word: string;
    imageDataUrl: string;
  } | null>(null);
  const [pictureLoadingWord, setPictureLoadingWord] = useState<string | null>(null);
  const [toolError, setToolError] = useState<string | null>(null);

  const mapCaptionToGlosses = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      setCaption(trimmed);
      setOriginalEnglish(englishTranslate ? trimmed : null);
      setIsMapping(true);
      setSuggestion(null);
      setPictureCard(null);
      setToolError(null);

      try {
        const res = await fetch("/api/glosses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            translateFromEnglish: englishTranslate,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Could not map words.");
        }

        if (data.translatedText) {
          setCaption(data.translatedText);
        }
        setMappedWords(data.words ?? []);
        setUnmatchedWords(data.unmatched ?? []);
      } catch {
        const fallback = localMapTextToGlosses(trimmed);
        setMappedWords(fallback.words);
        setUnmatchedWords(fallback.unmatched);
      } finally {
        setIsMapping(false);
      }
    },
    [englishTranslate]
  );

  const handleSuggestClosest = async (word: string) => {
    setSuggestLoadingWord(word);
    setToolError(null);
    setSuggestion(null);
    try {
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word }),
      });
      const data = await res.json();
      if (data.gloss) {
        setSuggestion({
          sourceWord: word,
          gloss: data.gloss,
          score: data.score ?? 0,
        });
      } else {
        setToolError(`No close sign found for "${word}" — keep as text or show a picture card.`);
      }
    } catch {
      setToolError("Could not reach suggestion service.");
    } finally {
      setSuggestLoadingWord(null);
    }
  };

  const handleConfirmSuggestion = () => {
    if (!suggestion) return;
    setMappedWords((prev) => [...prev, suggestion.gloss]);
    setUnmatchedWords((prev) =>
      prev.filter((w) => w !== suggestion.sourceWord)
    );
    setSuggestion(null);
  };

  const handleGeneratePicture = async (word: string) => {
    setPictureLoadingWord(word);
    setToolError(null);
    try {
      const res = await fetch("/api/picture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageDataUrl) {
        throw new Error(data.error || "Could not generate picture card.");
      }
      setPictureCard({ word, imageDataUrl: data.imageDataUrl });
    } catch (err) {
      setToolError(
        err instanceof Error ? err.message : "Picture card unavailable."
      );
    } finally {
      setPictureLoadingWord(null);
    }
  };

  const startListening = useCallback(() => {
    setIsHoldingMic(true);
    setMicNote(null);

    if (typeof window === "undefined") return;
    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setMicNote(
        "Live browser mic captions are not supported in this browser — type a sentence or click a Demo phrase below."
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = englishTranslate ? "en-US" : "id-ID";
      recognition.continuous = true;
      recognition.interimResults = true;

      let latestTranscript = "";
      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          parts.push(event.results[i][0].transcript);
        }
        latestTranscript = parts.join(" ").trim();
        setCaption(latestTranscript);
      };

      recognition.onerror = () => {
        setMicNote("Microphone permission denied or unavailable. You can type below instead.");
        setIsHoldingMic(false);
      };

      recognition.onend = () => {
        setIsHoldingMic(false);
        if (latestTranscript) {
          mapCaptionToGlosses(latestTranscript);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setMicNote("Could not start microphone. Type a sentence below instead.");
      setIsHoldingMic(false);
    }
  }, [englishTranslate, mapCaptionToGlosses]);

  const stopListening = useCallback(() => {
    setIsHoldingMic(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
  }, []);

  // Hold Spacebar shortcut when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT") {
        return;
      }
      e.preventDefault();
      startListening();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      if (isHoldingMic) {
        e.preventDefault();
        stopListening();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [isHoldingMic, startListening, stopListening]);

  const removeMappedWord = (index: number) => {
    setMappedWords((prev) => prev.filter((_, i) => i !== index));
  };

  const handleConfirmAndPlay = () => {
    setConfirmedWords([...mappedWords]);
    setPlayTrigger((t) => t + 1);
  };

  const handleClear = () => {
    setCaption("");
    setOriginalEnglish(null);
    setDraftInput("");
    setMappedWords([]);
    setUnmatchedWords([]);
    setConfirmedWords([]);
    setSuggestion(null);
    setPictureCard(null);
    setToolError(null);
    setMicNote(null);
  };

  return (
    <section
      aria-labelledby="speaker-panel-heading"
      className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Clean Panel Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
            <Mic className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2
            id="speaker-panel-heading"
            className="text-base font-extrabold text-slate-950 dark:text-white"
          >
            Speaker
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setEnglishTranslate((v) => !v)}
          aria-pressed={englishTranslate}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold transition ${
            englishTranslate
              ? "bg-emerald-700 text-white dark:bg-emerald-400 dark:text-slate-950"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          {englishTranslate ? "EN → ID" : "ID"}
        </button>
      </div>

      {/* Hold-to-Talk Mic Button */}
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onMouseDown={startListening}
          onMouseUp={stopListening}
          onMouseLeave={() => {
            if (isHoldingMic) stopListening();
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            startListening();
          }}
          onTouchEnd={stopListening}
          className={`flex min-h-14 w-full select-none items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-base font-extrabold shadow-xs transition ${
            isHoldingMic
              ? "bg-red-600 text-white ring-4 ring-red-400/40"
              : "bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-400 dark:text-slate-950 dark:hover:bg-emerald-300"
          }`}
        >
          {isHoldingMic ? (
            <>
              <MicOff className="h-5 w-5 animate-pulse" aria-hidden="true" />
              Listening…
            </>
          ) : (
            <>
              <Mic className="h-5 w-5" aria-hidden="true" />
              Hold to Talk
            </>
          )}
        </button>

        {micNote && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            {micNote}
          </p>
        )}

        {/* Clean Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (draftInput.trim()) {
              mapCaptionToGlosses(draftInput);
              setDraftInput("");
            }
          }}
          className="flex gap-2"
        >
          <label htmlFor="speaker-text-input" className="sr-only">
            Type an Indonesian sentence
          </label>
          <input
            id="speaker-text-input"
            type="text"
            maxLength={300}
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            placeholder={
              englishTranslate
                ? "Type in English (auto-translates to Indonesian + BISINDO)…"
                : "Type a message…"
            }
            className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-950 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          <button
            type="submit"
            disabled={!draftInput.trim() || isMapping}
            aria-label="Map message to signs"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-extrabold text-white transition hover:bg-slate-800 disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>

        {/* Compact quick phrases in Demo Mode */}
        {demoMode && (
          <div className="flex flex-wrap gap-1.5">
            {(englishTranslate
              ? DEMO_ENGLISH_SAMPLES
              : DEMO_SPOKEN_SAMPLES.slice(0, 2)
            ).map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => mapCaptionToGlosses(sample)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-xs font-semibold text-slate-700 transition hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                &ldquo;{sample}&rdquo;
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Matched & Unmatched Words Controls */}
      {(mappedWords.length > 0 || unmatchedWords.length > 0 || isMapping) && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
          {originalEnglish && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              EN → ID: &ldquo;{caption}&rdquo;
            </p>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {isMapping ? (
              <span className="text-xs font-semibold text-slate-500">
                Mapping…
              </span>
            ) : (
              mappedWords.map((word, idx) => (
                <button
                  key={`${word}-${idx}`}
                  type="button"
                  onClick={() => removeMappedWord(idx)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-100 px-3 py-1 text-sm font-extrabold text-emerald-950 capitalize hover:bg-red-100 hover:text-red-900 dark:bg-emerald-950 dark:text-emerald-200"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {word}
                  <X className="h-3 w-3 opacity-60" />
                </button>
              ))
            )}
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear"
              className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-red-600 dark:hover:bg-slate-700"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {/* Unmatched words: Suggest closest sign (Gemini Embedding) or Picture Card (Nano Banana) */}
          {unmatchedWords.length > 0 && (
            <div className="space-y-1.5 border-t border-slate-200 pt-2 dark:border-slate-700">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                No sign clip (tap for closest sign or picture card):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {unmatchedWords.map((word, idx) => (
                  <div
                    key={`${word}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <span>{word}</span>
                    <button
                      type="button"
                      disabled={suggestLoadingWord === word}
                      onClick={() => handleSuggestClosest(word)}
                      title="Suggest closest sign (Gemini Embedding)"
                      className="rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950 hover:bg-amber-300 dark:bg-amber-800 dark:text-amber-100"
                    >
                      <Sparkles className="inline h-3 w-3" />{" "}
                      {suggestLoadingWord === word ? "…" : "Match"}
                    </button>
                    <button
                      type="button"
                      disabled={pictureLoadingWord === word}
                      onClick={() => handleGeneratePicture(word)}
                      title="Generate Picture Card (Gemini Image)"
                      className="rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-extrabold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-950"
                    >
                      <ImageIcon className="inline h-3 w-3" />{" "}
                      {pictureLoadingWord === word ? "…" : "Card"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Speaker Confirmation for Embedding Suggestion */}
          {suggestion && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-300 bg-blue-50 px-3 py-2 text-xs dark:border-sky-700 dark:bg-sky-950/60">
              <span className="font-bold text-slate-900 dark:text-sky-100">
                Closest sign for &ldquo;{suggestion.sourceWord}&rdquo;:{" "}
                <strong className="capitalize">{suggestion.gloss}</strong> (
                {Math.round(suggestion.score * 100)}%)
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleConfirmSuggestion}
                  className="rounded-lg bg-blue-700 px-2.5 py-1 font-extrabold text-white hover:bg-blue-800 dark:bg-sky-400 dark:text-slate-950"
                >
                  Confirm &amp; Add
                </button>
                <button
                  type="button"
                  onClick={() => setSuggestion(null)}
                  className="rounded-lg px-2 py-1 font-bold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Skip
                </button>
              </div>
            </div>
          )}

          {toolError && (
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
              {toolError}
            </p>
          )}

          <button
            type="button"
            disabled={mappedWords.length === 0}
            onClick={handleConfirmAndPlay}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-extrabold text-white transition hover:bg-emerald-800 disabled:opacity-40 dark:bg-emerald-400 dark:text-slate-950 dark:hover:bg-emerald-300"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Play Signs ({mappedWords.length})
          </button>
        </div>
      )}

      {/* Generated Picture Card (for words with no sign clip) */}
      {pictureCard && (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-700 dark:bg-slate-950">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={pictureCard.imageDataUrl}
            alt={`Picture card for ${pictureCard.word}`}
            className="h-24 w-24 shrink-0 rounded-xl border border-slate-200 bg-white object-contain"
          />
          <div className="flex-1">
            <span className="text-[10px] font-extrabold tracking-wider text-slate-400 uppercase">
              Visual Card (No Sign Clip)
            </span>
            <p className="text-lg font-extrabold text-slate-950 capitalize dark:text-white">
              {pictureCard.word}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPictureCard(null)}
            aria-label="Close picture card"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Sequential Sign Video Player */}
      <SignPlayer
        words={confirmedWords}
        unmatched={unmatchedWords}
        caption={caption}
        playTrigger={playTrigger}
      />
    </section>
  );
}
