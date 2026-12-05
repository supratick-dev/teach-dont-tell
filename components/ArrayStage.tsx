"use client";

import { useEffect, useState } from "react";
import { ConceptCard } from "@/components/ConceptCard";
import { RevealStepper } from "@/components/RevealStepper";
import { BinarySearchResult, TraceRow } from "@/lib/engine/binarySearch";
import { ProblemConfig } from "@/lib/problem";

interface ArrayStageProps {
  problem: ProblemConfig;
  revealTrace?: BinarySearchResult;
  isCompleted: boolean;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)
  );
}

export function ArrayStage({
  problem,
  revealTrace,
  isCompleted,
}: ArrayStageProps) {
  const trace: TraceRow[] =
    isCompleted && revealTrace ? revealTrace.trace : [];

  const [stepIndex, setStepIndex] = useState<number>(() =>
    isCompleted && trace.length > 0 && prefersReducedMotion()
      ? trace.length - 1
      : 0
  );
  const [isPlaying, setIsPlaying] = useState<boolean>(
    () => isCompleted && trace.length > 0 && !prefersReducedMotion()
  );

  useEffect(() => {
    if (!isPlaying || trace.length <= 1) return;
    const timer = setTimeout(() => {
      setStepIndex((prev) => {
        const next = Math.min(trace.length - 1, prev + 1);
        if (next >= trace.length - 1) {
          setIsPlaying(false);
        }
        return next;
      });
    }, 1400);
    return () => clearTimeout(timer);
  }, [isPlaying, stepIndex, trace.length]);

  const activeRow = trace[stepIndex];

  return (
    <section
      aria-label="Practice problem stage"
      className="flex flex-col gap-4"
    >
      <div className="glass-panel stage-glow p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-[#A7B1C7]">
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
                <span className="font-mono text-[11px] text-[#A7B1C7]">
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

        {isCompleted && revealTrace && trace.length > 0 && (
          <RevealStepper
            revealTrace={revealTrace}
            trace={trace}
            stepIndex={stepIndex}
            isPlaying={isPlaying}
            onStepBack={() => {
              setIsPlaying(false);
              setStepIndex((p) => Math.max(0, p - 1));
            }}
            onTogglePlay={() => {
              if (isPlaying) {
                setIsPlaying(false);
              } else {
                if (stepIndex >= trace.length - 1) setStepIndex(0);
                setIsPlaying(true);
              }
            }}
            onStepForward={() => {
              setIsPlaying(false);
              setStepIndex((p) => Math.min(trace.length - 1, p + 1));
            }}
            onScrub={(idx) => {
              setIsPlaying(false);
              setStepIndex(idx);
            }}
          />
        )}
      </div>

      <ConceptCard />
    </section>
  );
}
