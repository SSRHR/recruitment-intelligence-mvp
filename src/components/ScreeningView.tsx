import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Copy, Download, Eye, EyeOff, Loader2 } from "lucide-react";
import type {
  CandidateScorecard,
  Recommendation,
  SourcingPlan,
} from "../../shared/types.ts";
import { SAMPLE_ROLES } from "../data/samples.ts";
import { formatScreeningNoteMarkdown, triggerDownload } from "../utils/export.ts";
import { redactPII } from "../utils/pii.ts";
import { FileDropzone } from "./FileDropzone.tsx";
import { APPLE_EASE, APPLE_SPRING, AnimatedScore, CriterionBar } from "./MotionPrimitives.tsx";

interface ScreeningViewProps {
  plan: SourcingPlan | null;
  jdText: string;
  activeSampleId: string;
  candidateLabel: string;
  setCandidateLabel: (val: string) => void;
  candidateText: string;
  setCandidateText: (val: string) => void;
  piiRedactionEnabled: boolean;
  setPiiRedactionEnabled: (val: boolean) => void;
  scorecard: CandidateScorecard | null;
  onRunScreen: (processedText: string, redactedCount: number) => Promise<void>;
  isScreening: boolean;
  error: string | null;
  onSaveAuditEntry: (humanDecision: Recommendation, recruiterNote: string) => void;
  onGoToSourcing: () => void;
  onGoToAudit: () => void;
  lastSavedId: string | null;
}

const RECOMMENDATION_STYLES: Record<Recommendation, string> = {
  Advance: "text-emerald-800 bg-emerald-50 border-emerald-200",
  Hold: "text-amber-800 bg-amber-50 border-amber-200",
  Reject: "text-red-800 bg-red-50 border-red-200",
};

const RECOMMENDATION_TEXT: Record<Recommendation, string> = {
  Advance: "text-emerald-700",
  Hold: "text-amber-700",
  Reject: "text-red-700",
};

