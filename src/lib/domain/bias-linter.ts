import {
  BiasFlag,
  BiasLexiconRule,
  CompetencyClaim,
} from "../storage/types";

export const DEFAULT_BIAS_LEXICON: BiasLexiconRule[] = [
  {
    id: "lex-rockstar",
    phrase: "rockstar",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Replace with the specific deliverable, metric, or outage resolved.",
  },
  {
    id: "lex-ninja",
    phrase: "ninja",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Name the technical contribution and verified delivery log.",
  },
  {
    id: "lex-guru",
    phrase: "guru",
    category: "TRAIT_LABEL",
    severity: "medium",
    requiresDateOrIncident: false,
    replacementHint: "Cite the architecture decision or mentoring session instead of an informal label.",
  },
  {
    id: "lex-aggressive",
    phrase: "aggressive",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Describe the concrete communication event, decision deadline, or review friction.",
  },
  {
    id: "lex-abrasive",
    phrase: "abrasive",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "State the specific feedback behavior observed in a dated PR or design review.",
  },
  {
    id: "lex-bossy",
    phrase: "bossy",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Describe how task delegation or alignment occurred with peers.",
  },
  {
    id: "lex-emotional",
    phrase: "emotional",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Focus on objective project risks or stakeholder disagreements raised.",
  },
  {
    id: "lex-gravitas",
    phrase: "lacks gravitas",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Specify which executive briefing or RFC review lacked clear trade-offs or data.",
  },
  {
    id: "lex-presence",
    phrase: "needs more presence",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Name the specific cross-team forum or presentation gap and measurable next step.",
  },
  {
    id: "lex-exec-presence",
    phrase: "executive presence",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Replace with observable decision framing, stakeholder alignment, or escalation clarity.",
  },
  {
    id: "lex-natural-leader",
    phrase: "natural leader",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Cite the team initiative, RFC, or mentoring outcome led by the employee.",
  },
  {
    id: "lex-cultural-fit",
    phrase: "cultural fit",
    category: "TRAIT_LABEL",
    severity: "high",
    requiresDateOrIncident: false,
    replacementHint: "Anchor collaboration claims to documented peer 360 examples.",
  },
  {
    id: "lex-likeable",
    phrase: "likeable",
    category: "TRAIT_LABEL",
    severity: "medium",
    requiresDateOrIncident: false,
    replacementHint: "Replace personality impression with measurable cross-team collaboration.",
  },
  {
    id: "lex-always",
    phrase: "always",
    category: "ABSOLUTE_GENERALIZATION",
    severity: "medium",
    requiresDateOrIncident: true,
    replacementHint: "Link an incident ID (PR-, INC-, JIRA-) or date instead of an absolute generalization.",
  },
  {
    id: "lex-never",
    phrase: "never",
    category: "ABSOLUTE_GENERALIZATION",
    severity: "medium",
    requiresDateOrIncident: true,
    replacementHint: "Cite the specific missed SLA, incident ID, or dated deliverable.",
  },
  {
    id: "lex-everyone-says",
    phrase: "everyone says",
    category: "ABSOLUTE_GENERALIZATION",
    severity: "high",
    requiresDateOrIncident: true,
    replacementHint: "Attribute feedback to named 360 peer quotes or dated review threads.",
  },
  {
    id: "lex-constantly",
    phrase: "constantly",
    category: "ABSOLUTE_GENERALIZATION",
    severity: "medium",
    requiresDateOrIncident: true,
    replacementHint: "Quantify the frequency with exact dates or ticket IDs.",
  },
  {
    id: "lex-nobody-trusts",
    phrase: "nobody trusts",
    category: "ABSOLUTE_GENERALIZATION",
    severity: "high",
    requiresDateOrIncident: true,
    replacementHint: "Reference the specific escalation or blocked handoff incident.",
  },
  {
    id: "lex-could-be-better",
    phrase: "could be better",
    category: "VAGUENESS_PHRASE",
    severity: "medium",
    requiresDateOrIncident: false,
    replacementHint: "State the concrete metric gap or target competency bar.",
  },
];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasIncidentOrDateAnchor(sentence: string): boolean {
  const incidentPattern = /\b(?:PR|INC|JIRA|ENG|SEC|OPS)-\d+\b|#\d{2,}\b/i;
  const datePattern =
    /\b20\d{2}-\d{2}(?:-\d{2})?\b|\bQ[1-4]\s*[-/]?\s*20\d{2}\b|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2}\b/i;
  return incidentPattern.test(sentence) || datePattern.test(sentence);
}

