"use client";

import { useEffect, useState } from "react";
import { AuthGate, type AuthSession } from "@/components/AuthGate";
import { DualVideoModal } from "@/components/DualVideoModal";
import { HeaderBar } from "@/components/HeaderBar";
import {
  type DirectoryUser,
  type IncomingCall,
  IncomingCallModal,
  PeopleDirectoryModal,
} from "@/components/PeopleDirectory";
import { SettingsModal } from "@/components/SettingsModal";
import { SignRecorder } from "@/components/SignRecorder";
import { SpeechPanel } from "@/components/SpeechPanel";

const SESSION_STORAGE_KEY = "signbridge-tab-session";

export default function HomePage() {
  const [darkMode, setDarkMode] = useState(false);
  const [demoMode, setDemoMode] = useState(true);
  const [autoDetect, setAutoDetect] = useState(true);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [initialRoomCode, setInitialRoomCode] = useState<string | null>(null);

  const [peopleOpen, setPeopleOpen] = useState(false);
  const [dualVideoOpen, setDualVideoOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [acceptingCall, setAcceptingCall] = useState(false);
  const [wsStatus, setWsStatus] = useState<
    "disconnected" | "connecting" | "connected"
  >("disconnected");

  // Restore theme, URL room invite, and per-tab session (so 2 tabs = 2 distinct users!)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const room = params.get("room");
      if (room) {
        setInitialRoomCode(room.trim().toUpperCase());
      }

      const savedTheme = localStorage.getItem("signbridge-theme");
      if (savedTheme === "dark") {
        setDarkMode(true);
        document.documentElement.classList.add("dark");
      } else if (
        !savedTheme &&
        window.matchMedia("(prefers-color-scheme: dark)").matches
      ) {
        setDarkMode(true);
        document.documentElement.classList.add("dark");
      }

      const savedSession = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (savedSession) {
        const parsed = JSON.parse(savedSession) as AuthSession;
        if (parsed?.userId && parsed?.username) {
          setSession(parsed);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Fast presence heartbeat (1s) + instant cross-tab BroadcastChannel + immediate check on tab focus
  useEffect(() => {
    if (!session?.userId) return;
    let active = true;

    const ping = async () => {
      if (acceptingCall) return;
      try {
        const res = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: session.userId }),
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (data.incomingCall && !dualVideoOpen) {
          setIncomingCall(data.incomingCall);
        } else if (!data.incomingCall && !acceptingCall) {
          setIncomingCall(null);
        }
      } catch {
        // Ignore transient network errors
      }
    };

    // Instant <10ms cross-tab call ringing via BroadcastChannel
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("signbridge-calls");
      channel.onmessage = (event) => {
        const msg = event.data;
        if (
          msg?.type === "ring" &&
          msg.calleeId === session.userId &&
          !dualVideoOpen
        ) {
          setIncomingCall({
            code: msg.code,
            hostName: msg.hostName,
            hostRole: msg.hostRole,
          });
        }
      };
    }

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        ping();
      }
    };

    ping();
    const id = setInterval(ping, 1000);
    window.addEventListener("focus", onVisibilityOrFocus);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);

    return () => {
      active = false;
      clearInterval(id);
      channel?.close();
      window.removeEventListener("focus", onVisibilityOrFocus);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
    };
  }, [session?.userId, dualVideoOpen, acceptingCall]);

  const updateSession = (next: AuthSession | null) => {
    setSession(next);
    try {
      if (next) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      } else {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem("signbridge-theme", next ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const handleAuthenticated = (newSession: AuthSession) => {
    updateSession(newSession);
    if (newSession.roomCode) {
      setDualVideoOpen(true);
    } else {
      setPeopleOpen(true);
    }
  };

  const handleCallUser = async (target: DirectoryUser) => {
    if (!session) return;
    const res = await fetch("/api/calls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callerId: session.userId, calleeId: target.id }),
    });
    if (!res.ok) return;
    const data = await res.json();

    // Notify other open browser tabs immediately (<10ms ring!)
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("signbridge-calls");
      ch.postMessage({
        type: "ring",
        calleeId: target.id,
        code: data.room.code,
        hostName: session.name,
        hostRole: session.role,
      });
      ch.close();
    }

    const updated: AuthSession = {
      ...session,
      roomCode: data.room.code,
      isHost: true,
      participantId: data.participant?.id || "",
    };
    updateSession(updated);
    setPeopleOpen(false);
    setDualVideoOpen(true);
  };

  const handleCreateInviteRoom = async () => {
    if (!session) return;
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hostName: session.name, hostRole: session.role }),
    });
    if (!res.ok) return;
    const data = await res.json();
    const updated: AuthSession = {
      ...session,
      roomCode: data.room.code,
      isHost: true,
      participantId: data.participant?.id || "",
    };
    updateSession(updated);
    setPeopleOpen(false);
    setDualVideoOpen(true);
  };

  const handleAcceptCall = async (call: IncomingCall) => {
    if (!session || acceptingCall) return;
    setAcceptingCall(true);

    // Optimistic instant connect (0ms UI transition!)
    const updated: AuthSession = {
      ...session,
      roomCode: call.code,
      isHost: false,
      participantId: session.participantId || session.userId,
    };
    updateSession(updated);
    setIncomingCall(null);
    setPeopleOpen(false);
    setDualVideoOpen(true);

    // Notify caller's tab instantly (<10ms)
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("signbridge-calls");
      ch.postMessage({
        type: "accepted",
        code: call.code,
        participant: {
          id: session.userId,
          name: session.name,
          role: session.role,
          isHost: false,
        },
      });
      ch.close();
    }

    // Persist acceptance to Prisma SQLite in the background
    try {
      const res = await fetch(
        `/api/calls/${encodeURIComponent(call.code)}/respond`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: session.userId, action: "accept" }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.participant?.id) {
          updateSession({ ...updated, participantId: data.participant.id });
        }
      }
    } catch {
      // Room is already open locally
    } finally {
      setAcceptingCall(false);
    }
  };

  const handleDeclineCall = async (call: IncomingCall) => {
    if (!session) return;
    await fetch(`/api/calls/${encodeURIComponent(call.code)}/respond`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: session.userId, action: "decline" }),
    }).catch(() => {});
    setIncomingCall(null);
  };

  const handleSignOut = () => {
    setDualVideoOpen(false);
    setPeopleOpen(false);
    setSettingsOpen(false);
    setIncomingCall(null);
    updateSession(null);
  };

  if (!session) {
    return (
      <AuthGate
        initialRoomCode={initialRoomCode}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <HeaderBar
        session={session}
        hasActiveRoom={Boolean(session.roomCode)}
        onOpenPeople={() => setPeopleOpen(true)}
        onOpenDualVideo={() => setDualVideoOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Clean Split-Screen Workspace: Signer Left, Speaker Right */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <SignRecorder
            demoMode={demoMode}
            autoDetect={autoDetect}
            onWsStatusChange={setWsStatus}
          />
          <SpeechPanel demoMode={demoMode} />
        </div>
      </main>

      {/* People Directory (Call any user on the platform) */}
      <PeopleDirectoryModal
        open={peopleOpen}
        currentUserId={session.userId}
        onClose={() => setPeopleOpen(false)}
        onCallUser={handleCallUser}
        onCreateInviteRoom={handleCreateInviteRoom}
      />

      {/* Incoming Call Ringing Modal */}
      <IncomingCallModal
        call={incomingCall}
        accepting={acceptingCall}
        onAccept={handleAcceptCall}
        onDecline={handleDeclineCall}
      />

      {/* Two-Way Video Modals */}
      {session.roomCode && (
        <DualVideoModal
          open={dualVideoOpen}
          session={session}
          onClose={() => setDualVideoOpen(false)}
        />
      )}

      {/* Settings, Shortcuts, Privacy & Attribution */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        demoMode={demoMode}
        onToggleDemoMode={() => setDemoMode((v) => !v)}
        autoDetect={autoDetect}
        onToggleAutoDetect={() => setAutoDetect((v) => !v)}
        wsStatus={wsStatus}
      />
    </div>
  );
}