export function ScreeningView({
  plan,
  activeSampleId,
  candidateLabel,
  setCandidateLabel,
  candidateText,
  setCandidateText,
  piiRedactionEnabled,
  setPiiRedactionEnabled,
  scorecard,
  onRunScreen,
  isScreening,
  error,
  onSaveAuditEntry,
  onGoToSourcing,
  onGoToAudit,
  lastSavedId,
}: ScreeningViewProps) {
  const [showRedactedPreview, setShowRedactedPreview] = useState(false);
  const [humanDecision, setHumanDecision] = useState<Recommendation | null>(null);
  const [recruiterNote, setRecruiterNote] = useState("");
  const [copiedNote, setCopiedNote] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isScreening) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isScreening]);

  const redaction = useMemo(() => redactPII(candidateText), [candidateText]);
  const effectiveHumanDecision: Recommendation =
    humanDecision || scorecard?.aiRecommendation || "Hold";

  const matchedSampleRole = useMemo(
    () => SAMPLE_ROLES.find((r) => r.id === activeSampleId) || SAMPLE_ROLES[0],
    [activeSampleId]
  );

  const handleScreenSubmit = async () => {
    setHumanDecision(null);
    setRecruiterNote("");
    setJustSaved(false);
    const textToSend = piiRedactionEnabled ? redaction.redactedText : candidateText;
    const countSent = piiRedactionEnabled ? redaction.totalRedacted : 0;
    await onRunScreen(textToSend, countSent);
  };

  const handleSave = () => {
    if (!scorecard) return;
    onSaveAuditEntry(effectiveHumanDecision, recruiterNote);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 3000);
  };

  const handleCopyMarkdown = async () => {
    if (!scorecard) return;
    const md = formatScreeningNoteMarkdown(
      plan,
      candidateLabel,
      scorecard,
      effectiveHumanDecision,
      recruiterNote
    );
    try {
      await navigator.clipboard.writeText(md);
      setCopiedNote(true);
      window.setTimeout(() => setCopiedNote(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownloadJson = () => {
    if (!scorecard) return;
    const slug = (candidateLabel || "candidate").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    triggerDownload(
      `screening-note-${slug}.json`,
      JSON.stringify(
        {
          roleTitle: plan?.roleTitle || "Unspecified Role",
          candidateLabel: candidateLabel || "Unnamed Candidate",
          humanDecision: effectiveHumanDecision,
          recruiterNote,
          scorecard,
        },
        null,
        2
      ),
      "application/json"
    );
  };

  if (!plan) {
    return (
      <section className="deck-sheet p-10 max-w-2xl">
        <h1 className="text-xl font-semibold text-[#1D1D1F] mb-2">
          Generate a sourcing plan first
        </h1>
        <p className="text-sm text-[#6E6E73] leading-relaxed mb-6">
          Candidate screening scores strictly against the 6-criteria weighted rubric and must-haves created from your job description. Create a sourcing plan to lock in your rubric, then return here to evaluate profiles.
        </p>
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          transition={APPLE_SPRING}
          onClick={onGoToSourcing}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] rounded-full hover:bg-[#173B5E] transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Go to Sourcing Plan
        </motion.button>
      </section>
    );
  }

  const isOverride = Boolean(scorecard && effectiveHumanDecision !== scorecard.aiRecommendation);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Input Column */}
      <section className="lg:col-span-5 deck-sheet p-7">
        <div className="pb-4 mb-5 border-b border-slate-100">
          <div className="text-xs text-slate-500">Active rubric</div>
          <div className="flex items-baseline justify-between gap-3 mt-0.5">
            <h1 className="text-lg font-semibold text-slate-900 truncate">
              {plan.roleTitle}
            </h1>
            <button
              type="button"
              onClick={onGoToSourcing}
              className="text-xs font-medium text-[#0F2942] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Edit Rubric
            </button>
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {plan.rubric.length} criteria · {plan.rubric.reduce((s, r) => s + r.weight, 0)}% total weight · {plan.mustHaves.length} must-haves
          </div>
        </div>

        {/* Sample Candidate Quick-Loaders */}
        <div className="mb-5">
          <div className="text-xs font-medium text-slate-500 mb-2">
            Load sample candidate profile
          </div>
          <div className="flex flex-wrap gap-2">
            {matchedSampleRole.candidates.map((cand) => {
              const isActive = candidateLabel === cand.label;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => {
                    setCandidateLabel(cand.label);
                    setCandidateText(cand.profileText);
                    setHumanDecision(null);
                    setRecruiterNote("");
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "bg-[#0F2942] text-white border-[#0F2942]"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {cand.fitHint}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-4">
          <label htmlFor="cand-label" className="block text-xs font-medium text-slate-700 mb-1.5">
            Candidate reference ID or label
          </label>
          <input
            id="cand-label"
            type="text"
            value={candidateLabel}
            onChange={(e) => setCandidateLabel(e.target.value)}
            placeholder="e.g. Candidate A (REF-1042)"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F2942]"
          />
        </div>

        <div className="mb-4">
          <FileDropzone
            label="Upload resume (PDF, Word .docx, or .txt)"
            helperText="Extracts text locally for PII preview before screening · Max 10 MB"
            disabled={isScreening}
            onTextExtracted={(extracted, filename) => {
              setCandidateText(extracted);
              setHumanDecision(null);
              setRecruiterNote("");
              if (!candidateLabel.trim()) {
                const cleanLabel = filename
                  .replace(/\.(pdf|docx|txt|md)$/i, "")
                  .replace(/[_-]+/g, " ")
                  .trim();
                if (cleanLabel) setCandidateLabel(cleanLabel);
              }
            }}
          />
        </div>

        <div className="mb-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label htmlFor="cand-textarea" className="text-xs font-medium text-slate-700">
              Candidate profile or resume text
            </label>
            <span className="text-xs text-slate-500 tabular-nums">
              {candidateText.length.toLocaleString()} chars
            </span>
          </div>
          {showRedactedPreview && piiRedactionEnabled ? (
            <div className="w-full min-h-[260px] max-h-[420px] overflow-y-auto px-3.5 py-3 text-xs font-mono leading-relaxed bg-[#F6F7F9] border border-slate-200 rounded-lg text-slate-700 whitespace-pre-wrap">
              {redaction.redactedText || "Paste a candidate profile to preview scrubbed output."}
            </div>
          ) : (
            <textarea
              id="cand-textarea"
              value={candidateText}
              onChange={(e) => setCandidateText(e.target.value)}
              rows={12}
              placeholder="Paste LinkedIn text, resume excerpt, or screening profile..."
              className="w-full px-3.5 py-3 text-sm leading-relaxed bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F2942] resize-y"
            />
          )}
        </div>

        {/* PII Scrubbing Control */}
        <div className="mb-5 p-3.5 bg-[#F6F7F9] border border-slate-200 rounded-lg space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={piiRedactionEnabled}
                onChange={(e) => setPiiRedactionEnabled(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 accent-[#0F2942] cursor-pointer"
              />
              Scrub PII before calling Gemini
            </label>
            {piiRedactionEnabled && candidateText.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setShowRedactedPreview((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
              >
                {showRedactedPreview ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Edit Raw
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Preview Scrubbed
                  </>
                )}
              </button>
            )}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {piiRedactionEnabled ? (
              redaction.totalRedacted > 0 ? (
                <span>
                  Detected {redaction.totalRedacted} identifier(s) to mask (
                  {[
                    redaction.breakdown.emails > 0 ? `${redaction.breakdown.emails} email` : "",
                    redaction.breakdown.phones > 0 ? `${redaction.breakdown.phones} phone` : "",
                    redaction.breakdown.urls > 0 ? `${redaction.breakdown.urls} URL` : "",
                    redaction.breakdown.candidateHeaders > 0
                      ? `${redaction.breakdown.candidateHeaders} header`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  )
                </span>
              ) : (
                <span>Emails, phone numbers, personal URLs, and Name headers are masked client-side.</span>
              )
            ) : (
              <span>Redaction paused. Raw text will be submitted directly.</span>
            )}
          </div>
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
          onClick={handleScreenSubmit}
          disabled={isScreening || candidateText.trim().length < 40}
          className="w-full flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] rounded-full hover:bg-[#173B5E] shadow-[0_1px_2px_rgba(15,41,66,0.2)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
        >
          {isScreening ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span className="tabular-nums">
                Scoring Against Rubric ({elapsedSec}s)
              </span>
            </>
          ) : (
            "Run Evidence Screen"
          )}
        </motion.button>
      </section>

      {/* Right Scorecard Output Column */}
      <section className="lg:col-span-7 deck-sheet p-7 min-h-[540px]">
        {!scorecard && !isScreening && (
          <div className="h-full min-h-[460px] flex flex-col items-start justify-center max-w-lg py-12">
            <h2 className="text-lg font-semibold text-slate-900 mb-2">
              Evidence-based scorecard appears here
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              Paste a candidate profile (or pick a sample fit tier on the left) to run a strict weighted screen against your 6 rubric criteria. Every verbatim quote returned by Gemini is checked client/server-side against the source profile.
            </p>
            <div className="space-y-2 text-xs text-slate-500">
              <div>01. Weighted score out of 100 computed deterministically from 6 criteria</div>
              <div>02. Exact verbatim quotes verified against the candidate profile</div>
              <div>03. Clear gaps, risks, and four gap-targeted call questions</div>
              <div>04. Human Advance / Hold / Reject override saved to Calibration &amp; Audit</div>
            </div>
          </div>
        )}

        {isScreening && (
          <div className="space-y-6 py-4" aria-busy="true">
            <div className="flex items-center justify-between border-b border-slate-100 pb-6">
              <div className="space-y-2 w-2/3">
                <div className="h-5 w-40 bg-slate-100 rounded animate-pulse" />
                <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
              </div>
              <div className="h-14 w-24 bg-slate-100 rounded animate-pulse" />
            </div>
            <div className="space-y-3 border-b border-slate-100 pb-6">
              <div className="h-4 w-48 bg-slate-100 rounded animate-pulse" />
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-11 w-full bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
            <div className="space-y-3">
              <div className="h-4 w-40 bg-slate-100 rounded animate-pulse" />
              <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
              <div className="h-16 w-full bg-slate-100 rounded animate-pulse" />
            </div>
          </div>
        )}

        {scorecard && !isScreening && (
          <motion.div
            key={scorecard.screenedAt}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: APPLE_EASE }}
            className="space-y-8"
          >
            {/* Top Scorecard Summary Band */}
            <header className="pb-6 border-b border-slate-900/[0.07]">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                    <span className="font-medium text-[#1D1D1F]">
                      {candidateLabel || "Unnamed Candidate"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Confidence: {scorecard.confidenceLevel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {scorecard.verifiedQuoteCount}/{scorecard.totalQuoteCount} quotes verified
                    </span>
                    {scorecard.piiRedactedCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {scorecard.piiRedactedCount} PII masked
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-[#1D1D1F] leading-snug">
                    {scorecard.executiveSummary}
                  </h2>
                  <p className="text-xs text-[#6E6E73] leading-relaxed">
                    {scorecard.recommendationRationale}
                  </p>
                </div>

                {/* Animated Score & AI Recommendation */}
                <div className="sm:text-right shrink-0 space-y-1.5">
                  <div className="text-xs text-[#6E6E73]">Strict match score</div>
                  <div className="text-5xl font-semibold tracking-tight text-[#1D1D1F] tabular-nums leading-none">
                    <AnimatedScore value={scorecard.overallScore} />
                    <span className="text-base font-normal text-slate-400">/100</span>
                  </div>
                  <div
                    className={`text-xs font-semibold pt-1 ${
                      RECOMMENDATION_TEXT[scorecard.aiRecommendation]
                    }`}
                  >
                    AI recommends: {scorecard.aiRecommendation}
                  </div>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedNote ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Note Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Screening Note
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
              </div>
            </header>

            {/* Human Recruiter Final Decision & Audit Save */}
            <div className="p-4 bg-[#F6F7F9] border border-slate-200 rounded-lg space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Recruiter Final Decision
                  </h3>
                  <p className="text-xs text-slate-500">
                    AI assists with evidence extraction; the human recruiter owns the final call.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
                  {(["Advance", "Hold", "Reject"] as Recommendation[]).map((choice) => {
                    const active = effectiveHumanDecision === choice;
                    return (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setHumanDecision(choice)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? RECOMMENDATION_STYLES[choice] + " border"
                            : "text-slate-600 hover:text-slate-900 border border-transparent"
                        }`}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>
              </div>

              {isOverride && (
                <div className="text-xs font-medium text-amber-800">
                  Override flagged: Recruiter selected {effectiveHumanDecision} vs AI recommendation {scorecard.aiRecommendation}. Add a short note for calibration.
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={recruiterNote}
                  onChange={(e) => setRecruiterNote(e.target.value)}
                  placeholder="Optional calibration note (e.g. 'Strong systems depth offsets lack of UPI rail exposure')"
                  className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F2942]"
                />
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#173B5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {justSaved ? "Saved to Audit Log" : "Save Decision"}
                </button>
              </div>
              {lastSavedId && justSaved && (
                <div className="flex items-center justify-between text-xs text-emerald-700 pt-1">
                  <span className="font-mono">Recorded {lastSavedId}</span>
                  <button
                    type="button"
                    onClick={onGoToAudit}
                    className="font-medium underline cursor-pointer"
                  >
                    Open Calibration &amp; Audit
                  </button>
                </div>
              )}
            </div>

            {/* 6-Criteria Breakdown Table */}
            <div className="pb-8 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                01. Six-Criteria Weighted Score Breakdown
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-2.5 pr-4">Criterion</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 pr-3 text-right">Score</th>
                      <th className="py-2.5 text-right">Weighted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {scorecard.criteriaScores.map((c, idx) => (
                      <tr key={c.criterionId} className="align-top">
                        <td className="py-3.5 pr-4">
                          <div className="font-medium text-[#1D1D1F]">{c.criterion}</div>
                          <CriterionBar
                            ratio={c.score / 5}
                            status={c.status}
                            delay={idx * 0.06}
                          />
                          <div className="text-xs text-[#6E6E73] mt-2 leading-relaxed">
                            {c.assessment}
                          </div>
                          {c.evidenceQuote ? (
                            <blockquote className="mt-2 px-3 py-2 deck-inset text-xs text-[#1D1D1F] leading-relaxed">
                              &ldquo;{c.evidenceQuote}&rdquo;
                              <span className="ml-2 text-[#6E6E73]">
                                ({c.quoteVerified ? "verified verbatim" : "verify in source"})
                              </span>
                            </blockquote>
                          ) : (
                            <div className="mt-1.5 text-xs text-slate-400">
                              No direct quote found in profile.
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 pr-3 whitespace-nowrap text-xs font-medium">
                          <span
                            className={
                              c.status === "Strong"
                                ? "text-emerald-700"
                                : c.status === "Partial"
                                ? "text-amber-700"
                                : "text-red-700"
                            }
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="py-3.5 pr-3 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                          {c.score}/5
                        </td>
                        <td className="py-3.5 text-right font-mono text-xs tabular-nums text-slate-900 whitespace-nowrap">
                          {c.weightedPoints}/{c.weight}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Quoted Evidence for Strong Matches */}
            <div className="pb-8 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                02. Quoted Evidence for Strong Matches
              </h3>
              {scorecard.strongMatches.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No strong direct evidence quotes were verified for this profile.
                </p>
              ) : (
                <ul className="space-y-4">
                  {scorecard.strongMatches.map((m, idx) => (
                    <li key={idx} className="space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">
                          {m.requirement}
                        </span>
                        <span className="text-xs text-slate-500">
                          {m.quoteVerified ? "Verified verbatim" : "Manual check advised"}
                        </span>
                      </div>
                      <blockquote className="px-3.5 py-2.5 bg-[#F6F7F9] rounded-lg text-xs text-slate-800 leading-relaxed">
                        &ldquo;{m.verbatimQuote}&rdquo;
                      </blockquote>
                      <p className="text-xs text-slate-600">{m.whyItMatters}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Clear Gaps & Risks */}
            <div className="pb-8 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                03. Clear Gaps &amp; Risks
              </h3>
              <ul className="divide-y divide-slate-100">
                {scorecard.gapsAndRisks.map((g, idx) => (
                  <li key={idx} className="py-3 first:pt-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900">{g.gap}</span>
                      <span
                        className={`text-xs font-medium ${
                          g.severity === "High"
                            ? "text-red-700"
                            : g.severity === "Moderate"
                            ? "text-amber-700"
                            : "text-slate-600"
                        }`}
                      >
                        {g.severity} risk
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {g.impact}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            {/* Four Gap-Targeted Screening Questions */}
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                04. Four Gap-Targeted Screening Questions
              </h3>
              <ol className="divide-y divide-slate-100">
                {scorecard.gapQuestions.map((q, idx) => (
                  <li key={idx} className="py-3.5 first:pt-0">
                    <div className="flex gap-3">
                      <span className="font-mono text-xs text-slate-400 tabular-nums pt-0.5 shrink-0">
                        0{idx + 1}.
                      </span>
                      <div className="space-y-1">
                        <div className="text-xs text-slate-500">
                          Targets: {q.targetGap}
                        </div>
                        <p className="text-sm font-medium text-slate-900 leading-snug">
                          {q.question}
                        </p>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Listen for: {q.whatToListenFor}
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
