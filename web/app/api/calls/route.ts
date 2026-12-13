import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function generateRoomCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `SB-${digits}`;
}

/** Place a direct call from callerId to calleeId */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const callerId =
      typeof body?.callerId === "string" ? body.callerId.trim() : "";
    const calleeId =
      typeof body?.calleeId === "string" ? body.calleeId.trim() : "";

    if (!callerId || !calleeId || callerId === calleeId) {
      return NextResponse.json(
        { error: "Invalid caller or recipient." },
        { status: 400 }
      );
    }

    const [caller, callee] = await Promise.all([
      prisma.user.findUnique({ where: { id: callerId } }),
      prisma.user.findUnique({ where: { id: calleeId } }),
    ]);

    if (!caller || !callee) {
      return NextResponse.json(
        { error: "User not found." },
        { status: 404 }
      );
    }

    let code = generateRoomCode();
    for (let i = 0; i < 5; i += 1) {
      const exists = await prisma.room.findUnique({ where: { code } });
      if (!exists) break;
      code = generateRoomCode();
    }

    const room = await prisma.room.create({
      data: {
        code,
        hostName: caller.displayName,
        hostRole: caller.role,
        callerId: caller.id,
        calleeId: callee.id,
        status: "ringing",
        participants: {
          create: {
            userId: caller.id,
            name: caller.displayName,
            role: caller.role,
            isHost: true,
          },
        },
      },
      include: { participants: true },
    });

    return NextResponse.json(
      {
        room: {
          id: room.id,
          code: room.code,
          status: room.status,
          calleeName: callee.displayName,
          calleeUsername: callee.username,
        },
        participant: room.participants[0],
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not place call." },
      { status: 500 }
    );
  }
}
