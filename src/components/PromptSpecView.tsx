import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { SCREENING_SYSTEM_PROMPT, SOURCING_SYSTEM_PROMPT } from "../../shared/prompts.ts";

export function PromptSpecView() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="max-w-4xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Structured Prompt Specification
        </h1>
        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed max-w-2xl">
          These are the exact system instructions executed server-side via the Gemini Interactions API (with stateless processing and strict JSON schemas). Every score is recalculated deterministically on the server, and quotes are checked verbatim against the candidate profile.
        </p>
      </header>

      {/* Workflow Architecture Summary */}
      <section className="deck-sheet p-7">
        <h2 className="text-sm font-semibold text-[#1D1D1F] mb-4">
          End-to-End Recruiting Workflow Controls
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div className="space-y-1">
            <div className="font-medium text-[#1D1D1F]">01. Sourcing Plan Generation</div>
            <p className="text-xs text-[#6E6E73] leading-relaxed">
              Raw JD converts into must-haves, nice-to-haves, three platform booleans (LinkedIn, Naukri, Google X-ray), an editable 6-criteria weighted rubric summing to 100%, and five first-call questions.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[#1D1D1F]">02. Client-Side PII Scrubbing</div>
            <p className="text-xs text-[#6E6E73] leading-relaxed">
              Before screening, emails, phone numbers, personal URLs, and labeled contact headers are masked in the browser with an inspectable preview and count.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[#1D1D1F]">03. Defensible Quote Verification</div>
            <p className="text-xs text-[#6E6E73] leading-relaxed">
              Each rubric criterion is scored 0–5, weighted server-side out of 100, and paired with exact substrings verified directly against the candidate profile text.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[#1D1D1F]">04. Human Decision &amp; Calibration</div>
            <p className="text-xs text-[#6E6E73] leading-relaxed">
              The recruiter records the final Advance, Hold, or Reject call. Disagreements against the model are logged as overrides in the Calibration &amp; Audit view for ongoing rubric tuning.
            </p>
          </div>
        </div>
      </section>

      {/* Sourcing Prompt */}
      <section className="deck-sheet p-7 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#1D1D1F]">
              Sourcing Plan System Prompt
            </h2>
            <div className="text-xs text-[#6E6E73] mt-0.5">
              Client-side via VITE_GEMINI_API_KEY (or POST /api/sourcing-plan fallback) · Stateless (`store: false`)
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleCopy("sourcing", SOURCING_SYSTEM_PROMPT)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D1D1F] bg-[#F5F5F7] hover:bg-slate-200/70 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedId === "sourcing" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Prompt
              </>
            )}
          </button>
        </div>
        <pre className="p-4 deck-inset font-mono text-xs text-[#1D1D1F] leading-relaxed whitespace-pre-wrap">
          {SOURCING_SYSTEM_PROMPT}
        </pre>
      </section>

      {/* Screening Prompt */}
      <section className="deck-sheet p-7 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[#1D1D1F]">
              Evidence-Based Screening System Prompt
            </h2>
            <div className="text-xs text-[#6E6E73] mt-0.5">
              Client-side via VITE_GEMINI_API_KEY (or POST /api/screen-candidate fallback) · Stateless (`store: false`)
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleCopy("screening", SCREENING_SYSTEM_PROMPT)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D1D1F] bg-[#F5F5F7] hover:bg-slate-200/70 rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedId === "screening" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Prompt
              </>
            )}
          </button>
        </div>
        <pre className="p-4 deck-inset font-mono text-xs text-[#1D1D1F] leading-relaxed whitespace-pre-wrap">
          {SCREENING_SYSTEM_PROMPT}
        </pre>
      </section>
    </div>
  );
}
