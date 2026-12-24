import { GoogleGenAI } from "@google/genai";
import {
  SCREENING_SYSTEM_PROMPT,
  SOURCING_SYSTEM_PROMPT,
} from "../../shared/prompts.ts";
import type {
  BooleanPlatform,
  CandidateScorecard,
  ConfidenceLevel,
  CriteriaStatus,
  GapSeverity,
  MustHaveItem,
  Recommendation,
  RubricItem,
  SourcingPlan,
} from "../../shared/types.ts";

const MODEL_NAME = "gemini-3.5-flash-lite";
const GEMINI_TIMEOUT_MS = 30000;

function getClientApiKey(): string {
  const key = import.meta.env.VITE_GEMINI_API_KEY;
  return typeof key === "string" ? key.trim() : "";
}

function normalizeTextForQuoteCheck(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/^["'\s.]+|["'\s.]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isVerbatimQuoteInSource(quote: string, sourceText: string): boolean {
  const cleanQuote = normalizeTextForQuoteCheck(quote);
  if (!cleanQuote || cleanQuote.length < 8) return false;
  const cleanSource = normalizeTextForQuoteCheck(sourceText);
  if (cleanSource.includes(cleanQuote)) return true;
  const fragments = cleanQuote
    .split(/\s*\.\.\.\s*/)
    .map((f) => f.trim())
    .filter((f) => f.length >= 10);
  if (fragments.length >= 2) {
    return fragments.every((frag) => cleanSource.includes(frag));
  }
  return false;
}

export function normalizeWeightsTo100(items: RubricItem[]): RubricItem[] {
  if (items.length === 0) return items;
  const clean = items.map((item, idx) => ({
    ...item,
    id: item.id || `crit_${idx + 1}`,
    weight: Math.max(1, Math.round(Number(item.weight) || 1)),
  }));
  const sum = clean.reduce((acc, item) => acc + item.weight, 0);
  if (sum === 100) return clean;
  const scaled = clean.map((item) => ({
    ...item,
    weight: Math.max(1, Math.floor((item.weight / sum) * 100)),
  }));
  let remainder = 100 - scaled.reduce((acc, item) => acc + item.weight, 0);
  let i = 0;
  while (remainder !== 0 && i < 100) {
    const idx = i % scaled.length;
    if (remainder > 0) {
      scaled[idx].weight += 1;
      remainder -= 1;
    } else if (scaled[idx].weight > 1) {
      scaled[idx].weight -= 1;
      remainder += 1;
    }
    i += 1;
  }
  return scaled;
}

function cleanJsonString(raw: string | undefined): string {
  if (!raw) return "";
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function formatReadableGeminiError(err: unknown): string {
  if (err instanceof DOMException && err.name === "AbortError") {
    return "Request timed out after 35s. Please try again.";
  }
  if (err && typeof err === "object") {
    const e = err as { status?: number; statusCode?: number; message?: string };
    const rawMsg = e.message || "Unexpected error calling Gemini API.";
    const status = e.status || e.statusCode || 0;
    if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMsg)) {
      return "Gemini API key was rejected or is invalid. Please check your VITE_GEMINI_API_KEY configuration.";
    }
    if (/timeout|timed out|abort/i.test(rawMsg)) {
      return "The AI request timed out. Please retry — typical turnaround is 5 to 10 seconds.";
    }
    if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
      return "Rate limit or quota reached on the Gemini API. Please retry shortly.";
    }
    return rawMsg;
  }
  return "Unexpected error communicating with Gemini.";
}

async function safeParseApiResponse<T>(
  response: Response,
  endpoint: string
): Promise<T> {
  const contentType = response.headers.get("content-type") || "";
  const rawBody = await response.text();
  const looksJson = contentType.toLowerCase().includes("application/json");
  const trimmed = rawBody.trim();

  let parsed: unknown = null;
  if (looksJson && trimmed) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(
        `Received malformed JSON from ${endpoint} (HTTP ${response.status}).`
      );
    }
  }

  if (!response.ok) {
    if (parsed && typeof parsed === "object" && "error" in parsed) {
      const msg = String((parsed as { error?: unknown }).error || "").trim();
      if (msg) throw new Error(msg);
    }
    if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
      throw new Error(
        "Missing VITE_GEMINI_API_KEY. Add it in Netlify → Project configuration → Environment variables and redeploy."
      );
    }
    throw new Error(
      `Request to ${endpoint} failed (HTTP ${response.status} ${response.statusText || "Error"}).`
    );
  }

  if (!looksJson || parsed === null) {
    if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
      throw new Error(
        "Missing VITE_GEMINI_API_KEY. Add it in Netlify → Project configuration → Environment variables and redeploy."
      );
    }
    throw new Error(
      `Unexpected non-JSON response from ${endpoint} (HTTP ${response.status}).`
    );
  }

  return parsed as T;
}

