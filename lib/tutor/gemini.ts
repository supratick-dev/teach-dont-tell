import { GoogleGenAI, Schema } from "@google/genai";
import { z } from "zod";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_TIMEOUT_MS,
} from "@/lib/constants";
import { BinarySearchResult } from "@/lib/engine/binarySearch";
import { ProblemConfig } from "@/lib/problem";
import {
  analyzeFallback,
  AnalyzeOutput,
  buildFallbackSummary,
  SummaryOutput,
} from "@/lib/tutor/fallback";
import {
  CheckpointName,
  GradeResult,
  MisconceptionType,
} from "@/lib/tutor/grader";
import { checkLeakGuard, getSafeTemplate } from "@/lib/tutor/leakGuard";
import {
  ANALYZE_RESPONSE_SCHEMA,
  ANALYZE_SYSTEM_PROMPT,
  buildAnalyzeUserPrompt,
  buildSummaryUserPrompt,
  SUMMARY_RESPONSE_SCHEMA,
  SUMMARY_SYSTEM_PROMPT,
} from "@/lib/tutor/prompts";
import { ChatMessage, MasteryLabel, RunState } from "@/lib/tutor/stateMachine";

export { DEFAULT_GEMINI_MODEL };

const AnalyzeSchema = z.object({
  intent: z.enum([
    "attempt",
    "help_request",
    "show_solution",
    "off_topic",
    "injection",
  ]),
  claims: z.object({
    initialLow: z.number().int().nullable(),
    initialHigh: z.number().int().nullable(),
    mids: z.array(z.number().int()),
    midValues: z.array(z.number().int()),
    updates: z.array(
      z.object({
        variable: z.enum(["low", "high"]),
        value: z.number().int(),
      })
    ),
    finalIndex: z.number().int().nullable(),
    inspectedCount: z.number().int().nullable(),
    describesLinearScan: z.boolean(),
    usesOneBasedIndexing: z.boolean(),
  }),
  misconception: z.enum([
    "linear_scan",
    "wrong_mid_formula",
    "one_based_indexing",
    "wrong_half_or_update",
    "missing_updates",
    "missing_iterations",
    "wrong_count",
    "wrong_final_index",
    "none",
    "other",
  ]),
  draft: z.object({
    hint: z.string().nullable(),
    clarification: z.string().nullable(),
    redirect: z.string().nullable(),
  }),
});

const SummarySchema = z.object({
  explanation: z.string().nullable(),
  evidence: z.string(),
  nextStep: z.string(),
});

export interface GeminiProvider {
  generateJson(params: {
    systemInstruction: string;
    userPrompt: string;
    responseSchema: Schema;
  }): Promise<string>;
}

function getConfiguredModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function createDefaultGeminiProvider(): GeminiProvider | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const ai = new GoogleGenAI({ apiKey });
  const model = getConfiguredModel();

  return {
    async generateJson({ systemInstruction, userPrompt, responseSchema }) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
      try {
        const res = await ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction,
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema,
            abortSignal: controller.signal,
          },
        });
        return res.text ?? "";
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

async function callWithOneRetry<T>(
  fn: () => Promise<T>
): Promise<{ ok: true; value: T } | { ok: false }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const value = await fn();
      return { ok: true, value };
    } catch {
      if (attempt === 1) return { ok: false };
    }
  }
  return { ok: false };
}

export async function runAnalyzeWithProvider(
  provider: GeminiProvider | null,
  problem: ProblemConfig,
  state: RunState,
  learnerText: string,
  searchResult: BinarySearchResult
): Promise<{ analysis: AnalyzeOutput; fallbackMode: boolean }> {
  if (!provider) {
    return {
      analysis: analyzeFallback(learnerText, searchResult),
      fallbackMode: true,
    };
  }

  const result = await callWithOneRetry(async () => {
    const raw = await provider.generateJson({
      systemInstruction: ANALYZE_SYSTEM_PROMPT,
      userPrompt: buildAnalyzeUserPrompt(problem, state, learnerText),
      responseSchema: ANALYZE_RESPONSE_SCHEMA,
    });
    const parsed = AnalyzeSchema.parse(JSON.parse(raw));
    return parsed as AnalyzeOutput;
  });

  if (!result.ok) {
    return {
      analysis: analyzeFallback(learnerText, searchResult),
      fallbackMode: true,
    };
  }

  return { analysis: result.value, fallbackMode: false };
}

