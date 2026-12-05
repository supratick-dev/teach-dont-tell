import crypto from "node:crypto";
import { z } from "zod";
import {
  DEV_DEFAULT_SESSION_SECRET,
  MAX_HINTS,
  MAX_TURNS,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/constants";
import { createInitialRunState, RunState } from "@/lib/tutor/stateMachine";

export const COOKIE_NAME = SESSION_COOKIE_NAME;
const DEV_DEFAULT_SECRET = DEV_DEFAULT_SESSION_SECRET;

const ChatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["learner", "tutor"]),
  kind: z.enum([
    "learner",
    "clarification",
    "hint",
    "redirect",
    "reveal",
    "summary",
  ]),
  text: z.string(),
  hintNumber: z.union([z.literal(1), z.literal(2)]).optional(),
  source: z.enum(["ai", "safe-template", "fallback", "system"]).optional(),
  label: z
    .enum([
      "Demonstrated Understanding",
      "Developing",
      "Getting Started",
    ])
    .optional(),
  evidence: z.string().optional(),
  nextStep: z.string().optional(),
});

const GradeResultSchema = z.object({
  correct: z.boolean(),
  itemsMet: z.tuple([
    z.boolean(),
    z.boolean(),
    z.boolean(),
    z.boolean(),
    z.boolean(),
  ]),
  missing: z.array(
    z.enum([
      "bounds",
      "first_mid",
      "updates",
      "remaining_iterations",
      "final_index",
      "count",
    ])
  ),
  firstFailingItem: z
    .enum([
      "bounds",
      "first_mid",
      "updates",
      "remaining_iterations",
      "final_index",
      "count",
    ])
    .nullable(),
  misconceptionHint: z.enum([
    "linear_scan",
    "wrong_mid_formula",
    "one_based_indexing",
    "wrong_half_or_update",
    "missing_updates",
    "missing_iterations",
    "wrong_count",
    "wrong_final_index",
    "none",
    "other",
  ]),
});

const RunStateSchema = z.object({
  turn: z.number().int().min(0).max(MAX_TURNS),
  hintsUsed: z.number().int().min(0).max(MAX_HINTS),
  clarificationUsed: z.boolean(),
  status: z.enum(["active", "completed"]),
  label: z
    .enum([
      "Demonstrated Understanding",
      "Developing",
      "Getting Started",
    ])
    .nullable(),
  messages: z.array(ChatMessageSchema),
  hintsGiven: z.array(z.string()),
  lastGrade: GradeResultSchema.nullable(),
  lastMisconception: z
    .enum([
      "linear_scan",
      "wrong_mid_formula",
      "one_based_indexing",
      "wrong_half_or_update",
      "missing_updates",
      "missing_iterations",
      "wrong_count",
      "wrong_final_index",
      "none",
      "other",
    ])
    .nullable(),
});

/**
 * Returns the HMAC signing secret for session cookies.
 *
 * @returns Secret string from `SESSION_SECRET` or the dev fallback outside production.
 * @invariant Fails closed in production if `SESSION_SECRET` is missing or blank.
 */
export function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) {
    return envSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable is required in production");
  }
  return DEV_DEFAULT_SECRET;
}

function hmacSign(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

/**
 * Serializes and signs a `RunState` into a `base64url.hmacHex` cookie string.
 *
 * @param state - Current run state to persist.
 * @returns Signed cookie value.
 * @invariant Every returned cookie carries an HMAC-SHA256 signature over the exact payload.
 */
export function signRunState(state: RunState): string {
  const secret = getSessionSecret();
  const payload = Buffer.from(JSON.stringify(state), "utf8").toString("base64url");
  const sig = hmacSign(payload, secret);
  return `${payload}.${sig}`;
}

/**
 * Verifies a signed session cookie and returns the decoded `RunState`.
 *
 * @param cookieValue - Raw `tdt_session` cookie value.
 * @returns Verified `RunState`, or a fresh initial state if missing, tampered, or invalid.
 * @invariant Uses constant-time signature comparison and Zod schema validation; tampered cookies never restore state.
 */
export function verifyRunState(cookieValue: string | undefined): RunState {
  if (!cookieValue) {
    return createInitialRunState();
  }
  const secret = getSessionSecret();
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) {
    return createInitialRunState();
  }
  const payload = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  const expectedSig = hmacSign(payload, secret);

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return createInitialRunState();
  }

  try {
    const raw = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const parsed = RunStateSchema.safeParse(raw);
    if (!parsed.success) {
      return createInitialRunState();
    }
    return parsed.data;
  } catch {
    return createInitialRunState();
  }
}

/**
 * Returns standard security options for the session cookie.
 *
 * @returns Next.js cookie attribute object.
 * @invariant Always sets `httpOnly: true` and `sameSite: "lax"`.
 */
export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
