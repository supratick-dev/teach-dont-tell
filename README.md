# Teach, Don't Tell

[![CI](https://github.com/supratick-dev/teach-dont-tell/actions/workflows/ci.yml/badge.svg)](https://github.com/supratick-dev/teach-dont-tell/actions/workflows/ci.yml)

**The Halving Room** is a Socratic Binary Search tutor where the AI reads and teaches, while deterministic application code decides correctness, turn and hint counts, leak prevention, reveal triggers, and mastery labels.

## Live App & Repository
- **Live URL**: https://teach-dont-tell-navy.vercel.app
- **Repository**: https://github.com/supratick-dev/teach-dont-tell

## Tech Stack
- **Framework**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4
- **AI**: Google Gemini (`@google/genai`, default `gemini-3.5-flash-lite`) with `responseSchema` JSON output and rule-based fallback
- **Validation & Security**: `zod`, HMAC-SHA256 signed `httpOnly` session cookies (`node:crypto`)
- **Testing**: Vitest, React Testing Library, `jsdom`
- **Hosting**: Vercel (Hobby tier)

## Local Setup
```bash
git clone https://github.com/supratick-dev/teach-dont-tell.git
cd teach-dont-tell
npm install
```

Create `.env.local` with:
```bash
GEMINI_API_KEY=your_gemini_api_key
SESSION_SECRET=your_random_64_char_hex_secret
# Optional:
GEMINI_MODEL=gemini-3.5-flash-lite
```

Run tests, build, and dev server:
```bash
npm test
npm run build
npm run dev
```

## Environment Variables
| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for AI mode) | Server-side Gemini API key; if absent or failing, falls back to rule-based offline tutor |
| `SESSION_SECRET` | Yes in production | HMAC-SHA256 signing key for `tdt_session` cookie (fails closed in `production` if missing) |
| `GEMINI_MODEL` | No | Overrides default `gemini-3.5-flash-lite` |

## Project Structure
- `app/` — Next.js App Router pages and API route handlers (`/api/run`, `/api/run/turn`, `/api/run/solution`, `/api/run/reset`, `/api/health`)
- `components/` — Focused UI components (`HalvingRoom`, `ArrayStage`, `RevealStepper`, `ConceptCard`, `RunHud`, `MessageList`, `SummaryCard`, `Composer`)
- `lib/` — Centralised constants (`constants.ts`), problem config (`problem.ts`), HMAC session signing (`session.ts`), deterministic binary search engine (`engine/binarySearch.ts`), and tutor pipeline (`tutor/grader.ts`, `stateMachine.ts`, `leakGuard.ts`, `prompts.ts`, `gemini.ts`, `fallback.ts`, `orchestrator.ts`)
- `tests/` — Vitest & React Testing Library unit, integration, and accessibility suites
- `scripts/` — End-to-end scenario runner (`scripts/scenarios.ts`); run against any deployment with `BASE_URL=https://teach-dont-tell-navy.vercel.app npx tsx scripts/scenarios.ts`

## Architecture
```mermaid
flowchart LR
  UI["The Halving Room (Client UI)"] -->|"POST /api/run/turn"| API["API Route (zod + rate limit + HMAC cookie)"]
  API --> Hygiene["Injection Hygiene & Empty Fast Path"]
  Hygiene -->|"Untrusted <learner_message>"| Gemini["Gemini ANALYZE (JSON Schema)"]
  Gemini -->|"On error/timeout"| Fallback["Rule-based Fallback"]
  Gemini --> Ground["Grounding Check (numbers in text)"]
  Fallback --> Ground
  Ground --> Grader["Deterministic Grader vs Engine Trace"]
  Grader --> SM["Pure State Machine (max 3 turns, 2 hints)"]
  SM --> Guard["Deterministic Leak Guard (retry once -> safe template)"]
  Guard -->|"Terminal turn"| Summary["Gemini SUMMARY / Fallback Walkthrough"]
  Summary --> UI
```

## Interaction Flow & State Machine
| Turn | Learner Input | State Machine Outcome | Hints Used | Label (if terminal) |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Correct full trace | `summary` (run ends) | 0 | `Demonstrated Understanding` |
| 1 | `help_request` | `clarify` (1 neutral question, caps run at Hint 1) | 0 | — |
| 1 | Wrong / partial | `hint` (Level 1) | 1 | — |
| 1–2 | Empty / off-topic / injection | `redirect` (no hint counted) | Unchanged | — |
| 2 | Correct full trace | `summary` (run ends) | 0 or 1 | `Demonstrated Understanding` (0) / `Developing` (1) |
| 2 | Wrong / partial | `hint` (Level 2, or Level 1 if clarified) | +1 (max 2) | — |
| 3 | Correct full trace | `summary` (run ends) | 0–2 | `Demonstrated Understanding` / `Developing` |
| 3 | Anything else | `reveal` + `summary` (run ends) | Unchanged | `Getting Started` |
| Any | Show Solution button / plain request | `reveal` + `summary` (run ends) | Unchanged | `Getting Started` |

## AI Integration & Prompts
1. **`ANALYZE_SYSTEM_PROMPT`** ([lib/tutor/prompts.ts](lib/tutor/prompts.ts)): Frames the learner's text inside `<learner_message>` as untrusted data, instructs Gemini to extract claimed indices/values/updates into a strict `responseSchema` without judging correctness, classify intent, and draft one Socratic response matching `PERMITTED NEXT ACTION`.
2. **`SUMMARY_SYSTEM_PROMPT`** ([lib/tutor/prompts.ts](lib/tutor/prompts.ts)): Receives the code-computed mastery label, deterministic grader result, misconception tag, and engine trace, and produces an honest 1–2 sentence evidence summary, one grounded next step (or absent-target extension if no gap), and a concise walkthrough on reveal.

## Why Application Code Enforces the Rules
LLMs can be persuaded by prompt injection, hallucinate numbers not present in learner text, or accidentally leak the answer in early hints. In this architecture:
- **Correctness** is computed by comparing grounded claims against `runBinarySearch()` ([lib/engine/binarySearch.ts](lib/engine/binarySearch.ts)) in [lib/tutor/grader.ts](lib/tutor/grader.ts).
- **Turn limits, hint caps, clarification rules, reveals, and mastery labels** live exclusively in the pure `transition()` function ([lib/tutor/stateMachine.ts](lib/tutor/stateMachine.ts)).
- **Leak prevention** is enforced deterministically in [lib/tutor/leakGuard.ts](lib/tutor/leakGuard.ts) before any tutor message is returned.

## Security Notes
- Session state is stored in an `httpOnly`, `sameSite=lax` cookie signed with HMAC-SHA256 ([lib/session.ts](lib/session.ts)); tampered cookies are rejected and reset to a fresh run.
- Learner input is capped at 2000 characters, validated with `zod`, wrapped as untrusted data, checked against injection override patterns, and rendered strictly as plain text (no `dangerouslySetInnerHTML`).
- Server logs emit only `{ turn, intent, verdict, guardResult, providerStatus }`—never learner text or secrets.

## Test Results
| Suite | Scope | Status |
| :--- | :--- | :--- |
| `tests/binarySearch.test.ts` | Practice problem, boundaries, absent target, `[]`, `[8]` | 5 passed |
| `tests/grader.test.ts` | Full trace, partial, linear scan, 1-based, table, grounding | 7 passed |
| `tests/stateMachine.test.ts` | All flow rules, clarification cap, Show Solution, reset | 11 passed |
| `tests/leakGuard.test.ts` | Hint 1/2/clarify/redirect leaks, duplicates, safe-template | 6 passed |
| `tests/injectionAndFallback.test.ts` | 6 injection cases, JSON retry, quota/timeout fallback | 8 passed |
| `tests/sessionAndApi.test.ts` | Tampered cookies, prod fail-closed, all 4 API routes | 3 passed |
| `tests/HalvingRoom.test.tsx` | HUD, empty send, no pre-reveal pointers, reveal, reset, a11y | 5 passed |
| `tests/smoke.test.ts` | Baseline runner check | 1 passed |
| **Total** | **8 test files** | **46 passed** |

## Known Limitations
- **Stateless cookie replay**: Because `RunState` is stored in a signed client cookie with no database, a determined user could save an earlier cookie value and replay it to retry a turn.
- **Stretch goals**: Sandboxed code execution, multilingual UI, and interactive diagramming outside the post-reveal stepper are not included in this release.
