"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCheck, FileText, Lock, Send, Unlock } from "lucide-react";
import { useCalibra } from "@/lib/storage/store";
import { OrdinalRating, RATING_LABELS } from "@/lib/storage/types";
import { BellCurveChart } from "@/components/shared/BellCurveChart";
import { PacketStatusBadge, SkewStatusBadge } from "@/components/shared/StatusBadge";
import { A4PacketModal } from "@/components/shared/A4PacketModal";
import { ActionLoader } from "@/components/shared/ActionLoader";

function formatEur(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function CalibrationMeritPage() {
  const {
    state,
    calibrationReport,
    meritSummary,
    packetComputedMap,
    setCommitteeRating,
    toggleLockPacket,
    lockAllReadyPackets,
    dispatchOutboxWebhook,
    updatePolicy,
  } = useCalibra();

  const [managerFilter, setManagerFilter] = useState<string>("all");
  const [modalEmployeeId, setModalEmployeeId] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const managerMap = useMemo(
    () => new Map(state.managers.map((m) => [m.id, m.name])),
    [state.managers]
  );

  const managerStatusMap = useMemo(
    () => new Map(calibrationReport.managers.map((m) => [m.managerId, m])),
    [calibrationReport.managers]
  );

  const allocationMap = useMemo(
    () => new Map(meritSummary.allocations.map((a) => [a.employeeId, a])),
    [meritSummary.allocations]
  );

  const filteredEmployees = useMemo(() => {
    if (managerFilter === "all") return state.employees;
    return state.employees.filter((e) => e.managerId === managerFilter);
  }, [managerFilter, state.employees]);

  const modalComputed = modalEmployeeId ? packetComputedMap.get(modalEmployeeId) : null;

  const handlePublishSummary = async () => {
    setPublishing(true);
    try {
      await dispatchOutboxWebhook({
        eventType: "calibration.committee_summary",
        subject: `Calibration Cycle Snapshot: ${meritSummary.lockedCount}/${state.employees.length} locked, EUR ${formatEur(meritSummary.totalAllocatedEur)} allocated`,
        bodyPreview: `Budget status: ${meritSummary.budgetStatus}. Locked: ${meritSummary.lockedCount}, Pending lock: ${meritSummary.pendingLockCount}, Blocked rewrite: ${meritSummary.blockedPacketCount}.`,
        payload: {
          cycleName: state.cycleName,
          budgetStatus: meritSummary.budgetStatus,
          totalAllocatedEur: meritSummary.totalAllocatedEur,
          approvedBudgetEur: meritSummary.approvedBudgetEur,
          lockedCount: meritSummary.lockedCount,
          blockedPacketCount: meritSummary.blockedPacketCount,
        },
      });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Live Merit Budget Solver Controls */}
      <section className="border border-[#E4E4E7] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E4E4E7] pb-3">
          <h1 className="text-xl sm:text-2xl font-bold text-[#09090B]">
            Cross-Team Calibration &amp; Merit Allocator
          </h1>
          <span className="font-mono-num text-xs text-[#52525B]">
            Total Payroll Base: EUR {formatEur(meritSummary.totalPayrollBaseEur)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label
              htmlFor="calib-merit-pool"
              className="block text-xs font-medium text-[#52525B]"
            >
              Merit Pool Budget (%)
            </label>
            <input
              id="calib-merit-pool"
              type="number"
              min={0}
              max={25}
              step={0.1}
              value={state.policy.meritPoolPct}
              onChange={(e) => {
                const val = Math.min(25, Math.max(0, Number(e.target.value) || 0));
                updatePolicy({ ...state.policy, meritPoolPct: val }, undefined, false);
              }}
              onBlur={() =>
                updatePolicy(
                  state.policy,
                  `Adjusted merit pool budget to ${state.policy.meritPoolPct.toFixed(1)}%.`,
                  true
                )
              }
              className="mt-1 w-full border border-[#E4E4E7] bg-white px-3 py-1.5 font-mono-num text-sm text-[#09090B]"
            />
          </div>

          <div>
            <label
              htmlFor="calib-promo-floor"
              className="block text-xs font-medium text-[#52525B]"
            >
              Min Promotion Floor (%)
            </label>
            <input
              id="calib-promo-floor"
              type="number"
              min={0}
              max={50}
              step={0.5}
              value={state.policy.minPromoRaisePct}
              onChange={(e) => {
                const val = Math.min(50, Math.max(0, Number(e.target.value) || 0));
                updatePolicy({ ...state.policy, minPromoRaisePct: val }, undefined, false);
              }}
              onBlur={() =>
                updatePolicy(
                  state.policy,
                  `Adjusted promotion raise floor to ${state.policy.minPromoRaisePct.toFixed(1)}%.`,
                  true
                )
              }
              className="mt-1 w-full border border-[#E4E4E7] bg-white px-3 py-1.5 font-mono-num text-sm text-[#09090B]"
            />
          </div>

          <div className="border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2">
            <div className="text-[11px] text-[#52525B]">Approved vs. Allocated</div>
            <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#09090B]">
              EUR {formatEur(meritSummary.totalAllocatedEur)} /{" "}
              {formatEur(meritSummary.approvedBudgetEur)}
            </div>
          </div>

          <div className="border border-[#E4E4E7] bg-[#FAFAFA] px-3 py-2">
            <div className="text-[11px] text-[#52525B]">Promo Floor / Utilization</div>
            <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#3730A3]">
              EUR {formatEur(meritSummary.promoFloorSpendEur)} ({meritSummary.utilizationPct.toFixed(1)}%)
            </div>
          </div>
        </div>

        {meritSummary.budgetStatus === "OVER_BUDGET" && (
          <div
            role="alert"
            className="flex items-center gap-2 border border-[#DC2626]/40 bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Guaranteed promotion floors exceed approved pool budget by EUR{" "}
              {formatEur(meritSummary.overageEur)}. Raise merit pool % or reduce
              proposed promotions.
            </span>
          </div>
        )}

        {meritSummary.blockedPacketCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border border-[#E4E4E7] bg-[#FAFAFA] px-3.5 py-2 text-xs text-[#52525B]">
            <span>
              Provisional model holds{" "}
              <span className="font-mono-num font-semibold text-[#09090B]">
                EUR {formatEur(meritSummary.provisionalBlockedSpendEur)}
              </span>{" "}
              across {meritSummary.blockedPacketCount} packets blocked in{" "}
              <span className="font-mono-num">NEEDS_EVIDENCE_REWRITE</span>. Payroll CSV
              marks them <span className="font-mono-num">HOLD_BLOCKED_PACKET</span> until locked.
            </span>
            <span className="font-mono-num text-[#09090B]">
              Locked {meritSummary.lockedCount}/{state.employees.length}
            </span>
          </div>
        )}
      </section>

      {/* Live Bell Curve + Manager Z-Score Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 border border-[#E4E4E7] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] pb-3 mb-4">
            <h2 className="text-base font-semibold text-[#09090B]">
              Live Calibrated Distribution
            </h2>
            <span className="font-mono-num text-xs text-[#52525B]">
              Org μ {calibrationReport.orgMean.toFixed(2)} vs. Target{" "}
              {calibrationReport.targetMean.toFixed(2)}
            </span>
          </div>
          <BellCurveChart report={calibrationReport} />
        </section>

        <section className="lg:col-span-5 border border-[#E4E4E7] bg-white">
          <div className="border-b border-[#E4E4E7] px-4 py-3">
            <h2 className="text-base font-semibold text-[#09090B]">
              Manager Skew Leaderboard
            </h2>
          </div>
          <div className="divide-y divide-[#E4E4E7]">
            {calibrationReport.managers.map((mgr) => (
              <div
                key={mgr.managerId}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#09090B] truncate">
                    {mgr.managerName}
                  </div>
                  <div className="font-mono-num text-xs text-[#52525B]">
                    n={mgr.teamSize} · mean {mgr.meanRating.toFixed(2)} ·{" "}
                    {mgr.zScore === null
                      ? "n/a"
                      : `${mgr.zScore >= 0 ? "+" : ""}${mgr.zScore.toFixed(2)}σ`}
                  </div>
                </div>
                <SkewStatusBadge status={mgr.status} />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Committee Calibration & Merit Roster */}
      <section className="border border-[#E4E4E7] bg-white min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] px-4 py-3.5 sm:px-5">
          <h2 className="text-base font-semibold text-[#09090B]">
            Committee Rating &amp; Merit Roster
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="calib-manager-filter"
              className="text-xs font-medium text-[#52525B]"
            >
              Manager
            </label>
            <select
              id="calib-manager-filter"
              value={managerFilter}
              onChange={(e) => setManagerFilter(e.target.value)}
              className="border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#09090B]"
            >
              <option value="all">All Managers ({state.employees.length})</option>
              {state.managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={meritSummary.pendingLockCount === 0}
              onClick={lockAllReadyPackets}
              className="no-wrap-control inline-flex items-center gap-1.5 border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5] disabled:opacity-50"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lock All Ready ({meritSummary.pendingLockCount})</span>
            </button>
            <button
              type="button"
              disabled={publishing}
              onClick={() => void handlePublishSummary()}
              className="no-wrap-control inline-flex items-center gap-1.5 bg-[#3730A3] px-3 py-1 text-xs font-medium text-white hover:bg-[#312E81] disabled:opacity-60"
            >
              {publishing ? (
                <ActionLoader label="Publishing" />
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Publish Summary to Outbox</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-xs font-medium text-[#52525B]">
                <th className="py-2.5 px-4">Employee</th>
                <th className="py-2.5 px-3">Manager</th>
                <th className="py-2.5 px-3">Gate</th>
                <th className="py-2.5 px-3">Final Rating</th>
                <th className="py-2.5 px-3 text-center">Promo</th>
                <th className="py-2.5 px-3 text-right">Base EUR</th>
                <th className="py-2.5 px-3 text-right">Raise %</th>
                <th className="py-2.5 px-3 text-right">New EUR</th>
                <th className="py-2.5 px-4 text-right">Committee Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {filteredEmployees.map((emp) => {
                const comp = packetComputedMap.get(emp.id);
                const alloc = allocationMap.get(emp.id);
                const mgrStat = managerStatusMap.get(emp.managerId);
                const locked = emp.packetStatus === "LOCKED";

                return (
                  <tr key={emp.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#09090B]">{emp.name}</div>
                      <div className="font-mono-num text-xs text-[#71717A]">
                        {emp.currentLevel} to {emp.targetLevel} · {emp.department}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#27272A]">
                      <div>{managerMap.get(emp.managerId)}</div>
                      {mgrStat && mgrStat.zScore !== null && (
                        <div className="font-mono-num text-[11px] text-[#71717A]">
                          {mgrStat.zScore >= 0 ? "+" : ""}
                          {mgrStat.zScore.toFixed(2)}σ
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <PacketStatusBadge status={emp.packetStatus} />
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Final rating for ${emp.name}`}
                        disabled={locked}
                        value={emp.finalRating}
                        onChange={(e) =>
                          setCommitteeRating(
                            emp.id,
                            Number(e.target.value) as OrdinalRating,
                            emp.promotionProposed
                          )
                        }
                        className="border border-[#E4E4E7] bg-white px-2 py-1 font-mono-num text-xs text-[#09090B] disabled:bg-[#F4F4F5] disabled:text-[#71717A]"
                      >
                        {([1, 2, 3, 4] as OrdinalRating[]).map((r) => (
                          <option key={r} value={r}>
                            {r} {RATING_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        aria-label={`Promotion proposed for ${emp.name}`}
                        type="checkbox"
                        disabled={locked || emp.finalRating === 1}
                        checked={emp.promotionProposed && emp.finalRating >= 2}
                        onChange={(e) =>
                          setCommitteeRating(emp.id, emp.finalRating, e.target.checked)
                        }
                        className="h-4 w-4 accent-[#3730A3]"
                      />
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-xs text-[#52525B]">
                      {formatEur(emp.baseSalaryEur)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-xs font-semibold text-[#3730A3]">
                      +{(alloc?.totalRaisePct ?? 0).toFixed(2)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num text-xs font-medium text-[#09090B]">
                      {formatEur(alloc?.newSalaryEur ?? emp.baseSalaryEur)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setModalEmployeeId(emp.id)}
                          className="no-wrap-control inline-flex items-center gap-1 border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            A4 Packet<span className="sr-only"> for {emp.name}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={!locked && !comp?.readyToSubmit}
                          title={
                            !locked && !comp?.readyToSubmit
                              ? "Resolve bias flags and verify quotes in Evidence Packets before locking."
                              : undefined
                          }
                          onClick={() => toggleLockPacket(emp.id, !locked)}
                          className={`no-wrap-control inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium ${
                            locked
                              ? "border border-[#E4E4E7] bg-white text-[#09090B] hover:bg-[#F4F4F5]"
                              : "bg-[#3730A3] text-white hover:bg-[#312E81] disabled:bg-[#D4D4D8] disabled:text-[#71717A]"
                          }`}
                        >
                          {locked ? (
                            <>
                              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                Unlock<span className="sr-only"> {emp.name}</span>
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                Lock<span className="sr-only"> {emp.name}</span>
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {modalComputed && (
        <A4PacketModal
          open={Boolean(modalEmployeeId)}
          onClose={() => setModalEmployeeId(null)}
          cycleName={state.cycleName}
          employee={modalComputed.employee}
          managerName={
            managerMap.get(modalComputed.employee.managerId) ??
            modalComputed.employee.managerId
          }
          verification={modalComputed.verification}
          biasFlags={modalComputed.biasFlags}
          allocation={allocationMap.get(modalComputed.employee.id)}
        />
      )}
    </div>
  );
}
