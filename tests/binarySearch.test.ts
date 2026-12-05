import { describe, expect, it } from "vitest";
import { runBinarySearch } from "@/lib/engine/binarySearch";
import { DEFAULT_PROBLEM } from "@/lib/problem";

describe("runBinarySearch", () => {
  it("traces the default practice problem accurately", () => {
    const res = runBinarySearch(DEFAULT_PROBLEM.array, DEFAULT_PROBLEM.target);
    expect(res.foundIndex).toBe(5);
    expect(res.inspectedCount).toBe(3);
    expect(res.trace).toHaveLength(3);

    expect(res.trace[0]).toMatchObject({
      iteration: 1,
      low: 0,
      high: 8,
      mid: 4,
      value: 23,
      decision: "go_right",
    });
    expect(res.trace[1]).toMatchObject({
      iteration: 2,
      low: 5,
      high: 8,
      mid: 6,
      value: 38,
      decision: "go_left",
    });
    expect(res.trace[2]).toMatchObject({
      iteration: 3,
      low: 5,
      high: 5,
      mid: 5,
      value: 31,
      decision: "found",
    });
  });

  it("finds the first and last elements in a sorted array", () => {
    const arr = [2, 5, 9, 14, 18, 21, 27];
    const first = runBinarySearch(arr, 2);
    expect(first.foundIndex).toBe(0);
    expect(first.trace.at(-1)?.value).toBe(2);

    const last = runBinarySearch(arr, 27);
    expect(last.foundIndex).toBe(6);
    expect(last.trace.at(-1)?.value).toBe(27);
  });

  it("returns -1 when target is absent", () => {
    const res = runBinarySearch([1, 4, 7, 10, 13], 6);
    expect(res.foundIndex).toBe(-1);
    expect(res.inspectedCount).toBe(res.trace.length);
    expect(res.inspectedCount).toBeGreaterThan(0);
  });

  it("handles an empty array", () => {
    const res = runBinarySearch([], 9);
    expect(res.foundIndex).toBe(-1);
    expect(res.inspectedCount).toBe(0);
    expect(res.trace).toEqual([]);
  });

  it("handles a single-element array", () => {
    const found = runBinarySearch([8], 8);
    expect(found.foundIndex).toBe(0);
    expect(found.inspectedCount).toBe(1);

    const missing = runBinarySearch([8], 3);
    expect(missing.foundIndex).toBe(-1);
    expect(missing.inspectedCount).toBe(1);
  });
});
