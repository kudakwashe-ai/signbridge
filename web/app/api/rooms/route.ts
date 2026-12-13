import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function generateRoomCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `SB-${digits}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const hostName =
      typeof body?.hostName === "string" && body.hostName.trim().length > 0
        ? body.hostName.trim().slice(0, 60)
        : "Host";
    const hostRole = body?.hostRole === "deaf" ? "deaf" : "hearing";

    // Generate a unique room code
    let code = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const exists = await prisma.room.findUnique({ where: { code } });
      if (!exists) break;
      code = generateRoomCode();
    }

    const room = await prisma.room.create({
      data: {
        code,
        hostName,
        hostRole,
        participants: {
          create: {
            name: hostName,
            role: hostRole,
            isHost: true,
          },
        },
      },
      include: {
        participants: { orderBy: { joinedAt: "asc" } },
      },
    });

    return NextResponse.json(
      {
        room: {
          id: room.id,
          code: room.code,
          hostName: room.hostName,
          hostRole: room.hostRole,
          status: room.status,
          createdAt: room.createdAt,
        },
        participant: room.participants[0],
        participants: room.participants,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Could not create call room.",
      },
      { status: 500 }
    );
  }
}
