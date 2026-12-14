"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Send, ShieldAlert } from "lucide-react";
import { useCalibra } from "@/lib/storage/store";
import { BellCurveChart } from "@/components/shared/BellCurveChart";
import { SkewStatusBadge, PacketStatusBadge } from "@/components/shared/StatusBadge";
import { ActionLoader } from "@/components/shared/ActionLoader";

function renderRedlinedExcerpt(text: string, phrase: string) {
  const idx = text.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx === -1) return <span>{text}</span>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + phrase.length);
  const after = text.slice(idx + phrase.length);
  return (
    <span>
      {before}
      <mark className="bg-[#FEE2E2] px-1 text-[#991B1B] underline decoration-[#DC2626] decoration-2 underline-offset-2 font-medium">
        {match}
      </mark>
      {after}
    </span>
  );
}

export default function CalibrationCommandCenterPage() {
  const router = useRouter();
  const {
    state,
    calibrationReport,
    meritSummary,
    redlineQueue,
    selectEmployee,
    applyBiasRewrite,
    dispatchOutboxWebhook,
    webhookUrl,
  } = useCalibra();

  const [selectedManagerFilter, setSelectedManagerFilter] = useState<string>("all");
  const [sendingAlert, setSendingAlert] = useState(false);

  const openFlagsTotal = useMemo(
    () => redlineQueue.reduce((acc, item) => acc + item.flags.length, 0),
    [redlineQueue]
  );

  const visibleRedlines = useMemo(() => {
    if (selectedManagerFilter === "all") return redlineQueue;
    return redlineQueue.filter((item) => item.employee.managerId === selectedManagerFilter);
  }, [redlineQueue, selectedManagerFilter]);

  const handleOpenPacket = (employeeId: string) => {
    selectEmployee(employeeId);
    router.push("/packets");
  };

  const handleSendCommitteeAlert = async () => {
    setSendingAlert(true);
    try {
      const skewed = calibrationReport.managers.filter(
        (m) => m.status === "LENIENCY_SKEW" || m.status === "SEVERITY_SKEW"
      );
      const summaryLine =
        skewed.length > 0
          ? skewed
              .map(
                (m) =>
                  `${m.managerName} (${m.zScore !== null ? (m.zScore >= 0 ? `+${m.zScore}` : m.zScore) : "n/a"} sigma)`
              )
              .join(", ")
          : "All managers within calibration band";

      await dispatchOutboxWebhook({
        eventType: "calibration.skew_snapshot",
        subject: `Calibration Skew Report: ${skewed.length} flagged managers, ${redlineQueue.length} packets blocked`,
        bodyPreview: `Org mean ${calibrationReport.orgMean} (target ${calibrationReport.targetMean}). Flagged: ${summaryLine}. Merit utilization ${meritSummary.utilizationPct}%.`,
        payload: {
          cycleName: state.cycleName,
          orgMean: calibrationReport.orgMean,
          targetMean: calibrationReport.targetMean,
          skewedManagers: skewed.map((m) => ({
            id: m.managerId,
            name: m.managerName,
            zScore: m.zScore,
            status: m.status,
          })),
          blockedPackets: redlineQueue.length,
        },
      });
    } finally {
      setSendingAlert(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Swiss Editorial Masthead & Inline Ledger Bar (Not a 4-card KPI grid) */}
      <section className="border border-[#E4E4E7] bg-white">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E4E4E7] px-4 py-3.5 sm:px-5">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#09090B]">
              Calibration Command Center
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/packets"
              className="no-wrap-control border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
            >
              Review Packets
            </Link>
            <Link
              href="/calibration"
              className="no-wrap-control bg-[#3730A3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#312E81]"
            >
              Allocate Merit & Lock
            </Link>
          </div>
        </div>

        <dl className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#E4E4E7] bg-[#FAFAFA]">
          <div className="px-4 py-3 sm:px-5">
            <dt className="text-xs text-[#52525B]">Under Review</dt>
            <dd className="mt-0.5 font-mono-num text-lg font-semibold text-[#09090B]">
              {calibrationReport.totalEmployees} employees
            </dd>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <dt className="text-xs text-[#52525B]">Redline Queue</dt>
            <dd className="mt-0.5 font-mono-num text-lg font-semibold text-[#DC2626]">
              {redlineQueue.length} packets · {openFlagsTotal} flags
            </dd>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <dt className="text-xs text-[#52525B]">Skewed Managers</dt>
            <dd className="mt-0.5 font-mono-num text-lg font-semibold text-[#09090B]">
              {calibrationReport.skewedManagerCount} of {calibrationReport.managers.length}
            </dd>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <dt className="text-xs text-[#52525B]">Merit Pool Used</dt>
            <dd className="mt-0.5 font-mono-num text-lg font-semibold text-[#3730A3]">
              {meritSummary.utilizationPct.toFixed(1)}% · EUR{" "}
              {meritSummary.totalAllocatedEur.toLocaleString("en-US", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </dd>
          </div>
        </dl>
      </section>

      {/* Primary Split Workspace: Bell-Curve + Manager Z-Score Matrix (Left) vs. Anti-Bias Redline Queue (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-6 min-w-0">
          {/* Bell Curve Comparison */}
          <section className="border border-[#E4E4E7] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#09090B]">
                  Organization Rating Bell Curve
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono-num text-xs text-[#52525B]">
                <span>Org μ {calibrationReport.orgMean.toFixed(2)} (σ {calibrationReport.orgStdDev.toFixed(2)})</span>
                <span className="text-[#E4E4E7]">|</span>
                <span>Target μ {calibrationReport.targetMean.toFixed(2)}</span>
              </div>
            </div>
            <BellCurveChart report={calibrationReport} />
          </section>

          {/* Cross-Manager Z-Score Skew Matrix */}
          <section className="border border-[#E4E4E7] bg-white min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] px-4 py-3.5 sm:px-5">
              <h2 className="text-base font-semibold text-[#09090B]">
                Cross-Manager Z-Score Matrix
              </h2>
              <span className="font-mono-num text-xs text-[#52525B]">
                Threshold |z| &gt; {state.policy.zScoreThreshold.toFixed(2)} (n ≥ {state.policy.minTeamSampleSize})
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-xs font-medium text-[#52525B]">
                    <th className="py-2.5 px-4">Manager</th>
                    <th className="py-2.5 px-3 text-right">Team n</th>
                    <th className="py-2.5 px-3 text-right">Mean</th>
                    <th className="py-2.5 px-3 text-right">Z-Score</th>
                    <th className="py-2.5 px-3">Distribution (1/2/3/4)</th>
                    <th className="py-2.5 px-3">Calibration</th>
                    <th className="py-2.5 px-4 text-right">Filter Queue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {calibrationReport.managers.map((mgr) => {
                    const isActive = selectedManagerFilter === mgr.managerId;
                    return (
                      <tr
                        key={mgr.managerId}
                        className={isActive ? "bg-[#EEF2FF]/60" : "hover:bg-[#FAFAFA]"}
                      >
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#09090B]">{mgr.managerName}</div>
                          <div className="text-xs text-[#71717A]">{mgr.department}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-xs text-[#09090B]">
                          {mgr.teamSize}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-xs text-[#09090B]">
                          {mgr.meanRating.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-xs font-semibold">
                          {mgr.zScore === null ? (
                            <span className="text-[#71717A]">n/a</span>
                          ) : (
                            <span
                              className={
                                mgr.status === "LENIENCY_SKEW"
                                  ? "text-[#DC2626]"
                                  : mgr.status === "SEVERITY_SKEW"
                                    ? "text-[#B45309]"
                                    : "text-[#09090B]"
                              }
                            >
                              {mgr.zScore >= 0 ? `+${mgr.zScore.toFixed(2)}` : mgr.zScore.toFixed(2)}σ
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono-num text-xs text-[#52525B]">
                          {mgr.ratingCounts[1]}/{mgr.ratingCounts[2]}/{mgr.ratingCounts[3]}/
                          {mgr.ratingCounts[4]}
                        </td>
                        <td className="py-3 px-3">
                          <SkewStatusBadge status={mgr.status} />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedManagerFilter(isActive ? "all" : mgr.managerId)
                            }
                            className={`no-wrap-control border px-2.5 py-1 text-xs font-medium ${
                              isActive
                                ? "border-[#3730A3] bg-[#3730A3] text-white"
                                : "border-[#E4E4E7] bg-white text-[#09090B] hover:bg-[#F4F4F5]"
                            }`}
                          >
                            {isActive ? "Show All" : "Filter"}
                            <span className="sr-only"> {mgr.managerName}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right Column: Live Anti-Bias Redline Queue */}
        <aside className="lg:col-span-5 xl:col-span-4 border border-[#E4E4E7] bg-white min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#09090B]">
                Anti-Bias Redline Queue
              </h2>
            </div>
            {selectedManagerFilter !== "all" && (
              <button
                type="button"
                onClick={() => setSelectedManagerFilter("all")}
                className="no-wrap-control text-xs font-medium text-[#3730A3] hover:underline"
              >
                Clear filter
              </button>
            )}
          </div>

          {visibleRedlines.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <CheckCircle2 className="h-6 w-6 text-[#059669] mx-auto" aria-hidden="true" />
              <p className="text-sm font-medium text-[#09090B]">
                Zero blocked packets in queue
              </p>
              <p className="text-xs text-[#52525B]">
                All filtered employee packets pass quote grounding and anti-bias checks.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E4E4E7]">
              {visibleRedlines.map(({ employee, managerName, flags, verification }) => {
                const topFlag = flags[0];
                const sourceNarrative = topFlag
                  ? topFlag.claimId === "summary"
                    ? employee.managerSummary
                    : employee.claims.find((c) => c.id === topFlag.claimId)?.narrative ?? ""
                  : "";

                return (
                  <div key={employee.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-medium text-sm text-[#09090B] truncate">
                          {employee.name}
                        </div>
                        <div className="text-xs text-[#71717A]">
                          {employee.currentLevel} to {employee.targetLevel} · {managerName}
                        </div>
                      </div>
                      <PacketStatusBadge status={employee.packetStatus} />
                    </div>

                    <div className="flex flex-wrap items-center gap-3 font-mono-num text-[11px] text-[#52525B]">
                      <span>Specificity {verification.specificityDensity}%</span>
                      <span>Unverified {verification.unverifiedCount}</span>
                      <span className="text-[#DC2626]">Bias flags {flags.length}</span>
                    </div>

                    {topFlag ? (
                      <div className="border border-[#E4E4E7] bg-[#FAFAFA] p-2.5 text-xs text-[#27272A] leading-relaxed">
                        {renderRedlinedExcerpt(sourceNarrative, topFlag.matchedPhrase)}
                      </div>
                    ) : (
                      <div className="border border-[#E4E4E7] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B] flex items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {verification.unverifiedCount} unverified claim quote requires source match.
                        </span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {topFlag && (
                        <button
                          type="button"
                          onClick={() => applyBiasRewrite(employee.id, topFlag)}
                          className="no-wrap-control bg-[#3730A3] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#312E81]"
                        >
                          Apply Rewrite
                          <span className="sr-only"> for {employee.name}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenPacket(employee.id)}
                        className="no-wrap-control border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
                      >
                        Inspect Packet
                        <span className="sr-only"> for {employee.name}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Split: Autopilot vs. Human Responsibility Matrix & Committee Outbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 border border-[#E4E4E7] bg-white">
          <div className="border-b border-[#E4E4E7] px-4 py-3.5 sm:px-5">
            <h2 className="text-base font-semibold text-[#09090B]">
              Autopilot vs. Human Responsibility Matrix
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E7]">
            <div className="p-4 space-y-2.5">
              <div className="font-mono-num text-xs font-semibold text-[#3730A3]">
                Deterministic Autopilot
              </div>
              <ul className="space-y-2 text-xs text-[#52525B] leading-relaxed">
                <li>NFKC &amp; whitespace-normalized substring verification against source logs.</li>
                <li>Trait-label and unanchored generalization scanning across narratives.</li>
                <li>Cross-manager Z-score skew computation against target bell curve.</li>
                <li>Budget-capped merit pool and promotion floor allocation math.</li>
              </ul>
            </div>
            <div className="p-4 space-y-2.5">
              <div className="font-mono-num text-xs font-semibold text-[#09090B]">
                Mandatory Human Gate
              </div>
              <ul className="space-y-2 text-xs text-[#52525B] leading-relaxed">
                <li>Manager resolves flagged bias phrases and confirms evidence before submission.</li>
                <li>Calibration Chair reviews skewed manager ratings and sets final overrides.</li>
                <li>Committee explicitly locks ratings before payroll merit CSV export.</li>
                <li>Committee Chair approves outbound webhook or Slack notifications.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 border border-[#E4E4E7] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] px-4 py-3 sm:px-5">
            <h2 className="text-base font-semibold text-[#09090B]">
              Committee Outbox &amp; Audit Trail
            </h2>
            <button
              type="button"
              disabled={sendingAlert}
              onClick={() => void handleSendCommitteeAlert()}
              className="no-wrap-control inline-flex items-center gap-1.5 bg-[#3730A3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#312E81] disabled:opacity-60"
            >
              {sendingAlert ? (
                <ActionLoader label="Dispatching" />
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {webhookUrl.trim() ? "Dispatch Webhook" : "Notify #calibration-committee"}
                  </span>
                </>
              )}
            </button>
          </div>

          <div className="divide-y divide-[#E4E4E7] max-h-72 overflow-y-auto">
            {state.outbox.slice(0, 3).map((msg) => (
              <div key={msg.id} className="px-4 py-3 sm:px-5 space-y-1 bg-[#FAFAFA]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-medium text-[#09090B]">
                    {msg.recipient}
                  </span>
                  <span className="font-mono-num text-[11px] text-[#3730A3]">
                    {msg.deliveryStatus} · {msg.timestamp.slice(0, 10)}
                  </span>
                </div>
                <div className="text-xs font-medium text-[#09090B]">{msg.subject}</div>
                <div className="text-xs text-[#52525B]">{msg.bodyPreview}</div>
              </div>
            ))}

            {state.auditLog.slice(0, 5).map((ev) => (
              <div key={ev.id} className="px-4 py-2.5 sm:px-5 flex items-baseline justify-between gap-3">
                <div className="text-xs text-[#27272A]">
                  <span className="font-medium text-[#09090B]">{ev.actorName}:</span> {ev.summary}
                </div>
                <span className="font-mono-num text-[11px] text-[#71717A] shrink-0">
                  {ev.timestamp.slice(0, 10)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
