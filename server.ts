import "dotenv/config";
import express, { type Request, type Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import { SCREENING_SYSTEM_PROMPT, SOURCING_SYSTEM_PROMPT } from "./shared/prompts.ts";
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
} from "./shared/types.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MODEL_NAME = "gemini-3.5-flash-lite";
const PORT = Number(process.env.PORT || 3000);
const GEMINI_TIMEOUT_MS = 30000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
      timeout: GEMINI_TIMEOUT_MS,
    },
  });
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  if (err && typeof err === "object") {
    const e = err as { status?: number; statusCode?: number; message?: string };
    const status = e.status || e.statusCode || 500;
    const rawMsg = e.message || "Unexpected error calling Gemini API.";
    if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMsg)) {
      return {
        status: 403,
        message: "Gemini API key was rejected or is missing. Please check Settings > Secrets.",
      };
    }
    if (/timeout|timed out|abort/i.test(rawMsg)) {
      return {
        status: 504,
        message: "The AI request timed out. Please retry — typical turnaround is 5 to 10 seconds.",
      };
    }
    if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
      return {
        status: 429,
        message: "Rate limit or quota reached on the Gemini API. Please retry shortly or check quota in Settings > Secrets.",
      };
    }
    return { status: status >= 400 && status < 600 ? status : 500, message: rawMsg };
  }
  return { status: 500, message: "Unexpected server error." };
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
  // Allow ellipsis-joined fragments only if each meaningful fragment appears verbatim
  const fragments = cleanQuote
    .split(/\s*\.\.\.\s*/)
    .map((f) => f.trim())
    .filter((f) => f.length >= 10);
  if (fragments.length >= 2) {
    return fragments.every((frag) => cleanSource.includes(frag));
  }
  return false;
}

function normalizeWeightsTo100(items: RubricItem[]): RubricItem[] {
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

const app = express();
app.use(express.json({ limit: "15mb" }));

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function cleanExtractedText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

app.post("/api/parse-document", async (req: Request, res: Response) => {
  try {
    const { filename, mimeType, dataBase64 } = req.body as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };

    if (!filename || !dataBase64 || typeof dataBase64 !== "string") {
      res.status(400).json({ error: "Missing file name or file payload." });
      return;
    }

    const buffer = Buffer.from(dataBase64, "base64");
    if (buffer.length === 0) {
      res.status(400).json({ error: "Uploaded file appears to be empty." });
      return;
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: "File exceeds the 10 MB upload limit." });
      return;
    }

    const lowerName = filename.toLowerCase();
    const isPdf = lowerName.endsWith(".pdf") || mimeType === "application/pdf";
    const isDocx =
      lowerName.endsWith(".docx") ||
      mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const isLegacyDoc = lowerName.endsWith(".doc") || mimeType === "application/msword";
    const isText =
      lowerName.endsWith(".txt") ||
      lowerName.endsWith(".md") ||
      (mimeType ? mimeType.startsWith("text/") : false);

    if (isLegacyDoc) {
      res.status(400).json({
        error: "Legacy binary .doc files are not supported. Please save the document as .docx or .pdf and upload again.",
      });
      return;
    }

    let extracted = "";
    let fileType = "text";
    let usedOcr = false;

    if (isPdf) {
      fileType = "pdf";
      try {
        const result = await extractText(new Uint8Array(buffer), { mergePages: true });
        extracted = cleanExtractedText(Array.isArray(result.text) ? result.text.join("\n\n") : String(result.text || ""));
      } catch {
        extracted = "";
      }

      // Fallback to Gemini native PDF reading for scanned / image-based PDFs
      if (extracted.length < 40) {
        const ai = getGeminiClient();
        const ocr = await ai.interactions.create({
          model: MODEL_NAME,
          input: [
            {
              type: "document",
              mime_type: "application/pdf",
              data: dataBase64,
            },
            {
              type: "text",
              text: "Extract and return the exact readable text of this document preserving headings and bullet lines. Do not summarize or add commentary.",
            },
          ],
          generation_config: { thinking_level: "minimal" },
          store: false,
        });
        extracted = cleanExtractedText(ocr.output_text || "");
        usedOcr = true;
      }
    } else if (isDocx) {
      fileType = "docx";
      const result = await mammoth.extractRawText({ buffer });
      extracted = cleanExtractedText(result.value || "");
    } else if (isText) {
      fileType = "txt";
      extracted = cleanExtractedText(buffer.toString("utf8"));
    } else {
      res.status(400).json({
        error: "Unsupported file type. Please upload a PDF (.pdf), Word (.docx), or text (.txt) file.",
      });
      return;
    }

    if (!extracted || extracted.length < 15) {
      res.status(422).json({
        error: "Could not extract readable text from this file. Please try another PDF/DOCX or paste the text directly.",
      });
      return;
    }

    res.json({
      text: extracted,
      filename,
      fileType,
      charCount: extracted.length,
      usedOcr,
    });
  } catch (err) {
    const details = extractErrorDetails(err);
    console.error("[POST /api/parse-document]", details.status, details.message);
    res.status(details.status).json({ error: details.message });
  }
});

