"use client";

import { useEffect, useState } from "react";
import {
  Phone,
  PhoneCall,
  PhoneOff,
  Search,
  Users,
  Video,
  X,
} from "lucide-react";
import { CharacterPortrait } from "./HumanHandAvatar";

export interface DirectoryUser {
  id: string;
  username: string;
  displayName: string;
  role: "deaf" | "hearing";
  online: boolean;
}

export interface IncomingCall {
  code: string;
  hostName: string;
  hostRole: string;
}

interface PeopleDirectoryProps {
  open: boolean;
  currentUserId: string;
  onClose: () => void;
  onCallUser: (target: DirectoryUser) => Promise<void>;
  onCreateInviteRoom: () => Promise<void>;
}

export function PeopleDirectoryModal({
  open,
  currentUserId,
  onClose,
  onCallUser,
  onCreateInviteRoom,
}: PeopleDirectoryProps) {
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [query, setQuery] = useState("");
  const [callingId, setCallingId] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;

    const load = async () => {
      try {
        const res = await fetch("/api/users", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        setUsers(data.users ?? []);
      } catch {
        // Ignore transient fetch errors
      }
    };

    load();
    const id = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [open]);

  if (!open) return null;

  const others = users
    .filter((u) => u.id !== currentUserId)
    .filter((u) => {
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return (
        u.username.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q)
      );
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="people-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-600 dark:text-sky-400" />
            <h2
              id="people-modal-title"
              className="text-lg font-extrabold text-slate-950 dark:text-white"
            >
              People on SignBridge
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close directory"
            className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search + Create Invite Link */}
        <div className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search @username…"
              className="min-h-10 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-xs font-semibold text-slate-950 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <button
            type="button"
            disabled={creatingRoom}
            onClick={async () => {
              setCreatingRoom(true);
              await onCreateInviteRoom();
              setCreatingRoom(false);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-3 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-45 dark:bg-white dark:text-slate-950"
          >
            <Video className="h-3.5 w-3.5" />
            {creatingRoom ? "…" : "New Link"}
          </button>
        </div>

        {/* Registered Users List */}
        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
          {others.length === 0 ? (
            <p className="py-8 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
              No other users yet. Open a second tab or device and sign up with
              another username to call each other!
            </p>
          ) : (
            others.map((user) => (
              <div
                key={user.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-[#081224] ring-2 ring-slate-200 dark:ring-slate-700">
                    <CharacterPortrait
                      variant={user.role === "deaf" ? "male" : "female"}
                    />
                    <span
                      className={`absolute right-0 bottom-0 h-3 w-3 rounded-full border-2 border-white dark:border-slate-900 ${
                        user.online ? "bg-emerald-500" : "bg-slate-400"
                      }`}
                      title={user.online ? "Online" : "Offline"}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-slate-950 dark:text-white">
                      {user.displayName}
                    </p>
                    <p className="truncate text-xs font-semibold text-slate-500 dark:text-slate-400">
                      @{user.username} ·{" "}
                      {user.role === "deaf" ? "Deaf Signer" : "Hearing"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={callingId === user.id}
                  onClick={async () => {
                    setCallingId(user.id);
                    await onCallUser(user);
                    setCallingId(null);
                  }}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-45 dark:bg-emerald-400 dark:text-slate-950 dark:hover:bg-emerald-300"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {callingId === user.id ? "Calling…" : "Call"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

interface IncomingCallToastProps {
  call: IncomingCall | null;
  accepting?: boolean;
  onAccept: (call: IncomingCall) => void;
  onDecline: (call: IncomingCall) => void;
}

export function IncomingCallModal({
  call,
  accepting = false,
  onAccept,
  onDecline,
}: IncomingCallToastProps) {
  if (!call) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="incoming-call-title"
    >
      <div className="w-full max-w-sm rounded-3xl border-2 border-emerald-400 bg-slate-900 p-6 text-center text-white shadow-2xl">
        <div className="mx-auto flex h-16 w-16 animate-bounce items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
          <PhoneCall className="h-8 w-8" />
        </div>
        <h2
          id="incoming-call-title"
          className="mt-4 text-xl font-extrabold text-white"
        >
          {call.hostName} is calling…
        </h2>
        <p className="mt-1 text-xs font-semibold text-slate-300">
          {call.hostRole === "deaf" ? "Deaf / BISINDO Signer" : "Hearing Speaker"}{" "}
          · Room {call.code}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={accepting}
            onClick={() => onDecline(call)}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 text-sm font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
          >
            <PhoneOff className="h-4 w-4" />
            Decline
          </button>
          <button
            type="button"
            disabled={accepting}
            onClick={() => onAccept(call)}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-4 text-sm font-extrabold text-slate-950 hover:bg-emerald-300 disabled:opacity-70"
          >
            <Phone className="h-4 w-4" />
            {accepting ? "Connecting…" : "Accept"}
          </button>
        </div>
      </div>
    </div>
  );
}
