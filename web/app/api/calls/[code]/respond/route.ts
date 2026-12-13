import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const normalizedCode = code.trim().toUpperCase();
    const body = await request.json();
    const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
    const action = body?.action as "accept" | "decline" | "end";

    const room = await prisma.room.findUnique({
      where: { code: normalizedCode },
    });

    if (!room) {
      return NextResponse.json({ error: "Call not found." }, { status: 404 });
    }

    if (action === "decline") {
      await prisma.room.update({
        where: { id: room.id },
        data: { status: "declined" },
      });
      return NextResponse.json({ status: "declined" });
    }

    if (action === "end") {
      await prisma.room.update({
        where: { id: room.id },
        data: { status: "ended" },
      });
      return NextResponse.json({ status: "ended" });
    }

    if (action === "accept") {
      const user = userId
        ? await prisma.user.findUnique({ where: { id: userId } })
        : null;

      await prisma.room.update({
        where: { id: room.id },
        data: { status: "active" },
      });

      let participant = null;
      if (user) {
        const alreadyIn = await prisma.participant.findFirst({
          where: { roomId: room.id, userId: user.id },
        });
        participant =
          alreadyIn ??
          (await prisma.participant.create({
            data: {
              roomId: room.id,
              userId: user.id,
              name: user.displayName,
              role: user.role,
              isHost: false,
            },
          }));
      }

      return NextResponse.json({
        status: "active",
        roomCode: room.code,
        participant,
      });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "Could not respond to call." },
      { status: 500 }
    );
  }
}
