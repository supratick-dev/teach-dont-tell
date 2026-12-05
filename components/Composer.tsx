"use client";

import { KeyboardEvent, RefObject } from "react";
import { MAX_INPUT_CHARS } from "@/lib/constants";

interface ComposerProps {
  target: number;
  draft: string;
  isPending: boolean;
  composerRef: RefObject<HTMLTextAreaElement | null>;
  onDraftChange: (value: string) => void;
  onSubmitTurn: (text: string) => void;
  onShowSolution: () => void;
}

export function Composer({
  target,
  draft,
  isPending,
  composerRef,
  onDraftChange,
  onSubmitTurn,
  onShowSolution,
}: ComposerProps) {
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      onSubmitTurn(draft);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmitTurn(draft);
      }}
      className="border-t border-white/10 p-4 space-y-2.5 bg-black/20"
    >
      <label htmlFor="learner-input" className="sr-only">
        Explain how Binary Search finds {target}
      </label>
      <textarea
        id="learner-input"
        ref={composerRef}
        value={draft}
        onChange={(e) => onDraftChange(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={isPending}
        rows={3}
        maxLength={MAX_INPUT_CHARS}
        placeholder="Walk me through it: starting low and high, each mid, and what changes..."
        className="w-full resize-none rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-[#E8ECF5] placeholder:text-[#A7B1C7]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4] disabled:opacity-50"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-[#A7B1C7]">
          An empty message still uses a turn. · Please don&apos;t enter personal
          information.
        </p>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={onShowSolution}
            disabled={isPending}
            title="Ends the run and reveals the answer"
            className="min-h-[44px] flex-1 sm:flex-initial rounded-xl border border-white/15 bg-transparent px-3.5 py-2 text-xs font-medium text-[#A7B1C7] hover:bg-white/5 hover:text-[#E8ECF5] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4]"
          >
            Show Solution
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="min-h-[44px] flex-1 sm:flex-initial rounded-xl bg-[#5EEAD4] px-5 py-2 text-sm font-semibold text-[#0B0F1A] hover:bg-[#5EEAD4]/90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4]"
          >
            Send
          </button>
        </div>
      </div>
    </form>
  );
}
