import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const MAX_TEXT_LENGTH = 300;

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const normalizedCode = code.trim().toUpperCase();

    const body = await request.json();
    const senderName =
      typeof body?.senderName === "string" && body.senderName.trim().length > 0
        ? body.senderName.trim().slice(0, 60)
        : "Participant";
    const senderRole = body?.senderRole === "deaf" ? "deaf" : "hearing";
    const text =
      typeof body?.text === "string" ? body.text.trim().slice(0, MAX_TEXT_LENGTH) : "";
    const glosses = Array.isArray(body?.glosses)
      ? body.glosses.filter((g: unknown): g is string => typeof g === "string").slice(0, 20)
      : [];
    const unmatched = Array.isArray(body?.unmatched)
      ? body.unmatched.filter((u: unknown): u is string => typeof u === "string").slice(0, 20)
      : [];

    if (!text && glosses.length === 0) {
      return NextResponse.json(
        { error: "Provide text or signed glosses." },
        { status: 400 }
      );
    }

    const room = await prisma.room.findUnique({
      where: { code: normalizedCode },
    });

    if (!room) {
      return NextResponse.json(
        { error: `Room "${normalizedCode}" not found.` },
        { status: 404 }
      );
    }

    const message = await prisma.message.create({
      data: {
        roomId: room.id,
        senderName,
        senderRole,
        text: text || glosses.join(" "),
        glosses: JSON.stringify(glosses),
        unmatched: JSON.stringify(unmatched),
      },
    });

    return NextResponse.json(
      {
        message: {
          id: message.id,
          senderName: message.senderName,
          senderRole: message.senderRole,
          text: message.text,
          glosses,
          unmatched,
          createdAt: message.createdAt,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save message." },
      { status: 500 }
    );
  }
}
