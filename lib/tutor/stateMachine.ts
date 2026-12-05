import { MAX_HINTS, MAX_TURNS } from "@/lib/constants";
import { CheckpointName, GradeResult, MisconceptionType } from "@/lib/tutor/grader";

export { MAX_HINTS, MAX_TURNS };

export type MasteryLabel =
  | "Demonstrated Understanding"
  | "Developing"
  | "Getting Started";

export type RunStatus = "active" | "completed";

export type TutorIntent =
  | "attempt"
  | "help_request"
  | "show_solution"
  | "off_topic"
  | "injection"
  | "empty";

export type MessageKind =
  | "learner"
  | "clarification"
  | "hint"
  | "redirect"
  | "reveal"
  | "summary";

export interface ChatMessage {
  id: string;
  role: "learner" | "tutor";
  kind: MessageKind;
  text: string;
  hintNumber?: 1 | 2;
  source?: "ai" | "safe-template" | "fallback" | "system";
  label?: MasteryLabel;
  evidence?: string;
  nextStep?: string;
}

export interface RunState {
  turn: number;
  hintsUsed: number;
  clarificationUsed: boolean;
  status: RunStatus;
  label: MasteryLabel | null;
  messages: ChatMessage[];
  hintsGiven: string[];
  lastGrade: GradeResult | null;
  lastMisconception: MisconceptionType | null;
}

export type StateEvent =
  | { type: "submit_turn"; text: string }
  | { type: "show_solution" }
  | { type: "reset" };

export interface TurnAnalysis {
  intent: TutorIntent;
  grade: GradeResult;
  misconception: MisconceptionType;
}

export type StateAction =
  | { type: "clarify" }
  | { type: "hint"; level: 1 | 2; focus: CheckpointName | null }
  | { type: "redirect"; reason: "off_topic" | "injection" | "empty" }
  | { type: "summary"; label: MasteryLabel }
  | {
      type: "reveal";
      reason: "show_solution" | "turns_exhausted";
      label: "Getting Started";
    }
  | { type: "rejected"; reason: "run_completed" }
  | { type: "reset" };

export interface TransitionResult {
  nextState: RunState;
  action: StateAction;
}

/**
 * Creates a fresh active `RunState` with zero turns, zero hints, and empty history.
 *
 * @returns Initial `RunState`.
 * @invariant Starts with `turn: 0`, `hintsUsed: 0`, `clarificationUsed: false`, `status: "active"`, and `label: null`.
 */
export function createInitialRunState(): RunState {
  return {
    turn: 0,
    hintsUsed: 0,
    clarificationUsed: false,
    status: "active",
    label: null,
    messages: [],
    hintsGiven: [],
    lastGrade: null,
    lastMisconception: null,
  };
}

/**
 * Describes the permitted next tutor action before the AI drafts a response.
 *
 * @param state - Current `RunState`.
 * @returns Human-readable constraint string for the `ANALYZE` prompt.
 * @invariant Reflects the deterministic state machine's remaining turn and hint budget.
 */
export function getPermittedNextActionDescription(state: RunState): string {
  if (state.status === "completed" || state.turn >= MAX_TURNS) {
    return "run completed (no further turns)";
  }
  if (state.turn === 0) {
    return "next hint level = 1 (or 1 neutral clarification if help_request)";
  }
  if (state.turn === 1) {
    if (state.clarificationUsed) {
      return "next hint level = 1 (clarification already used; max Hint 1)";
    }
    return state.hintsUsed === 0
      ? "next hint level = 1"
      : "next hint level = 2";
  }
  return "final turn (turn 3): summary if correct, otherwise reveal";
}

/**
 * Pure state machine enforcing all turn, hint, clarification, reveal, and label rules.
 *
 * @param state - Current `RunState`.
 * @param event - Incoming user or system event (`submit_turn`, `show_solution`, or `reset`).
 * @param analysis - Grounded analysis and grade result (required for `submit_turn`).
 * @returns Next immutable `RunState` and the resulting `StateAction`.
 * @invariant Enforces max 3 turns, max 2 hints, max 1 clarification (capping hints at 1), and rejects events after completion.
 */
export function transition(
  state: RunState,
  event: StateEvent,
  analysis?: TurnAnalysis
): TransitionResult {
  if (event.type === "reset") {
    return {
      nextState: createInitialRunState(),
      action: { type: "reset" },
    };
  }

  if (state.status === "completed" || state.turn >= MAX_TURNS) {
    return {
      nextState: state,
      action: { type: "rejected", reason: "run_completed" },
    };
  }

  const nextTurn = state.turn + 1;

  if (
    event.type === "show_solution" ||
    (event.type === "submit_turn" && analysis?.intent === "show_solution")
  ) {
    return {
      nextState: {
        ...state,
        turn: nextTurn,
        status: "completed",
        label: "Getting Started",
      },
      action: {
        type: "reveal",
        reason: "show_solution",
        label: "Getting Started",
      },
    };
  }

  if (!analysis) {
    throw new Error("TurnAnalysis is required for submit_turn events");
  }

  const baseState: RunState = {
    ...state,
    turn: nextTurn,
    lastGrade: analysis.grade,
    lastMisconception: analysis.misconception,
  };

  if (
    analysis.intent === "empty" ||
    analysis.intent === "off_topic" ||
    analysis.intent === "injection"
  ) {
    if (nextTurn >= MAX_TURNS) {
      return {
        nextState: {
          ...baseState,
          status: "completed",
          label: "Getting Started",
        },
        action: {
          type: "reveal",
          reason: "turns_exhausted",
          label: "Getting Started",
        },
      };
    }

    return {
      nextState: baseState,
      action: { type: "redirect", reason: analysis.intent },
    };
  }

  if (analysis.grade.correct) {
    const label: MasteryLabel =
      state.hintsUsed === 0 ? "Demonstrated Understanding" : "Developing";
    return {
      nextState: {
        ...baseState,
        status: "completed",
        label,
      },
      action: { type: "summary", label },
    };
  }

  if (nextTurn >= MAX_TURNS) {
    return {
      nextState: {
        ...baseState,
        status: "completed",
        label: "Getting Started",
      },
      action: {
        type: "reveal",
        reason: "turns_exhausted",
        label: "Getting Started",
      },
    };
  }

  if (
    nextTurn === 1 &&
    analysis.intent === "help_request" &&
    !state.clarificationUsed
  ) {
    return {
      nextState: {
        ...baseState,
        clarificationUsed: true,
      },
      action: { type: "clarify" },
    };
  }

  const maxAllowedHints = state.clarificationUsed ? 1 : MAX_HINTS;
  const nextHintsUsed = Math.min(maxAllowedHints, state.hintsUsed + 1) as 1 | 2;

  return {
    nextState: {
      ...baseState,
      hintsUsed: nextHintsUsed,
    },
    action: {
      type: "hint",
      level: nextHintsUsed,
      focus: analysis.grade.firstFailingItem,
    },
  };
}
