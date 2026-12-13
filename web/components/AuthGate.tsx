"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, Hand, Lock, Mic, User } from "lucide-react";

export type UserRole = "deaf" | "hearing";

export interface AuthSession {
  userId: string;
  username: string;
  name: string;
  role: UserRole;
  roomCode: string;
  isHost: boolean;
  participantId: string;
}

interface AuthGateProps {
  initialRoomCode?: string | null;
  onAuthenticated: (session: AuthSession) => void;
}

export function AuthGate({
  initialRoomCode,
  onAuthenticated,
}: AuthGateProps) {
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      let user: {
        id: string;
        username: string;
        displayName: string;
        role: UserRole;
      };

      if (mode === "signup") {
        if (!selectedRole) {
          throw new Error("Please choose Deaf / Signer or Hearing.");
        }
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username,
            displayName: displayName.trim() || username.trim(),
            password,
            role: selectedRole,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Could not create account.");
        }
        user = data.user;
      } else {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Invalid username or password.");
        }
        user = data.user;
      }

      // If opened via an invite link (/?room=SB-XXXX), automatically join that room
      let joinedRoomCode = "";
      let participantId = "";
      if (initialRoomCode) {
        const joinRes = await fetch(
          `/api/rooms/${encodeURIComponent(initialRoomCode)}/join`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: user.displayName,
              role: user.role,
            }),
          }
        );
        if (joinRes.ok) {
          const joinData = await joinRes.json();
          joinedRoomCode = joinData.room.code;
          participantId = joinData.participant?.id || "";
        }
      }

      onAuthenticated({
        userId: user.id,
        username: user.username,
        name: user.displayName,
        role: user.role,
        roomCode: joinedRoomCode,
        isHost: false,
        participantId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-xl sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        {/* Clean Unboxed Brand Wordmark */}
        <div className="flex flex-col items-center text-center">
          <span
            translate="no"
            className="text-4xl font-extrabold tracking-[-0.05em] text-[#1877F2] select-none dark:text-[#3b93ff]"
          >
            signbridge
          </span>
          <h1 className="mt-3 text-lg font-bold tracking-tight text-slate-700 dark:text-slate-300">
            {initialRoomCode
              ? `Sign in to join ${initialRoomCode}`
              : mode === "signup"
                ? "Create your account"
                : "Welcome back"}
          </h1>
        </div>

        {/* Sign Up / Log In Switch */}
        <div className="mt-5 grid grid-cols-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-extrabold transition ${
              mode === "signup"
                ? "bg-white text-slate-950 shadow-2xs dark:bg-slate-950 dark:text-white"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            Sign Up
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`rounded-xl py-2 text-xs font-extrabold transition ${
              mode === "login"
                ? "bg-white text-slate-950 shadow-2xs dark:bg-slate-950 dark:text-white"
                : "text-slate-600 dark:text-slate-400"
            }`}
          >
            Log In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Role selection required on Sign Up */}
          {mode === "signup" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSelectedRole("deaf")}
                aria-pressed={selectedRole === "deaf"}
                className={`relative flex flex-col items-start rounded-2xl border-2 p-4 text-left transition ${
                  selectedRole === "deaf"
                    ? "border-blue-700 bg-blue-50/70 dark:border-sky-400 dark:bg-sky-950/50"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-600"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white dark:bg-sky-400 dark:text-slate-950">
                    <Hand className="h-5 w-5" aria-hidden="true" />
                  </div>
                  {selectedRole === "deaf" && (
                    <CheckCircle2 className="h-5 w-5 text-blue-700 dark:text-sky-400" />
                  )}
                </div>
                <span className="mt-3 text-sm font-extrabold text-slate-950 dark:text-white">
                  Deaf / Signer
                </span>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  BISINDO hand gestures
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRole("hearing")}
                aria-pressed={selectedRole === "hearing"}
                className={`relative flex flex-col items-start rounded-2xl border-2 p-4 text-left transition ${
                  selectedRole === "hearing"
                    ? "border-emerald-700 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-950/50"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-400 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-600"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-white dark:bg-emerald-400 dark:text-slate-950">
                    <Mic className="h-5 w-5" aria-hidden="true" />
                  </div>
                  {selectedRole === "hearing" && (
                    <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                  )}
                </div>
                <span className="mt-3 text-sm font-extrabold text-slate-950 dark:text-white">
                  Hearing
                </span>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Voice &amp; text
                </span>
              </button>
            </div>
          )}

          {/* Username */}
          <div className="relative">
            <User className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
            <input
              id="auth-username"
              type="text"
              required
              autoComplete="username"
              maxLength={30}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username (e.g. budi or sarah)"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm font-semibold text-slate-950 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {/* Display Name (Sign Up only) */}
          {mode === "signup" && (
            <input
              id="auth-display-name"
              type="text"
              maxLength={50}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name (optional)"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-950 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          )}

          {/* Password */}
          <div className="relative">
            <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
            <input
              id="auth-password"
              type="password"
              required
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={4}
              maxLength={64}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 4 characters)"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-4 pl-10 text-sm font-semibold text-slate-950 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={
              submitting ||
              !username.trim() ||
              password.length < 4 ||
              (mode === "signup" && !selectedRole)
            }
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-extrabold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
          >
            {submitting
              ? mode === "signup"
                ? "Creating account…"
                : "Signing in…"
              : mode === "signup"
                ? "Create Account & Enter"
                : "Log In"}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