app.post("/api/sourcing-plan", async (req: Request, res: Response) => {
  try {
    const { jdText, roleHint, marketHint } = req.body as {
      jdText?: string;
      roleHint?: string;
      marketHint?: string;
    };

    if (!jdText || typeof jdText !== "string" || jdText.trim().length < 40) {
      res.status(400).json({
        error: "Please paste a job description of at least 40 characters.",
      });
      return;
    }

    const ai = getGeminiClient();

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

    const plan: SourcingPlan = {
      roleTitle: parsed.roleTitle || roleHint || "Untitled Role",
      seniority: parsed.seniority || "Not specified",
      locationOrMode: parsed.locationOrMode || marketHint || "Not specified",
      summary: parsed.summary || "",
      mustHaves: (parsed.mustHaves || []).slice(0, 8),
      niceToHaves: (parsed.niceToHaves || []).slice(0, 6),
      booleanStrings: orderedBooleans.length > 0 ? orderedBooleans : (parsed.booleanStrings || []).slice(0, 3),
      rubric: normalizedRubric,
      firstCallQuestions: (parsed.firstCallQuestions || []).slice(0, 5),
      generatedAt: new Date().toISOString(),
    };

    res.json(plan);
  } catch (err) {
    const details = extractErrorDetails(err);
    console.error("[POST /api/sourcing-plan]", details.status, details.message);
    res.status(details.status).json({ error: details.message });
  }
});

app.post("/api/screen-candidate", async (req: Request, res: Response) => {
  try {
    const {
      jdText,
      candidateText,
      rubric,
      mustHaves,
      piiRedactedCount = 0,
    } = req.body as {
      jdText?: string;
      candidateText?: string;
      rubric?: RubricItem[];
      mustHaves?: MustHaveItem[];
      piiRedactedCount?: number;
    };

    if (!candidateText || typeof candidateText !== "string" || candidateText.trim().length < 40) {
      res.status(400).json({
        error: "Please paste a candidate profile or resume excerpt of at least 40 characters.",
      });
      return;
    }

    if (!Array.isArray(rubric) || rubric.length === 0) {
      res.status(400).json({
        error: "A screening rubric is required before scoring a candidate.",
      });
      return;
    }

    const safeRubric = normalizeWeightsTo100(rubric.slice(0, 6));
    const trimmedCandidate = candidateText.trim().slice(0, 20000);
    const trimmedJd = (jdText || "").trim().slice(0, 10000);

    const ai = getGeminiClient();

    const promptInput = [
      trimmedJd ? `JOB DESCRIPTION CONTEXT:\n${trimmedJd}\n` : "",
      Array.isArray(mustHaves) && mustHaves.length > 0
        ? `MUST-HAVE REQUIREMENTS:\n${mustHaves.map((m, i) => `${i + 1}. ${m.requirement} (Signal: ${m.evidenceSignal})`).join("\n")}\n`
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
                required: ["criterionId", "score", "status", "evidenceQuote", "assessment"],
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

    // Deterministically compute weighted scores server-side so math is strictly consistent
    const computedCriteria = safeRubric.map((r, idx) => {
      const matched =
        (parsed.criteriaScores || []).find((c) => c.criterionId === r.id) ||
        (parsed.criteriaScores || [])[idx];
      const rawScore = Math.max(0, Math.min(5, Math.round(Number(matched?.score) || 0)));
      const weightedPoints = Number(((rawScore / 5) * r.weight).toFixed(1));
      const quote = (matched?.evidenceQuote || "").trim();
      const verified = quote ? isVerbatimQuoteInSource(quote, trimmedCandidate) : false;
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

    const verifiedStrongMatches = (parsed.strongMatches || []).slice(0, 6).map((m) => ({
      requirement: m.requirement,
      verbatimQuote: (m.verbatimQuote || "").trim(),
      quoteVerified: isVerbatimQuoteInSource(m.verbatimQuote || "", trimmedCandidate),
      whyItMatters: m.whyItMatters,
    }));

    const allQuotes = [
      ...computedCriteria.filter((c) => c.evidenceQuote.length > 0).map((c) => c.quoteVerified),
      ...verifiedStrongMatches.filter((m) => m.verbatimQuote.length > 0).map((m) => m.quoteVerified),
    ];

    const scorecard: CandidateScorecard = {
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

    res.json(scorecard);
  } catch (err) {
    const details = extractErrorDetails(err);
    console.error("[POST /api/screen-candidate]", details.status, details.message);
    res.status(details.status).json({ error: details.message });
  }
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({ ok: true });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SSR's Recruitment Deck server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
