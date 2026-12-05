export interface ProblemConfig {
  id: string;
  title: string;
  array: number[];
  target: number;
}

export const DEFAULT_PROBLEM: ProblemConfig = {
  id: "default-binary-search",
  title: "Find 31 in a 9-element sorted array",
  array: [3, 8, 12, 17, 23, 31, 38, 42, 56],
  target: 31,
};

export const CONCEPT_CARD = {
  title: "Binary Search (Iterative, Zero-Based)",
  learningObjective:
    "Explain how Binary Search works on a sorted array, trace the changes to its search boundaries, and identify the position of the target.",
  algorithmSteps: [
    "low = first index (0), high = last index (array.length - 1).",
    "mid = floor((low + high) / 2).",
    "If array[mid] == target: found. If array[mid] < target: low = mid + 1. If array[mid] > target: high = mid - 1.",
    "Repeat while low <= high.",
    "If low > high, the target is absent (return -1).",
  ],
  keyPoints: [
    "Input must be sorted in ascending order with distinct elements (zero-based indexing).",
    "Each iteration discards about half of the remaining search range.",
    "Time complexity: O(log n).",
    "Auxiliary space complexity: O(1) iteratively.",
  ],
  requiredLearnerItems: [
    "Initial low and high indices",
    "mid index and value at each iteration",
    "How low or high changes after each comparison",
    "Final index of the target (or -1 if absent)",
    "Total number of middle elements inspected",
  ],
  evaluationCheckpoints: [
    "Why sorted input is required",
    "How mid is computed: floor((low + high) / 2)",
    "Why half of the range can be discarded each step",
    "How low and high update (mid + 1 or mid - 1)",
    "Why the search terminates (target found, or low > high)",
  ],
  hintProgression: {
    hint1:
      "Guide the learner to compute the first mid using floor((low + high) / 2) and compare array[mid] with the target.",
    hint2:
      "Help narrow the remaining range from the first comparison without revealing the final answer (or target whichever later step is missing if the first mid is already right).",
  },
  absentExtension: {
    prompt:
      "Trace a Binary Search where the target is absent: array [1, 4, 7, 10, 13], target 6 -> -1.",
    array: [1, 4, 7, 10, 13],
    target: 6,
    expectedIndex: -1,
  },
} as const;
