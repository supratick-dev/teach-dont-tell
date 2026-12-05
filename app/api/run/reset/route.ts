import { NextResponse } from "next/server";
import { DEFAULT_PROBLEM } from "@/lib/problem";
import {
  COOKIE_NAME,
  getSessionCookieOptions,
  signRunState,
} from "@/lib/session";
import { createInitialRunState } from "@/lib/tutor/stateMachine";

export async function POST() {
  const freshState = createInitialRunState();
  const res = NextResponse.json({
    state: freshState,
    problem: DEFAULT_PROBLEM,
    fallbackMode: false,
  });
  res.cookies.set(
    COOKIE_NAME,
    signRunState(freshState),
    getSessionCookieOptions()
  );
  return res;
}
