export interface MustHaveItem {
  requirement: string;
  evidenceSignal: string;
}

export interface NiceToHaveItem {
  requirement: string;
  upside: string;
}

export type BooleanPlatform = "LinkedIn" | "Naukri" | "Google X-ray";

export interface BooleanSearchString {
  platform: BooleanPlatform;
  query: string;
  notes: string;
}

export interface RubricItem {
  id: string;
  criterion: string;
  weight: number;
  strongSignal: string;
  redFlag: string;
}

export interface FirstCallQuestion {
  question: string;
  evaluates: string;
  strongAnswerHint: string;
}

export interface SourcingPlan {
  roleTitle: string;
  seniority: string;
  locationOrMode: string;
  summary: string;
  mustHaves: MustHaveItem[];
  niceToHaves: NiceToHaveItem[];
  booleanStrings: BooleanSearchString[];
  rubric: RubricItem[];
  firstCallQuestions: FirstCallQuestion[];
  generatedAt: string;
}

export type Recommendation = "Advance" | "Hold" | "Reject";
export type CriteriaStatus = "Strong" | "Partial" | "Gap";
export type GapSeverity = "High" | "Moderate" | "Low";
export type ConfidenceLevel = "High" | "Medium" | "Low";

export interface CriterionScore {
  criterionId: string;
  criterion: string;
  weight: number;
  score: number;
  weightedPoints: number;
  status: CriteriaStatus;
  evidenceQuote: string;
  quoteVerified: boolean;
  assessment: string;
}

export interface StrongMatchEvidence {
  requirement: string;
  verbatimQuote: string;
  quoteVerified: boolean;
  whyItMatters: string;
}

export interface GapRisk {
  gap: string;
  severity: GapSeverity;
  impact: string;
}

export interface GapQuestion {
  targetGap: string;
  question: string;
  whatToListenFor: string;
}

export interface CandidateScorecard {
  overallScore: number;
  aiRecommendation: Recommendation;
  recommendationRationale: string;
  confidenceLevel: ConfidenceLevel;
  executiveSummary: string;
  criteriaScores: CriterionScore[];
  strongMatches: StrongMatchEvidence[];
  gapsAndRisks: GapRisk[];
  gapQuestions: GapQuestion[];
  verifiedQuoteCount: number;
  totalQuoteCount: number;
  piiRedactedCount: number;
  screenedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  roleTitle: string;
  candidateLabel: string;
  piiRedacted: boolean;
  piiCount: number;
  aiScore: number;
  aiRecommendation: Recommendation;
  humanDecision: Recommendation;
  overrideFlag: boolean;
  recruiterNote: string;
  scorecard: CandidateScorecard;
  rubricSnapshot: RubricItem[];
}
