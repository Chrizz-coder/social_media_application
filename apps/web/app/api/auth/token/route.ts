import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { auth } from "@/auth";

const TOKEN_TTL_SECONDS = 60 * 60; // 1 hour

export async function GET() {
  const session = await auth();
  const userId = (session?.user as { _id?: string } | undefined)?._id;

  if (!userId) {
    return NextResponse.json(
      { error: "Not authenticated" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "API token signing is unavailable" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const email = session?.user?.email ?? undefined;
  const token = jwt.sign(
    { userId, ...(email && { email }) },
    secret,
    { expiresIn: TOKEN_TTL_SECONDS }
  );

  return NextResponse.json(
    {
      token,
      expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
