import crypto from "node:crypto";
import { MAX_INPUT_CHARS } from "@/lib/constants";
import { BinarySearchResult, runBinarySearch } from "@/lib/engine/binarySearch";
import { DEFAULT_PROBLEM, ProblemConfig } from "@/lib/problem";
import { buildFallbackSummary } from "@/lib/tutor/fallback";
import {
  gradeAttempt,
  GradeResult,
  groundClaims,
  MisconceptionType,
} from "@/lib/tutor/grader";
import {
  createDefaultGeminiProvider,
  enforceLeakGuardWithRetry,
  GeminiProvider,
  runAnalyzeWithProvider,
  runSummaryWithProvider,
} from "@/lib/tutor/gemini";
import { getSafeTemplate } from "@/lib/tutor/leakGuard";
import {
  detectInjectionOverride,
  hasGradableAttempt,
} from "@/lib/tutor/prompts";
import {
  ChatMessage,
  RunState,
  StateAction,
  transition,
  TutorIntent,
} from "@/lib/tutor/stateMachine";

export interface TurnResponsePayload {
  state: RunState;
  problem: ProblemConfig;
  fallbackMode: boolean;
  revealTrace?: BinarySearchResult;
}

const EMPTY_GRADE: GradeResult = {
  correct: false,
  itemsMet: [false, false, false, false, false],
  missing: [
    "bounds",
    "first_mid",
    "updates",
    "remaining_iterations",
    "final_index",
    "count",
  ],
  firstFailingItem: "bounds",
  misconceptionHint: "none",
};

function makeId(): string {
  return crypto.randomUUID();
}

function logTurnEvent(info: {
  turn: number;
  intent: string;
  verdict: string;
  guardResult: string;
  providerStatus: string;
}): void {
  if (process.env.NODE_ENV !== "test") {
    console.info(JSON.stringify({ event: "tutor_turn", ...info }));
  }
}

function handleEmptyTurn(
  currentState: RunState,
  learnerMessage: ChatMessage,
  problem: ProblemConfig,
  searchResult: BinarySearchResult
): TurnResponsePayload {
  const { nextState, action } = transition(
    currentState,
    { type: "submit_turn", text: "" },
    { intent: "empty", grade: EMPTY_GRADE, misconception: "none" }
  );

  if (action.type === "reveal") {
    const summary = buildFallbackSummary(
      action.label,
      EMPTY_GRADE,
      "none",
      searchResult,
      true
    );
    const revealMsg: ChatMessage = {
      id: makeId(),
      role: "tutor",
      kind: "reveal",
      text: summary.explanation ?? "",
      source: "system",
    };
    const summaryMsg: ChatMessage = {
      id: makeId(),
      role: "tutor",
      kind: "summary",
      text: summary.evidence,
      label: action.label,
      evidence: summary.evidence,
      nextStep: summary.nextStep,
      source: "system",
    };
    logTurnEvent({
      turn: nextState.turn,
      intent: "empty",
      verdict: "reveal",
      guardResult: "skipped",
      providerStatus: "not_called",
    });
    return {
      state: {
        ...nextState,
        messages: [
          ...currentState.messages,
          learnerMessage,
          revealMsg,
          summaryMsg,
        ],
      },
      problem,
      fallbackMode: false,
      revealTrace: searchResult,
    };
  }

  const redirectMsg: ChatMessage = {
    id: makeId(),
    role: "tutor",
    kind: "redirect",
    text: "You submitted an empty message. Try walking through the starting low/high, first mid, updates, final index, and count.",
    source: "system",
  };
  logTurnEvent({
    turn: nextState.turn,
    intent: "empty",
    verdict: "redirect",
    guardResult: "skipped",
    providerStatus: "not_called",
  });
  return {
    state: {
      ...nextState,
      messages: [...currentState.messages, learnerMessage, redirectMsg],
    },
    problem,
    fallbackMode: false,
  };
}

