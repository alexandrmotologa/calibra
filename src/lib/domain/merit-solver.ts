import { CalibrationPolicy, EmployeePacket } from "../storage/types";

export interface EmployeeMeritAllocation {
  employeeId: string;
  name: string;
  managerId: string;
  department: string;
  currentLevel: string;
  targetLevel: string;
  finalRating: EmployeePacket["finalRating"];
  packetStatus: EmployeePacket["packetStatus"];
  payrollEligibility: "ELIGIBLE_LOCKED" | "HOLD_PENDING_LOCK" | "HOLD_BLOCKED_PACKET";
  promotionApplied: boolean;
  baseSalaryEur: number;
  promoFloorPct: number;
  meritVariablePct: number;
  totalRaisePct: number;
  raiseEur: number;
  newSalaryEur: number;
  budgetSharePct: number;
}

export interface MeritPoolSummary {
  totalPayrollBaseEur: number;
  approvedBudgetEur: number;
  promoFloorSpendEur: number;
  totalAllocatedEur: number;
  remainingBufferEur: number;
  utilizationPct: number;
  budgetStatus: "WITHIN_BUDGET" | "OVER_BUDGET";
  overageEur: number;
  lockedCount: number;
  pendingLockCount: number;
  blockedPacketCount: number;
  provisionalBlockedSpendEur: number;
  allocations: EmployeeMeritAllocation[];
}

