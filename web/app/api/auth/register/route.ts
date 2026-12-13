import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, normalizeUsername } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = normalizeUsername(
      typeof body?.username === "string" ? body.username : ""
    );
    const password = typeof body?.password === "string" ? body.password : "";
    const role = body?.role === "deaf" ? "deaf" : body?.role === "hearing" ? "hearing" : null;
    const displayName =
      typeof body?.displayName === "string" && body.displayName.trim().length > 0
        ? body.displayName.trim().slice(0, 50)
        : username;

    if (username.length < 2 || username.length > 30) {
      return NextResponse.json(
        { error: "Username must be 2–30 characters (letters, numbers, . _ -)." },
        { status: 400 }
      );
    }

    if (password.length < 4 || password.length > 64) {
      return NextResponse.json(
        { error: "Password must be at least 4 characters." },
        { status: 400 }
      );
    }

    if (!role) {
      return NextResponse.json(
        { error: "Please choose Deaf / Signer or Hearing." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      return NextResponse.json(
        { error: `Username "@${username}" is already taken. Try logging in instead.` },
        { status: 409 }
      );
    }

    const user = await prisma.user.create({
      data: {
        username,
        displayName,
        passwordHash: hashPassword(password),
        role,
        lastSeenAt: new Date(),
      },
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          username: user.username,
          displayName: user.displayName,
          role: user.role,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Registration failed." },
      { status: 500 }
    );
  }
}
