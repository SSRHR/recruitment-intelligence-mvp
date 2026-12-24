import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import type {
  AuditLogEntry,
  CandidateScorecard,
  Recommendation,
  RubricItem,
  SourcingPlan,
} from "../shared/types.ts";
import { SAMPLE_ROLES } from "./data/samples.ts";
import { SourcingView } from "./components/SourcingView.tsx";
import { ScreeningView } from "./components/ScreeningView.tsx";
import { CalibrationView } from "./components/CalibrationView.tsx";
import { PromptSpecView } from "./components/PromptSpecView.tsx";
import { APPLE_EASE, APPLE_SPRING } from "./components/MotionPrimitives.tsx";

type ActiveTab = "sourcing" | "screening" | "calibration" | "prompts";

const STORAGE_KEYS = {
  plan: "evidencescreen_plan_v1",
  jd: "evidencescreen_jd_v1",
  audit: "evidencescreen_audit_v1",
};

function normalizeRubricWeights(items: RubricItem[]): RubricItem[] {
  if (items.length === 0) return items;
  const sum = items.reduce((acc, i) => acc + Math.max(1, i.weight), 0);
  if (sum === 100) return items;
  const scaled = items.map((i) => ({
    ...i,
    weight: Math.max(1, Math.floor((Math.max(1, i.weight) / sum) * 100)),
  }));
  let remainder = 100 - scaled.reduce((acc, i) => acc + i.weight, 0);
  let idx = 0;
  while (remainder !== 0 && idx < 100) {
    const pos = idx % scaled.length;
    if (remainder > 0) {
      scaled[pos].weight += 1;
      remainder -= 1;
    } else if (scaled[pos].weight > 1) {
      scaled[pos].weight -= 1;
      remainder += 1;
    }
    idx += 1;
  }
  return scaled;
}

