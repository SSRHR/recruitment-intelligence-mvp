import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Download, Search, Trash2, X } from "lucide-react";
import type { AuditLogEntry, Recommendation } from "../../shared/types.ts";
import { exportAuditLogCsv, triggerDownload } from "../utils/export.ts";
import { APPLE_EASE, APPLE_SPRING } from "./MotionPrimitives.tsx";

interface CalibrationViewProps {
  entries: AuditLogEntry[];
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onGoToScreening: () => void;
}

const RECOMMENDATION_ORDER: Record<Recommendation, number> = {
  Reject: 0,
  Hold: 1,
  Advance: 2,
};

export function CalibrationView({
  entries,
  onDeleteEntry,
  onClearAll,
  onGoToScreening,
}: CalibrationViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "overrides" | "Advance" | "Hold" | "Reject">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const metrics = useMemo(() => {
    if (entries.length === 0) {
      return {
        total: 0,
        agreementRate: 0,
        overrides: 0,
        avgScore: 0,
        aiStricter: 0,
        aiLenient: 0,
      };
    }
    const overrides = entries.filter((e) => e.overrideFlag);
    const agreementRate = Math.round(((entries.length - overrides.length) / entries.length) * 100);
    const avgScore = Math.round(
      entries.reduce((sum, e) => sum + e.aiScore, 0) / entries.length
    );
    let aiStricter = 0;
    let aiLenient = 0;
    for (const e of overrides) {
      if (RECOMMENDATION_ORDER[e.humanDecision] > RECOMMENDATION_ORDER[e.aiRecommendation]) {
        aiStricter += 1;
      } else {
        aiLenient += 1;
      }
    }
    return {
      total: entries.length,
      agreementRate,
      overrides: overrides.length,
      avgScore,
      aiStricter,
      aiLenient,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (filterMode === "overrides" && !e.overrideFlag) return false;
      if (
        (filterMode === "Advance" || filterMode === "Hold" || filterMode === "Reject") &&
        e.humanDecision !== filterMode
      ) {
        return false;
      }
      if (!q) return true;
      return (
        e.roleTitle.toLowerCase().includes(q) ||
        e.candidateLabel.toLowerCase().includes(q) ||
        e.id.toLowerCase().includes(q) ||
        e.recruiterNote.toLowerCase().includes(q)
      );
    });
  }, [entries, filterMode, searchQuery]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) || null,
    [entries, selectedId]
  );

  const handleExportCsv = () => {
    const csv = exportAuditLogCsv(entries);
    triggerDownload("ssrs-recruitment-deck-audit-log.csv", csv, "text/csv;charset=utf-8;");
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Calibration &amp; Audit Log
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Every saved screening decision is stored locally in your browser so you can inspect AI-versus-recruiter agreement, review overrides, and export a structured audit trail.
          </p>
        </div>
        {entries.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                onClearAll();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-slate-200 rounded-lg hover:bg-red-50 hover:border-red-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              Clear Log
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {entries.length === 0 ? (
        <section className="deck-sheet p-10 max-w-2xl">
          <h2 className="text-lg font-semibold text-[#1D1D1F] mb-2">
            No screening decisions logged yet
          </h2>
          <p className="text-sm text-[#6E6E73] leading-relaxed mb-6">
            Run a candidate profile in the Candidate Screen view and save your final Advance, Hold, or Reject decision. Saved records appear here with PII scrubbing flags, quote-verification counts, and override calibration metrics.
          </p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            transition={APPLE_SPRING}
            onClick={onGoToScreening}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] rounded-full hover:bg-[#173B5E] transition-colors cursor-pointer whitespace-nowrap"
          >
            Run First Screen
          </motion.button>
        </section>
      ) : (
        <>
          {/* 4-Column Quiet Summary Strip */}
          <section className="deck-sheet grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-900/[0.06]">
            <div className="p-5">
              <div className="text-xs text-slate-500">Decisions logged</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {metrics.total}
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">AI / recruiter agreement</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {metrics.agreementRate}%
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Human overrides</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {metrics.overrides}
              </div>
              {metrics.overrides > 0 && (
                <div className="text-xs text-slate-500 mt-1 tabular-nums">
                  {metrics.aiStricter} AI stricter · {metrics.aiLenient} AI lenient
                </div>
              )}
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Average AI score</div>
              <div className="text-2xl font-semibold text-slate-900 tabular-nums mt-1">
                {metrics.avgScore}
                <span className="text-sm font-normal text-slate-400">/100</span>
              </div>
            </div>
          </section>

          {/* Search & Segmented Filter */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
              {(
                [
                  ["all", "All"],
                  ["overrides", "Overrides"],
                  ["Advance", "Advance"],
                  ["Hold", "Hold"],
                  ["Reject", "Reject"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilterMode(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === key
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter role, ref ID, or note..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F2942]"
              />
            </div>
          </div>

          {/* Audit Table + Optional Detail Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section
              className={`${
                selectedEntry ? "lg:col-span-7" : "lg:col-span-12"
              } deck-sheet overflow-hidden transition-all duration-300`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#F6F7F9] text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Candidate / Role</th>
                      <th className="py-3 px-3">PII</th>
                      <th className="py-3 px-3 text-right">Score</th>
                      <th className="py-3 px-3">AI Rec</th>
                      <th className="py-3 px-3">Human</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredEntries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 px-4 text-center text-slate-500">
                          No entries match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredEntries.map((entry) => {
                        const isSelected = selectedEntry?.id === entry.id;
                        return (
                          <tr
                            key={entry.id}
                            onClick={() => setSelectedId(isSelected ? null : entry.id)}
                            className={`transition-colors cursor-pointer ${
                              isSelected ? "bg-slate-50" : "hover:bg-slate-50/70"
                            }`}
                          >
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-900">
                                {entry.candidateLabel}
                              </div>
                              <div className="text-slate-500 mt-0.5 truncate max-w-[240px]">
                                {entry.roleTitle} ·{" "}
                                {new Date(entry.timestamp).toLocaleDateString()}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                              {entry.piiRedacted ? `${entry.piiCount} masked` : "Raw"}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {entry.aiScore}/100
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                              {entry.aiRecommendation}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-900">
                              {entry.humanDecision}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={
                                  entry.overrideFlag
                                    ? "font-medium text-amber-700"
                                    : "text-slate-500"
                                }
                              >
                                {entry.overrideFlag ? "Override" : "Aligned"}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                aria-label={`Delete audit entry ${entry.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (selectedId === entry.id) setSelectedId(null);
                                  onDeleteEntry(entry.id);
                                }}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Detail Inspector */}
            <AnimatePresence>
              {selectedEntry && (
                <motion.aside
                  key={selectedEntry.id}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.28, ease: APPLE_EASE }}
                  className="lg:col-span-5 deck-sheet p-6 space-y-5"
                >
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <div className="font-mono text-xs text-slate-500">
                      {selectedEntry.id} ·{" "}
                      {new Date(selectedEntry.timestamp).toLocaleString()}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 mt-1">
                      {selectedEntry.candidateLabel}
                    </h2>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {selectedEntry.roleTitle}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close detail view"
                    onClick={() => setSelectedId(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-4 pb-4 border-b border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Score</div>
                    <div className="font-mono font-semibold text-slate-900 text-base tabular-nums mt-0.5">
                      {selectedEntry.aiScore}/100
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">AI rec</div>
                    <div className="font-semibold text-slate-800 text-sm mt-1">
                      {selectedEntry.aiRecommendation}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Human</div>
                    <div className="font-semibold text-slate-900 text-sm mt-1">
                      {selectedEntry.humanDecision}
                    </div>
                  </div>
                </div>

                {selectedEntry.recruiterNote && (
                  <div className="pb-4 border-b border-slate-100">
                    <div className="text-xs font-medium text-slate-500 mb-1">
                      Recruiter calibration note
                    </div>
                    <p className="text-xs text-slate-800 leading-relaxed">
                      {selectedEntry.recruiterNote}
                    </p>
                  </div>
                )}

                <div className="pb-4 border-b border-slate-100">
                  <div className="text-xs font-medium text-slate-500 mb-2">
                    Executive summary
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {selectedEntry.scorecard.executiveSummary}
                  </p>
                </div>

                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">
                    Criteria snapshot ({selectedEntry.scorecard.verifiedQuoteCount}/
                    {selectedEntry.scorecard.totalQuoteCount} quotes verified)
                  </div>
                  <ul className="divide-y divide-slate-100 text-xs">
                    {selectedEntry.scorecard.criteriaScores.map((c) => (
                      <li key={c.criterionId} className="py-2 flex items-center justify-between gap-3">
                        <span className="text-slate-800 truncate">{c.criterion}</span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {c.score}/5 ({c.weightedPoints}/{c.weight})
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                </motion.aside>
              )}
            </AnimatePresence>
          </div>
        </>
      )}
    </div>
  );
}
