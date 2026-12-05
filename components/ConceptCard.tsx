"use client";

import { useState } from "react";
import { CONCEPT_CARD } from "@/lib/problem";

export function ConceptCard() {
  const [conceptOpen, setConceptOpen] = useState(false);

  return (
    <div className="glass-panel p-4">
      <button
        type="button"
        onClick={() => setConceptOpen((v) => !v)}
        aria-expanded={conceptOpen}
        className="flex w-full min-h-[44px] items-center justify-between text-left text-sm font-semibold text-[#E8ECF5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4] rounded-lg px-2"
      >
        <span>Concept Card: {CONCEPT_CARD.title}</span>
        <span className="font-mono text-xs text-[#5EEAD4]">
          {conceptOpen ? "Hide" : "Show"}
        </span>
      </button>

      {conceptOpen && (
        <div className="mt-3 space-y-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-[#A7B1C7]">
          <p className="text-[#E8ECF5]">{CONCEPT_CARD.learningObjective}</p>
          <div>
            <h3 className="font-semibold text-[#E8ECF5] mb-1">Algorithm</h3>
            <ol className="list-decimal list-inside space-y-1">
              {CONCEPT_CARD.algorithmSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>
          <div>
            <h3 className="font-semibold text-[#E8ECF5] mb-1">Key Points</h3>
            <ul className="list-disc list-inside space-y-1">
              {CONCEPT_CARD.keyPoints.map((kp, i) => (
                <li key={i}>{kp}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-[#E8ECF5] mb-1">
              What to Include in Your Explanation
            </h3>
            <ul className="list-disc list-inside space-y-1">
              {CONCEPT_CARD.requiredLearnerItems.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
