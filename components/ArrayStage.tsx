"use client";

import { useEffect, useState } from "react";
import { BinarySearchResult, TraceRow } from "@/lib/engine/binarySearch";
import { CONCEPT_CARD, ProblemConfig } from "@/lib/problem";

interface ArrayStageProps {
  problem: ProblemConfig;
  revealTrace?: BinarySearchResult;
  isCompleted: boolean;
}

export function ArrayStage({
  problem,
  revealTrace,
  isCompleted,
}: ArrayStageProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [conceptOpen, setConceptOpen] = useState(false);

  const trace: TraceRow[] =
    isCompleted && revealTrace ? revealTrace.trace : [];

  useEffect(() => {
    if (!isCompleted || trace.length === 0) {
      setStepIndex(0);
      setIsPlaying(false);
      return;
    }
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReduced) {
      setStepIndex(trace.length - 1);
      setIsPlaying(false);
    } else {
      setStepIndex(0);
      setIsPlaying(true);
    }
  }, [isCompleted, trace.length]);

  useEffect(() => {
    if (!isPlaying || trace.length === 0) return;
    if (stepIndex >= trace.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIndex((prev) => Math.min(trace.length - 1, prev + 1));
    }, 1400);
    return () => clearTimeout(timer);
  }, [isPlaying, stepIndex, trace.length]);

  const activeRow = trace[stepIndex];

  return (
    <section
      aria-label="Practice problem stage"
      className="flex flex-col gap-4"
    >
      {/* Array & Target Stage */}
      <div className="glass-panel stage-glow p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#9AA4BA]">
              Practice Problem (Zero-Based)
            </p>
            <h2 className="text-base sm:text-lg font-semibold text-[#E8ECF5]">
              {problem.title}
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-[#5EEAD4]/40 bg-[#5EEAD4]/10 px-3.5 py-1.5 shadow-[0_0_20px_rgba(94,234,212,0.18)]">
            <span className="text-xs font-medium text-[#5EEAD4]">
              Find this:
            </span>
            <span className="font-mono text-sm font-bold text-[#E8ECF5]">
              {problem.target}
            </span>
          </div>
        </div>

        {/* Array Tiles: horizontal scroll on narrow mobile, grid on desktop */}
        <div
          className="flex gap-2 overflow-x-auto pb-2 sm:grid sm:grid-cols-9 sm:overflow-visible sm:pb-0"
          role="list"
          aria-label="Sorted array elements"
        >
          {problem.array.map((val, idx) => {
            const isEliminated =
              Boolean(activeRow) &&
              (idx < activeRow.low || idx > activeRow.high);
            const isMid = Boolean(activeRow) && idx === activeRow.mid;
            const isLow = Boolean(activeRow) && idx === activeRow.low;
            const isHigh = Boolean(activeRow) && idx === activeRow.high;

            return (
              <div
                key={idx}
                role="listitem"
                aria-label={`Index ${idx}, value ${val}`}
                data-testid={`array-tile-${idx}`}
                data-eliminated={isEliminated ? "true" : "false"}
                className={`flex min-w-[54px] sm:min-w-0 flex-col items-center gap-1 transition-all duration-300 ${
                  isEliminated ? "opacity-25" : "opacity-100"
                }`}
              >
                <span className="font-mono text-[11px] text-[#9AA4BA]">
                  {idx}
                </span>
                <div
                  className={`flex h-12 w-full items-center justify-center rounded-[10px] border font-mono text-base font-semibold transition-all duration-300 ${
                    isMid
                      ? "-translate-y-1 border-[#5EEAD4] bg-[#5EEAD4]/20 text-[#E8ECF5] shadow-[0_0_18px_rgba(94,234,212,0.35)]"
                      : "border-white/15 bg-white/5 text-[#E8ECF5]"
                  }`}
                >
                  {val}
                </div>
                {activeRow && (
                  <div className="flex h-4 items-center gap-1 font-mono text-[10px]">
                    {isLow && (
                      <span className="rounded bg-[#5EEAD4]/20 px-1 text-[#5EEAD4]">
                        L
                      </span>
                    )}
                    {isMid && (
                      <span className="rounded bg-[#FBBF24]/20 px-1 text-[#FBBF24]">
                        M
                      </span>
                    )}
                    {isHigh && (
                      <span className="rounded bg-[#5EEAD4]/20 px-1 text-[#5EEAD4]">
                        H
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Reveal Stepper & Synced Trace Table (only after run completes) */}
        {isCompleted && revealTrace && trace.length > 0 && (
          <div
            className="mt-5 border-t border-white/10 pt-4"
            aria-label="Binary search trace reveal"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5EEAD4]">
                Engine Trace Stepper
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIndex((p) => Math.max(0, p - 1));
                  }}
                  disabled={stepIndex === 0}
                  className="min-h-[36px] rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs font-medium text-[#E8ECF5] hover:bg-white/10 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#5EEAD4]"
                >
                  Step back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isPlaying) {
                      setIsPlaying(false);
                    } else {
                      if (stepIndex >= trace.length - 1) setStepIndex(0);
                      setIsPlaying(true);
                    }
                  }}
                  className="min-h-[36px] rounded-lg border border-[#5EEAD4]/40 bg-[#5EEAD4]/15 px-3 text-xs font-medium text-[#5EEAD4] hover:bg-[#5EEAD4]/25 focus-visible:outline-2 focus-visible:outline-[#5EEAD4]"
                >
                  {isPlaying ? "Pause" : "Play"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIndex((p) => Math.min(trace.length - 1, p + 1));
                  }}
                  disabled={stepIndex >= trace.length - 1}
                  className="min-h-[36px] rounded-lg border border-white/15 bg-white/5 px-2.5 text-xs font-medium text-[#E8ECF5] hover:bg-white/10 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#5EEAD4]"
                >
                  Step forward
                </button>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={trace.length - 1}
              value={stepIndex}
              onChange={(e) => {
                setIsPlaying(false);
                setStepIndex(Number(e.target.value));
              }}
              aria-label="Trace iteration scrubber"
              className="w-full accent-[#5EEAD4] mb-3"
            />

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[#9AA4BA]">
                    <th className="py-1.5 pr-2">Iter</th>
                    <th className="py-1.5 pr-2">Low</th>
                    <th className="py-1.5 pr-2">High</th>
                    <th className="py-1.5 pr-2">Mid</th>
                    <th className="py-1.5 pr-2">Array[mid]</th>
                    <th className="py-1.5">Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {trace.slice(0, stepIndex + 1).map((row, idx) => (
                    <tr
                      key={row.iteration}
                      className={`border-b border-white/5 ${
                        idx === stepIndex
                          ? "bg-[#5EEAD4]/10 text-[#E8ECF5]"
                          : "text-[#9AA4BA]"
                      }`}
                    >
                      <td className="py-1.5 pr-2">{row.iteration}</td>
                      <td className="py-1.5 pr-2">{row.low}</td>
                      <td className="py-1.5 pr-2">{row.high}</td>
                      <td className="py-1.5 pr-2 text-[#5EEAD4]">{row.mid}</td>
                      <td className="py-1.5 pr-2">{row.value}</td>
                      <td className="py-1.5">{row.updateLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {stepIndex === trace.length - 1 && (
              <p className="mt-3 font-mono text-xs font-semibold text-[#4ADE80]">
                Found at index {revealTrace.foundIndex},{" "}
                {revealTrace.inspectedCount} middle elements inspected
              </p>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Concept Card */}
      <div className="glass-panel p-4">
        <button
          type="button"
          onClick={() => setConceptOpen((v) => !v)}
          aria-expanded={conceptOpen}
          className="flex w-full min-h-[44px] items-center justify-between text-left text-sm font-semibold text-[#E8ECF5] focus-visible:outline-2 focus-visible:outline-[#5EEAD4] rounded-lg px-1"
        >
          <span>Concept Card: {CONCEPT_CARD.title}</span>
          <span className="font-mono text-xs text-[#5EEAD4]">
            {conceptOpen ? "Hide" : "Show"}
          </span>
        </button>

        {conceptOpen && (
          <div className="mt-3 space-y-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-[#9AA4BA]">
            <p className="text-[#E8ECF5]">{CONCEPT_CARD.learningObjective}</p>
            <div>
              <h3 className="font-semibold text-[#E8ECF5] mb-1">Algorithm</h3>
              <ol className="list-decimal list-inside space-y-1">
                {CONCEPT_CARD.algorithmSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
            <div>
              <h3 className="font-semibold text-[#E8ECF5] mb-1">Key Points</h3>
              <ul className="list-disc list-inside space-y-1">
                {CONCEPT_CARD.keyPoints.map((kp, i) => (
                  <li key={i}>{kp}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-[#E8ECF5] mb-1">
                What to Include in Your Explanation
              </h3>
              <ul className="list-disc list-inside space-y-1">
                {CONCEPT_CARD.requiredLearnerItems.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
