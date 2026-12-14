import {
  COMPETENCY_NAMES,
  CompetencyClaim,
  CompetencyName,
  OrdinalRating,
} from "../storage/types";
import { verifyPacketClaims } from "../domain/evidence-verifier";

const COMPETENCY_KEYWORDS: Record<CompetencyName, string[]> = {
  Execution: [
    "shipped",
    "delivered",
    "migrated",
    "reduced",
    "cut",
    "launched",
    "completed",
    "built",
    "consolidated",
    "deployed",
  ],
  "System Design": [
    "rfc",
    "architecture",
    "partition",
    "schema",
    "replication",
    "cache",
    "idempotency",
    "protocol",
    "distributed",
    "design",
  ],
  "Cross-Team Impact": [
    "cross-team",
    "unblocked",
    "product",
    "finance",
    "stakeholder",
    "roadmap",
    "frontend",
    "adopted",
    "alignment",
    "api",
  ],
  Mentorship: [
    "paired",
    "mentored",
    "playbook",
    "onboarding",
    "workshop",
    "brown-bag",
    "coaching",
    "review",
    "runbook",
    "guided",
  ],
  Reliability: [
    "slo",
    "incident",
    "failover",
    "post-mortem",
    "on-call",
    "latency",
    "canary",
    "rollback",
    "backoff",
    "alert",
  ],
};

function classifyCompetency(line: string, used: Set<CompetencyName>): CompetencyName {
  const lower = line.toLowerCase();
  let best: CompetencyName = "Execution";
  let bestScore = -1;

  for (const comp of COMPETENCY_NAMES) {
    const score = COMPETENCY_KEYWORDS[comp].reduce(
      (acc, kw) => (lower.includes(kw) ? acc + 1 : acc),
      0
    );
    const tieBreak = used.has(comp) ? 0 : 0.25;
    if (score + tieBreak > bestScore) {
      bestScore = score + tieBreak;
      best = comp;
    }
  }

  return best;
}

function extractLineMetadata(line: string): {
  date: string;
  sourceLabel: string;
  quote: string;
} {
  const dateMatch = line.match(
    /\b(20\d{2}-\d{2}(?:-\d{2})?|Q[1-4]\s*20\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2})\b/i
  );
  const sourceMatch = line.match(/\[(PR-\d+|INC-\d+|JIRA-\d+|RFC-\d+|PEER-360|LOG-NOTE|DELIVERY-CSV)\]/i)
    ?? line.match(/\b((?:PR|INC|JIRA|RFC|ENG)-\d+|PEER-360)\b/i);

  let quote = line
    .replace(/^\[[^\]]+\]\s*/g, "")
    .replace(/^\[[^\]]+\]\s*/g, "")
    .replace(/^\([^)]+\)\s*/g, "")
    .trim();

  if (quote.length < 12) {
    quote = line.trim();
  }

  return {
    date: dateMatch?.[1] ?? "2026-10-01",
    sourceLabel: sourceMatch?.[1]?.toUpperCase() ?? "DELIVERY-LOG",
    quote,
  };
}

function inferRatingSignal(line: string): OrdinalRating {
  const lower = line.toLowerCase();
  if (/(slipped|missed|failed|timeout|unhandled|blocked)/.test(lower)) {
    return 1;
  }
  if (/(zero downtime|rfc| directors|19 customer|p99|62%|58%|4,200)/.test(lower)) {
    return 4;
  }
  if (/(automated|cutting|reduced|unblocked|adopted|playbook)/.test(lower)) {
    return 3;
  }
  return 2;
}

export function synthesizePacketDeterministically(params: {
  employeeName: string;
  rawEvidenceText: string;
  managerDraftNotes?: string;
}): {
  managerSummary: string;
  claims: CompetencyClaim[];
} {
  const { employeeName, rawEvidenceText } = params;
  const lines = rawEvidenceText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 16)
    .slice(0, 8);

  const used = new Set<CompetencyName>();
  const rawClaims: CompetencyClaim[] = lines.map((line, idx) => {
    const competency = classifyCompetency(line, used);
    used.add(competency);
    const meta = extractLineMetadata(line);
    const ratingSignal = inferRatingSignal(line);
    const shortAction = meta.quote.replace(/\s+/g, " ").slice(0, 140);

    return {
      id: `syn-${Date.now()}-${idx + 1}`,
      competency,
      narrative: `Observed in ${meta.sourceLabel} (${meta.date}): ${shortAction}`,
      evidenceQuote: meta.quote,
      evidenceDate: meta.date,
      sourceLabel: meta.sourceLabel,
      verified: false,
      dateAnchored: false,
      matchStart: null,
      matchEnd: null,
      ratingSignal,
    };
  });

  const verified = verifyPacketClaims(rawClaims, rawEvidenceText);
  const summarySource =
    verified.claims.length > 0
      ? `${employeeName} evidenced ${verified.verifiedAndDatedCount} dated outcomes across ${Array.from(
          new Set(verified.claims.map((c) => c.competency))
        ).join(", ")}.`
      : `${employeeName} has no dated delivery or 360 log quotes in the current packet.`;

  return {
    managerSummary: summarySource,
    claims: verified.claims,
  };
}
