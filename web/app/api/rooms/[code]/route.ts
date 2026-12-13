import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function safeParseArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const normalizedCode = code.trim().toUpperCase();

    const room = await prisma.room.findUnique({
      where: { code: normalizedCode },
      include: {
        participants: { orderBy: { joinedAt: "asc" } },
        messages: { orderBy: { createdAt: "asc" }, take: 50 },
      },
    });

    if (!room) {
      return NextResponse.json(
        { error: `Room "${normalizedCode}" not found.` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      room: {
        id: room.id,
        code: room.code,
        hostName: room.hostName,
        hostRole: room.hostRole,
        status: room.status,
        createdAt: room.createdAt,
      },
      participants: room.participants,
      messages: room.messages.map((m) => ({
        id: m.id,
        senderName: m.senderName,
        senderRole: m.senderRole,
        text: m.text,
        glosses: safeParseArray(m.glosses),
        unmatched: safeParseArray(m.unmatched),
        createdAt: m.createdAt,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load room state." },
      { status: 500 }
    );
  }
}
