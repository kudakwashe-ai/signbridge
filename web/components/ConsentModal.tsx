"use client";

import { AlertTriangle, Camera, Keyboard, Mic, ShieldCheck, X } from "lucide-react";

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyModal({ open, onClose }: PrivacyModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl border-2 border-slate-900 bg-white p-6 shadow-2xl dark:border-slate-500 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <h2
              id="privacy-modal-title"
              className="text-xl font-extrabold text-slate-950 dark:text-white"
            >
              Privacy, Scope &amp; Attribution
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close privacy dialog"
            className="rounded-lg border-2 border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
          <div className="flex gap-3 rounded-xl border-2 border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/50">
            <Camera className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800 dark:text-emerald-300" aria-hidden="true" />
            <div>
              <p className="font-bold text-slate-950 dark:text-white">
                Camera stays local
              </p>
              <p>
                Camera frames go only to your own local sign recognition server
                and are <strong>never saved</strong>.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-xl border-2 border-blue-200 bg-blue-50 p-3.5 dark:border-sky-800 dark:bg-sky-950/50">
            <Mic className="mt-0.5 h-5 w-5 shrink-0 text-blue-800 dark:text-sky-300" aria-hidden="true" />
            <div>
              <p className="font-bold text-slate-950 dark:text-white">
                Speech &amp; text processing
              </p>
              <p>
                In Live mode, microphone audio and text are sent to Google
                (Gemini API) for live captions, sentence phrasing, and speech
                synthesis.
              </p>
            </div>
          </div>

          <div className="flex gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-3.5 dark:border-amber-700 dark:bg-amber-950/50">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-800 dark:text-amber-300" aria-hidden="true" />
            <div>
              <p className="font-bold text-slate-950 dark:text-white">
                Important limitation
              </p>
              <p>
                This MVP supports <strong>32 isolated BISINDO words</strong>,
                one sign at a time (not continuous sign language). It is{" "}
                <strong>not a replacement for a certified interpreter</strong>,
                especially for medical or legal decisions. Words without a sign
                clip are always shown as text.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-300 bg-slate-100 p-3.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <p className="font-bold text-slate-900 dark:text-white">
              Dataset Attribution
            </p>
            <p className="mt-1">
              Trained on <strong>WL-BISINDO</strong> (1,600 videos, 32 words, 5
              signers, Banten variety) licensed under{" "}
              <strong>CC BY-NC 4.0</strong> (non-commercial only). Credit:{" "}
              <strong>Kindy, Leonali, and Lucky</strong>.
            </p>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  const shortcuts = [
    { keys: "1 / 2 / 3", action: "Pick top 1st, 2nd, or 3rd recognised word" },
    { keys: "0", action: 'Dismiss guesses ("None of these")' },
    { keys: "Enter", action: "Speak the queued signed words" },
    { keys: "Esc", action: "Clear current signed word queue" },
    { keys: "Hold Space", action: "Hold microphone to speak (when not typing)" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border-2 border-slate-900 bg-white p-6 shadow-2xl dark:border-slate-500 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-5 w-5 text-blue-700 dark:text-sky-400" aria-hidden="true" />
            <h2
              id="shortcuts-modal-title"
              className="text-lg font-extrabold text-slate-950 dark:text-white"
            >
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="rounded-lg border-2 border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-700">
          {shortcuts.map((item) => (
            <li
              key={item.keys}
              className="flex items-center justify-between gap-4 py-3 text-sm"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {item.action}
              </span>
              <kbd className="shrink-0 rounded-lg border-2 border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-950 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-950 px-5 py-2 text-sm font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
