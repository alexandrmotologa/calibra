import {
  CalibrationPolicy,
  EmployeePacket,
  ManagerProfile,
  OrdinalRating,
  RATING_LABELS,
} from "../storage/types";

export interface RatingBucketStat {
  rating: OrdinalRating;
  label: string;
  actualCount: number;
  actualPct: number;
  targetPct: number;
  deltaPct: number;
}

export interface BellCurvePoint {
  x: number;
  actualDensity: number;
  targetDensity: number;
}

export type ManagerSkewStatus =
  | "LENIENCY_SKEW"
  | "SEVERITY_SKEW"
  | "CALIBRATED"
  | "INSUFFICIENT_SAMPLE";

export interface ManagerCalibrationStat {
  managerId: string;
  managerName: string;
  department: string;
  title: string;
  teamSize: number;
  meanRating: number;
  deltaFromOrgMean: number;
  zScore: number | null;
  status: ManagerSkewStatus;
  lockedCount: number;
  readyCount: number;
  rewriteRequiredCount: number;
  promotionCount: number;
  ratingCounts: Record<OrdinalRating, number>;
}

export interface OrgCalibrationReport {
  totalEmployees: number;
  orgMean: number;
  orgStdDev: number;
  targetMean: number;
  targetStdDev: number;
  buckets: RatingBucketStat[];
  bellCurve: BellCurvePoint[];
  managers: ManagerCalibrationStat[];
  skewedManagerCount: number;
}

function gaussianPdf(x: number, mean: number, stdDev: number): number {
  const safeStd = Math.max(0.25, stdDev);
  const exponent = -0.5 * Math.pow((x - mean) / safeStd, 2);
  return (1 / (safeStd * Math.sqrt(2 * Math.PI))) * Math.exp(exponent);
}

export function computeTargetMoments(
  targetDistPct: [number, number, number, number]
): { targetMean: number; targetStdDev: number } {
  const probs = targetDistPct.map((pct) => pct / 100);
  const ratings: OrdinalRating[] = [1, 2, 3, 4];

  const targetMean = ratings.reduce((acc, r, idx) => acc + r * probs[idx], 0);
  const variance = ratings.reduce(
    (acc, r, idx) => acc + Math.pow(r - targetMean, 2) * probs[idx],
    0
  );

  return {
    targetMean: Math.round(targetMean * 1000) / 1000,
    targetStdDev: Math.round(Math.sqrt(variance) * 1000) / 1000,
  };
}

export function computeOrgCalibration(params: {
  employees: EmployeePacket[];
  managers: ManagerProfile[];
  policy: CalibrationPolicy;
}): OrgCalibrationReport {
  const { employees, managers, policy } = params;
  const totalEmployees = employees.length;
  const { targetMean, targetStdDev } = computeTargetMoments(policy.targetDistribution);

  const counts: Record<OrdinalRating, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const emp of employees) {
    counts[emp.finalRating] = (counts[emp.finalRating] ?? 0) + 1;
  }

  const orgMeanRaw =
    totalEmployees === 0
      ? targetMean
      : employees.reduce((acc, e) => acc + e.finalRating, 0) / totalEmployees;

  const orgVariance =
    totalEmployees === 0
      ? Math.pow(targetStdDev, 2)
      : employees.reduce((acc, e) => acc + Math.pow(e.finalRating - orgMeanRaw, 2), 0) /
        totalEmployees;
  const orgStdDevRaw = Math.sqrt(orgVariance);
  // Guard against zero division when all ratings are identical
  const effectiveOrgStd = Math.max(orgStdDevRaw, targetStdDev, 0.25);

  const ratings: OrdinalRating[] = [1, 2, 3, 4];
  const buckets: RatingBucketStat[] = ratings.map((r, idx) => {
    const actualCount = counts[r];
    const actualPct =
      totalEmployees === 0 ? 0 : Math.round((actualCount / totalEmployees) * 1000) / 10;
    const targetPct = policy.targetDistribution[idx];
    return {
      rating: r,
      label: RATING_LABELS[r],
      actualCount,
      actualPct,
      targetPct,
      deltaPct: Math.round((actualPct - targetPct) * 10) / 10,
    };
  });

  const bellCurve: BellCurvePoint[] = [];
  for (let step = 5; step <= 45; step += 1) {
    const x = step / 10;
    bellCurve.push({
      x,
      actualDensity: Math.round(gaussianPdf(x, orgMeanRaw, effectiveOrgStd) * 10000) / 10000,
      targetDensity: Math.round(gaussianPdf(x, targetMean, targetStdDev) * 10000) / 10000,
    });
  }

  const managerStats: ManagerCalibrationStat[] = managers.map((mgr) => {
    const reports = employees.filter((e) => e.managerId === mgr.id);
    const teamSize = reports.length;
    const ratingCounts: Record<OrdinalRating, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const rep of reports) {
      ratingCounts[rep.finalRating] = (ratingCounts[rep.finalRating] ?? 0) + 1;
    }

    const meanRating =
      teamSize === 0
        ? 0
        : Math.round((reports.reduce((acc, r) => acc + r.finalRating, 0) / teamSize) * 100) /
          100;
    const deltaFromOrgMean =
      teamSize === 0 ? 0 : Math.round((meanRating - orgMeanRaw) * 100) / 100;

    let zScore: number | null = null;
    let status: ManagerSkewStatus = "INSUFFICIENT_SAMPLE";

    if (teamSize >= policy.minTeamSampleSize) {
      const se = effectiveOrgStd / Math.sqrt(teamSize);
      const rawZ = (meanRating - orgMeanRaw) / se;
      zScore = Math.round(rawZ * 100) / 100;
      if (zScore > policy.zScoreThreshold) {
        status = "LENIENCY_SKEW";
      } else if (zScore < -policy.zScoreThreshold) {
        status = "SEVERITY_SKEW";
      } else {
        status = "CALIBRATED";
      }
    }

    return {
      managerId: mgr.id,
      managerName: mgr.name,
      department: mgr.department,
      title: mgr.title,
      teamSize,
      meanRating,
      deltaFromOrgMean,
      zScore,
      status,
      lockedCount: reports.filter((r) => r.packetStatus === "LOCKED").length,
      readyCount: reports.filter((r) => r.packetStatus === "READY_FOR_CALIBRATION").length,
      rewriteRequiredCount: reports.filter(
        (r) => r.packetStatus === "NEEDS_EVIDENCE_REWRITE"
      ).length,
      promotionCount: reports.filter((r) => r.promotionProposed && r.finalRating >= 2).length,
      ratingCounts,
    };
  });

  managerStats.sort((a, b) => {
    const absA = a.zScore === null ? -1 : Math.abs(a.zScore);
    const absB = b.zScore === null ? -1 : Math.abs(b.zScore);
    return absB - absA;
  });

  return {
    totalEmployees,
    orgMean: Math.round(orgMeanRaw * 100) / 100,
    orgStdDev: Math.round(orgStdDevRaw * 100) / 100,
    targetMean: Math.round(targetMean * 100) / 100,
    targetStdDev: Math.round(targetStdDev * 100) / 100,
    buckets,
    bellCurve,
    managers: managerStats,
    skewedManagerCount: managerStats.filter(
      (m) => m.status === "LENIENCY_SKEW" || m.status === "SEVERITY_SKEW"
    ).length,
  };
}
