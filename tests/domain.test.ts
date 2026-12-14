import { describe, expect, it } from "vitest";
import {
  evaluatePacketGateStatus,
  hasDateAnchor,
  verifyPacketClaims,
  verifyQuoteAgainstSource,
} from "../src/lib/domain/evidence-verifier";
import {
  DEFAULT_BIAS_LEXICON,
  lintPacketBias,
  lintTextForBias,
} from "../src/lib/domain/bias-linter";
import {
  computeOrgCalibration,
  computeTargetMoments,
} from "../src/lib/domain/calibration";
import { solveMeritPool } from "../src/lib/domain/merit-solver";
import { parseEvidenceUpload } from "../src/lib/domain/intake-parser";
import { buildMeritPayrollCsv, sanitizeCsvCell } from "../src/lib/domain/export-builder";
import { createSeedState } from "../src/lib/data/seed";
import { CalibraStateSchema } from "../src/lib/storage/types";

describe("evidence-verifier", () => {
  it("verifies verbatim substring ignoring curly quotes, diacritics, and whitespace", () => {
    const source =
      "[2026-09-12] [PR-4410] Migrated   14 billing workers with “zero downtime” across café nodes.";
    const res = verifyQuoteAgainstSource(
      'Migrated 14 billing workers with "zero downtime" across cafe nodes.',
      source
    );
    expect(res.verified).toBe(true);
    expect(res.matchStart).not.toBeNull();
    expect(res.matchEnd).not.toBeNull();
  });

  it("rejects short generic quotes under 12 characters or 3 words", () => {
    const source = "Shipped fast builds in Q3 2026 across all runners.";
    const tooShort = verifyQuoteAgainstSource("shipped fast", source);
    expect(tooShort.verified).toBe(false);
    expect(tooShort.reason).toBe("QUOTE_TOO_SHORT");
  });

  it("detects date anchors and computes specificity density", () => {
    expect(hasDateAnchor("2026-10-14")).toBe(true);
    expect(hasDateAnchor("Q3 2026")).toBe(true);
    expect(hasDateAnchor("Oct 2026")).toBe(true);
    expect(hasDateAnchor("undated note")).toBe(false);

    const summary = verifyPacketClaims(
      [
        {
          id: "c1",
          competency: "Execution",
          narrative: "Migrated billing workers.",
          evidenceQuote: "Migrated 14 billing workers with zero downtime.",
          evidenceDate: "2026-09-12",
          sourceLabel: "PR-4410",
          verified: false,
          dateAnchored: false,
          matchStart: null,
          matchEnd: null,
          ratingSignal: 3,
        },
        {
          id: "c2",
          competency: "Mentorship",
          narrative: "Mentored peers.",
          evidenceQuote: "Hallucinated quote not present in source text.",
          evidenceDate: "2026-10-01",
          sourceLabel: "PEER-360",
          verified: false,
          dateAnchored: false,
          matchStart: null,
          matchEnd: null,
          ratingSignal: 3,
        },
      ],
      "[2026-09-12] Migrated 14 billing workers with zero downtime."
    );

    expect(summary.verifiedCount).toBe(1);
    expect(summary.unverifiedCount).toBe(1);
    expect(summary.specificityDensity).toBe(50);

    const gate = evaluatePacketGateStatus({
      verification: summary,
      biasFlagCount: 0,
      minSpecificityDensity: 70,
      currentlyLocked: false,
    });
    expect(gate).toBe("NEEDS_EVIDENCE_REWRITE");
  });
});

