import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getRun } from "@/app/api/run/route";
import { POST as postReset } from "@/app/api/run/reset/route";
import { POST as postSolution } from "@/app/api/run/solution/route";
import { POST as postTurn } from "@/app/api/run/turn/route";
import {
  COOKIE_NAME,
  getSessionSecret,
  signRunState,
  verifyRunState,
} from "@/lib/session";
import { createInitialRunState } from "@/lib/tutor/stateMachine";

describe("session signing", () => {
  const originalSecret = process.env.SESSION_SECRET;
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.SESSION_SECRET = originalSecret;
    vi.unstubAllEnvs();
  });

  it("rejects tampered or unsigned cookies by returning a fresh run", () => {
    const state = { ...createInitialRunState(), turn: 2, hintsUsed: 1 };
    const signed = signRunState(state);
    const tampered = signed.slice(0, -4) + "0000";

    expect(verifyRunState(tampered)).toEqual(createInitialRunState());
    expect(verifyRunState("unsigned.cookie")).toEqual(createInitialRunState());
    expect(verifyRunState(undefined)).toEqual(createInitialRunState());
  });

  it("fails closed in production when SESSION_SECRET is missing", () => {
    delete process.env.SESSION_SECRET;
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getSessionSecret()).toThrow(/SESSION_SECRET/);
  });
});

describe("API routes", () => {
  it("supports GET /api/run, POST /api/run/turn, POST /api/run/solution, POST /api/run/reset", async () => {
    // Ensure no real Gemini call happens in tests
    const origKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const getRes = await getRun(new NextRequest("http://localhost/api/run"));
      expect(getRes.status).toBe(200);
      const getJson = await getRes.json();
      expect(getJson.state.turn).toBe(0);
      const cookieHeader = getRes.cookies.get(COOKIE_NAME)?.value;
      expect(cookieHeader).toBeTruthy();

      const turnReq = new NextRequest("http://localhost/api/run/turn", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_NAME}=${cookieHeader}`,
        },
        body: JSON.stringify({ text: "" }),
      });
      const turnRes = await postTurn(turnReq);
      expect(turnRes.status).toBe(200);
      const turnJson = await turnRes.json();
      expect(turnJson.state.turn).toBe(1);
      expect(turnJson.state.messages.at(-1).kind).toBe("redirect");

      const updatedCookie = turnRes.cookies.get(COOKIE_NAME)?.value;
      const solReq = new NextRequest("http://localhost/api/run/solution", {
        method: "POST",
        headers: {
          cookie: `${COOKIE_NAME}=${updatedCookie}`,
        },
      });
      const solRes = await postSolution(solReq);
      expect(solRes.status).toBe(200);
      const solJson = await solRes.json();
      expect(solJson.state.status).toBe("completed");
      expect(solJson.state.label).toBe("Getting Started");

      // Further turn after completion is rejected with 409
      const completedCookie = solRes.cookies.get(COOKIE_NAME)?.value;
      const extraReq = new NextRequest("http://localhost/api/run/turn", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          cookie: `${COOKIE_NAME}=${completedCookie}`,
        },
        body: JSON.stringify({ text: "hello" }),
      });
      const extraRes = await postTurn(extraReq);
      expect(extraRes.status).toBe(409);

      const resetRes = await postReset();
      expect(resetRes.status).toBe(200);
      const resetJson = await resetRes.json();
      expect(resetJson.state).toEqual(createInitialRunState());
    } finally {
      if (origKey !== undefined) process.env.GEMINI_API_KEY = origKey;
    }
  });
});