function getEnclosingSentence(text: string, index: number): string {
  const before = text.slice(0, index);
  const after = text.slice(index);
  const startMatch = Math.max(
    before.lastIndexOf("."),
    before.lastIndexOf("!"),
    before.lastIndexOf("?"),
    before.lastIndexOf("\n")
  );
  const endCandidates = [
    after.indexOf("."),
    after.indexOf("!"),
    after.indexOf("?"),
    after.indexOf("\n"),
  ].filter((v) => v !== -1);
  const endOffset = endCandidates.length > 0 ? Math.min(...endCandidates) : after.length;
  const start = startMatch === -1 ? 0 : startMatch + 1;
  return text.slice(start, index + endOffset).trim();
}

function stripAllLexiconTerms(text: string, lexicon: BiasLexiconRule[]): string {
  let cleaned = text;
  for (const rule of lexicon) {
    const escaped = escapeRegExp(rule.phrase.trim());
    if (!escaped) continue;
    const regex = new RegExp(`(?<![A-Za-z0-9-])${escaped}(?![A-Za-z0-9-])`, "gi");
    cleaned = cleaned.replace(regex, "");
  }
  return cleaned
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\b(is a|acts like a|who|and)\s*([,.;:!?]|$)/gi, "$2")
    .trim();
}

function buildObservableRewrite(params: {
  narrative: string;
  matchedStart: number;
  matchedEnd: number;
  rule: BiasLexiconRule;
  lexicon: BiasLexiconRule[];
  evidenceQuote?: string;
  evidenceDate?: string;
  sourceLabel?: string;
}): string {
  const {
    narrative,
    matchedStart,
    matchedEnd,
    rule,
    lexicon,
    evidenceQuote,
    evidenceDate,
    sourceLabel,
  } = params;
  const quoteSnippet = (evidenceQuote ?? "").trim();
  const datePart = evidenceDate?.trim() || "this cycle";
  const sourcePart = sourceLabel?.trim() || "verified delivery log";

  if (quoteSnippet.length >= 12) {
    const cleanQuote = quoteSnippet.replace(/\s+/g, " ").slice(0, 140);
    if (rule.category === "TRAIT_LABEL") {
      return `Demonstrated measurable impact in ${sourcePart} (${datePart}): "${cleanQuote}".`;
    }
    if (rule.category === "ABSOLUTE_GENERALIZATION") {
      const prefix = narrative.slice(0, matchedStart).trim();
      const suffix = narrative.slice(matchedEnd).trim();
      const stripped = stripAllLexiconTerms([prefix, suffix].filter(Boolean).join(" "), lexicon);
      const residualHits = lexicon.some((r) => {
        const esc = escapeRegExp(r.phrase.trim());
        return esc
          ? new RegExp(`(?<![A-Za-z0-9-])${esc}(?![A-Za-z0-9-])`, "i").test(stripped)
          : false;
      });
      if (!stripped || stripped.length < 14 || residualHits) {
        return `Verified delivery outcome in ${sourcePart} (${datePart}): "${cleanQuote}".`;
      }
      return `Observed in ${sourcePart} (${datePart}): "${cleanQuote}".`;
    }
    return `Measured gap noted in ${sourcePart} (${datePart}): "${cleanQuote}".`;
  }

  const prefix = narrative.slice(0, matchedStart).trim();
  const suffix = narrative.slice(matchedEnd).trim();
  const stripped = stripAllLexiconTerms([prefix, suffix].filter(Boolean).join(" "), lexicon);
  if (stripped.length >= 14) {
    return `${stripped.replace(/[.]+$/, "")} (cite dated delivery ticket or 360 quote).`;
  }
  return rule.replacementHint;
}