export async function generateSourcingPlan(params: {
  jdText: string;
  roleHint?: string;
  marketHint?: string;
  signal?: AbortSignal;
}): Promise<SourcingPlan> {
  const { jdText, roleHint, marketHint, signal } = params;
  if (!jdText || jdText.trim().length < 40) {
    throw new Error("Please paste a job description of at least 40 characters.");
  }

  const clientApiKey = getClientApiKey();
  if (!clientApiKey) {
    const response = await fetch("/api/sourcing-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jdText, roleHint, marketHint }),
      signal,
    });
    return safeParseApiResponse<SourcingPlan>(response, "/api/sourcing-plan");
  }

  try {
    const ai = new GoogleGenAI({
      apiKey: clientApiKey,
      httpOptions: {
        timeout: GEMINI_TIMEOUT_MS,
      },
    });

    const promptParts = [
      "Analyze the following raw job description and return a structured sourcing plan.",
      roleHint?.trim() ? `Target Role Hint: ${roleHint.trim()}` : "",
      marketHint?.trim() ? `Target Market / Location Hint: ${marketHint.trim()}` : "",
      `\nJOB DESCRIPTION:\n${jdText.trim().slice(0, 18000)}`,
    ]
      .filter(Boolean)
      .join("\n");

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: SOURCING_SYSTEM_PROMPT,
      input: promptParts,
      generation_config: { thinking_level: "minimal" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            roleTitle: { type: "string" },
            seniority: { type: "string" },
            locationOrMode: { type: "string" },
            summary: { type: "string" },
            mustHaves: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  requirement: { type: "string" },
                  evidenceSignal: { type: "string" },
                },
                required: ["requirement", "evidenceSignal"],
              },
            },
            niceToHaves: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  requirement: { type: "string" },
                  upside: { type: "string" },
                },
                required: ["requirement", "upside"],
              },
            },
            booleanStrings: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  platform: {
                    type: "string",
                    enum: ["LinkedIn", "Naukri", "Google X-ray"],
                  },
                  query: { type: "string" },
                  notes: { type: "string" },
                },
                required: ["platform", "query", "notes"],
              },
            },
            rubric: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  criterion: { type: "string" },
                  weight: { type: "integer" },
                  strongSignal: { type: "string" },
                  redFlag: { type: "string" },
                },
                required: ["id", "criterion", "weight", "strongSignal", "redFlag"],
              },
            },
            firstCallQuestions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  question: { type: "string" },
                  evaluates: { type: "string" },
                  strongAnswerHint: { type: "string" },
                },
                required: ["question", "evaluates", "strongAnswerHint"],
              },
            },
          },
          required: [
            "roleTitle",
            "seniority",
            "locationOrMode",
            "summary",
            "mustHaves",
            "niceToHaves",
            "booleanStrings",
            "rubric",
            "firstCallQuestions",
          ],
        },
      },
    });

    const jsonText = cleanJsonString(interaction.output_text);
    if (!jsonText) {
      throw new Error("Gemini returned an empty sourcing plan response.");
    }

    const parsed = JSON.parse(jsonText) as Omit<SourcingPlan, "generatedAt">;

    const normalizedRubric = normalizeWeightsTo100(
      (parsed.rubric || []).slice(0, 6).map((r, i) => ({
        id: r.id || `crit_${i + 1}`,
        criterion: r.criterion,
        weight: r.weight,
        strongSignal: r.strongSignal,
        redFlag: r.redFlag,
      }))
    );

    const platforms: BooleanPlatform[] = ["LinkedIn", "Naukri", "Google X-ray"];
    const orderedBooleans = platforms
      .map((p) => (parsed.booleanStrings || []).find((b) => b.platform === p))
      .filter((b): b is NonNullable<typeof b> => Boolean(b));

    return {
      roleTitle: parsed.roleTitle || roleHint || "Untitled Role",
      seniority: parsed.seniority || "Not specified",
      locationOrMode: parsed.locationOrMode || marketHint || "Not specified",
      summary: parsed.summary || "",
      mustHaves: (parsed.mustHaves || []).slice(0, 8),
      niceToHaves: (parsed.niceToHaves || []).slice(0, 6),
      booleanStrings:
        orderedBooleans.length > 0
          ? orderedBooleans
          : (parsed.booleanStrings || []).slice(0, 3),
      rubric: normalizedRubric,
      firstCallQuestions: (parsed.firstCallQuestions || []).slice(0, 5),
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    throw new Error(formatReadableGeminiError(err));
  }
}

