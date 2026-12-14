import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AiProviderSchema, resolveAiConfig } from "@/lib/ai/request-config";
import { runPacketSynthesis } from "@/lib/ai/client";
import { synthesizePacketDeterministically } from "@/lib/ai/fallback";
import {
  consumeAiRateLimit,
  getClientIpFromRequest,
  hashClientIp,
} from "@/lib/ai/rate-limit";
import { verifyPacketClaims } from "@/lib/domain/evidence-verifier";
import { DEFAULT_BIAS_LEXICON, lintPacketBias } from "@/lib/domain/bias-linter";
import { BiasLexiconRuleSchema, RoleLevelSchema } from "@/lib/storage/types";

const SynthesizeRequestSchema = z.object({
  employeeName: z.string().min(1).max(120),
  roleTitle: z.string().min(1).max(120),
  currentLevel: RoleLevelSchema,
  targetLevel: RoleLevelSchema,
  rawEvidenceText: z.string().min(12).max(25_000),
  managerDraftNotes: z.string().max(8_000).optional().default(""),
  biasLexicon: z.array(BiasLexiconRuleSchema).optional(),
  aiProvider: AiProviderSchema.optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = SynthesizeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid packet synthesis request.",
        issues: parsed.error.issues.slice(0, 5),
      },
      { status: 400 }
    );
  }

  const byokKey = req.headers.get("x-calibra-ai-key")?.trim();
  const aiConfig = resolveAiConfig({
    provider: parsed.data.aiProvider,
    apiKey: byokKey,
  });

  const lexicon = parsed.data.biasLexicon ?? DEFAULT_BIAS_LEXICON;

  if (aiConfig.provider !== "deterministic") {
    const ipHash = hashClientIp(getClientIpFromRequest(req));
    const rate = await consumeAiRateLimit(ipHash);
    if (!rate.allowed) {
      const det = synthesizePacketDeterministically({
        employeeName: parsed.data.employeeName,
        rawEvidenceText: parsed.data.rawEvidenceText,
        managerDraftNotes: parsed.data.managerDraftNotes,
      });
      const verification = verifyPacketClaims(det.claims, parsed.data.rawEvidenceText);
      const biasFlags = lintPacketBias({
        claims: verification.claims,
        managerSummary: det.managerSummary,
        lexicon,
      });
      return NextResponse.json({
        mode: "deterministic",
        provider: "deterministic-nlp-v1",
        rateLimited: true,
        rateLimit: rate,
        fallbackReason: `Rate limit reached (${rate.limitReason}); compiled deterministically.`,
        managerSummary: det.managerSummary,
        claims: verification.claims,
        verification,
        biasFlags,
      });
    }
  }

  const result = await runPacketSynthesis({
    config: aiConfig,
    employeeName: parsed.data.employeeName,
    roleTitle: parsed.data.roleTitle,
    currentLevel: parsed.data.currentLevel,
    targetLevel: parsed.data.targetLevel,
    rawEvidenceText: parsed.data.rawEvidenceText,
    managerDraftNotes: parsed.data.managerDraftNotes,
  });

  const verification = verifyPacketClaims(
    result.claims,
    parsed.data.rawEvidenceText
  );
  const biasFlags = lintPacketBias({
    claims: verification.claims,
    managerSummary: result.managerSummary,
    lexicon,
  });

  return NextResponse.json({
    mode: result.mode,
    provider: result.provider,
    rateLimited: false,
    fallbackReason: result.fallbackReason,
    managerSummary: result.managerSummary,
    claims: verification.claims,
    verification,
    biasFlags,
  });
}
