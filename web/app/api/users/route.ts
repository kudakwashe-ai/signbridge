import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const ONLINE_WINDOW_MS = 15_000;

/** List all registered platform users with live online status */
export async function GET() {
  try {
    const users = await prisma.user.findMany({
      orderBy: [{ lastSeenAt: "desc" }, { username: "asc" }],
      select: {
        id: true,
        username: true,
        displayName: true,
        role: true,
        lastSeenAt: true,
      },
    });

    const now = Date.now();
    return NextResponse.json({
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        role: u.role,
        online: now - new Date(u.lastSeenAt).getTime() < ONLINE_WINDOW_MS,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load users." },
      { status: 500 }
    );
  }
}

/** Heartbeat: marks current user online and returns any pending incoming call */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";

    if (!userId) {
      return NextResponse.json({ error: "Missing userId." }, { status: 400 });
    }

    await prisma.user
      .update({
        where: { id: userId },
        data: { lastSeenAt: new Date() },
      })
      .catch(() => {});

    // Check for an incoming ringing call for this user (within last 2 minutes)
    const twoMinutesAgo = new Date(Date.now() - 120_000);
    const incomingRoom = await prisma.room.findFirst({
      where: {
        calleeId: userId,
        status: "ringing",
        createdAt: { gte: twoMinutesAgo },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      ok: true,
      incomingCall: incomingRoom
        ? {
            code: incomingRoom.code,
            hostName: incomingRoom.hostName,
            hostRole: incomingRoom.hostRole,
            createdAt: incomingRoom.createdAt,
          }
        : null,
    });
  } catch {
    return NextResponse.json(
      { error: "Heartbeat failed." },
      { status: 500 }
    );
  }
}
