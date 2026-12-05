"use client";

import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { ArrayStage } from "@/components/ArrayStage";
import { MessageList } from "@/components/MessageList";
import { RunHud } from "@/components/RunHud";
import { BinarySearchResult } from "@/lib/engine/binarySearch";
import { DEFAULT_PROBLEM, ProblemConfig } from "@/lib/problem";
import { createInitialRunState, RunState } from "@/lib/tutor/stateMachine";

interface HalvingRoomProps {
  initialState?: RunState;
  initialProblem?: ProblemConfig;
  initialFallbackMode?: boolean;
  initialRevealTrace?: BinarySearchResult;
  skipInitialFetch?: boolean;
}

export function HalvingRoom({
  initialState,
  initialProblem,
  initialFallbackMode = false,
  initialRevealTrace,
  skipInitialFetch = false,
}: HalvingRoomProps) {
  const [state, setState] = useState<RunState>(
    initialState ?? createInitialRunState()
  );
  const [problem, setProblem] = useState<ProblemConfig>(
    initialProblem ?? DEFAULT_PROBLEM
  );
  const [fallbackMode, setFallbackMode] = useState(initialFallbackMode);
  const [revealTrace, setRevealTrace] = useState<
    BinarySearchResult | undefined
  >(initialRevealTrace);
  const [draft, setDraft] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<
    { type: "turn"; text: string } | { type: "solution" } | null
  >(null);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const latestTutorRef = useRef<HTMLDivElement | null>(null);
  const startNewRunRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (skipInitialFetch) return;
    let cancelled = false;
    fetch("/api/run")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to load"))))
      .then((data) => {
        if (cancelled) return;
        if (data.state) setState(data.state);
        if (data.problem) setProblem(data.problem);
        if (data.revealTrace) setRevealTrace(data.revealTrace);
        setFallbackMode(Boolean(data.fallbackMode));
      })
      .catch(() => {
        if (!cancelled) {
          setErrorText("Could not connect to the tutor session.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [skipInitialFetch]);

  function focusAfterTutorUpdate(newStatus: RunState["status"]) {
    requestAnimationFrame(() => {
      if (newStatus === "completed" && startNewRunRef.current) {
        startNewRunRef.current.focus();
      } else if (latestTutorRef.current) {
        latestTutorRef.current.focus();
        requestAnimationFrame(() => {
          composerRef.current?.focus();
        });
      }
    });
  }

  async function submitTurn(textToSend: string) {
    if (isPending || state.status === "completed") return;
    setIsPending(true);
    setErrorText(null);
    setLastFailedAction(null);

    try {
      const res = await fetch("/api/run/turn", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: textToSend }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Request failed");
      }
      setState(data.state);
      if (data.problem) setProblem(data.problem);
      if (data.revealTrace) setRevealTrace(data.revealTrace);
      setFallbackMode(Boolean(data.fallbackMode));
      setDraft("");
      focusAfterTutorUpdate(data.state.status);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : "Something went wrong."
      );
      setLastFailedAction({ type: "turn", text: textToSend });
    } finally {
      setIsPending(false);
    }
  }

  async function submitShowSolution() {
    if (isPending || state.status === "completed") return;
    setIsPending(true);
    setErrorText(null);
    setLastFailedAction(null);

    try {
      const res = await fetch("/api/run/solution", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Request failed");
      }
      setState(data.state);
      if (data.revealTrace) setRevealTrace(data.revealTrace);
      setFallbackMode(Boolean(data.fallbackMode));
      focusAfterTutorUpdate(data.state.status);
    } catch (err) {
      setErrorText(
        err instanceof Error ? err.message : "Could not reveal solution."
      );
      setLastFailedAction({ type: "solution" });
    } finally {
      setIsPending(false);
    }
  }

  async function handleStartNewRun() {
    if (isPending) return;
    setIsPending(true);
    setErrorText(null);
    setLastFailedAction(null);

    try {
      const res = await fetch("/api/run/reset", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Reset failed");
      }
      setState(data.state);
      setRevealTrace(undefined);
      setFallbackMode(false);
      setDraft("");
      requestAnimationFrame(() => composerRef.current?.focus());
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setIsPending(false);
    }
  }

  function handleRetry() {
    if (!lastFailedAction) return;
    if (lastFailedAction.type === "turn") {
      submitTurn(lastFailedAction.text);
    } else {
      submitShowSolution();
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      submitTurn(draft);
    }
  }

  return (
    <div className="min-h-screen bg-[#0B0F1A] text-[#E8ECF5]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-5 pb-3 sm:px-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#E8ECF5]">
            Teach, Don&apos;t Tell
          </h1>
          <p className="text-xs text-[#9AA4BA]">
            The Halving Room · Socratic Binary Search Tutor
          </p>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-4 pb-8 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-start">
        {/* Left Stage (sticky on mobile top if scrolled, side column on desktop) */}
        <div className="sticky top-0 z-10 bg-[#0B0F1A]/95 pt-1 pb-2 lg:static lg:bg-transparent lg:p-0">
          <ArrayStage
            problem={problem}
            revealTrace={revealTrace}
            isCompleted={state.status === "completed"}
          />
        </div>

        {/* Right Coach */}
        <section
          aria-label="Socratic Coach"
          className="glass-panel flex min-h-[540px] max-h-[82vh] flex-col overflow-hidden"
        >
          {fallbackMode && (
            <div
              role="status"
              className="flex items-center gap-2 border-b border-[#FBBF24]/30 bg-[#FBBF24]/15 px-4 py-2 text-xs font-medium text-[#FBBF24]"
            >
              <span aria-hidden="true">⚠</span>
              <span>
                Offline tutor mode: the AI is temporarily unavailable. Responses
                are rule-based.
              </span>
            </div>
          )}

          <RunHud state={state} />

          <MessageList
            messages={state.messages}
            target={problem.target}
            isPending={isPending}
            errorText={errorText}
            onRetry={handleRetry}
            onStartNewRun={handleStartNewRun}
            latestTutorRef={latestTutorRef}
            startNewRunRef={startNewRunRef}
          />

          {state.status === "active" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitTurn(draft);
              }}
              className="border-t border-white/10 p-4 space-y-2.5 bg-black/20"
            >
              <label htmlFor="learner-input" className="sr-only">
                Explain how Binary Search finds {problem.target}
              </label>
              <textarea
                id="learner-input"
                ref={composerRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isPending}
                rows={3}
                maxLength={2000}
                placeholder="Walk me through it: starting low and high, each mid, and what changes..."
                className="w-full resize-none rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-[#E8ECF5] placeholder:text-[#9AA4BA]/70 focus-visible:outline-2 focus-visible:outline-[#5EEAD4] disabled:opacity-50"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#9AA4BA]">
                  An empty message still uses a turn. · Please don&apos;t enter
                  personal information.
                </p>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={submitShowSolution}
                    disabled={isPending}
                    title="Ends the run and reveals the answer"
                    className="min-h-[44px] flex-1 sm:flex-initial rounded-xl border border-white/15 bg-transparent px-3.5 py-2 text-xs font-medium text-[#9AA4BA] hover:bg-white/5 hover:text-[#E8ECF5] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#5EEAD4]"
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
          )}
        </section>
      </main>
    </div>
  );
}
