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
    const name =
      typeof body?.name === "string" && body.name.trim().length > 0
        ? body.name.trim().slice(0, 60)
        : "Guest";
    const role = body?.role === "deaf" ? "deaf" : "hearing";

    const room = await prisma.room.findUnique({
      where: { code: normalizedCode },
    });

    if (!room) {
      return NextResponse.json(
        { error: `Room "${normalizedCode}" does not exist.` },
        { status: 404 }
      );
    }

    const participant = await prisma.participant.create({
      data: {
        roomId: room.id,
        name,
        role,
        isHost: false,
      },
    });

    const participants = await prisma.participant.findMany({
      where: { roomId: room.id },
      orderBy: { joinedAt: "asc" },
    });

    return NextResponse.json({
      room: {
        id: room.id,
        code: room.code,
        hostName: room.hostName,
        hostRole: room.hostRole,
        status: room.status,
      },
      participant,
      participants,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not join room." },
      { status: 500 }
    );
  }
}
