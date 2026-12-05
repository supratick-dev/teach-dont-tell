/**
 * Centralised constants for Teach, Don't Tell.
 * Keeping limits, cookie names, labels, and model defaults in one place
 * prevents drift between the state machine, API routes, and UI.
 */

export const MAX_TURNS = 3;
export const MAX_HINTS = 2;
export const MAX_INPUT_CHARS = 2000;

export const SESSION_COOKIE_NAME = "tdt_session";
export const DEV_DEFAULT_SESSION_SECRET =
  "dev-insecure-session-secret-change-me";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24;

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_TIMEOUT_MS = 12_000;

export const MASTERY_LABELS = {
  DEMONSTRATED: "Demonstrated Understanding",
  DEVELOPING: "Developing",
  GETTING_STARTED: "Getting Started",
} as const;

export const OFFLINE_BANNER_TEXT =
  "Offline tutor mode: the AI is temporarily unavailable. Responses are rule-based.";