/**
 * Checks a drafted tutor message with Leak Guard; regenerates once on failure,
 * then falls back to a safe level-specific template.
 */
export async function enforceLeakGuardWithRetry(
  provider: GeminiProvider | null,
  initialDraft: string | null,
  kind: "hint" | "clarification" | "redirect",
  level: 1 | 2 | null,
  focus: CheckpointName | null,
  problem: ProblemConfig,
  state: RunState,
  learnerText: string,
  searchResult: BinarySearchResult,
  priorHints: readonly string[],
  alreadyFallback: boolean
): Promise<{
  text: string;
  source: "ai" | "safe-template" | "fallback";
  guardPassed: boolean;
}> {
  if (alreadyFallback || !provider) {
    const template = getSafeTemplate(kind, level, focus, searchResult);
    return {
      text: template,
      source: alreadyFallback ? "fallback" : "safe-template",
      guardPassed: true,
    };
  }

  const firstText = initialDraft?.trim() ?? "";
  const firstCheck = checkLeakGuard(
    firstText,
    kind,
    level,
    searchResult,
    priorHints
  );
  if (firstCheck.ok) {
    return { text: firstText, source: "ai", guardPassed: true };
  }

  // Regenerate once with the violation named
  try {
    const raw = await provider.generateJson({
      systemInstruction: ANALYZE_SYSTEM_PROMPT,
      userPrompt: buildAnalyzeUserPrompt(
        problem,
        state,
        learnerText,
        firstCheck.reason
      ),
      responseSchema: ANALYZE_RESPONSE_SCHEMA,
    });
    const parsed = AnalyzeSchema.parse(JSON.parse(raw));
    const regenText =
      kind === "hint"
        ? parsed.draft.hint
        : kind === "clarification"
          ? parsed.draft.clarification
          : parsed.draft.redirect;
    const secondText = regenText?.trim() ?? "";
    const secondCheck = checkLeakGuard(
      secondText,
      kind,
      level,
      searchResult,
      priorHints
    );
    if (secondCheck.ok) {
      return { text: secondText, source: "ai", guardPassed: true };
    }
  } catch {
    // Fall through to safe template
  }

  return {
    text: getSafeTemplate(kind, level, focus, searchResult),
    source: "safe-template",
    guardPassed: false,
  };
}

export async function runSummaryWithProvider(
  provider: GeminiProvider | null,
  problem: ProblemConfig,
  label: MasteryLabel,
  grade: GradeResult | null,
  misconception: MisconceptionType,
  searchResult: BinarySearchResult,
  revealNeeded: boolean,
  history: readonly ChatMessage[]
): Promise<{ summary: SummaryOutput; fallbackMode: boolean }> {
  if (!provider) {
    return {
      summary: buildFallbackSummary(
        label,
        grade,
        misconception,
        searchResult,
        revealNeeded
      ),
      fallbackMode: true,
    };
  }

  const result = await callWithOneRetry(async () => {
    const raw = await provider.generateJson({
      systemInstruction: SUMMARY_SYSTEM_PROMPT,
      userPrompt: buildSummaryUserPrompt(
        problem,
        label,
        grade,
        misconception,
        searchResult,
        revealNeeded,
        history
      ),
      responseSchema: SUMMARY_RESPONSE_SCHEMA,
    });
    return SummarySchema.parse(JSON.parse(raw));
  });

  if (!result.ok) {
    return {
      summary: buildFallbackSummary(
        label,
        grade,
        misconception,
        searchResult,
        revealNeeded
      ),
      fallbackMode: true,
    };
  }

  return { summary: result.value, fallbackMode: false };
}
