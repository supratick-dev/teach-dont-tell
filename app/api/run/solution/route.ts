import { NextRequest, NextResponse } from "next/server";
import {
  COOKIE_NAME,
  getSessionCookieOptions,
  signRunState,
  verifyRunState,
} from "@/lib/session";
import { handleShowSolution } from "@/lib/tutor/orchestrator";

export async function POST(req: NextRequest) {
  const state = verifyRunState(req.cookies.get(COOKIE_NAME)?.value);
  if (state.status === "completed") {
    return NextResponse.json(
      { error: "Run is already completed.", state },
      { status: 409 }
    );
  }

  const result = await handleShowSolution(state);
  const res = NextResponse.json(result);
  res.cookies.set(
    COOKIE_NAME,
    signRunState(result.state),
    getSessionCookieOptions()
  );
  return res;
}
