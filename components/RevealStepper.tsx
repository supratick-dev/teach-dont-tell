"use client";

import { BinarySearchResult, TraceRow } from "@/lib/engine/binarySearch";

interface RevealStepperProps {
  revealTrace: BinarySearchResult;
  trace: TraceRow[];
  stepIndex: number;
  isPlaying: boolean;
  onStepBack: () => void;
  onTogglePlay: () => void;
  onStepForward: () => void;
  onScrub: (index: number) => void;
}

export function RevealStepper({
  revealTrace,
  trace,
  stepIndex,
  isPlaying,
  onStepBack,
  onTogglePlay,
  onStepForward,
  onScrub,
}: RevealStepperProps) {
  return (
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
            onClick={onStepBack}
            disabled={stepIndex === 0}
            className="min-h-[44px] rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-[#E8ECF5] hover:bg-white/10 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4]"
          >
            Step back
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className="min-h-[44px] rounded-lg border border-[#5EEAD4]/40 bg-[#5EEAD4]/15 px-3.5 text-xs font-medium text-[#5EEAD4] hover:bg-[#5EEAD4]/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4]"
          >
            {isPlaying ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            onClick={onStepForward}
            disabled={stepIndex >= trace.length - 1}
            className="min-h-[44px] rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-[#E8ECF5] hover:bg-white/10 disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4]"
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
        onChange={(e) => onScrub(Number(e.target.value))}
        aria-label="Trace iteration scrubber"
        className="w-full min-h-[44px] accent-[#5EEAD4] mb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4]"
      />

      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead>
            <tr className="border-b border-white/10 text-[#A7B1C7]">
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
                    : "text-[#A7B1C7]"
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
  );
}
