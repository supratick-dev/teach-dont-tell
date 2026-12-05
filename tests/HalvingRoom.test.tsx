// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HalvingRoom } from "@/components/HalvingRoom";
import { runBinarySearch } from "@/lib/engine/binarySearch";
import { DEFAULT_PROBLEM } from "@/lib/problem";
import { createInitialRunState, RunState } from "@/lib/tutor/stateMachine";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("HalvingRoom UI", () => {
  it("renders welcome state, empty-send microcopy, Show Solution, and hides pointers before reveal", () => {
    render(<HalvingRoom skipInitialFetch />);

    expect(screen.getByText(/Turn 1 of 3/i)).toBeInTheDocument();
    expect(screen.getByText(/Hints used: 0 of 2/i)).toBeInTheDocument();
    expect(
      screen.getByText(/You get 3 tries and up to 2 hints/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/An empty message still uses a turn\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Show Solution/i })
    ).toBeInTheDocument();

    // No pre-reveal pointers or eliminated-half dimming
    for (let i = 0; i < DEFAULT_PROBLEM.array.length; i++) {
      expect(screen.getByTestId(`array-tile-${i}`)).toHaveAttribute(
        "data-eliminated",
        "false"
      );
    }
    expect(screen.queryByLabelText("Binary search trace reveal")).toBeNull();
  });

  it("reflects HUD state including clarification chip and offline banner", () => {
    const state: RunState = {
      ...createInitialRunState(),
      turn: 2,
      hintsUsed: 1,
      clarificationUsed: true,
      messages: [
        { id: "1", role: "learner", kind: "learner", text: "help" },
        {
          id: "2",
          role: "tutor",
          kind: "clarification",
          text: "What have you tried?",
        },
        { id: "3", role: "learner", kind: "learner", text: "mid 2" },
        {
          id: "4",
          role: "tutor",
          kind: "hint",
          hintNumber: 1,
          text: "Check floor((low + high) / 2).",
        },
      ],
    };

    render(
      <HalvingRoom
        skipInitialFetch
        initialState={state}
        initialFallbackMode={true}
      />
    );

    expect(screen.getByText(/Turn 3 of 3/i)).toBeInTheDocument();
    expect(screen.getByText(/Hints used: 1 of 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Clarifying question used/i)).toBeInTheDocument();
    expect(screen.getByText(/Offline tutor mode/i)).toBeInTheDocument();
  });

  it("allows submitting an empty message", async () => {
    const updatedState: RunState = {
      ...createInitialRunState(),
      turn: 1,
      messages: [
        { id: "1", role: "learner", kind: "learner", text: "(empty message)" },
        {
          id: "2",
          role: "tutor",
          kind: "redirect",
          text: "You submitted an empty message.",
        },
      ],
    };

    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        state: updatedState,
        problem: DEFAULT_PROBLEM,
        fallbackMode: false,
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(<HalvingRoom skipInitialFetch />);
    fireEvent.click(screen.getByRole("button", { name: /^Send$/i }));

    await waitFor(() => {
      expect(screen.getByText(/Turn 2 of 3/i)).toBeInTheDocument();
      expect(screen.getByText(/This used a turn, not a hint\./i)).toBeInTheDocument();
    });
  });

  it("renders reveal stepper on completion and resets on Start New Run", async () => {
    const trace = runBinarySearch(DEFAULT_PROBLEM.array, DEFAULT_PROBLEM.target);
    const completedState: RunState = {
      ...createInitialRunState(),
      turn: 1,
      status: "completed",
      label: "Demonstrated Understanding",
      messages: [
        { id: "1", role: "learner", kind: "learner", text: "full trace" },
        {
          id: "2",
          role: "tutor",
          kind: "summary",
          text: "Great work.",
          label: "Demonstrated Understanding",
          evidence: "You traced every step accurately.",
          nextStep: "Try an absent target.",
        },
      ],
    };

    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        state: createInitialRunState(),
        problem: DEFAULT_PROBLEM,
        fallbackMode: false,
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(
      <HalvingRoom
        skipInitialFetch
        initialState={completedState}
        initialRevealTrace={trace}
      />
    );

    expect(
      screen.getByLabelText("Binary search trace reveal")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Demonstrated Understanding")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Start New Run/i }));

    await waitFor(() => {
      expect(screen.getByText(/Turn 1 of 3/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /^Send$/i })).toBeInTheDocument();
    });
  });

  it("satisfies core accessibility requirements (label, empty initial value, skip link, aria-live, focus after reset)", async () => {
    const trace = runBinarySearch(DEFAULT_PROBLEM.array, DEFAULT_PROBLEM.target);
    const completedState: RunState = {
      ...createInitialRunState(),
      turn: 1,
      status: "completed",
      label: "Demonstrated Understanding",
      messages: [
        { id: "1", role: "learner", kind: "learner", text: "full trace" },
        {
          id: "2",
          role: "tutor",
          kind: "summary",
          text: "Great work.",
          label: "Demonstrated Understanding",
          evidence: "You traced every step accurately.",
          nextStep: "Try an absent target.",
        },
      ],
    };

    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        state: createInitialRunState(),
        problem: DEFAULT_PROBLEM,
        fallbackMode: false,
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const { unmount } = render(<HalvingRoom skipInitialFetch />);

    // Skip link & main landmark
    const skipLink = screen.getByRole("link", { name: /Skip to main content/i });
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(screen.getByRole("main")).toHaveAttribute("id", "main-content");

    // Textarea has accessible label and starts empty
    const textarea = screen.getByLabelText(/Explain how Binary Search finds 31/i);
    expect(textarea).toHaveValue("");

    // aria-live="polite" region present
    const liveRegion = document.querySelector('[aria-live="polite"]');
    expect(liveRegion).not.toBeNull();

    unmount();

    // Focus returns to composer after Start New Run
    render(
      <HalvingRoom
        skipInitialFetch
        initialState={completedState}
        initialRevealTrace={trace}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: /Start New Run/i }));

    await waitFor(() => {
      const resetTextarea = screen.getByLabelText(
        /Explain how Binary Search finds 31/i
      );
      expect(document.activeElement).toBe(resetTextarea);
    });
  });
});
