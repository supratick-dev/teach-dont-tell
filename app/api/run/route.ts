import { NextRequest, NextResponse } from "next/server";
import { runBinarySearch } from "@/lib/engine/binarySearch";
import { CONCEPT_CARD, DEFAULT_PROBLEM } from "@/lib/problem";
import {
  COOKIE_NAME,
  getSessionCookieOptions,
  signRunState,
  verifyRunState,
} from "@/lib/session";

export async function GET(req: NextRequest) {
  const cookieVal = req.cookies.get(COOKIE_NAME)?.value;
  const state = verifyRunState(cookieVal);
  const revealTrace =
    state.status === "completed"
      ? runBinarySearch(DEFAULT_PROBLEM.array, DEFAULT_PROBLEM.target)
      : undefined;

  const res = NextResponse.json({
    state,
    problem: DEFAULT_PROBLEM,
    conceptCard: CONCEPT_CARD,
    fallbackMode: false,
    revealTrace,
  });

  if (!cookieVal) {
    res.cookies.set(COOKIE_NAME, signRunState(state), getSessionCookieOptions());
  }
  return res;
}
