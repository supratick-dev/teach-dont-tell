import { BinarySearchResult } from "@/lib/engine/binarySearch";

export type MisconceptionType =
  | "linear_scan"
  | "wrong_mid_formula"
  | "one_based_indexing"
  | "wrong_half_or_update"
  | "missing_updates"
  | "missing_iterations"
  | "wrong_count"
  | "wrong_final_index"
  | "none"
  | "other";

export interface ClaimUpdate {
  variable: "low" | "high";
  value: number;
}

export interface ExtractedClaims {
  initialLow: number | null;
  initialHigh: number | null;
  mids: number[];
  midValues: number[];
  updates: ClaimUpdate[];
  finalIndex: number | null;
  inspectedCount: number | null;
  describesLinearScan: boolean;
  usesOneBasedIndexing: boolean;
}

export type CheckpointName =
  | "bounds"
  | "first_mid"
  | "updates"
  | "remaining_iterations"
  | "final_index"
  | "count";

export interface GradeResult {
  correct: boolean;
  /** [bounds, midsAndValues, updates, finalIndex, inspectedCount] */
  itemsMet: [boolean, boolean, boolean, boolean, boolean];
  missing: CheckpointName[];
  firstFailingItem: CheckpointName | null;
  misconceptionHint: MisconceptionType;
}

const ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

/**
 * Extracts all integer numbers literally present in learner text (digits or English number words).
 *
 * @param text - Raw learner message text.
 * @returns Set of integer values grounded in the learner's text.
 * @invariant Only numbers explicitly written by the learner are returned; nothing is inferred.
 */
export function extractGroundedNumbers(text: string): Set<number> {
  const found = new Set<number>();
  const lower = text.toLowerCase();

  // Digit numbers (including negative integers like -1)
  const digitMatches = lower.match(/-?\d+/g);
  if (digitMatches) {
    for (const m of digitMatches) {
      const n = Number(m);
      if (Number.isSafeInteger(n)) {
        found.add(n);
      }
    }
  }

  // Negative number words ("minus one", "negative one")
  const negWordMatches = lower.matchAll(/\b(?:minus|negative)\s+(one|two|three|four|five|six|seven|eight|nine)\b/g);
  for (const m of negWordMatches) {
    const val = ONES[m[1]];
    if (val !== undefined) found.add(-val);
  }

  // Compound tens ("twenty-three", "thirty one")
  const compoundMatches = lower.matchAll(
    /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[\s-]+(one|two|three|four|five|six|seven|eight|nine)\b/g
  );
  for (const m of compoundMatches) {
    found.add(TENS[m[1]] + ONES[m[2]]);
  }

  // Standalone ones & tens
  const wordTokens = lower.match(/\b[a-z]+\b/g) ?? [];
  for (const token of wordTokens) {
    if (ONES[token] !== undefined) found.add(ONES[token]);
    if (TENS[token] !== undefined) found.add(TENS[token]);
  }

  return found;
}

/**
 * Discards any extracted claim number that does not literally appear in learnerText.
 *
 * @param claims - Raw claims extracted by the AI or fallback parser.
 * @param learnerText - Original learner submission.
 * @returns Sanitized claims containing only numbers grounded in `learnerText`.
 * @invariant A hallucinated extraction can never survive into `gradeAttempt`.
 */
export function groundClaims(
  claims: ExtractedClaims,
  learnerText: string
): ExtractedClaims {
  const allowed = extractGroundedNumbers(learnerText);
  const keepNum = (v: number | null): number | null =>
    v !== null && allowed.has(v) ? v : null;

  return {
    initialLow: keepNum(claims.initialLow),
    initialHigh: keepNum(claims.initialHigh),
    mids: claims.mids.filter((n) => allowed.has(n)),
    midValues: claims.midValues.filter((n) => allowed.has(n)),
    updates: claims.updates.filter((u) => allowed.has(u.value)),
    finalIndex: keepNum(claims.finalIndex),
    inspectedCount: keepNum(claims.inspectedCount),
    describesLinearScan: claims.describesLinearScan,
    usesOneBasedIndexing: claims.usesOneBasedIndexing,
  };
}

