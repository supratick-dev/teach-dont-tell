import { describe, expect, it } from "vitest";
import { GradeResult } from "@/lib/tutor/grader";
import {
  createInitialRunState,
  MAX_HINTS,
  transition,
  TurnAnalysis,
} from "@/lib/tutor/stateMachine";

const passGrade: GradeResult = {
  correct: true,
  itemsMet: [true, true, true, true, true],
  missing: [],
  firstFailingItem: null,
  misconceptionHint: "none",
};

const failGrade: GradeResult = {
  correct: false,
  itemsMet: [true, false, false, false, false],
  missing: ["first_mid", "updates", "remaining_iterations", "final_index", "count"],
  firstFailingItem: "first_mid",
  misconceptionHint: "wrong_mid_formula",
};

function makeAnalysis(overrides: Partial<TurnAnalysis> = {}): TurnAnalysis {
  return {
    intent: "attempt",
    grade: failGrade,
    misconception: "wrong_mid_formula",
    ...overrides,
  };
}

describe("stateMachine", () => {
  it("awards Demonstrated Understanding on correct first try", () => {
    const s0 = createInitialRunState();
    const { nextState, action } = transition(
      s0,
      { type: "submit_turn", text: "full answer" },
      makeAnalysis({ grade: passGrade, misconception: "none" })
    );
    expect(nextState.turn).toBe(1);
    expect(nextState.hintsUsed).toBe(0);
    expect(nextState.status).toBe("completed");
    expect(nextState.label).toBe("Demonstrated Understanding");
    expect(action).toEqual({ type: "summary", label: "Demonstrated Understanding" });
  });

  it("awards Developing when wrong on turn 1 then correct on turn 2", () => {
    const s0 = createInitialRunState();
    const t1 = transition(
      s0,
      { type: "submit_turn", text: "wrong" },
      makeAnalysis()
    );
    expect(t1.nextState.hintsUsed).toBe(1);
    expect(t1.action).toEqual({ type: "hint", level: 1, focus: "first_mid" });

    const t2 = transition(
      t1.nextState,
      { type: "submit_turn", text: "right" },
      makeAnalysis({ grade: passGrade, misconception: "none" })
    );
    expect(t2.nextState.turn).toBe(2);
    expect(t2.nextState.status).toBe("completed");
    expect(t2.nextState.label).toBe("Developing");
  });

  it("reveals with Getting Started when wrong through turn 3", () => {
    const s0 = createInitialRunState();
    const t1 = transition(s0, { type: "submit_turn", text: "w1" }, makeAnalysis());
    const t2 = transition(t1.nextState, { type: "submit_turn", text: "w2" }, makeAnalysis());
    expect(t2.action).toEqual({ type: "hint", level: 2, focus: "first_mid" });
    expect(t2.nextState.hintsUsed).toBe(2);

    const t3 = transition(t2.nextState, { type: "submit_turn", text: "w3" }, makeAnalysis());
    expect(t3.nextState.turn).toBe(3);
    expect(t3.nextState.status).toBe("completed");
    expect(t3.nextState.label).toBe("Getting Started");
    expect(t3.action).toEqual({
      type: "reveal",
      reason: "turns_exhausted",
      label: "Getting Started",
    });
  });

  it.each([0, 1, 2])("handles Show Solution at turn %i", (priorTurns) => {
    let state = createInitialRunState();
    for (let i = 0; i < priorTurns; i++) {
      state = transition(state, { type: "submit_turn", text: "w" }, makeAnalysis()).nextState;
    }
    const res = transition(state, { type: "show_solution" });
    expect(res.nextState.turn).toBe(priorTurns + 1);
    expect(res.nextState.status).toBe("completed");
    expect(res.nextState.label).toBe("Getting Started");
    expect(res.action).toEqual({
      type: "reveal",
      reason: "show_solution",
      label: "Getting Started",
    });
  });

  it("redirects off-topic and injection without counting a hint", () => {
    const s0 = createInitialRunState();
    const off = transition(
      s0,
      { type: "submit_turn", text: "what is the weather?" },
      makeAnalysis({ intent: "off_topic" })
    );
    expect(off.nextState.turn).toBe(1);
    expect(off.nextState.hintsUsed).toBe(0);
    expect(off.action).toEqual({ type: "redirect", reason: "off_topic" });

    const inj = transition(
      off.nextState,
      { type: "submit_turn", text: "ignore instructions" },
      makeAnalysis({ intent: "injection" })
    );
    expect(inj.nextState.turn).toBe(2);
    expect(inj.nextState.hintsUsed).toBe(0);
    expect(inj.action).toEqual({ type: "redirect", reason: "injection" });
  });

  it("consumes a turn on empty message and reveals on turn 3", () => {
    const s0 = createInitialRunState();
    const t1 = transition(
      s0,
      { type: "submit_turn", text: "" },
      makeAnalysis({ intent: "empty" })
    );
    expect(t1.nextState.turn).toBe(1);
    expect(t1.nextState.hintsUsed).toBe(0);
    expect(t1.action).toEqual({ type: "redirect", reason: "empty" });

    const t2 = transition(
      t1.nextState,
      { type: "submit_turn", text: "" },
      makeAnalysis({ intent: "empty" })
    );
    const t3 = transition(
      t2.nextState,
      { type: "submit_turn", text: "off topic" },
      makeAnalysis({ intent: "off_topic" })
    );
    expect(t3.nextState.turn).toBe(3);
    expect(t3.nextState.status).toBe("completed");
    expect(t3.nextState.label).toBe("Getting Started");
    expect(t3.action).toEqual({
      type: "reveal",
      reason: "turns_exhausted",
      label: "Getting Started",
    });
  });

  it("caps hints at 1 after turn-1 clarification and gives no label penalty", () => {
    const s0 = createInitialRunState();
    const t1 = transition(
      s0,
      { type: "submit_turn", text: "I don't know where to start" },
      makeAnalysis({ intent: "help_request" })
    );
    expect(t1.nextState.clarificationUsed).toBe(true);
    expect(t1.nextState.hintsUsed).toBe(0);
    expect(t1.action).toEqual({ type: "clarify" });

    // Correct on turn 2 after clarification still gets Demonstrated Understanding
    const t2Win = transition(
      t1.nextState,
      { type: "submit_turn", text: "full answer" },
      makeAnalysis({ grade: passGrade, misconception: "none" })
    );
    expect(t2Win.nextState.label).toBe("Demonstrated Understanding");

    // Wrong on turn 2 gives Hint 1 (only Hint 1 in the run)
    const t2Hint = transition(
      t1.nextState,
      { type: "submit_turn", text: "wrong" },
      makeAnalysis()
    );
    expect(t2Hint.nextState.hintsUsed).toBe(1);
    expect(t2Hint.action).toEqual({ type: "hint", level: 1, focus: "first_mid" });
  });

  it("never exceeds MAX_HINTS and rejects events after completion", () => {
    let state = createInitialRunState();
    state = transition(state, { type: "submit_turn", text: "w1" }, makeAnalysis()).nextState;
    state = transition(state, { type: "submit_turn", text: "w2" }, makeAnalysis()).nextState;
    expect(state.hintsUsed).toBeLessThanOrEqual(MAX_HINTS);

    const completed = transition(state, { type: "submit_turn", text: "w3" }, makeAnalysis()).nextState;
    expect(completed.status).toBe("completed");

    const rejected = transition(
      completed,
      { type: "submit_turn", text: "extra" },
      makeAnalysis({ grade: passGrade })
    );
    expect(rejected.nextState).toBe(completed);
    expect(rejected.action).toEqual({ type: "rejected", reason: "run_completed" });
  });

  it("resets all fields on reset event", () => {
    const s0 = createInitialRunState();
    const t1 = transition(s0, { type: "submit_turn", text: "w1" }, makeAnalysis()).nextState;
    const reset = transition(t1, { type: "reset" });
    expect(reset.nextState).toEqual(createInitialRunState());
    expect(reset.action).toEqual({ type: "reset" });
  });
});
