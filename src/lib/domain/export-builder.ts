import {
  BiasFlag,
  EmployeePacket,
  ManagerProfile,
  RATING_LABELS,
} from "../storage/types";
import { EmployeeMeritAllocation, MeritPoolSummary } from "./merit-solver";
import { PacketVerificationSummary } from "./evidence-verifier";

export function sanitizeCsvCell(raw: string | number | boolean | null | undefined): string {
  const str = String(raw ?? "");
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const safe = needsFormulaGuard ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildMeritPayrollCsv(params: {
  cycleName: string;
  employees: EmployeePacket[];
  managers: ManagerProfile[];
  merit: MeritPoolSummary;
}): string {
  const { cycleName, employees, managers, merit } = params;
  const managerMap = new Map(managers.map((m) => [m.id, m.name]));
  const empMap = new Map(employees.map((e) => [e.id, e]));

  const headers = [
    "cycle_name",
    "employee_id",
    "employee_name",
    "department",
    "manager_name",
    "current_level",
    "target_level",
    "final_rating",
    "rating_label",
    "packet_status",
    "payroll_eligibility",
    "promotion_applied",
    "base_salary_eur",
    "promo_floor_pct",
    "merit_variable_pct",
    "total_raise_pct",
    "raise_eur",
    "new_salary_eur",
  ];

  const rows = merit.allocations.map((alloc) => {
    const emp = empMap.get(alloc.employeeId);
    return [
      cycleName,
      alloc.employeeId,
      alloc.name,
      alloc.department,
      managerMap.get(alloc.managerId) ?? alloc.managerId,
      alloc.currentLevel,
      alloc.targetLevel,
      alloc.finalRating,
      RATING_LABELS[alloc.finalRating],
      emp?.packetStatus ?? alloc.packetStatus,
      alloc.payrollEligibility,
      alloc.promotionApplied ? "YES" : "NO",
      alloc.baseSalaryEur.toFixed(2),
      alloc.promoFloorPct.toFixed(2),
      alloc.meritVariablePct.toFixed(2),
      alloc.totalRaisePct.toFixed(2),
      alloc.raiseEur.toFixed(2),
      alloc.newSalaryEur.toFixed(2),
    ]
      .map(sanitizeCsvCell)
      .join(",");
  });

  return [headers.join(","), ...rows].join("\r\n");
}

export function buildPromotionPacketMarkdown(params: {
  cycleName: string;
  employee: EmployeePacket;
  managerName: string;
  verification: PacketVerificationSummary;
  biasFlags: BiasFlag[];
  allocation?: EmployeeMeritAllocation;
}): string {
  const { cycleName, employee, managerName, verification, biasFlags, allocation } = params;

  const lines: string[] = [
    `# Calibration & Promotion Packet: ${employee.name}`,
    "",
    `- Cycle: ${cycleName}`,
    `- Role & Level: ${employee.roleTitle} (${employee.currentLevel} -> ${employee.targetLevel})`,
    `- Department: ${employee.department}`,
    `- Manager: ${managerName}`,
    `- Rating: ${employee.finalRating} (${RATING_LABELS[employee.finalRating]})`,
    `- Packet Status: ${employee.packetStatus}`,
    `- Specificity Density: ${verification.specificityDensity}% (${verification.verifiedAndDatedCount}/${verification.totalClaims} claims verified and dated)`,
    `- Open Bias Flags: ${biasFlags.length}`,
  ];

  if (allocation) {
    lines.push(
      `- Merit Adjustment: +${allocation.totalRaisePct.toFixed(2)}% (+EUR ${allocation.raiseEur.toFixed(2)}) -> EUR ${allocation.newSalaryEur.toFixed(2)}`
    );
  }

  if (employee.lockedBy && employee.lockedAt) {
    lines.push(`- Committee Lock: ${employee.lockedBy} at ${employee.lockedAt}`);
  }

  lines.push("", "## Manager Calibration Summary", "", employee.managerSummary || "No summary provided.", "", "## Competency Evidence Matrix", "");

  for (const claim of verification.claims) {
    const statusTag = claim.verified ? "VERIFIED" : "UNVERIFIED_CLAIM";
    lines.push(
      `### ${claim.competency} [${statusTag}]`,
      `- Narrative: ${claim.narrative}`,
      `- Verbatim Quote (${claim.sourceLabel || "Source"} | ${claim.evidenceDate || "Undated"}): "${claim.evidenceQuote}"`,
      ""
    );
  }

  if (biasFlags.length > 0) {
    lines.push("## Open Anti-Bias Alerts", "");
    for (const flag of biasFlags) {
      lines.push(`- [${flag.category}] "${flag.matchedPhrase}": ${flag.reason}`);
    }
  }

  return lines.join("\n");
}

export function buildPromotionPacketText(params: {
  cycleName: string;
  employee: EmployeePacket;
  managerName: string;
  verification: PacketVerificationSummary;
  biasFlags: BiasFlag[];
  allocation?: EmployeeMeritAllocation;
}): string {
  return buildPromotionPacketMarkdown(params)
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/^- /gm, "* ");
}
