import { z } from "zod";
import {
  COMPETENCY_NAMES,
  CompetencyClaim,
  CompetencyNameSchema,
  OrdinalRatingSchema,
} from "../storage/types";
import { verifyPacketClaims } from "../domain/evidence-verifier";
import { synthesizePacketDeterministically } from "./fallback";
import { ResolvedAiConfig } from "./request-config";

const LlmClaimOutputSchema = z.object({
  competency: CompetencyNameSchema,
  narrative: z.string().min(8).max(600),
  evidenceQuote: z.string().min(12).max(800),
  evidenceDate: z.string().min(4).max(32),
  sourceLabel: z.string().min(2).max(64),
  ratingSignal: OrdinalRatingSchema,
});

const LlmPacketOutputSchema = z.object({
  managerSummary: z.string().min(12).max(1500),
  claims: z.array(LlmClaimOutputSchema).min(1).max(8),
});

export interface SynthesizePacketResult {
  mode: "ai" | "deterministic";
  provider: string;
  fallbackReason?: string;
  managerSummary: string;
  claims: CompetencyClaim[];
}

function buildSynthesisPrompt(params: {
  employeeName: string;
  roleTitle: string;
  currentLevel: string;
  targetLevel: string;
  rawEvidenceText: string;
  managerDraftNotes: string;
}): string {
  return [
    "You are an evidence-grounded performance review compiler.",
    "Return ONLY valid JSON matching: { managerSummary: string, claims: [{ competency, narrative, evidenceQuote, evidenceDate, sourceLabel, ratingSignal }] }.",
    `Allowed competencies: ${COMPETENCY_NAMES.join(", ")}.`,
    "Allowed ratingSignal values: 1 (Below), 2 (Meets), 3 (Exceeds), 4 (Redefines).",
    "CRITICAL RULES:",
    "1. Every evidenceQuote MUST be copied verbatim (exact substring) from the Source Delivery & 360 Logs below.",
    "2. Never use personality labels like rockstar, ninja, natural leader, aggressive, abrasive, or lacks gravitas.",
    "3. Every narrative must cite observable delivery behavior or peer feedback with dates or ticket IDs.",
    "",
    `Employee: ${params.employeeName} (${params.roleTitle}, ${params.currentLevel} -> ${params.targetLevel})`,
    params.managerDraftNotes ? `Manager draft notes: ${params.managerDraftNotes}` : "",
    "",
    "Source Delivery & 360 Logs:",
    params.rawEvidenceText,
  ]
    .filter(Boolean)
    .join("\n");
}

function extractJsonObject(raw: string): unknown {
  const fenced = raw.match(/```json\s*([\s\S]*?)```/i) ?? raw.match(/```\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  const sliced =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(sliced);
}

async function callUpstreamLlm(
  cfg: ResolvedAiConfig,
  prompt: string
): Promise<string> {
  if (!cfg.apiKey) {
    throw new Error("Missing API key.");
  }

  if (cfg.provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cfg.model
    )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(18_000),
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!text) throw new Error("Gemini returned empty text");
    return text;
  }

  if (cfg.provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(18_000),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    if (!text) throw new Error("OpenAI returned empty text");
    return text;
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 1400,
      temperature: 0.1,
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(18_000),
  });
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const data = (await res.json()) as {
    content?: Array<{ text?: string }>;
  };
  const text = data.content?.[0]?.text ?? "";
  if (!text) throw new Error("Anthropic returned empty text");
  return text;
}

export async function runPacketSynthesis(params: {
  config: ResolvedAiConfig;
  employeeName: string;
  roleTitle: string;
  currentLevel: string;
  targetLevel: string;
  rawEvidenceText: string;
  managerDraftNotes: string;
}): Promise<SynthesizePacketResult> {
  if (params.config.provider === "deterministic") {
    const det = synthesizePacketDeterministically({
      employeeName: params.employeeName,
      rawEvidenceText: params.rawEvidenceText,
      managerDraftNotes: params.managerDraftNotes,
    });
    return {
      mode: "deterministic",
      provider: params.config.model,
      managerSummary: det.managerSummary,
      claims: det.claims,
    };
  }

  try {
    const prompt = buildSynthesisPrompt(params);
    const rawText = await callUpstreamLlm(params.config, prompt);
    const parsed = LlmPacketOutputSchema.parse(extractJsonObject(rawText));

    const claims: CompetencyClaim[] = parsed.claims.map((c, idx) => ({
      id: `ai-${Date.now()}-${idx + 1}`,
      competency: c.competency,
      narrative: c.narrative,
      evidenceQuote: c.evidenceQuote,
      evidenceDate: c.evidenceDate,
      sourceLabel: c.sourceLabel,
      verified: false,
      dateAnchored: false,
      matchStart: null,
      matchEnd: null,
      ratingSignal: c.ratingSignal,
    }));

    const verification = verifyPacketClaims(claims, params.rawEvidenceText);
    return {
      mode: "ai",
      provider: `${params.config.provider}:${params.config.model}`,
      managerSummary: parsed.managerSummary,
      claims: verification.claims,
    };
  } catch (err) {
    const det = synthesizePacketDeterministically({
      employeeName: params.employeeName,
      rawEvidenceText: params.rawEvidenceText,
      managerDraftNotes: params.managerDraftNotes,
    });
    return {
      mode: "deterministic",
      provider: "deterministic-nlp-v1",
      fallbackReason:
        err instanceof Error ? err.message : "Upstream AI provider unavailable",
      managerSummary: det.managerSummary,
      claims: det.claims,
    };
  }
}
