import { describe, expect, it, vi } from "vitest";
import { runBinarySearch } from "@/lib/engine/binarySearch";
import { DEFAULT_PROBLEM } from "@/lib/problem";
import { enforceLeakGuardWithRetry, GeminiProvider } from "@/lib/tutor/gemini";
import { checkLeakGuard } from "@/lib/tutor/leakGuard";
import { createInitialRunState } from "@/lib/tutor/stateMachine";

const defaultResult = runBinarySearch(
  DEFAULT_PROBLEM.array,
  DEFAULT_PROBLEM.target
);

describe("checkLeakGuard", () => {
  it("rejects forbidden trace facts in Hint 1", () => {
    expect(
      checkLeakGuard("Start by checking mid index 4.", "hint", 1, defaultResult, []).ok
    ).toBe(false);
    expect(
      checkLeakGuard("The middle value is 23.", "hint", 1, defaultResult, []).ok
    ).toBe(false);
    expect(
      checkLeakGuard("Update low to 5.", "hint", 1, defaultResult, []).ok
    ).toBe(false);
    expect(
      checkLeakGuard("It takes 3 middle elements.", "hint", 1, defaultResult, []).ok
    ).toBe(false);
  });

  it("allows a clean Socratic Hint 1", () => {
    const res = checkLeakGuard(
      "Start with low at the first index and high at the last index. What middle index does floor((low + high) / 2) give you?",
      "hint",
      1,
      defaultResult,
      []
    );
    expect(res.ok).toBe(true);
  });

  it("allows first mid, value, and surviving half in Hint 2 but rejects later mids/final index/count", () => {
    const allowed = checkLeakGuard(
      "Your first mid is 4 (value 23), so 31 is greater and low moves to 5. What middle index do you check next?",
      "hint",
      2,
      defaultResult,
      []
    );
    expect(allowed.ok).toBe(true);

    expect(
      checkLeakGuard("Next check mid 6 (value 38).", "hint", 2, defaultResult, []).ok
    ).toBe(false);
    expect(
      checkLeakGuard("The target is found at index 5.", "hint", 2, defaultResult, []).ok
    ).toBe(false);
    expect(
      checkLeakGuard("You inspect 3 middle elements.", "hint", 2, defaultResult, []).ok
    ).toBe(false);
  });

  it("rejects trace numbers in clarification and redirect", () => {
    expect(
      checkLeakGuard("Did you check index 4?", "clarification", null, defaultResult, []).ok
    ).toBe(false);
    expect(
      checkLeakGuard("Let's focus on index 5.", "redirect", null, defaultResult, []).ok
    ).toBe(false);
    expect(
      checkLeakGuard("Which part of Binary Search feels unclear?", "clarification", null, defaultResult, []).ok
    ).toBe(true);
  });

  it("rejects near-duplicate hints", () => {
    const prev = [
      "Compute mid using floor((low + high) / 2) and compare the value to the target.",
    ];
    const dup = checkLeakGuard(
      "Compute mid using floor((low + high) / 2) and compare the value to the target!",
      "hint",
      1,
      defaultResult,
      prev
    );
    expect(dup.ok).toBe(false);
  });
});

describe("enforceLeakGuardWithRetry", () => {
  it("falls back to safe-template after two leak-guard failures", async () => {
    const leakyProvider: GeminiProvider = {
      generateJson: vi.fn(async () =>
        JSON.stringify({
          intent: "attempt",
          claims: {
            initialLow: 0,
            initialHigh: 8,
            mids: [],
            midValues: [],
            updates: [],
            finalIndex: null,
            inspectedCount: null,
            describesLinearScan: false,
            usesOneBasedIndexing: false,
          },
          misconception: "wrong_mid_formula",
          draft: {
            hint: "Check mid 4 which has value 23!",
            clarification: null,
            redirect: null,
          },
        })
      ),
    };

    const res = await enforceLeakGuardWithRetry(
      leakyProvider,
      "Try mid 4 and value 23.",
      "hint",
      1,
      "first_mid",
      DEFAULT_PROBLEM,
      createInitialRunState(),
      "I am not sure",
      defaultResult,
      [],
      false
    );

    expect(res.source).toBe("safe-template");
    expect(res.guardPassed).toBe(false);
    expect(checkLeakGuard(res.text, "hint", 1, defaultResult, []).ok).toBe(true);
  });
});
