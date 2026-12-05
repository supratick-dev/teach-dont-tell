"use client";

import { RefObject } from "react";
import { ChatMessage, MasteryLabel } from "@/lib/tutor/stateMachine";

interface MessageListProps {
  messages: ChatMessage[];
  target: number;
  isPending: boolean;
  errorText: string | null;
  onRetry: () => void;
  onStartNewRun: () => void;
  latestTutorRef: RefObject<HTMLDivElement | null>;
  startNewRunRef: RefObject<HTMLButtonElement | null>;
}

function LabelBadge({ label }: { label: MasteryLabel }) {
  if (label === "Demonstrated Understanding") {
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

  if (label === "Developing") {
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

export function MessageList({
  messages,
  target,
  isPending,
  errorText,
  onRetry,
  onStartNewRun,
  latestTutorRef,
  startNewRunRef,
}: MessageListProps) {
  const lastTutorIdx = messages.reduce(
    (acc, m, idx) => (m.role === "tutor" ? idx : acc),
    -1
  );

  return (
    <div
      className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
      aria-live="polite"
      aria-relevant="additions"
    >
      {messages.length === 0 && (
        <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-[#E8ECF5]">
          <p className="font-medium">
            Explain how Binary Search finds {target}. You get 3 tries and up to
            2 hints.
          </p>
          <p className="mt-1.5 text-xs text-[#9AA4BA]">
            Include your starting low and high indices, each middle index and
            value, how the bounds update, the final index, and how many middle
            elements you inspected.
          </p>
        </div>
      )}

      {messages.map((msg, idx) => {
        const isLatestTutor = idx === lastTutorIdx;
        const focusProps = isLatestTutor
          ? { ref: latestTutorRef, tabIndex: -1 }
          : {};

        if (msg.role === "learner") {
          return (
            <div key={msg.id} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-sm border border-[#5EEAD4]/25 bg-[#5EEAD4]/10 px-4 py-2.5 text-sm text-[#E8ECF5] whitespace-pre-wrap break-words">
                {msg.text}
              </div>
            </div>
          );
        }

        if (msg.kind === "clarification") {
          return (
            <div
              key={msg.id}
              {...focusProps}
              className="rounded-xl border border-white/15 bg-white/5 p-3.5 text-sm text-[#E8ECF5] outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9AA4BA] mb-1">
                <span
                  aria-hidden="true"
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-white/25 text-[10px]"
                >
                  ?
                </span>
                <span>Quick question</span>
              </div>
              <p className="whitespace-pre-wrap">{msg.text}</p>
            </div>
          );
        }

        if (msg.kind === "hint") {
          return (
            <div
              key={msg.id}
              {...focusProps}
              className="rounded-xl border border-[#FBBF24]/25 border-l-4 border-l-[#FBBF24] bg-[#FBBF24]/10 p-3.5 text-sm text-[#E8ECF5] outline-none focus-visible:ring-2 focus-visible:ring-[#FBBF24]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#FBBF24] mb-1">
                <span aria-hidden="true">💡</span>
                <span>Hint {msg.hintNumber ?? 1} of 2</span>
              </div>
              <p className="whitespace-pre-wrap">{msg.text}</p>
            </div>
          );
        }

        if (msg.kind === "redirect") {
          return (
            <div
              key={msg.id}
              {...focusProps}
              className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-sm text-[#9AA4BA] outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4]"
            >
              <p className="text-xs font-semibold text-[#E8ECF5] mb-1">
                Let&apos;s refocus
              </p>
              <p className="whitespace-pre-wrap text-[#E8ECF5]/90">{msg.text}</p>
              <p className="mt-2 text-[11px] text-[#9AA4BA]">
                This used a turn, not a hint.
              </p>
            </div>
          );
        }

        if (msg.kind === "reveal") {
          return (
            <div
              key={msg.id}
              {...focusProps}
              className="rounded-xl border border-[#5EEAD4]/30 bg-[#5EEAD4]/10 p-3.5 text-sm text-[#E8ECF5] outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4]"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5EEAD4] mb-1">
                Worked Walkthrough
              </p>
              <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
            </div>
          );
        }

        // Summary card
        return (
          <div
            key={msg.id}
            {...focusProps}
            className="rounded-xl border border-white/15 bg-white/[0.06] p-4 space-y-3 outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4]"
          >
            {msg.label && <LabelBadge label={msg.label} />}
            <p className="text-sm text-[#E8ECF5] leading-relaxed">
              {msg.evidence ?? msg.text}
            </p>
            {msg.nextStep && (
              <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5EEAD4] mb-1">
                  Next Step
                </p>
                <p className="text-xs text-[#E8ECF5] leading-relaxed">
                  {msg.nextStep}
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
      })}

      {isPending && (
        <div
          className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-[#9AA4BA]"
          role="status"
        >
          Coach is reading your answer...
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#F87171]/40 bg-[#F87171]/10 px-3.5 py-2.5 text-xs text-[#F87171]"
        >
          <div className="flex items-center gap-2">
            <span aria-hidden="true">⚠</span>
            <span>Error: {errorText}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[36px] rounded-lg border border-[#F87171]/50 px-3 py-1 font-semibold text-[#E8ECF5] hover:bg-[#F87171]/20 focus-visible:outline-2 focus-visible:outline-[#F87171]"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
