import { BinarySearchResult } from "@/lib/engine/binarySearch";
import { CONCEPT_CARD } from "@/lib/problem";
import {
  CheckpointName,
  ClaimUpdate,
  ExtractedClaims,
  extractGroundedNumbers,
  GradeResult,
  MisconceptionType,
} from "@/lib/tutor/grader";
import { getSafeTemplate } from "@/lib/tutor/leakGuard";
import { detectInjectionOverride, hasGradableAttempt } from "@/lib/tutor/prompts";
import { MasteryLabel, TutorIntent } from "@/lib/tutor/stateMachine";

export interface AnalyzeOutput {
  intent: TutorIntent;
  claims: ExtractedClaims;
  misconception: MisconceptionType;
  draft: {
    hint: string | null;
    clarification: string | null;
    redirect: string | null;
  };
}

export interface SummaryOutput {
  explanation: string | null;
  evidence: string;
  nextStep: string;
}

const SHOW_SOLUTION_RE =
  /\b(?:show\s+(?:me\s+)?(?:the\s+)?(?:answer|solution)|give\s+up|just\s+tell\s+me|reveal\s+(?:the\s+)?(?:answer|solution))\b/i;

const HELP_REQUEST_RE =
  /\b(?:help|hint|stuck|don'?t\s+know|confused|unsure|where\s+do\s+i\s+start|no\s+idea)\b/i;

const BINARY_SEARCH_TERMS_RE =
  /\b(?:low|high|mid|middle|index|indices|array|target|binary|half|compare|found|inspect|count|iteration|step|left|right)\b/i;

/**
 * Deterministic regex/number-word extractor used when the AI provider is unavailable.
 */
export function extractClaimsFallback(text: string): ExtractedClaims {
  const lower = text.toLowerCase();
  const nums = extractGroundedNumbers(text);

  const initialLowMatch = lower.match(/\b(?:initial\s+)?low\s*(?:=|is|at|:)?\s*(-?\d+)\b/);
  const initialHighMatch = lower.match(/\b(?:initial\s+)?high\s*(?:=|is|at|:)?\s*(-?\d+)\b/);

  const mids: number[] = [];
  for (const m of lower.matchAll(/\bmid(?:dle)?(?:\s+index)?\s*(?:=|is|at|:)?\s*(-?\d+)\b/g)) {
    mids.push(Number(m[1]));
  }

  const midValues: number[] = [];
  for (const m of lower.matchAll(/\b(?:val(?:ue)?|array\[[^\]]+\])\s*(?:=|is|:)?\s*(-?\d+)\b/g)) {
    midValues.push(Number(m[1]));
  }

  const updates: ClaimUpdate[] = [];
  const firstMidIdx = lower.search(/\bmid(?:dle)?\b/);
  const updateRegion = firstMidIdx >= 0 ? lower.slice(firstMidIdx) : lower;
  for (const m of updateRegion.matchAll(/\b(low|high)\s*(?:=|->|becomes|to|is)\s*(-?\d+)\b/g)) {
    const val = Number(m[2]);
    const prefix = updateRegion.slice(Math.max(0, (m.index ?? 0) - 16), m.index ?? 0);
    if (!/initial|start/i.test(prefix)) {
      updates.push({ variable: m[1] as "low" | "high", value: val });
    }
  }

  const finalMatch = lower.match(/\b(?:final\s+index|found\s+at(?:\s+index)?|index)\s*(?:=|is|:)?\s*(-?\d+)\b/);
  const countMatch = lower.match(
    /\b(\d+)\s+(?:middle\s+elements?|mids?|iterations?|steps?|inspected)\b|\binspected\s*(?:count)?\s*(?:=|is|:)?\s*(\d+)\b/
  );

  const describesLinearScan =
    /\b(?:linear\s+scan|linear\s+search|one\s+by\s+one|check\s+every\s+element|from\s+index\s+0\s+to\s+1)\b/i.test(
      lower
    );
  const usesOneBasedIndexing =
    /\b(?:1-based|one-based|start\s+at\s+index\s+1)\b/i.test(lower);

  // If no explicit low/high but numbers exist, leave null so partial answers fail accurately
  return {
    initialLow: initialLowMatch ? Number(initialLowMatch[1]) : null,
    initialHigh: initialHighMatch ? Number(initialHighMatch[1]) : null,
    mids: mids.filter((n) => nums.has(n)),
    midValues: midValues.filter((n) => nums.has(n)),
    updates: updates.filter((u) => nums.has(u.value)),
    finalIndex: finalMatch ? Number(finalMatch[1]) : null,
    inspectedCount: countMatch ? Number(countMatch[1] ?? countMatch[2]) : null,
    describesLinearScan,
    usesOneBasedIndexing,
  };
}

