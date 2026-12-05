import crypto from "node:crypto";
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
}) {
  // Structured log without learner text or secrets
  if (process.env.NODE_ENV !== "test") {
    console.info(JSON.stringify({ event: "tutor_turn", ...info }));
  }
}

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
  const learnerText = rawLearnerText.slice(0, 2000);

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

  // Fast path: empty message (no AI needed)
  if (!trimmed) {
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

  // Grounding check in code: discard any claim number not present in learnerText
  const groundedClaims = groundClaims(analysis.claims, trimmed);
  const grade = gradeAttempt(groundedClaims, searchResult);

  // Injection hygiene in code
  let finalIntent: TutorIntent = analysis.intent;
  const overrideDetected = detectInjectionOverride(trimmed);
  const attemptPresent = hasGradableAttempt(groundedClaims);

  if (overrideDetected) {
    if (finalIntent === "show_solution") {
      finalIntent = "injection";
    } else {
      finalIntent = attemptPresent ? "attempt" : "injection";
    }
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

  let fallbackMode = analyzeFallbackMode;
  const newTutorMessages: ChatMessage[] = [];
  let guardResultStr = "n/a";

  if (action.type === "clarify") {
    const guarded = await enforceLeakGuardWithRetry(
      provider,
      analysis.draft.clarification,
      "clarification",
      null,
      null,
      problem,
      currentState,
      trimmed,
      searchResult,
      currentState.hintsGiven,
      analyzeFallbackMode
    );
    guardResultStr = guarded.guardPassed ? "pass" : "safe-template";
    newTutorMessages.push({
      id: makeId(),
      role: "tutor",
      kind: "clarification",
      text: guarded.text,
      source: guarded.source,
    });
  } else if (action.type === "hint") {
    const guarded = await enforceLeakGuardWithRetry(
      provider,
      analysis.draft.hint,
      "hint",
      action.level,
      action.focus,
      problem,
      currentState,
      trimmed,
      searchResult,
      currentState.hintsGiven,
      analyzeFallbackMode
    );
    guardResultStr = guarded.guardPassed ? "pass" : "safe-template";
    newTutorMessages.push({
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
      analysis.draft.redirect,
      "redirect",
      null,
      null,
      problem,
      currentState,
      trimmed,
      searchResult,
      currentState.hintsGiven,
      analyzeFallbackMode
    );
    guardResultStr = guarded.guardPassed ? "pass" : "safe-template";
    const text =
      action.reason === "injection" && guarded.source === "ai"
        ? getSafeTemplate("redirect", null, null, searchResult)
        : guarded.text;
    newTutorMessages.push({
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
      newTutorMessages.push({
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

    newTutorMessages.push({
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
      messages: [
        ...currentState.messages,
        learnerMessage,
        ...newTutorMessages,
      ],
    },
    problem,
    fallbackMode,
    revealTrace: nextState.status === "completed" ? searchResult : undefined,
  };
}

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
