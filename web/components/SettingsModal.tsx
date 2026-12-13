"use client";

import {
  AlertTriangle,
  Camera,
  Keyboard,
  Mic,
  Moon,
  Radio,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from "lucide-react";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  demoMode: boolean;
  onToggleDemoMode: () => void;
  autoDetect: boolean;
  onToggleAutoDetect: () => void;
  wsStatus: "disconnected" | "connecting" | "connected";
}

export function SettingsModal({
  open,
  onClose,
  darkMode,
  onToggleDarkMode,
  demoMode,
  onToggleDemoMode,
  autoDetect,
  onToggleAutoDetect,
  wsStatus,
}: SettingsModalProps) {
  if (!open) return null;

  const shortcuts = [
    { keys: "1 / 2 / 3", action: "Pick recognised word" },
    { keys: "0", action: "None of these" },
    { keys: "Enter", action: "Speak sentence" },
    { keys: "Esc", action: "Clear words" },
    { keys: "Hold Space", action: "Hold to talk" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="my-auto w-full max-w-lg rounded-3xl border-2 border-slate-300 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <h2
            id="settings-modal-title"
            className="text-xl font-extrabold text-slate-950 dark:text-white"
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Appearance */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold text-slate-950 dark:text-white">
                Appearance
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                High-contrast Light or Dark theme
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="inline-flex h-10 items-center gap-2 rounded-xl border-2 border-slate-900 bg-slate-900 px-3.5 text-xs font-bold text-white dark:border-yellow-300 dark:bg-yellow-300 dark:text-slate-950"
            >
              {darkMode ? (
                <>
                  <Sun className="h-4 w-4" />
                  Light Mode
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4" />
                  Dark Mode
                </>
              )}
            </button>
          </div>

          {/* Connection Mode */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold text-slate-950 dark:text-white">
                Recognition Source
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {demoMode
                  ? "Simulated signs & local fallback"
                  : `Local Python server (${wsStatus})`}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  if (!demoMode) onToggleDemoMode();
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  demoMode
                    ? "bg-blue-700 text-white dark:bg-sky-400 dark:text-slate-950"
                    : "text-slate-700 dark:text-slate-300"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  if (demoMode) onToggleDemoMode();
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  !demoMode
                    ? "bg-emerald-700 text-white dark:bg-emerald-400 dark:text-slate-950"
                    : "text-slate-700 dark:text-slate-300"
                }`}
              >
                <Radio className="h-3.5 w-3.5" />
                Live
              </button>
            </div>
          </div>

          {/* Capture Mode */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold text-slate-950 dark:text-white">
                Sign Capture Mode
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Hands-free detection or manual record button
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => {
                  if (!autoDetect) onToggleAutoDetect();
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  autoDetect
                    ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-700 dark:text-slate-300"
                }`}
              >
                Auto
              </button>
              <button
                type="button"
                onClick={() => {
                  if (autoDetect) onToggleAutoDetect();
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  !autoDetect
                    ? "bg-slate-950 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-700 dark:text-slate-300"
                }`}
              >
                Button
              </button>
            </div>
          </div>

          {/* Keyboard Shortcuts */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="mb-2 flex items-center gap-2 text-xs font-extrabold tracking-wide text-slate-700 uppercase dark:text-slate-300">
              <Keyboard className="h-4 w-4" />
              Keyboard Shortcuts
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {shortcuts.map((s) => (
                <div
                  key={s.keys}
                  className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs dark:bg-slate-900"
                >
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {s.action}
                  </span>
                  <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-900 dark:border-slate-600 dark:text-white">
                    {s.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          {/* Privacy, Scope & Attribution */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-950 dark:text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Privacy &amp; About (32-Word BISINDO MVP)
            </div>
            <p className="flex items-start gap-2">
              <Camera className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
              Camera frames go only to your local sign server and are never
              saved.
            </p>
            <p className="flex items-start gap-2">
              <Mic className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
              In Live mode, microphone audio and text go to Google (Gemini API).
            </p>
            <p className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              Not a replacement for a certified interpreter, especially for
              medical or legal decisions.
            </p>
            <p className="border-t border-slate-200 pt-2 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Dataset: <strong>WL-BISINDO</strong> (CC BY-NC 4.0, non-commercial
              only) — credit <strong>Kindy, Leonali, and Lucky</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