function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function getExpectedUpdates(result: BinarySearchResult): ClaimUpdate[] {
  const updates: ClaimUpdate[] = [];
  for (const row of result.trace) {
    if (row.decision === "go_right") {
      updates.push({ variable: "low", value: row.mid + 1 });
    } else if (row.decision === "go_left") {
      updates.push({ variable: "high", value: row.mid - 1 });
    }
  }
  return updates;
}

/**
 * Deterministically grades grounded learner claims against the binary search engine trace.
 *
 * @param claims - Grounded learner claims.
 * @param result - Ground-truth result from `runBinarySearch`.
 * @returns Grading verdict, per-item checklist, missing checkpoints, and misconception hint.
 * @invariant `correct` is true if and only if all 5 required items match and no disqualifying misconception is flagged.
 */
export function gradeAttempt(
  claims: ExtractedClaims,
  result: BinarySearchResult
): GradeResult {
  const expectedLow = result.array.length === 0 ? 0 : 0;
  const expectedHigh = result.array.length - 1;
  const expectedMids = result.trace.map((r) => r.mid);
  const expectedMidValues = result.trace.map((r) => r.value);
  const expectedUpdates = getExpectedUpdates(result);

  const boundsMet =
    result.array.length === 0
      ? claims.initialLow === 0 && claims.initialHigh === -1
      : claims.initialLow === expectedLow && claims.initialHigh === expectedHigh;

  const firstMidMet =
    result.trace.length === 0
      ? true
      : claims.mids[0] === expectedMids[0] &&
        claims.midValues[0] === expectedMidValues[0];

  const remainingIterationsMet =
    result.trace.length <= 1
      ? arraysEqual(claims.mids, expectedMids) &&
        arraysEqual(claims.midValues, expectedMidValues)
      : arraysEqual(claims.mids.slice(1), expectedMids.slice(1)) &&
        arraysEqual(claims.midValues.slice(1), expectedMidValues.slice(1));

  const updatesMet =
    claims.updates.length === expectedUpdates.length &&
    expectedUpdates.every(
      (exp, i) =>
        claims.updates[i]?.variable === exp.variable &&
        claims.updates[i]?.value === exp.value
    );

  const finalIndexMet = claims.finalIndex === result.foundIndex;
  const countMet = claims.inspectedCount === result.inspectedCount;

  const allMidsMet = firstMidMet && remainingIterationsMet;
  const itemsMet: [boolean, boolean, boolean, boolean, boolean] = [
    boundsMet,
    allMidsMet,
    updatesMet,
    finalIndexMet,
    countMet,
  ];

  const missing: CheckpointName[] = [];
  if (!boundsMet) missing.push("bounds");
  if (!firstMidMet) missing.push("first_mid");
  if (!updatesMet) missing.push("updates");
  if (!remainingIterationsMet) missing.push("remaining_iterations");
  if (!finalIndexMet) missing.push("final_index");
  if (!countMet) missing.push("count");

  const firstFailingItem = missing[0] ?? null;

  let misconceptionHint: MisconceptionType = "none";
  if (claims.describesLinearScan) {
    misconceptionHint = "linear_scan";
  } else if (claims.usesOneBasedIndexing) {
    misconceptionHint = "one_based_indexing";
  } else if (!firstMidMet) {
    misconceptionHint = "wrong_mid_formula";
  } else if (!updatesMet) {
    misconceptionHint =
      claims.updates.length < expectedUpdates.length
        ? "missing_updates"
        : "wrong_half_or_update";
  } else if (!remainingIterationsMet) {
    misconceptionHint = "missing_iterations";
  } else if (!finalIndexMet) {
    misconceptionHint = "wrong_final_index";
  } else if (!countMet) {
    misconceptionHint = "wrong_count";
  }

  const correct =
    missing.length === 0 &&
    !claims.describesLinearScan &&
    !claims.usesOneBasedIndexing;

  return {
    correct,
    itemsMet,
    missing,
    firstFailingItem,
    misconceptionHint,
  };
}
