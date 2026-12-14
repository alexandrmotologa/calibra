import { CompetencyClaim, PacketStatus } from "../storage/types";

export interface QuoteVerificationResult {
  verified: boolean;
  reason?: "EMPTY_QUOTE" | "QUOTE_TOO_SHORT" | "EMPTY_SOURCE" | "NOT_FOUND";
  matchStart: number | null;
  matchEnd: number | null;
  matchedText: string | null;
}

interface NormalizedSourceMap {
  normalized: string;
  indexMap: number[];
}

function normalizeChar(ch: string): string {
  // Replace curly quotes and dashes with ASCII equivalents, fold diacritics
  const replaced = ch
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014]/g, "-");
  const nfkd = replaced.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  return nfkd.toLowerCase();
}

export function normalizeText(input: string): string {
  return normalizeChar(input).replace(/\s+/g, " ").trim();
}

export function buildNormalizedIndexMap(rawText: string): NormalizedSourceMap {
  let normalized = "";
  const indexMap: number[] = [];
  let inWhitespace = true; // trim leading whitespace

  for (let i = 0; i < rawText.length; i++) {
    const rawCh = rawText[i];
    const normChunk = normalizeChar(rawCh);
    for (let j = 0; j < normChunk.length; j++) {
      const c = normChunk[j];
      if (/\s/.test(c)) {
        if (!inWhitespace && normalized.length > 0) {
          normalized += " ";
          indexMap.push(i);
          inWhitespace = true;
        }
      } else {
        normalized += c;
        indexMap.push(i);
        inWhitespace = false;
      }
    }
  }

  if (normalized.endsWith(" ")) {
    normalized = normalized.slice(0, -1);
    indexMap.pop();
  }

  return { normalized, indexMap };
}

export function hasDateAnchor(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const isoPattern = /\b20\d{2}-\d{2}(?:-\d{2})?\b/;
  const quarterPattern = /\bQ[1-4]\s*[-/]?\s*20\d{2}\b/i;
  const monthYearPattern =
    /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(?:\d{1,2},?\s+)?20\d{2}\b/i;
  const slashPattern = /\b\d{1,2}\/\d{1,2}\/20\d{2}\b/;
  return (
    isoPattern.test(trimmed) ||
    quarterPattern.test(trimmed) ||
    monthYearPattern.test(trimmed) ||
    slashPattern.test(trimmed)
  );
}

export function verifyQuoteAgainstSource(
  quote: string,
  sourceText: string
): QuoteVerificationResult {
  const normQuote = normalizeText(quote);
  if (!normQuote) {
    return { verified: false, reason: "EMPTY_QUOTE", matchStart: null, matchEnd: null, matchedText: null };
  }

  const wordCount = normQuote.split(" ").filter(Boolean).length;
  if (normQuote.length < 12 || wordCount < 3) {
    return { verified: false, reason: "QUOTE_TOO_SHORT", matchStart: null, matchEnd: null, matchedText: null };
  }

  if (!sourceText.trim()) {
    return { verified: false, reason: "EMPTY_SOURCE", matchStart: null, matchEnd: null, matchedText: null };
  }

  const { normalized, indexMap } = buildNormalizedIndexMap(sourceText);
  const pos = normalized.indexOf(normQuote);
  if (pos === -1) {
    return { verified: false, reason: "NOT_FOUND", matchStart: null, matchEnd: null, matchedText: null };
  }

  const matchStart = indexMap[pos] ?? 0;
  const endNormIdx = pos + normQuote.length - 1;
  const lastCharStart = indexMap[endNormIdx] ?? matchStart;
  const matchEnd = Math.min(sourceText.length, lastCharStart + 1);

  return {
    verified: true,
    matchStart,
    matchEnd,
    matchedText: sourceText.slice(matchStart, matchEnd),
  };
}

export interface PacketVerificationSummary {
  claims: CompetencyClaim[];
  totalClaims: number;
  verifiedCount: number;
  unverifiedCount: number;
  dateAnchoredCount: number;
  verifiedAndDatedCount: number;
  specificityDensity: number;
}

export function verifyPacketClaims(
  claims: CompetencyClaim[],
  sourceText: string
): PacketVerificationSummary {
  const verifiedClaims = claims.map((claim) => {
    const result = verifyQuoteAgainstSource(claim.evidenceQuote, sourceText);
    const quoteLineContext =
      result.verified && result.matchStart !== null
        ? extractEnclosingLine(sourceText, result.matchStart)
        : "";
    const dateAnchored =
      hasDateAnchor(claim.evidenceDate) || hasDateAnchor(quoteLineContext);

    return {
      ...claim,
      verified: result.verified,
      dateAnchored,
      matchStart: result.matchStart,
      matchEnd: result.matchEnd,
    };
  });

  const totalClaims = verifiedClaims.length;
  const verifiedCount = verifiedClaims.filter((c) => c.verified).length;
  const unverifiedCount = totalClaims - verifiedCount;
  const dateAnchoredCount = verifiedClaims.filter((c) => c.dateAnchored).length;
  const verifiedAndDatedCount = verifiedClaims.filter(
    (c) => c.verified && c.dateAnchored
  ).length;
  const specificityDensity =
    totalClaims === 0
      ? 0
      : Math.round((verifiedAndDatedCount / totalClaims) * 1000) / 10;

  return {
    claims: verifiedClaims,
    totalClaims,
    verifiedCount,
    unverifiedCount,
    dateAnchoredCount,
    verifiedAndDatedCount,
    specificityDensity,
  };
}

function extractEnclosingLine(text: string, index: number): string {
  const start = text.lastIndexOf("\n", index);
  const end = text.indexOf("\n", index);
  return text.slice(start === -1 ? 0 : start + 1, end === -1 ? text.length : end);
}

export function evaluatePacketGateStatus(params: {
  verification: PacketVerificationSummary;
  biasFlagCount: number;
  minSpecificityDensity: number;
  currentlyLocked: boolean;
}): PacketStatus {
  const { verification, biasFlagCount, minSpecificityDensity, currentlyLocked } = params;
  const passesGates =
    verification.totalClaims > 0 &&
    verification.unverifiedCount === 0 &&
    biasFlagCount === 0 &&
    verification.specificityDensity >= minSpecificityDensity;

  if (!passesGates) {
    return "NEEDS_EVIDENCE_REWRITE";
  }
  return currentlyLocked ? "LOCKED" : "READY_FOR_CALIBRATION";
}
