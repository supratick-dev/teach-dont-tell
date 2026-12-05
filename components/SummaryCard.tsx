"use client";

import { RefObject } from "react";
import { MASTERY_LABELS } from "@/lib/constants";
import { ChatMessage, MasteryLabel } from "@/lib/tutor/stateMachine";

interface SummaryCardProps {
  message: ChatMessage;
  onStartNewRun: () => void;
  startNewRunRef: RefObject<HTMLButtonElement | null>;
  focusProps: { ref?: RefObject<HTMLDivElement | null>; tabIndex?: number };
}

function LabelBadge({ label }: { label: MasteryLabel }) {
  if (label === MASTERY_LABELS.DEMONSTRATED) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-[#4ADE80]/40 bg-[#4ADE80]/15 px-3.5 py-1.5 text-sm font-semibold text-[#4ADE80]">
        <span
          aria-hidden="true"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#4ADE80] text-xs font-bold text-[#0B0F1A]"
        >
          ✓
        </span>
        <span>{label}</span>
      </div>
    );
  }

  if (label === MASTERY_LABELS.DEVELOPING) {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border border-[#FBBF24]/40 bg-[#FBBF24]/15 px-3.5 py-1.5 text-sm font-semibold text-[#FBBF24]">
        <span aria-hidden="true" className="text-base leading-none">
          ▂▄▆
        </span>
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 rounded-md border border-[#5EEAD4]/40 bg-[#5EEAD4]/15 px-3.5 py-1.5 text-sm font-semibold text-[#5EEAD4]">
      <span aria-hidden="true" className="text-base leading-none">
        🌱
      </span>
      <span>{label}</span>
    </div>
  );
}

export function SummaryCard({
  message,
  onStartNewRun,
  startNewRunRef,
  focusProps,
}: SummaryCardProps) {
  return (
    <div
      {...focusProps}
      className="rounded-xl border border-white/15 bg-white/[0.06] p-4 space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4]"
    >
      {message.label && <LabelBadge label={message.label} />}
      <p className="text-sm text-[#E8ECF5] leading-relaxed">
        {message.evidence ?? message.text}
      </p>
      {message.nextStep && (
        <div className="rounded-lg border border-white/10 bg-black/25 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5EEAD4] mb-1">
            Next Step
          </p>
          <p className="text-xs text-[#E8ECF5] leading-relaxed">
            {message.nextStep}
          </p>
        </div>
      )}
      <button
        ref={startNewRunRef}
        type="button"
        onClick={onStartNewRun}
        className="min-h-[44px] w-full rounded-xl bg-[#5EEAD4] px-4 py-2.5 text-sm font-semibold text-[#0B0F1A] hover:bg-[#5EEAD4]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4]"
      >
        Start New Run
      </button>
    </div>
  );
}