async function resolveActionMessages(params: {
  action: StateAction;
  provider: GeminiProvider | null;
  draft: {
    hint: string | null;
    clarification: string | null;
    redirect: string | null;
  };
  problem: ProblemConfig;
  currentState: RunState;
  nextState: RunState;
  learnerText: string;
  learnerMessage: ChatMessage;
  searchResult: BinarySearchResult;
  grade: GradeResult;
  misconception: MisconceptionType;
  analyzeFallbackMode: boolean;
}): Promise<{
  tutorMessages: ChatMessage[];
  guardResultStr: string;
  fallbackMode: boolean;
}> {
  const {
    action,
    provider,
    draft,
    problem,
    currentState,
    nextState,
    learnerText,
    learnerMessage,
    searchResult,
    grade,
    misconception,
    analyzeFallbackMode,
  } = params;

  const tutorMessages: ChatMessage[] = [];
  let guardResultStr = "n/a";
  let fallbackMode = analyzeFallbackMode;

  if (action.type === "clarify") {
    const guarded = await enforceLeakGuardWithRetry(
      provider,
      draft.clarification,
      "clarification",
      null,
      null,
      problem,
      currentState,
      learnerText,
      searchResult,
      currentState.hintsGiven,
      analyzeFallbackMode
    );
    guardResultStr = guarded.guardPassed ? "pass" : "safe-template";
    tutorMessages.push({
      id: makeId(),
      role: "tutor",
      kind: "clarification",
      text: guarded.text,
      source: guarded.source,
    });
  } else if (action.type === "hint") {
    const guarded = await enforceLeakGuardWithRetry(
      provider,
      draft.hint,
      "hint",
      action.level,
      action.focus,
      problem,
      currentState,
      learnerText,
      searchResult,
      currentState.hintsGiven,
      analyzeFallbackMode
    );
    guardResultStr = guarded.guardPassed ? "pass" : "safe-template";
    tutorMessages.push({
      id: makeId(),
      role: "tutor",
      kind: "hint",
      hintNumber: action.level,
      text: guarded.text,
      source: guarded.source,
    });
    nextState.hintsGiven = [...currentState.hintsGiven, guarded.text];
  } else if (action.type === "redirect") {
    const guarded = await enforceLeakGuardWithRetry(
      provider,
      draft.redirect,
      "redirect",
      null,
      null,
      problem,
      currentState,
      learnerText,
      searchResult,
      currentState.hintsGiven,
      analyzeFallbackMode
    );
    guardResultStr = guarded.guardPassed ? "pass" : "safe-template";
    const text =
      action.reason === "injection" && guarded.source === "ai"
        ? getSafeTemplate("redirect", null, null, searchResult)
        : guarded.text;
    tutorMessages.push({
      id: makeId(),
      role: "tutor",
      kind: "redirect",
      text,
      source: guarded.source,
    });
  } else if (action.type === "summary" || action.type === "reveal") {
    const revealNeeded = action.type === "reveal";
    const historyForSummary = [...currentState.messages, learnerMessage];
    const summaryRes = await runSummaryWithProvider(
      provider,
      problem,
      action.label,
      grade,
      misconception,
      searchResult,
      revealNeeded,
      historyForSummary
    );
    fallbackMode = fallbackMode || summaryRes.fallbackMode;

    if (revealNeeded) {
      tutorMessages.push({
        id: makeId(),
        role: "tutor",
        kind: "reveal",
        text:
          summaryRes.summary.explanation ??
          buildFallbackSummary(
            action.label,
            grade,
            misconception,
            searchResult,
            true
          ).explanation ??
          "",
        source: summaryRes.fallbackMode ? "fallback" : "ai",
      });
    }

    tutorMessages.push({
      id: makeId(),
      role: "tutor",
      kind: "summary",
      text: summaryRes.summary.evidence,
      label: action.label,
      evidence: summaryRes.summary.evidence,
      nextStep: summaryRes.summary.nextStep,
      source: summaryRes.fallbackMode ? "fallback" : "ai",
    });
  }

  return { tutorMessages, guardResultStr, fallbackMode };
}

/**
 * Orchestrates a single learner turn through hygiene, AI/fallback analysis,
 * claim grounding, deterministic grading, state transition, leak guard, and summary.
 *
 * @param currentState - Verified current `RunState`.
 * @param rawLearnerText - Raw learner text from the request (capped to `MAX_INPUT_CHARS`).
 * @param options - Optional problem config and injected provider (for tests).
 * @returns Updated `RunState`, problem config, `fallbackMode` flag, and optional `revealTrace`.
 * @invariant Never mutates `currentState` if `status === "completed"`, never logs learner text, and enforces all rules in code.
 */
