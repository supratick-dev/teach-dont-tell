**Teach, Don't Tell** is a Socratic Binary Search tutor built around a strict separation of responsibilities: the AI reads and teaches, while deterministic application code decides.

When a learner explains how Binary Search finds `31` in `[3, 8, 12, 17, 23, 31, 38, 42, 56]`, Gemini (`responseSchema` JSON) extracts the learner's claimed bounds, midpoints, updates, and counts and drafts a Socratic response. Before anything reaches the learner, a grounding check discards unmentioned numbers, a real Binary Search engine grades all five required items, a pure state machine enforces the 3-turn and 2-hint limits and computes the mastery label, and a deterministic leak guard blocks premature answers.

In **The Halving Room** UI, pointers and half-elimination stay hidden until the run ends, culminating in an interactive step-by-step trace reveal and one grounded next step.
