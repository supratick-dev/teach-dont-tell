export type SearchDecision = "found" | "go_right" | "go_left";

export interface TraceRow {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  value: number;
  decision: SearchDecision;
  /** Human-readable boundary update applied after this comparison. */
  updateLabel: string;
}

export interface BinarySearchResult {
  array: number[];
  target: number;
  trace: TraceRow[];
  foundIndex: number;
  inspectedCount: number;
}

/**
 * Runs iterative zero-based binary search on an ascending array and returns
 * the full step-by-step trace, found index (-1 if absent), and inspected count.
 *
 * @param array - Sorted ascending array of distinct integers.
 * @param target - Target value to locate.
 * @returns Full trace, zero-based found index (-1 if absent), and inspected middle count.
 * @invariant Never mutates the input array; `inspectedCount` always equals `trace.length`.
 */
export function runBinarySearch(
  array: readonly number[],
  target: number
): BinarySearchResult {
  const trace: TraceRow[] = [];
  let low = 0;
  let high = array.length - 1;
  let iteration = 0;

  while (low <= high) {
    iteration += 1;
    const mid = Math.floor((low + high) / 2);
    const value = array[mid];

    if (value === target) {
      trace.push({
        iteration,
        low,
        high,
        mid,
        value,
        decision: "found",
        updateLabel: `Found ${target} at index ${mid}`,
      });
      return {
        array: [...array],
        target,
        trace,
        foundIndex: mid,
        inspectedCount: trace.length,
      };
    }

    if (value < target) {
      const nextLow = mid + 1;
      trace.push({
        iteration,
        low,
        high,
        mid,
        value,
        decision: "go_right",
        updateLabel: `${value} < ${target}, so low = ${nextLow}`,
      });
      low = nextLow;
    } else {
      const nextHigh = mid - 1;
      trace.push({
        iteration,
        low,
        high,
        mid,
        value,
        decision: "go_left",
        updateLabel: `${value} > ${target}, so high = ${nextHigh}`,
      });
      high = nextHigh;
    }
  }

  return {
    array: [...array],
    target,
    trace,
    foundIndex: -1,
    inspectedCount: trace.length,
  };
}
