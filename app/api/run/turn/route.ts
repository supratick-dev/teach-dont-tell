import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MAX_INPUT_CHARS } from "@/lib/constants";
import {
  COOKIE_NAME,
  getSessionCookieOptions,
  signRunState,
  verifyRunState,
} from "@/lib/session";
import { handleTurn } from "@/lib/tutor/orchestrator";

const TurnBodySchema = z.object({
  text: z.string(),
});

// Simple best-effort in-memory rate limit (per IP, 30 requests/minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(req: NextRequest): boolean {
  if (process.env.NODE_ENV === "test") return true;
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 30) {
    return false;
  }
  bucket.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  if (!checkRateLimit(req)) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = TurnBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Request body must include a string 'text' field" },
      { status: 400 }
    );
  }

  const state = verifyRunState(req.cookies.get(COOKIE_NAME)?.value);
  if (state.status === "completed") {
    return NextResponse.json(
      { error: "Run is already completed. Start a new run to continue.", state },
      { status: 409 }
    );
  }

  const cappedText = parsed.data.text.slice(0, MAX_INPUT_CHARS);
  const result = await handleTurn(state, cappedText);

  const res = NextResponse.json(result);
  res.cookies.set(
    COOKIE_NAME,
    signRunState(result.state),
    getSessionCookieOptions()
  );
  return res;
}
