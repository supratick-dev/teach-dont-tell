"use client";

import { MAX_HINTS, MAX_TURNS, RunState } from "@/lib/tutor/stateMachine";

interface RunHudProps {
  state: RunState;
}

export function RunHud({ state }: RunHudProps) {
  const displayTurn =
    state.status === "completed"
      ? state.turn
      : Math.min(MAX_TURNS, state.turn + 1);

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3"
      aria-label="Run progress"
    >
      {/* Turn nodes */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((node, idx) => {
            const isUsed = node <= state.turn;
            const isCurrent =
              state.status === "active" && node === state.turn + 1;
            return (
              <div key={node} className="flex items-center gap-1.5">
                {idx > 0 && (
                  <span
                    className={`h-0.5 w-4 rounded ${
                      isUsed || isCurrent ? "bg-[#5EEAD4]/60" : "bg-white/15"
                    }`}
                  />
                )}
                <span
                  className={`h-3 w-3 rounded-full border transition-all ${
                    isUsed
                      ? "border-[#5EEAD4] bg-[#5EEAD4]"
                      : isCurrent
                        ? "border-[#5EEAD4] bg-[#5EEAD4]/30 animate-pulse ring-2 ring-[#5EEAD4]/40"
                        : "border-white/25 bg-transparent"
                  }`}
                />
              </div>
            );
          })}
        </div>
        <span className="font-mono text-xs font-medium text-[#E8ECF5]">
          Turn {displayTurn} of {MAX_TURNS}
        </span>
      </div>

      {/* Hint pips & clarification badge */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1" aria-hidden="true">
            {[1, 2].map((pip) => (
              <span
                key={pip}
                className={`h-2.5 w-2.5 rounded-sm border ${
                  pip <= state.hintsUsed
                    ? "border-[#FBBF24] bg-[#FBBF24]"
                    : "border-[#FBBF24]/40 bg-transparent"
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-xs text-[#FBBF24]">
            Hints used: {state.hintsUsed} of {MAX_HINTS}
          </span>
        </div>

        {state.clarificationUsed && (
          <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs text-[#9AA4BA]">
            <span aria-hidden="true">?</span>
            Clarifying question used
          </span>
        )}
      </div>
    </div>
  );
}
