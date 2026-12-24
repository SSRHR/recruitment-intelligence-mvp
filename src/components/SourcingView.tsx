import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Copy, Loader2 } from "lucide-react";
import type { RubricItem, SourcingPlan } from "../../shared/types.ts";
import { SAMPLE_ROLES } from "../data/samples.ts";
import { FileDropzone } from "./FileDropzone.tsx";
import { APPLE_EASE, APPLE_SPRING } from "./MotionPrimitives.tsx";

interface SourcingViewProps {
  jdText: string;
  setJdText: (val: string) => void;
  roleHint: string;
  setRoleHint: (val: string) => void;
  marketHint: string;
  setMarketHint: (val: string) => void;
  activeSampleId: string;
  onSelectSample: (sampleId: string) => void;
  plan: SourcingPlan | null;
  onGeneratePlan: () => Promise<void>;
  isGenerating: boolean;
  error: string | null;
  onUpdateRubricWeight: (criterionId: string, weight: number) => void;
  onNormalizeWeights: () => void;
  onProceedToScreen: () => void;
}

export function SourcingView({
  jdText,
  setJdText,
  roleHint,
  setRoleHint,
  marketHint,
  setMarketHint,
  activeSampleId,
  onSelectSample,
  plan,
  onGeneratePlan,
  isGenerating,
  error,
  onUpdateRubricWeight,
  onNormalizeWeights,
  onProceedToScreen,
}: SourcingViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isGenerating]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }
  };

  const totalWeight = plan ? plan.rubric.reduce((sum, item) => sum + item.weight, 0) : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Input Column */}
      <section className="lg:col-span-5 deck-sheet p-7">
        <div className="flex items-baseline justify-between gap-4 mb-1">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Job Description Input
          </h1>
          <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
            {jdText.length.toLocaleString()} chars
          </span>
        </div>
        <p className="text-sm text-slate-600 mb-5 leading-relaxed">
          Paste a raw JD to extract must-haves, platform-ready boolean queries, a weighted 6-criteria rubric, and first-call questions.
        </p>

        {/* Sample Selector */}
        <div className="mb-5 pb-5 border-b border-slate-100">
          <div className="text-xs font-medium text-slate-500 mb-2">
            Load sample role
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_ROLES.map((sample) => {
              const isSelected = activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSelectSample(sample.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F2942] ${
                    isSelected
                      ? "bg-[#0F2942] text-white border-[#0F2942]"
                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  {sample.title}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <label htmlFor="role-hint" className="block text-xs font-medium text-slate-700 mb-1.5">
              Role title (optional)
            </label>
            <input
              id="role-hint"
              type="text"
              value={roleHint}
              onChange={(e) => setRoleHint(e.target.value)}
              placeholder="e.g. Senior Backend Engineer"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F2942]"
            />
          </div>
          <div>
            <label htmlFor="market-hint" className="block text-xs font-medium text-slate-700 mb-1.5">
              Location / market (optional)
            </label>
            <input
              id="market-hint"
              type="text"
              value={marketHint}
              onChange={(e) => setMarketHint(e.target.value)}
              placeholder="e.g. Bengaluru / Hybrid"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F2942]"
            />
          </div>
        </div>

        <div className="mb-4">
          <FileDropzone
            label="Upload JD file (PDF, Word .docx, or .txt)"
            helperText="Drag & drop or click to extract text into the box below · Max 10 MB"
            disabled={isGenerating}
            onTextExtracted={(extracted, filename) => {
              setJdText(extracted);
              if (!roleHint.trim()) {
                const cleanTitle = filename
                  .replace(/\.(pdf|docx|txt|md)$/i, "")
                  .replace(/[_-]+/g, " ")
                  .trim();
                if (cleanTitle) setRoleHint(cleanTitle);
              }
            }}
          />
        </div>

        <div className="mb-5">
          <label htmlFor="jd-textarea" className="block text-xs font-medium text-slate-700 mb-1.5">
            Raw job description
          </label>
          <textarea
            id="jd-textarea"
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            rows={12}
            placeholder="Paste the full job description or upload a PDF/Word file above..."
            className="w-full px-3.5 py-3 text-sm leading-relaxed bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F2942] resize-y"
          />
        </div>

        {error && (
          <div className="mb-4 px-3.5 py-2.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {error}
          </div>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          transition={APPLE_SPRING}
          onClick={onGeneratePlan}
          disabled={isGenerating || jdText.trim().length < 40}
          className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] rounded-full hover:bg-[#173B5E] shadow-[0_1px_2px_rgba(15,41,66,0.2)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="tabular-nums">
                Building Sourcing Plan ({elapsedSec}s)
              </span>
            </>
          ) : (
            "Generate Sourcing Plan"
          )}
        </motion.button>
      </section>

      {/* Right Output Column */}
      <section className="lg:col-span-7 deck-sheet p-7 min-h-[540px]">
        {!plan && !isGenerating && (
          <div className="h-full min-h-[460px] flex flex-col items-start justify-center max-w-lg py-12">
            <h2 className="text-lg font-semibold text-slate-900 mb-2">
              Sourcing plan output appears here
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Select a sample role on the left or paste your own job description, then generate the plan. You will get must-haves, nice-to-haves, three platform-specific boolean queries, an editable 6-criteria weighted rubric, and five first-call questions.
            </p>
            <div className="space-y-2 text-xs text-slate-500">
              <div>01. Must-haves and nice-to-haves with concrete profile signals</div>
              <div>02. LinkedIn, Naukri, and Google X-ray boolean search strings</div>
              <div>03. 6-criteria weighted screening rubric summing to 100%</div>
              <div>04. Five first-call questions with strong-answer hints</div>
            </div>
          </div>
        )}

        {isGenerating && (
          <div className="space-y-6 py-4" aria-busy="true">
            <div className="space-y-2 border-b border-slate-100 pb-6">
              <div className="h-6 w-2/3 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-1/2 bg-slate-100 rounded animate-pulse" />
              <div className="h-4 w-full bg-slate-100 rounded animate-pulse mt-3" />
            </div>
            <div className="grid grid-cols-2 gap-6 border-b border-slate-100 pb-6">
              <div className="space-y-2">
                <div className="h-4 w-28 bg-slate-100 rounded animate-pulse" />
                <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
                <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
              </div>
              <div className="space-y-2">
                <div className="h-4 w-28 bg-slate-100 rounded animate-pulse" />
                <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
                <div className="h-12 w-full bg-slate-100 rounded animate-pulse" />
              </div>
            </div>
            <div className="space-y-3">
              <div className="h-4 w-44 bg-slate-100 rounded animate-pulse" />
              <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
              <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
              <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
            </div>
          </div>
        )}

        {plan && !isGenerating && (
          <motion.div
            key={plan.generatedAt}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: APPLE_EASE }}
            className="space-y-8"
          >
            {/* Plan Header */}
            <header className="pb-6 border-b border-slate-200">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900 text-balance">
                    {plan.roleTitle}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{plan.seniority}</span>
                    <span aria-hidden="true">·</span>
                    <span>{plan.locationOrMode}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {plan.mustHaves.length} must-haves
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">6 rubric criteria</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onProceedToScreen}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#173B5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Screen Candidate
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              {plan.summary && (
                <p className="mt-4 text-sm text-slate-600 leading-relaxed max-w-3xl">
                  {plan.summary}
                </p>
              )}
            </header>

            {/* Must-Haves & Nice-to-Haves */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pb-8 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  01. Must-Have Requirements
                </h3>
                <ul className="space-y-3.5">
                  {plan.mustHaves.map((item, idx) => (
                    <li key={idx} className="text-sm">
                      <div className="font-medium text-slate-900 leading-snug">
                        {item.requirement}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        Signal: {item.evidenceSignal}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-3">
                  02. Nice-to-Have Differentiators
                </h3>
                <ul className="space-y-3.5">
                  {plan.niceToHaves.map((item, idx) => (
                    <li key={idx} className="text-sm">
                      <div className="font-medium text-slate-900 leading-snug">
                        {item.requirement}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        Upside: {item.upside}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Boolean Search Strings */}
            <div className="pb-8 border-b border-slate-200">
              <div className="flex items-baseline justify-between gap-4 mb-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  03. Boolean Search Strings
                </h3>
                <span className="text-xs text-slate-500">
                  LinkedIn · Naukri · Google X-ray
                </span>
              </div>
              <div className="space-y-5">
                {plan.booleanStrings.map((b) => {
                  const copyId = `bool-${b.platform}`;
                  const isCopied = copiedKey === copyId;
                  return (
                    <div key={b.platform} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-xs font-semibold text-slate-800">
                          {b.platform}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(copyId, b.query)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-3.5 bg-[#F6F7F9] border border-slate-200 rounded-lg font-mono text-xs text-slate-800 leading-relaxed whitespace-pre-wrap break-words select-all">
                        {b.query}
                      </pre>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {b.notes}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 6-Criteria Weighted Rubric */}
            <div className="pb-8 border-b border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    04. Six-Criteria Weighted Screening Rubric
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Adjust weights before screening to reflect hiring manager priorities.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`text-xs font-medium tabular-nums ${
                      totalWeight === 100 ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    Total: {totalWeight}%
                  </span>
                  {totalWeight !== 100 && (
                    <button
                      type="button"
                      onClick={onNormalizeWeights}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Rebalance to 100%
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pr-4">Criterion</th>
                      <th className="py-2.5 pr-4">Strong Signal (4–5/5)</th>
                      <th className="py-2.5 pr-4">Red Flag (0–2/5)</th>
                      <th className="py-2.5 text-right w-24">Weight</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {plan.rubric.map((item: RubricItem) => (
                      <tr key={item.id} className="align-top">
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {item.criterion}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-600 leading-relaxed">
                          {item.strongSignal}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-500 leading-relaxed">
                          {item.redFlag}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              min={1}
                              max={90}
                              value={item.weight}
                              aria-label={`Weight for ${item.criterion}`}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(90, Number(e.target.value) || 1));
                                onUpdateRubricWeight(item.id, val);
                              }}
                              className="w-14 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:border-[#0F2942]"
                            />
                            <span className="text-xs text-slate-500">%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Five First-Call Questions */}
            <div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  05. Five First-Call Screening Questions
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    handleCopy(
                      "questions-all",
                      plan.firstCallQuestions
                        .map(
                          (q, i) =>
                            `${i + 1}. ${q.question}\n   Evaluates: ${q.evaluates}\n   Strong answer: ${q.strongAnswerHint}`
                        )
                        .join("\n\n")
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedKey === "questions-all" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Questions
                    </>
                  )}
                </button>
              </div>
              <ol className="divide-y divide-slate-100">
                {plan.firstCallQuestions.map((q, idx) => (
                  <li key={idx} className="py-3.5 first:pt-0">
                    <div className="flex gap-3">
                      <span className="font-mono text-xs text-slate-400 tabular-nums pt-0.5 shrink-0">
                        0{idx + 1}.
                      </span>
                      <div className="space-y-1">
                        <p className="text-sm font-medium text-slate-900 leading-snug">
                          {q.question}
                        </p>
                        <p className="text-xs text-slate-500">
                          Evaluates: {q.evaluates}
                        </p>
                        <p className="text-xs text-slate-600">
                          Strong answer: {q.strongAnswerHint}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </motion.div>
        )}
      </section>
    </div>
  );
}