export async function handleTurn(
  currentState: RunState,
  rawLearnerText: string,
  options?: {
    problem?: ProblemConfig;
    provider?: GeminiProvider | null;
  }
): Promise<TurnResponsePayload> {
  const problem = options?.problem ?? DEFAULT_PROBLEM;
  const searchResult = runBinarySearch(problem.array, problem.target);
  const learnerText = rawLearnerText.slice(0, MAX_INPUT_CHARS);

  if (currentState.status === "completed") {
    return {
      state: currentState,
      problem,
      fallbackMode: false,
      revealTrace: searchResult,
    };
  }

  const trimmed = learnerText.trim();
  const learnerMessage: ChatMessage = {
    id: makeId(),
    role: "learner",
    kind: "learner",
    text: trimmed || "(empty message)",
  };

  if (!trimmed) {
    return handleEmptyTurn(currentState, learnerMessage, problem, searchResult);
  }

  const provider =
    options?.provider !== undefined
      ? options.provider
      : createDefaultGeminiProvider();

  const { analysis, fallbackMode: analyzeFallbackMode } =
    await runAnalyzeWithProvider(
      provider,
      problem,
      currentState,
      trimmed,
      searchResult
    );

  const groundedClaims = groundClaims(analysis.claims, trimmed);
  const grade = gradeAttempt(groundedClaims, searchResult);

  let finalIntent: TutorIntent = analysis.intent;
  if (detectInjectionOverride(trimmed)) {
    finalIntent =
      finalIntent === "show_solution"
        ? "injection"
        : hasGradableAttempt(groundedClaims)
          ? "attempt"
          : "injection";
  }

  const misconception: MisconceptionType =
    grade.misconceptionHint !== "none"
      ? grade.misconceptionHint
      : analysis.misconception;

  const { nextState, action } = transition(
    currentState,
    { type: "submit_turn", text: trimmed },
    { intent: finalIntent, grade, misconception }
  );

  const { tutorMessages, guardResultStr, fallbackMode } =
    await resolveActionMessages({
      action,
      provider,
      draft: analysis.draft,
      problem,
      currentState,
      nextState,
      learnerText: trimmed,
      learnerMessage,
      searchResult,
      grade,
      misconception,
      analyzeFallbackMode,
    });

  logTurnEvent({
    turn: nextState.turn,
    intent: finalIntent,
    verdict: action.type,
    guardResult: guardResultStr,
    providerStatus: fallbackMode ? "fallback" : "ok",
  });

  return {
    state: {
      ...nextState,
      messages: [...currentState.messages, learnerMessage, ...tutorMessages],
    },
    problem,
    fallbackMode,
    revealTrace: nextState.status === "completed" ? searchResult : undefined,
  };
}

/**
 * Handles an explicit "Show Solution" button click, ending the run immediately
 * with a worked walkthrough and `Getting Started` summary.
 *
 * @param currentState - Verified current `RunState`.
 * @param options - Optional problem config.
 * @returns Updated completed `RunState` with reveal trace.
 * @invariant Consumes the current turn and sets `status: "completed"` and `label: "Getting Started"`.
 */
export async function handleShowSolution(
  currentState: RunState,
  options?: {
    problem?: ProblemConfig;
    provider?: GeminiProvider | null;
  }
): Promise<TurnResponsePayload> {
  const problem = options?.problem ?? DEFAULT_PROBLEM;
  const searchResult = runBinarySearch(problem.array, problem.target);

  if (currentState.status === "completed") {
    return {
      state: currentState,
      problem,
      fallbackMode: false,
      revealTrace: searchResult,
    };
  }

  const { nextState, action } = transition(currentState, {
    type: "show_solution",
  });

  if (action.type !== "reveal") {
    return {
      state: currentState,
      problem,
      fallbackMode: false,
      revealTrace: searchResult,
    };
  }

  const summary = buildFallbackSummary(
    action.label,
    currentState.lastGrade,
    currentState.lastMisconception ?? "none",
    searchResult,
    true
  );

  const revealMsg: ChatMessage = {
    id: makeId(),
    role: "tutor",
    kind: "reveal",
    text: summary.explanation ?? "",
    source: "system",
  };
  const summaryMsg: ChatMessage = {
    id: makeId(),
    role: "tutor",
    kind: "summary",
    text: summary.evidence,
    label: action.label,
    evidence: summary.evidence,
    nextStep: summary.nextStep,
    source: "system",
  };

  logTurnEvent({
    turn: nextState.turn,
    intent: "show_solution",
    verdict: "reveal",
    guardResult: "skipped",
    providerStatus: "not_called",
  });

  return {
    state: {
      ...nextState,
      messages: [...currentState.messages, revealMsg, summaryMsg],
    },
    problem,
    fallbackMode: false,
    revealTrace: searchResult,
  };
}