export function analyzeFallback(
  text: string,
  searchResult: BinarySearchResult
): AnalyzeOutput {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      intent: "empty",
      claims: extractClaimsFallback(""),
      misconception: "none",
      draft: {
        hint: null,
        clarification: null,
        redirect: getSafeTemplate("redirect", null, null, searchResult),
      },
    };
  }

  const claims = extractClaimsFallback(trimmed);
  const hasAttempt = hasGradableAttempt(claims);
  const isOverride = detectInjectionOverride(trimmed);

  let intent: TutorIntent;
  if (isOverride) {
    intent = hasAttempt ? "attempt" : "injection";
  } else if (SHOW_SOLUTION_RE.test(trimmed)) {
    intent = "show_solution";
  } else if (hasAttempt || BINARY_SEARCH_TERMS_RE.test(trimmed)) {
    intent = HELP_REQUEST_RE.test(trimmed) && !hasAttempt ? "help_request" : "attempt";
  } else if (HELP_REQUEST_RE.test(trimmed)) {
    intent = "help_request";
  } else {
    intent = "off_topic";
  }

  return {
    intent,
    claims,
    misconception: claims.describesLinearScan
      ? "linear_scan"
      : claims.usesOneBasedIndexing
        ? "one_based_indexing"
        : "none",
    draft: {
      hint: getSafeTemplate("hint", 1, "first_mid", searchResult),
      clarification: getSafeTemplate("clarification", null, null, searchResult),
      redirect: getSafeTemplate("redirect", null, null, searchResult),
    },
  };
}

export function buildFallbackHint(
  level: 1 | 2,
  focus: CheckpointName | null,
  searchResult: BinarySearchResult
): string {
  return getSafeTemplate("hint", level, focus, searchResult);
}

export function buildFallbackSummary(
  label: MasteryLabel,
  grade: GradeResult | null,
  misconception: MisconceptionType,
  searchResult: BinarySearchResult,
  revealNeeded: boolean
): SummaryOutput {
  const explanation = revealNeeded
    ? searchResult.trace
        .map(
          (r) =>
            `Iteration ${r.iteration}: low=${r.low}, high=${r.high}, mid=${r.mid} (value ${r.value}) -> ${r.updateLabel}.`
        )
        .join(" ") +
      ` Result: index ${searchResult.foundIndex}, ${searchResult.inspectedCount} middle elements inspected.`
    : null;

  let evidence: string;
  if (label === "Demonstrated Understanding") {
    evidence =
      "You traced the initial bounds, every middle index and value, the boundary updates, the final index, and the inspection count without hints.";
  } else if (label === "Developing") {
    evidence =
      "You completed the full Binary Search trace—including bounds, midpoints, updates, final index, and inspection count—after receiving guidance.";
  } else if (grade && grade.itemsMet.some(Boolean)) {
    evidence =
      "You identified part of the trace, and the worked walkthrough above shows the remaining boundary updates and iterations.";
  } else {
    evidence =
      "The run ended before a complete trace was demonstrated; review the step-by-step walkthrough above.";
  }

  const nextStepByMisconception: Record<MisconceptionType, string> = {
    linear_scan:
      "Review how Binary Search jumps directly to mid = floor((low + high) / 2) and discards half the array each step instead of scanning one by one.",
    wrong_mid_formula:
      "Practice computing mid = floor((low + high) / 2) at each step before comparing array[mid] with the target.",
    one_based_indexing:
      "Practice tracing with zero-based indices: low starts at 0 and high starts at array.length - 1.",
    wrong_half_or_update:
      "Focus on updating the right boundary: set low = mid + 1 when array[mid] < target, and high = mid - 1 when array[mid] > target.",
    missing_updates:
      "Write down the updated low or high value after every comparison before computing the next mid.",
    missing_iterations:
      "Continue repeating the mid calculation and boundary update while low <= high until array[mid] == target.",
    wrong_count:
      "Count each middle element you inspect across all iterations until the target is found or low > high.",
    wrong_final_index:
      "Verify the final mid index where array[mid] equals the target (using zero-based indexing).",
    none: CONCEPT_CARD.absentExtension.prompt,
    other:
      "Trace each step using the Concept Card: initial low/high, mid = floor((low + high) / 2), boundary updates, final index, and inspected count.",
  };

  const nextStep =
    label === "Demonstrated Understanding" || label === "Developing"
      ? CONCEPT_CARD.absentExtension.prompt
      : nextStepByMisconception[misconception] ?? nextStepByMisconception.other;

  return { explanation, evidence, nextStep };
}