describe("bias-linter", () => {
  it("flags personality trait labels and unanchored generalizations", () => {
    const flags = lintTextForBias({
      text: "Claire is a natural leader and rockstar who always resolves incidents.",
      claimId: "c1",
      lexicon: DEFAULT_BIAS_LEXICON,
      evidenceQuote: "Resolved Redis cluster failover in 11 minutes.",
      evidenceDate: "2026-11-10",
      sourceLabel: "INC-891",
    });

    const phrases = flags.map((f) => f.matchedPhrase.toLowerCase());
    expect(phrases).toContain("natural leader");
    expect(phrases).toContain("rockstar");
    expect(phrases).toContain("always");
    expect(flags[0].suggestedRewrite).toContain("INC-891");
  });

  it("exempts generalization when sentence cites an incident ID or date and skips hyphenated compounds", () => {
    const flags = lintTextForBias({
      text: "Maintained always-on telemetry and never missed SLA in INC-804 (2026-10-04).",
      claimId: "c2",
      lexicon: DEFAULT_BIAS_LEXICON,
    });
    expect(flags).toHaveLength(0);
  });

  it("scans seed packet for bias flags", () => {
    const seed = createSeedState();
    const claire = seed.employees.find((e) => e.id === "emp-01")!;
    const flags = lintPacketBias({
      claims: claire.claims,
      managerSummary: claire.managerSummary,
      lexicon: seed.biasLexicon,
    });
    expect(flags.length).toBeGreaterThanOrEqual(3);
  });
});

describe("calibration Z-score math", () => {
  it("computes target moments [5, 65, 22, 8] -> mu 2.33, sigma ~0.69", () => {
    const { targetMean, targetStdDev } = computeTargetMoments([5, 65, 22, 8]);
    expect(targetMean).toBeCloseTo(2.33, 2);
    expect(targetStdDev).toBeCloseTo(0.693, 2);
  });

  it("flags leniency skew, severity skew, calibrated, and insufficient sample accurately", () => {
    const seed = createSeedState();
    const report = computeOrgCalibration({
      employees: seed.employees,
      managers: seed.managers,
      policy: seed.policy,
    });

    const elena = report.managers.find((m) => m.managerId === "mgr-elena")!;
    const marcus = report.managers.find((m) => m.managerId === "mgr-marcus")!;
    const nadia = report.managers.find((m) => m.managerId === "mgr-nadia")!;
    const tomas = report.managers.find((m) => m.managerId === "mgr-tomas")!;

    expect(elena.status).toBe("LENIENCY_SKEW");
    expect(elena.zScore!).toBeGreaterThan(1.25);
    expect(marcus.status).toBe("CALIBRATED");
    expect(nadia.status).toBe("SEVERITY_SKEW");
    expect(nadia.zScore!).toBeLessThan(-1.25);
    expect(tomas.status).toBe("INSUFFICIENT_SAMPLE");
    expect(tomas.zScore).toBeNull();
  });

  it("guards against zero division when all employees share identical ratings", () => {
    const seed = createSeedState();
    const uniformEmployees = seed.employees.map((e) => ({
      ...e,
      finalRating: 2 as const,
    }));
    const report = computeOrgCalibration({
      employees: uniformEmployees,
      managers: seed.managers,
      policy: seed.policy,
    });
    expect(Number.isFinite(report.orgMean)).toBe(true);
    for (const mgr of report.managers) {
      if (mgr.zScore !== null) {
        expect(Number.isFinite(mgr.zScore)).toBe(true);
        expect(mgr.zScore).toBe(0);
      }
    }
  });
});

describe("merit-solver", () => {
  it("never exceeds approved pool budget and guarantees promo floor while giving Below 0%", () => {
    const seed = createSeedState();
    const result = solveMeritPool({
      employees: seed.employees,
      policy: seed.policy,
    });

    expect(result.budgetStatus).toBe("WITHIN_BUDGET");
    expect(result.totalAllocatedEur).toBeLessThanOrEqual(result.approvedBudgetEur);

    const victor = result.allocations.find((a) => a.employeeId === "emp-12")!;
    expect(victor.finalRating).toBe(1);
    expect(victor.totalRaisePct).toBe(0);
    expect(victor.raiseEur).toBe(0);

    const claire = result.allocations.find((a) => a.employeeId === "emp-01")!;
    expect(claire.promotionApplied).toBe(true);
    expect(claire.totalRaisePct).toBeGreaterThanOrEqual(seed.policy.minPromoRaisePct);
  });

  it("flags OVER_BUDGET when promo floors alone exceed the approved merit pool", () => {
    const seed = createSeedState();
    const tightPolicy = {
      ...seed.policy,
      meritPoolPct: 1.0,
      minPromoRaisePct: 15,
    };
    const result = solveMeritPool({
      employees: seed.employees,
      policy: tightPolicy,
    });

    expect(result.budgetStatus).toBe("OVER_BUDGET");
    expect(result.overageEur).toBeGreaterThan(0);
  });
});

