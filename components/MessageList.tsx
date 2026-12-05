"use client";

import { RefObject } from "react";
import { SummaryCard } from "@/components/SummaryCard";
import { ChatMessage } from "@/lib/tutor/stateMachine";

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
          <p className="mt-1.5 text-xs text-[#A7B1C7]">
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
              <div className="flex items-center gap-2 text-xs font-semibold text-[#A7B1C7] mb-1">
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
              className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 text-sm text-[#A7B1C7] outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4]"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#E8ECF5] mb-1">
                <span aria-hidden="true">↩</span>
                <span>Let&apos;s refocus</span>
              </div>
              <p className="whitespace-pre-wrap text-[#E8ECF5]/95">{msg.text}</p>
              <p className="mt-2 text-[11px] text-[#A7B1C7]">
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

        return (
          <SummaryCard
            key={msg.id}
            message={msg}
            onStartNewRun={onStartNewRun}
            startNewRunRef={startNewRunRef}
            focusProps={focusProps}
          />
        );
      })}

      {isPending && (
        <div
          className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-[#A7B1C7]"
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
            className="min-h-[44px] rounded-lg border border-[#F87171]/50 px-3 py-1 font-semibold text-[#E8ECF5] hover:bg-[#F87171]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F87171]"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
