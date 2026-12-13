"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  LogOut,
  Phone,
  Settings,
  Users,
  Video,
} from "lucide-react";
import type { AuthSession } from "./AuthGate";
import { CharacterPortrait } from "./HumanHandAvatar";

interface HeaderBarProps {
  session: AuthSession;
  hasActiveRoom: boolean;
  onOpenPeople: () => void;
  onOpenDualVideo: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

export function HeaderBar({
  session,
  hasActiveRoom,
  onOpenPeople,
  onOpenDualVideo,
  onOpenSettings,
  onSignOut,
}: HeaderBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3 sm:px-6">
        {/* Clean Facebook-style Wordmark */}
        <span
          translate="no"
          className="text-3xl font-extrabold tracking-[-0.05em] text-[#1877F2] select-none dark:text-[#3b93ff]"
        >
          signbridge
        </span>

        {/* Right: Call People + Profile */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenPeople}
            className="inline-flex h-10 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-extrabold text-white shadow-2xs transition hover:bg-emerald-700 dark:bg-emerald-400 dark:text-slate-950 dark:hover:bg-emerald-300"
          >
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Call People</span>
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-300 bg-white py-1 pr-3 pl-1 text-sm font-bold text-slate-900 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
            >
              <span className="h-8 w-8 overflow-hidden rounded-full bg-[#081224] ring-2 ring-slate-200 dark:ring-slate-700">
                <CharacterPortrait
                  variant={session.role === "deaf" ? "male" : "female"}
                />
              </span>
              <span className="hidden max-w-[120px] truncate sm:inline">
                @{session.username}
              </span>
              <ChevronDown className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
                  <p className="truncate text-sm font-extrabold text-slate-950 dark:text-white">
                    {session.name}
                  </p>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    @{session.username} ·{" "}
                    {session.role === "deaf" ? "Deaf Signer" : "Hearing"}
                  </p>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenPeople();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    People Directory
                  </button>

                  {hasActiveRoom && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenDualVideo();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      <Video className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                      Return to Call ({session.roomCode})
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <Settings className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                    Settings &amp; Privacy
                  </button>
                </div>

                <div className="border-t border-slate-200 pt-1 dark:border-slate-800">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-bold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                  >
                    <LogOut className="h-4 w-4" />
                    Log Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