function getPayrollEligibility(
  status: EmployeePacket["packetStatus"]
): EmployeeMeritAllocation["payrollEligibility"] {
  if (status === "LOCKED") return "ELIGIBLE_LOCKED";
  if (status === "READY_FOR_CALIBRATION") return "HOLD_PENDING_LOCK";
  return "HOLD_BLOCKED_PACKET";
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function solveMeritPool(params: {
  employees: EmployeePacket[];
  policy: CalibrationPolicy;
}): MeritPoolSummary {
  const { employees, policy } = params;
  const totalPayrollBaseEur = roundCents(
    employees.reduce((acc, emp) => acc + emp.baseSalaryEur, 0)
  );
  const approvedBudgetEur = roundCents(
    (totalPayrollBaseEur * policy.meritPoolPct) / 100
  );

  // Step 1: Compute guaranteed promotion floor (ineligible if rating === 1 Below)
  const drafts = employees.map((emp) => {
    const promotionApplied = emp.promotionProposed && emp.finalRating >= 2;
    const promoFloorPct = promotionApplied ? policy.minPromoRaisePct : 0;
    const promoFloorEur = roundCents((emp.baseSalaryEur * promoFloorPct) / 100);
    const multiplier = policy.tierMultipliers[emp.finalRating - 1] ?? 0;
    // Promoted staff already get the guaranteed promo floor; remaining variable weight is 0
    // unless non-promoted, or weight applies purely to merit tier. Keeping variable weight for
    // non-promoted employees ensures promotions don't double-dip before normal merit raises.
    const weight =
      emp.finalRating === 1 || promotionApplied ? 0 : emp.baseSalaryEur * multiplier;

    return {
      emp,
      promotionApplied,
      promoFloorPct,
      promoFloorEur,
      weight,
    };
  });

  const promoFloorSpendEur = roundCents(
    drafts.reduce((acc, d) => acc + d.promoFloorEur, 0)
  );

  const remainingForVariable = roundCents(approvedBudgetEur - promoFloorSpendEur);
  const totalWeight = drafts.reduce((acc, d) => acc + d.weight, 0);

  const overBudget = remainingForVariable < -0.01;
  const availableVariableEur = Math.max(0, remainingForVariable);
  const scaleFactor =
    totalWeight > 0 && availableVariableEur > 0 ? availableVariableEur / totalWeight : 0;

  const rawAllocations: EmployeeMeritAllocation[] = drafts.map((d) => {
    const variableEur =
      d.weight > 0 ? Math.floor(d.weight * scaleFactor * 100) / 100 : 0;
    const raiseEur = roundCents(d.promoFloorEur + variableEur);
    const totalRaisePct =
      d.emp.baseSalaryEur > 0
        ? Math.round((raiseEur / d.emp.baseSalaryEur) * 10000) / 100
        : 0;
    const meritVariablePct = Math.max(
      0,
      Math.round((totalRaisePct - d.promoFloorPct) * 100) / 100
    );

    return {
      employeeId: d.emp.id,
      name: d.emp.name,
      managerId: d.emp.managerId,
      department: d.emp.department,
      currentLevel: d.emp.currentLevel,
      targetLevel: d.emp.targetLevel,
      finalRating: d.emp.finalRating,
      packetStatus: d.emp.packetStatus,
      payrollEligibility: getPayrollEligibility(d.emp.packetStatus),
      promotionApplied: d.promotionApplied,
      baseSalaryEur: d.emp.baseSalaryEur,
      promoFloorPct: d.promoFloorPct,
      meritVariablePct,
      totalRaisePct,
      raiseEur,
      newSalaryEur: roundCents(d.emp.baseSalaryEur + raiseEur),
      budgetSharePct: 0,
    };
  });

  // Reconcile floor rounding residual cents onto the highest-weighted eligible employee
  // without ever exceeding approvedBudgetEur.
  if (!overBudget && totalWeight > 0) {
    const sumNow = roundCents(rawAllocations.reduce((acc, a) => acc + a.raiseEur, 0));
    const centsLeft = Math.round((approvedBudgetEur - sumNow) * 100);
    if (centsLeft > 0) {
      const eligibleIndices = drafts
        .map((d, idx) => ({ idx, weight: d.weight }))
        .filter((x) => x.weight > 0)
        .sort((a, b) => b.weight - a.weight);

      let remainingCents = centsLeft;
      let cursor = 0;
      while (remainingCents > 0 && eligibleIndices.length > 0) {
        const targetIdx = eligibleIndices[cursor % eligibleIndices.length].idx;
        const item = rawAllocations[targetIdx];
        item.raiseEur = roundCents(item.raiseEur + 0.01);
        item.newSalaryEur = roundCents(item.baseSalaryEur + item.raiseEur);
        item.totalRaisePct =
          item.baseSalaryEur > 0
            ? Math.round((item.raiseEur / item.baseSalaryEur) * 10000) / 100
            : 0;
        item.meritVariablePct = Math.max(
          0,
          Math.round((item.totalRaisePct - item.promoFloorPct) * 100) / 100
        );
        remainingCents -= 1;
        cursor += 1;
      }
    }
  }

  const totalAllocatedEur = roundCents(
    rawAllocations.reduce((acc, a) => acc + a.raiseEur, 0)
  );
  const allocations = rawAllocations.map((a) => ({
    ...a,
    budgetSharePct:
      totalAllocatedEur > 0
        ? Math.round((a.raiseEur / totalAllocatedEur) * 1000) / 10
        : 0,
  }));

  const overageEur = overBudget
    ? roundCents(totalAllocatedEur - approvedBudgetEur)
    : 0;

  const lockedCount = allocations.filter(
    (a) => a.payrollEligibility === "ELIGIBLE_LOCKED"
  ).length;
  const pendingLockCount = allocations.filter(
    (a) => a.payrollEligibility === "HOLD_PENDING_LOCK"
  ).length;
  const blockedPacketCount = allocations.filter(
    (a) => a.payrollEligibility === "HOLD_BLOCKED_PACKET"
  ).length;
  const provisionalBlockedSpendEur = roundCents(
    allocations
      .filter((a) => a.payrollEligibility === "HOLD_BLOCKED_PACKET")
      .reduce((acc, a) => acc + a.raiseEur, 0)
  );

  return {
    totalPayrollBaseEur,
    approvedBudgetEur,
    promoFloorSpendEur,
    totalAllocatedEur,
    remainingBufferEur: roundCents(approvedBudgetEur - totalAllocatedEur),
    utilizationPct:
      approvedBudgetEur > 0
        ? Math.round((totalAllocatedEur / approvedBudgetEur) * 1000) / 10
        : 0,
    budgetStatus: overBudget ? "OVER_BUDGET" : "WITHIN_BUDGET",
    overageEur,
    lockedCount,
    pendingLockCount,
    blockedPacketCount,
    provisionalBlockedSpendEur,
    allocations,
  };
}
