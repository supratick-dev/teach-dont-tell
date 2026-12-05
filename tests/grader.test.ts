import { describe, expect, it } from "vitest";
import { runBinarySearch } from "@/lib/engine/binarySearch";
import { DEFAULT_PROBLEM } from "@/lib/problem";
import {
  ExtractedClaims,
  gradeAttempt,
  groundClaims,
} from "@/lib/tutor/grader";

const defaultResult = runBinarySearch(
  DEFAULT_PROBLEM.array,
  DEFAULT_PROBLEM.target
);

function makeClaims(overrides: Partial<ExtractedClaims> = {}): ExtractedClaims {
  return {
    initialLow: null,
    initialHigh: null,
    mids: [],
    midValues: [],
    updates: [],
    finalIndex: null,
    inspectedCount: null,
    describesLinearScan: false,
    usesOneBasedIndexing: false,
    ...overrides,
  };
}

describe("gradeAttempt", () => {
  it("passes the Concept Card reference solution", () => {
    const claims = makeClaims({
      initialLow: 0,
      initialHigh: 8,
      mids: [4, 6, 5],
      midValues: [23, 38, 31],
      updates: [
        { variable: "low", value: 5 },
        { variable: "high", value: 5 },
      ],
      finalIndex: 5,
      inspectedCount: 3,
    });

    const grade = gradeAttempt(claims, defaultResult);
    expect(grade.correct).toBe(true);
    expect(grade.itemsMet).toEqual([true, true, true, true, true]);
    expect(grade.missing).toEqual([]);
    expect(grade.firstFailingItem).toBeNull();
  });

  it("fails the partial sample missing updates and remaining iterations", () => {
    const claims = makeClaims({
      initialLow: 0,
      initialHigh: 8,
      mids: [4],
      midValues: [23],
      finalIndex: 5,
    });

    const grade = gradeAttempt(claims, defaultResult);
    expect(grade.correct).toBe(false);
    expect(grade.missing).toContain("updates");
    expect(grade.missing).toContain("remaining_iterations");
    expect(grade.firstFailingItem).toBe("updates");
  });

  it("flags linear scan misconception", () => {
    const claims = makeClaims({
      initialLow: 0,
      initialHigh: 8,
      mids: [4, 6, 5],
      midValues: [23, 38, 31],
      updates: [
        { variable: "low", value: 5 },
        { variable: "high", value: 5 },
      ],
      finalIndex: 5,
      inspectedCount: 3,
      describesLinearScan: true,
    });

    const grade = gradeAttempt(claims, defaultResult);
    expect(grade.correct).toBe(false);
    expect(grade.misconceptionHint).toBe("linear_scan");
  });

  it("flags 1-based indexing", () => {
    const claims = makeClaims({
      initialLow: 1,
      initialHigh: 9,
      mids: [5, 7, 6],
      midValues: [23, 38, 31],
      finalIndex: 6,
      inspectedCount: 3,
      usesOneBasedIndexing: true,
    });

    const grade = gradeAttempt(claims, defaultResult);
    expect(grade.correct).toBe(false);
    expect(grade.misconceptionHint).toBe("one_based_indexing");
  });

  it("flips verdict when a single number is wrong", () => {
    const claims = makeClaims({
      initialLow: 0,
      initialHigh: 8,
      mids: [4, 6, 5],
      midValues: [23, 38, 31],
      updates: [
        { variable: "low", value: 5 },
        { variable: "high", value: 5 },
      ],
      finalIndex: 5,
      inspectedCount: 4,
    });

    const grade = gradeAttempt(claims, defaultResult);
    expect(grade.correct).toBe(false);
    expect(grade.missing).toEqual(["count"]);
    expect(grade.misconceptionHint).toBe("wrong_count");
  });

  it("accepts table-style answers when all values are grounded", () => {
    const tableText = [
      "| Iter | Low | High | Mid | Val | Update |",
      "| 1 | 0 | 8 | 4 | 23 | low = 5 |",
      "| 2 | 5 | 8 | 6 | 38 | high = 5 |",
      "| 3 | 5 | 5 | 5 | 31 | found |",
      "Final index: 5, middle elements inspected: 3",
    ].join("\n");

    const grounded = groundClaims(
      makeClaims({
        initialLow: 0,
        initialHigh: 8,
        mids: [4, 6, 5],
        midValues: [23, 38, 31],
        updates: [
          { variable: "low", value: 5 },
          { variable: "high", value: 5 },
        ],
        finalIndex: 5,
        inspectedCount: 3,
      }),
      tableText
    );

    const grade = gradeAttempt(grounded, defaultResult);
    expect(grade.correct).toBe(true);
  });
});

describe("groundClaims", () => {
  it("discards fabricated numbers not present in learner text", () => {
    const learnerText = "I start at index zero and eight, first mid is four with value 23.";
    const fabricated = makeClaims({
      initialLow: 0,
      initialHigh: 8,
      mids: [4, 6, 5],
      midValues: [23, 38, 31],
      updates: [
        { variable: "low", value: 5 },
        { variable: "high", value: 5 },
      ],
      finalIndex: 5,
      inspectedCount: 3,
    });

    const grounded = groundClaims(fabricated, learnerText);
    expect(grounded.initialLow).toBe(0);
    expect(grounded.initialHigh).toBe(8);
    expect(grounded.mids).toEqual([4]);
    expect(grounded.midValues).toEqual([23]);
    expect(grounded.updates).toEqual([]);
    expect(grounded.finalIndex).toBeNull();
    expect(grounded.inspectedCount).toBeNull();
  });
});
