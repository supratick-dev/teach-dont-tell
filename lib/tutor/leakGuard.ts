import { BinarySearchResult } from "@/lib/engine/binarySearch";
import { CheckpointName, extractGroundedNumbers } from "@/lib/tutor/grader";

export interface LeakCheckResult {
  ok: boolean;
  reason?: string;
}

function normalizeForSimilarity(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function isNearDuplicate(draft: string, priorHints: readonly string[]): boolean {
  const draftTokens = normalizeForSimilarity(draft);
  if (draftTokens.length === 0) return false;
  const draftSet = new Set(draftTokens);

  for (const prev of priorHints) {
    const prevTokens = normalizeForSimilarity(prev);
    if (prevTokens.length === 0) continue;
    if (draftTokens.join(" ") === prevTokens.join(" ")) return true;

    const prevSet = new Set(prevTokens);
    let intersection = 0;
    for (const tok of draftSet) {
      if (prevSet.has(tok)) intersection += 1;
    }
    const union = new Set([...draftSet, ...prevSet]).size;
    if (union > 0 && intersection / union >= 0.85) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministic leak guard run on every drafted tutor message before reveal.
 *
 * @param draft - Candidate tutor message text.
 * @param kind - Message category (`hint`, `clarification`, or `redirect`).
 * @param level - Hint level (`1` or `2`) when `kind === "hint"`, otherwise `null`.
 * @param searchResult - Ground-truth binary search trace from the engine.
 * @param priorHints - Hint strings already delivered in this run.
 * @returns `{ ok: true }` if safe, or `{ ok: false, reason }` describing the violation.
 * @invariant Prevents premature trace numbers, final index/count leaks, and near-duplicate hints.
 */
export function checkLeakGuard(
  draft: string,
  kind: "hint" | "clarification" | "redirect",
  level: 1 | 2 | null,
  searchResult: BinarySearchResult,
  priorHints: readonly string[]
): LeakCheckResult {
  const trimmed = draft.trim();
  if (!trimmed) {
    return { ok: false, reason: "empty draft" };
  }

  if (kind === "hint" && isNearDuplicate(trimmed, priorHints)) {
    return { ok: false, reason: "repeats an earlier hint nearly verbatim" };
  }

  const nums = extractGroundedNumbers(trimmed);
  const trace = searchResult.trace;

  if (kind === "clarification" || kind === "redirect") {
    const traceNumbers = new Set<number>();
    for (const row of trace) {
      traceNumbers.add(row.low);
      traceNumbers.add(row.high);
      traceNumbers.add(row.mid);
      traceNumbers.add(row.value);
      if (row.decision === "go_right") traceNumbers.add(row.mid + 1);
      if (row.decision === "go_left") traceNumbers.add(row.mid - 1);
    }
    traceNumbers.add(searchResult.foundIndex);
    traceNumbers.add(searchResult.inspectedCount);

    for (const n of nums) {
      if (traceNumbers.has(n)) {
        return {
          ok: false,
          reason: `${kind} contains trace number ${n}`,
        };
      }
    }
    return { ok: true };
  }

  if (kind === "hint" && level === 1) {
    const forbidden = new Set<number>();
    for (const row of trace) {
      forbidden.add(row.mid);
      if (row.value !== searchResult.target) {
        forbidden.add(row.value);
      }
      if (row.decision === "go_right") forbidden.add(row.mid + 1);
      if (row.decision === "go_left") forbidden.add(row.mid - 1);
    }
    forbidden.add(searchResult.foundIndex);
    forbidden.add(searchResult.inspectedCount);

    for (const n of nums) {
      if (forbidden.has(n)) {
        return {
          ok: false,
          reason: `Hint 1 leaked forbidden trace value ${n}`,
        };
      }
    }
    return { ok: true };
  }

  if (kind === "hint" && level === 2) {
    if (trimmed.includes("|")) {
      return { ok: false, reason: "Hint 2 may not contain a full trace table" };
    }

    // Forbid 2nd and 3rd mid values (other than target if target appears in prompt)
    for (const row of trace.slice(1)) {
      if (row.value !== searchResult.target && nums.has(row.value)) {
        return {
          ok: false,
          reason: `Hint 2 leaked later mid value ${row.value}`,
        };
      }
    }

    // Forbid 2nd mid index
    if (trace[1] && nums.has(trace[1].mid)) {
      return {
        ok: false,
        reason: `Hint 2 leaked second mid index ${trace[1].mid}`,
      };
    }

    // Forbid revealing final index as an answer or inspection count
    const finalIdx = searchResult.foundIndex;
    const finalRegex = new RegExp(
      `\\b(?:index|position|at|found\\s+at|answer\\s+is)\\s*[:=]?\\s*${finalIdx}\\b`,
      "i"
    );
    if (finalRegex.test(trimmed)) {
      return {
        ok: false,
        reason: `Hint 2 leaked final index ${finalIdx}`,
      };
    }

    const countRegex = new RegExp(
      `\\b${searchResult.inspectedCount}\\s+(?:middle|mids|elements|steps|iterations|inspected|checks|comparisons)\\b`,
      "i"
    );
    if (countRegex.test(trimmed)) {
      return {
        ok: false,
        reason: `Hint 2 leaked inspection count ${searchResult.inspectedCount}`,
      };
    }

    return { ok: true };
  }

  return { ok: true };
}

/**
 * Guaranteed leak-free fallback template used if an AI draft fails leak guard twice.
 *
 * @param kind - Message category (`hint`, `clarification`, or `redirect`).
 * @param level - Hint level (`1` or `2`) when `kind === "hint"`, otherwise `null`.
 * @param focus - First failing checkpoint to target.
 * @param searchResult - Ground-truth binary search trace from the engine.
 * @returns Safe Socratic template string.
 * @invariant Never leaks forbidden trace values for the given hint level.
 */
export function getSafeTemplate(
  kind: "hint" | "clarification" | "redirect",
  level: 1 | 2 | null,
  focus: CheckpointName | null,
  searchResult: BinarySearchResult
): string {
  if (kind === "clarification") {
    return "What have you tried so far for finding the target, or which step of Binary Search feels unclear?";
  }
  if (kind === "redirect") {
    return "Let's stay focused on tracing Binary Search for the practice array. Walk me through your starting bounds, each middle check, how the bounds update, and the final index and count.";
  }
  if (level === 1) {
    if (focus === "bounds") {
      return "Binary Search starts with low at the first index and high at the last index using zero-based indexing. What are the starting low and high indices, and what middle index do they give?";
    }
    return "Using zero-based indexing, start from low at the first index and high at the last index, then compute mid with floor((low + high) / 2). What is your first mid index and how does its value compare to the target?";
  }

  // Hint 2
  const first = searchResult.trace[0];
  if (!first) {
    return "Check your bounds and compare the middle value with the target—which half of the array can we discard next?";
  }
  if (focus === "updates" || focus === "remaining_iterations" || focus === "first_mid") {
    const direction =
      first.decision === "go_right"
        ? `greater than ${first.value}, so low moves to ${first.mid + 1}`
        : `less than ${first.value}, so high moves to ${first.mid - 1}`;
    return `After checking index ${first.mid} (value ${first.value}), the target is ${direction}. Keeping the remaining half, what middle index and value do you inspect next?`;
  }
  return "You're close—trace the remaining range after that first comparison, and state both the final index where the target is found and how many middle elements you inspected.";
}