export default function App() {
  const defaultRole = SAMPLE_ROLES[0];

  const [activeTab, setActiveTab] = useState<ActiveTab>("sourcing");
  const [activeSampleId, setActiveSampleId] = useState<string>(defaultRole.id);
  const [jdText, setJdText] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.jd) || defaultRole.jdText;
    } catch {
      return defaultRole.jdText;
    }
  });
  const [roleHint, setRoleHint] = useState<string>(defaultRole.roleHint);
  const [marketHint, setMarketHint] = useState<string>(defaultRole.marketHint);

  const [plan, setPlan] = useState<SourcingPlan | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.plan);
      return saved ? (JSON.parse(saved) as SourcingPlan) : null;
    } catch {
      return null;
    }
  });

  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [candidateLabel, setCandidateLabel] = useState<string>(
    defaultRole.candidates[0].label
  );
  const [candidateText, setCandidateText] = useState<string>(
    defaultRole.candidates[0].profileText
  );
  const [piiRedactionEnabled, setPiiRedactionEnabled] = useState<boolean>(true);
  const [scorecard, setScorecard] = useState<CandidateScorecard | null>(null);
  const [isScreening, setIsScreening] = useState(false);
  const [screenError, setScreenError] = useState<string | null>(null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);

  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.audit);
      return saved ? (JSON.parse(saved) as AuditLogEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.jd, jdText);
    } catch {
      // Storage unavailable
    }
  }, [jdText]);

  useEffect(() => {
    try {
      if (plan) {
        localStorage.setItem(STORAGE_KEYS.plan, JSON.stringify(plan));
      } else {
        localStorage.removeItem(STORAGE_KEYS.plan);
      }
    } catch {
      // Storage unavailable
    }
  }, [plan]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.audit, JSON.stringify(auditEntries));
    } catch {
      // Storage unavailable
    }
  }, [auditEntries]);

  const handleSelectSample = (sampleId: string) => {
    const sample = SAMPLE_ROLES.find((r) => r.id === sampleId);
    if (!sample) return;
    setActiveSampleId(sample.id);
    setJdText(sample.jdText);
    setRoleHint(sample.roleHint);
    setMarketHint(sample.marketHint);
    setPlanError(null);
    setCandidateLabel(sample.candidates[0].label);
    setCandidateText(sample.candidates[0].profileText);
    setScorecard(null);
  };

  const handleNewRole = () => {
    setActiveSampleId("");
    setJdText("");
    setRoleHint("");
    setMarketHint("");
    setPlan(null);
    setPlanError(null);
    setCandidateLabel("");
    setCandidateText("");
    setScorecard(null);
    setScreenError(null);
    setActiveTab("sourcing");
  };

  const handleGeneratePlan = async () => {
    setIsGeneratingPlan(true);
    setPlanError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35000);
    try {
      const response = await fetch("/api/sourcing-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jdText, roleHint, marketHint }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to generate sourcing plan.");
      }
      setPlan(data as SourcingPlan);
      setScorecard(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setPlanError("Request timed out after 35s. Please try again.");
      } else {
        setPlanError(
          err instanceof Error ? err.message : "Failed to connect to the server."
        );
      }
    } finally {
      window.clearTimeout(timer);
      setIsGeneratingPlan(false);
    }
  };

  const handleUpdateRubricWeight = (criterionId: string, weight: number) => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rubric: prev.rubric.map((item) =>
          item.id === criterionId ? { ...item, weight } : item
        ),
      };
    });
  };

  const handleNormalizeWeights = () => {
    setPlan((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        rubric: normalizeRubricWeights(prev.rubric),
      };
    });
  };

  const handleRunScreen = async (processedText: string, redactedCount: number) => {
    if (!plan) return;
    setIsScreening(true);
    setScreenError(null);
    setLastSavedId(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 35000);
    try {
      const normalizedRubric = normalizeRubricWeights(plan.rubric);
      if (normalizedRubric !== plan.rubric) {
        setPlan({ ...plan, rubric: normalizedRubric });
      }
      const response = await fetch("/api/screen-candidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jdText,
          candidateText: processedText,
          rubric: normalizedRubric,
          mustHaves: plan.mustHaves,
          piiRedactedCount: redactedCount,
        }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to screen candidate profile.");
      }
      setScorecard(data as CandidateScorecard);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setScreenError("Request timed out after 35s. Please try again.");
      } else {
        setScreenError(
          err instanceof Error ? err.message : "Failed to connect to the server."
        );
      }
    } finally {
      window.clearTimeout(timer);
      setIsScreening(false);
    }
  };

  const handleSaveAuditEntry = (
    humanDecision: Recommendation,
    recruiterNote: string
  ) => {
    if (!scorecard || !plan) return;
    const id = `AUD-${String(auditEntries.length + 1).padStart(3, "0")}`;
    const entry: AuditLogEntry = {
      id,
      timestamp: new Date().toISOString(),
      roleTitle: plan.roleTitle,
      candidateLabel: candidateLabel.trim() || `Candidate ${auditEntries.length + 1}`,
      piiRedacted: piiRedactionEnabled,
      piiCount: scorecard.piiRedactedCount,
      aiScore: scorecard.overallScore,
      aiRecommendation: scorecard.aiRecommendation,
      humanDecision,
      overrideFlag: humanDecision !== scorecard.aiRecommendation,
      recruiterNote: recruiterNote.trim(),
      scorecard,
      rubricSnapshot: plan.rubric,
    };
    setAuditEntries((prev) => [entry, ...prev]);
    setLastSavedId(id);
  };

  const handleDeleteAuditEntry = (id: string) => {
    setAuditEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const handleClearAuditLog = () => {
    setAuditEntries([]);
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: "sourcing", label: "Sourcing Plan" },
    { id: "screening", label: "Candidate Screen" },
    { id: "calibration", label: "Calibration & Audit" },
    { id: "prompts", label: "Prompt Spec" },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col">
        {/* Top Bar Contract: 3 zones separated by gap-8 with Cupertino frosted glass */}
        <header className="deck-glass-header sticky top-0 z-20">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single text element wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab("sourcing")}
              className="font-display text-[17px] font-bold tracking-[-0.025em] text-[#1D1D1F] whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-75"
            >
              SSR&apos;s Recruitment Deck
            </button>

            {/* Zone 2: 4 concise single-line nav links with spring sliding indicator */}
            <nav
              aria-label="Primary workspace navigation"
              className="hidden md:flex items-center gap-7"
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`relative py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "text-[#1D1D1F]"
                        : "text-[#6E6E73] hover:text-[#1D1D1F]"
                    }`}
                  >
                    {item.label}
                    {active && (
                      <motion.span
                        layoutId="deck-active-tab"
                        transition={APPLE_SPRING}
                        className="absolute left-0 right-0 -bottom-[15px] h-[2px] bg-[#0F2942] rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Single primary action */}
            <div className="flex items-center shrink-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={APPLE_SPRING}
                onClick={handleNewRole}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-full hover:bg-[#173B5E] shadow-[0_1px_2px_rgba(15,41,66,0.2)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Role
              </motion.button>
            </div>
          </div>

          {/* Mobile navigation row */}
          <nav
            aria-label="Mobile workspace navigation"
            className="md:hidden border-t border-slate-900/[0.06] px-4 flex items-center gap-5 overflow-x-auto h-11"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer py-2 ${
                    active ? "text-[#1D1D1F]" : "text-[#6E6E73]"
                  }`}
                >
                  {item.label}
                  {active && (
                    <motion.span
                      layoutId="deck-active-tab-mobile"
                      transition={APPLE_SPRING}
                      className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#0F2942] rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Main Workspace with smooth Apple-style page transitions */}
        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-9">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: APPLE_EASE }}
            >
              {activeTab === "sourcing" && (
                <SourcingView
                  jdText={jdText}
                  setJdText={setJdText}
                  roleHint={roleHint}
                  setRoleHint={setRoleHint}
                  marketHint={marketHint}
                  setMarketHint={setMarketHint}
                  activeSampleId={activeSampleId}
                  onSelectSample={handleSelectSample}
                  plan={plan}
                  onGeneratePlan={handleGeneratePlan}
                  isGenerating={isGeneratingPlan}
                  error={planError}
                  onUpdateRubricWeight={handleUpdateRubricWeight}
                  onNormalizeWeights={handleNormalizeWeights}
                  onProceedToScreen={() => setActiveTab("screening")}
                />
              )}

              {activeTab === "screening" && (
                <ScreeningView
                  plan={plan}
                  jdText={jdText}
                  activeSampleId={activeSampleId}
                  candidateLabel={candidateLabel}
                  setCandidateLabel={setCandidateLabel}
                  candidateText={candidateText}
                  setCandidateText={setCandidateText}
                  piiRedactionEnabled={piiRedactionEnabled}
                  setPiiRedactionEnabled={setPiiRedactionEnabled}
                  scorecard={scorecard}
                  onRunScreen={handleRunScreen}
                  isScreening={isScreening}
                  error={screenError}
                  onSaveAuditEntry={handleSaveAuditEntry}
                  onGoToSourcing={() => setActiveTab("sourcing")}
                  onGoToAudit={() => setActiveTab("calibration")}
                  lastSavedId={lastSavedId}
                />
              )}

              {activeTab === "calibration" && (
                <CalibrationView
                  entries={auditEntries}
                  onDeleteEntry={handleDeleteAuditEntry}
                  onClearAll={handleClearAuditLog}
                  onGoToScreening={() => setActiveTab("screening")}
                />
              )}

              {activeTab === "prompts" && <PromptSpecView />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  );
}
