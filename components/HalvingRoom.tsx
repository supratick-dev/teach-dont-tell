"use client";

import { useEffect, useRef, useState } from "react";
import { ArrayStage } from "@/components/ArrayStage";
import { Composer } from "@/components/Composer";
import { MessageList } from "@/components/MessageList";
import { RunHud } from "@/components/RunHud";
import { OFFLINE_BANNER_TEXT } from "@/lib/constants";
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
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error("Failed to load"))
      )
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

  return (
    <div className="min-h-screen bg-[#0B0F1A] text-[#E8ECF5]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#5EEAD4] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#0B0F1A] focus:outline-2 focus:outline-offset-2 focus:outline-white"
      >
        Skip to main content
      </a>

      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-5 pb-3 sm:px-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#E8ECF5]">
            Teach, Don&apos;t Tell
          </h1>
          <p className="text-xs text-[#A7B1C7]">
            The Halving Room · Socratic Binary Search Tutor
          </p>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto grid max-w-6xl grid-cols-1 gap-5 px-4 pb-8 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:items-start"
      >
        <div className="sticky top-0 z-10 bg-[#0B0F1A]/95 pt-1 pb-2 lg:static lg:bg-transparent lg:p-0">
          <ArrayStage
            key={state.status}
            problem={problem}
            revealTrace={revealTrace}
            isCompleted={state.status === "completed"}
          />
        </div>

        <section
          aria-label="Socratic Coach"
          className="glass-panel flex min-h-[540px] max-h-[82vh] flex-col overflow-hidden"
        >
          <h2 className="sr-only">Socratic Coach</h2>

          {fallbackMode && (
            <div
              role="status"
              className="flex items-center gap-2 border-b border-[#FBBF24]/30 bg-[#FBBF24]/15 px-4 py-2 text-xs font-medium text-[#FBBF24]"
            >
              <span aria-hidden="true">⚠</span>
              <span>{OFFLINE_BANNER_TEXT}</span>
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
            <Composer
              target={problem.target}
              draft={draft}
              isPending={isPending}
              composerRef={composerRef}
              onDraftChange={setDraft}
              onSubmitTurn={submitTurn}
              onShowSolution={submitShowSolution}
            />
          )}
        </section>
      </main>
    </div>
  );
}
