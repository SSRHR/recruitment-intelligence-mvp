import type { AuditLogEntry, CandidateScorecard, Recommendation, SourcingPlan } from "../../shared/types.ts";

export function formatScreeningNoteMarkdown(
  plan: SourcingPlan | null,
  candidateLabel: string,
  scorecard: CandidateScorecard,
  humanDecision: Recommendation,
  recruiterNote: string
): string {
  const lines: string[] = [];
  lines.push(`# Screening Note — ${candidateLabel || "Unnamed Candidate"}`);
  lines.push(`Role: ${plan?.roleTitle || "Unspecified Role"}`);
  lines.push(`Screened: ${new Date(scorecard.screenedAt).toLocaleString()}`);
  lines.push(`Strict Match Score: ${scorecard.overallScore}/100`);
  lines.push(`AI Recommendation: ${scorecard.aiRecommendation} (Confidence: ${scorecard.confidenceLevel})`);
  lines.push(`Human Recruiter Decision: ${humanDecision}${humanDecision !== scorecard.aiRecommendation ? " (Override)" : ""}`);
  if (scorecard.piiRedactedCount > 0) {
    lines.push(`PII Scrubbed Before Model Call: ${scorecard.piiRedactedCount} item(s)`);
  }
  lines.push(`Verbatim Quote Verification: ${scorecard.verifiedQuoteCount}/${scorecard.totalQuoteCount} exact matches`);
  lines.push("");
  lines.push(`## Executive Summary`);
  lines.push(scorecard.executiveSummary);
  lines.push("");
  lines.push(`## Weighted Rubric Breakdown`);
  for (const c of scorecard.criteriaScores) {
    const quotePart = c.evidenceQuote ? ` | Quote: "${c.evidenceQuote}"` : " | Quote: None";
    lines.push(`- ${c.criterion} (${c.weight}%): ${c.score}/5 (${c.weightedPoints}/${c.weight} pts) — ${c.status}. ${c.assessment}${quotePart}`);
  }
  lines.push("");
  lines.push(`## Quoted Evidence (Strong Matches)`);
  for (const m of scorecard.strongMatches) {
    lines.push(`- ${m.requirement}: "${m.verbatimQuote}"${m.quoteVerified ? " [verified verbatim]" : " [check source]"} — ${m.whyItMatters}`);
  }
  lines.push("");
  lines.push(`## Gaps & Risks`);
  for (const g of scorecard.gapsAndRisks) {
    lines.push(`- [${g.severity}] ${g.gap}: ${g.impact}`);
  }
  lines.push("");
  lines.push(`## Gap-Targeted Screening Questions`);
  scorecard.gapQuestions.forEach((q, idx) => {
    lines.push(`${idx + 1}. (${q.targetGap}) ${q.question}`);
    lines.push(`   Listen for: ${q.whatToListenFor}`);
  });
  if (recruiterNote.trim()) {
    lines.push("");
    lines.push(`## Recruiter Calibration Note`);
    lines.push(recruiterNote.trim());
  }
  return lines.join("\n");
}

function csvCell(val: string | number | boolean): string {
  const s = String(val ?? "");
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportAuditLogCsv(entries: AuditLogEntry[]): string {
  const headers = [
    "Audit ID",
    "Timestamp",
    "Role Title",
    "Candidate Ref",
    "PII Redacted",
    "PII Items Scrubbed",
    "AI Score (/100)",
    "AI Recommendation",
    "Human Decision",
    "Override",
    "Verified Quotes",
    "Recruiter Note",
  ];
  const rows = entries.map((e) => [
    e.id,
    e.timestamp,
    e.roleTitle,
    e.candidateLabel,
    e.piiRedacted ? "Yes" : "No",
    e.piiCount,
    e.aiScore,
    e.aiRecommendation,
    e.humanDecision,
    e.overrideFlag ? "Yes" : "No",
    `${e.scorecard.verifiedQuoteCount}/${e.scorecard.totalQuoteCount}`,
    e.recruiterNote,
  ]);
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