describe("intake-parser and export-builder", () => {
  it("parses RFC-4180 CSV delivery logs and enforces 4 MB upload cap", () => {
    const csv = [
      "date,source,author,quote",
      '2026-10-01,PR-101,Alex,"Shipped zero-downtime cache migration, reducing p99 by 40%."',
    ].join("\n");
    const parsed = parseEvidenceUpload({ fileName: "cycle.csv", content: csv });
    expect(parsed.format).toBe("csv");
    expect(parsed.entries).toHaveLength(1);
    expect(parsed.normalizedEvidenceText).toContain("PR-101");

    expect(() =>
      parseEvidenceUpload({
        fileName: "huge.csv",
        content: "date,quote\n2026-01-01,ok",
        byteLength: 5 * 1024 * 1024,
      })
    ).toThrow(/4 MB/);
  });

  it("escapes CSV formula injection characters on payroll export", () => {
    expect(sanitizeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(sanitizeCsvCell("-100")).toBe("'-100");
    expect(sanitizeCsvCell("@mention")).toBe("'@mention");

    const seed = createSeedState();
    const merit = solveMeritPool({ employees: seed.employees, policy: seed.policy });
    const csv = buildMeritPayrollCsv({
      cycleName: "=EVIL_CYCLE",
      employees: seed.employees,
      managers: seed.managers,
      merit,
    });
    expect(csv.split("\r\n")[1].startsWith("'=EVIL_CYCLE")).toBe(true);
    expect(csv.split("\r\n")[0]).toContain("payroll_eligibility");
  });

  it("ensures rewriting an absolute generalization leaves zero residual lexicon terms", () => {
    const flags = lintTextForBias({
      text: "Claire is a natural leader who always steps up and acts like a rockstar.",
      claimId: "summary",
      lexicon: DEFAULT_BIAS_LEXICON,
      evidenceQuote: "Migrated 14 multi-tenant billing workers to cell-based partitioning.",
      evidenceDate: "2026-08-19",
      sourceLabel: "PR-4410",
    });

    const alwaysFlag = flags.find((f) => f.matchedPhrase.toLowerCase() === "always");
    expect(alwaysFlag).toBeDefined();

    const reLint = lintTextForBias({
      text: alwaysFlag!.suggestedRewrite,
      claimId: "summary",
      lexicon: DEFAULT_BIAS_LEXICON,
    });
    expect(reLint).toHaveLength(0);
  });

  it("tracks locked, pending, and blocked payroll eligibility counts and rejects oversized state", () => {
    const seed = createSeedState();
    const merit = solveMeritPool({ employees: seed.employees, policy: seed.policy });
    expect(merit.lockedCount).toBe(2);
    expect(merit.blockedPacketCount).toBe(4);
    expect(merit.pendingLockCount).toBe(8);
    expect(merit.provisionalBlockedSpendEur).toBeGreaterThan(0);

    const daniel = merit.allocations.find((a) => a.employeeId === "emp-06")!;
    const claire = merit.allocations.find((a) => a.employeeId === "emp-01")!;
    expect(daniel.payrollEligibility).toBe("ELIGIBLE_LOCKED");
    expect(claire.payrollEligibility).toBe("HOLD_BLOCKED_PACKET");

    const oversized = {
      ...seed,
      employees: Array.from({ length: 251 }, (_, i) => ({
        ...seed.employees[0],
        id: `emp-extra-${i}`,
      })),
    };
    expect(CalibraStateSchema.safeParse(oversized).success).toBe(false);
  });
});