export function lintTextForBias(params: {
  text: string;
  claimId: string;
  lexicon: BiasLexiconRule[];
  evidenceQuote?: string;
  evidenceDate?: string;
  sourceLabel?: string;
}): BiasFlag[] {
  const { text, claimId, lexicon, evidenceQuote, evidenceDate, sourceLabel } = params;
  if (!text.trim()) return [];

  const flags: BiasFlag[] = [];
  const occupiedSpans: Array<{ start: number; end: number }> = [];

  for (const rule of lexicon) {
    const escaped = escapeRegExp(rule.phrase.trim());
    if (!escaped) continue;
    // Word boundaries on both sides, also skip hyphenated technical compounds like "always-on"
    const regex = new RegExp(`(?<![A-Za-z0-9-])${escaped}(?![A-Za-z0-9-])`, "gi");
    let match: RegExpExecArray | null;

    while ((match = regex.exec(text)) !== null) {
      const startIndex = match.index;
      const endIndex = startIndex + match[0].length;

      const overlaps = occupiedSpans.some(
        (span) => startIndex < span.end && endIndex > span.start
      );
      if (overlaps) continue;

      if (rule.requiresDateOrIncident) {
        const sentence = getEnclosingSentence(text, startIndex);
        if (hasIncidentOrDateAnchor(sentence)) {
          continue;
        }
      }

      occupiedSpans.push({ start: startIndex, end: endIndex });

      const reason =
        rule.category === "TRAIT_LABEL"
          ? `Unmeasurable personality label "${match[0]}" lacks observable behavior.`
          : rule.category === "ABSOLUTE_GENERALIZATION"
            ? `Absolute generalization "${match[0]}" requires a linked ticket ID or date.`
            : `Vague phrasing "${match[0]}" should be replaced with concrete metric evidence.`;

      flags.push({
        id: `flag-${claimId}-${rule.id}-${startIndex}`,
        claimId,
        category: rule.category,
        matchedPhrase: match[0],
        startIndex,
        endIndex,
        severity: rule.severity,
        reason,
        suggestedRewrite: buildObservableRewrite({
          narrative: text,
          matchedStart: startIndex,
          matchedEnd: endIndex,
          rule,
          lexicon,
          evidenceQuote,
          evidenceDate,
          sourceLabel,
        }),
      });
    }
  }

  return flags.sort((a, b) => a.startIndex - b.startIndex);
}

export function lintPacketBias(params: {
  claims: CompetencyClaim[];
  managerSummary: string;
  lexicon: BiasLexiconRule[];
}): BiasFlag[] {
  const { claims, managerSummary, lexicon } = params;
  const allFlags: BiasFlag[] = [];

  if (managerSummary.trim()) {
    const firstVerified = claims.find((c) => c.verified) ?? claims[0];
    allFlags.push(
      ...lintTextForBias({
        text: managerSummary,
        claimId: "summary",
        lexicon,
        evidenceQuote: firstVerified?.evidenceQuote,
        evidenceDate: firstVerified?.evidenceDate,
        sourceLabel: firstVerified?.sourceLabel,
      })
    );
  }

  for (const claim of claims) {
    allFlags.push(
      ...lintTextForBias({
        text: claim.narrative,
        claimId: claim.id,
        lexicon,
        evidenceQuote: claim.evidenceQuote,
        evidenceDate: claim.evidenceDate,
        sourceLabel: claim.sourceLabel,
      })
    );
  }

  return allFlags;
}