export async function screenCandidateProfile(params: {
  jdText: string;
  candidateText: string;
  rubric: RubricItem[];
  mustHaves: MustHaveItem[];
  piiRedactedCount: number;
  signal?: AbortSignal;
}): Promise<CandidateScorecard> {
  const { jdText, candidateText, rubric, mustHaves, piiRedactedCount, signal } =
    params;

  if (!candidateText || candidateText.trim().length < 40) {
    throw new Error(
      "Please paste a candidate profile or resume excerpt of at least 40 characters."
    );
  }
  if (!Array.isArray(rubric) || rubric.length === 0) {
    throw new Error("A screening rubric is required before scoring a candidate.");
  }

  const clientApiKey = getClientApiKey();
  if (!clientApiKey) {
    const response = await fetch("/api/screen-candidate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jdText,
        candidateText,
        rubric,
        mustHaves,
        piiRedactedCount,
      }),
      signal,
    });
    return safeParseApiResponse<CandidateScorecard>(
      response,
      "/api/screen-candidate"
    );
  }

  try {
    const safeRubric = normalizeWeightsTo100(rubric.slice(0, 6));
    const trimmedCandidate = candidateText.trim().slice(0, 20000);
    const trimmedJd = (jdText || "").trim().slice(0, 10000);

    const ai = new GoogleGenAI({
      apiKey: clientApiKey,
      httpOptions: {
        timeout: GEMINI_TIMEOUT_MS,
      },
    });

    const promptInput = [
      trimmedJd ? `JOB DESCRIPTION CONTEXT:\n${trimmedJd}\n` : "",
      Array.isArray(mustHaves) && mustHaves.length > 0
        ? `MUST-HAVE REQUIREMENTS:\n${mustHaves
            .map((m, i) => `${i + 1}. ${m.requirement} (Signal: ${m.evidenceSignal})`)
            .join("\n")}\n`
        : "",
      `WEIGHTED SCREENING RUBRIC (use these exact criterionId values):\n${safeRubric
        .map(
          (r) =>
            `- id: "${r.id}" | criterion: "${r.criterion}" | weight: ${r.weight}% | strongSignal: "${r.strongSignal}" | redFlag: "${r.redFlag}"`
        )
        .join("\n")}\n`,
      `CANDIDATE PROFILE:\n${trimmedCandidate}`,
    ]
      .filter(Boolean)
      .join("\n");

    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction: SCREENING_SYSTEM_PROMPT,
      input: promptInput,
      generation_config: { thinking_level: "minimal" },
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            executiveSummary: { type: "string" },
            aiRecommendation: {
              type: "string",
              enum: ["Advance", "Hold", "Reject"],
            },
            recommendationRationale: { type: "string" },
            confidenceLevel: {
              type: "string",
              enum: ["High", "Medium", "Low"],
            },
            criteriaScores: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  criterionId: { type: "string" },
                  score: { type: "integer" },
                  status: {
                    type: "string",
                    enum: ["Strong", "Partial", "Gap"],
                  },
                  evidenceQuote: { type: "string" },
                  assessment: { type: "string" },
                },
                required: [
                  "criterionId",
                  "score",
                  "status",
                  "evidenceQuote",
                  "assessment",
                ],
              },
            },
            strongMatches: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  requirement: { type: "string" },
                  verbatimQuote: { type: "string" },
                  whyItMatters: { type: "string" },
                },
                required: ["requirement", "verbatimQuote", "whyItMatters"],
              },
            },
            gapsAndRisks: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  gap: { type: "string" },
                  severity: {
                    type: "string",
                    enum: ["High", "Moderate", "Low"],
                  },
                  impact: { type: "string" },
                },
                required: ["gap", "severity", "impact"],
              },
            },
            gapQuestions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  targetGap: { type: "string" },
                  question: { type: "string" },
                  whatToListenFor: { type: "string" },
                },
                required: ["targetGap", "question", "whatToListenFor"],
              },
            },
          },
          required: [
            "executiveSummary",
            "aiRecommendation",
            "recommendationRationale",
            "confidenceLevel",
            "criteriaScores",
            "strongMatches",
            "gapsAndRisks",
            "gapQuestions",
          ],
        },
      },
    });

    const jsonText = cleanJsonString(interaction.output_text);
    if (!jsonText) {
      throw new Error("Gemini returned an empty screening response.");
    }

    const parsed = JSON.parse(jsonText) as {
      executiveSummary: string;
      aiRecommendation: Recommendation;
      recommendationRationale: string;
      confidenceLevel: ConfidenceLevel;
      criteriaScores: Array<{
        criterionId: string;
        score: number;
        status: CriteriaStatus;
        evidenceQuote: string;
        assessment: string;
      }>;
      strongMatches: Array<{
        requirement: string;
        verbatimQuote: string;
        whyItMatters: string;
      }>;
      gapsAndRisks: Array<{
        gap: string;
        severity: GapSeverity;
        impact: string;
      }>;
      gapQuestions: Array<{
        targetGap: string;
        question: string;
        whatToListenFor: string;
      }>;
    };

    const computedCriteria = safeRubric.map((r, idx) => {
      const matched =
        (parsed.criteriaScores || []).find((c) => c.criterionId === r.id) ||
        (parsed.criteriaScores || [])[idx];
      const rawScore = Math.max(
        0,
        Math.min(5, Math.round(Number(matched?.score) || 0))
      );
      const weightedPoints = Number(((rawScore / 5) * r.weight).toFixed(1));
      const quote = (matched?.evidenceQuote || "").trim();
      const verified = quote
        ? isVerbatimQuoteInSource(quote, trimmedCandidate)
        : false;
      const derivedStatus: CriteriaStatus =
        rawScore >= 4 ? "Strong" : rawScore >= 2 ? "Partial" : "Gap";
      return {
        criterionId: r.id,
        criterion: r.criterion,
        weight: r.weight,
        score: rawScore,
        weightedPoints,
        status: matched?.status || derivedStatus,
        evidenceQuote: quote,
        quoteVerified: verified,
        assessment: matched?.assessment || "No assessment provided.",
      };
    });

    const overallScore = Math.round(
      computedCriteria.reduce((acc, c) => acc + c.weightedPoints, 0)
    );

    const verifiedStrongMatches = (parsed.strongMatches || [])
      .slice(0, 6)
      .map((m) => ({
        requirement: m.requirement,
        verbatimQuote: (m.verbatimQuote || "").trim(),
        quoteVerified: isVerbatimQuoteInSource(
          m.verbatimQuote || "",
          trimmedCandidate
        ),
        whyItMatters: m.whyItMatters,
      }));

    const allQuotes = [
      ...computedCriteria
        .filter((c) => c.evidenceQuote.length > 0)
        .map((c) => c.quoteVerified),
      ...verifiedStrongMatches
        .filter((m) => m.verbatimQuote.length > 0)
        .map((m) => m.quoteVerified),
    ];

    return {
      overallScore,
      aiRecommendation: parsed.aiRecommendation,
      recommendationRationale: parsed.recommendationRationale,
      confidenceLevel: parsed.confidenceLevel,
      executiveSummary: parsed.executiveSummary,
      criteriaScores: computedCriteria,
      strongMatches: verifiedStrongMatches,
      gapsAndRisks: (parsed.gapsAndRisks || []).slice(0, 6),
      gapQuestions: (parsed.gapQuestions || []).slice(0, 4),
      verifiedQuoteCount: allQuotes.filter(Boolean).length,
      totalQuoteCount: allQuotes.length,
      piiRedactedCount: Number(piiRedactedCount) || 0,
      screenedAt: new Date().toISOString(),
    };
  } catch (err) {
    throw new Error(formatReadableGeminiError(err));
  }
}

export async function generateSourcingPlanClient(
  jobDescription: string,
  roleTitle = "",
  location = ""
): Promise<SourcingPlan> {
  if (!getClientApiKey()) {
    throw new Error(
      "Missing VITE_GEMINI_API_KEY. Add it in Netlify → Project configuration → Environment variables and redeploy."
    );
  }
  return generateSourcingPlan({
    jdText: jobDescription,
    roleHint: roleTitle,
    marketHint: location,
  });
}
