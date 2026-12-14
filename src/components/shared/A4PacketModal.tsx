"use client";

import React from "react";
import { Download, Printer, X } from "lucide-react";
import { useEscapeClose } from "@/lib/hooks/useEscapeClose";
import { EmployeePacket, RATING_LABELS } from "@/lib/storage/types";
import { PacketVerificationSummary } from "@/lib/domain/evidence-verifier";
import { BiasFlag } from "@/lib/storage/types";
import { EmployeeMeritAllocation } from "@/lib/domain/merit-solver";
import {
  buildPromotionPacketMarkdown,
  buildPromotionPacketText,
} from "@/lib/domain/export-builder";
import { downloadTextFile } from "@/lib/utils/download";

interface A4PacketModalProps {
  open: boolean;
  onClose: () => void;
  cycleName: string;
  employee: EmployeePacket;
  managerName: string;
  verification: PacketVerificationSummary;
  biasFlags: BiasFlag[];
  allocation?: EmployeeMeritAllocation;
}

export function A4PacketModal({
  open,
  onClose,
  cycleName,
  employee,
  managerName,
  verification,
  biasFlags,
  allocation,
}: A4PacketModalProps) {
  useEscapeClose(open, onClose);

  if (!open) return null;

  const slug = employee.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  const handleDownloadMd = () => {
    const md = buildPromotionPacketMarkdown({
      cycleName,
      employee,
      managerName,
      verification,
      biasFlags,
      allocation,
    });
    downloadTextFile(`${slug}-calibration-packet.md`, md, "text/markdown;charset=utf-8");
  };

  const handleDownloadTxt = () => {
    const txt = buildPromotionPacketText({
      cycleName,
      employee,
      managerName,
      verification,
      biasFlags,
      allocation,
    });
    downloadTextFile(`${slug}-calibration-packet.txt`, txt, "text/plain;charset=utf-8");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="a4-packet-title"
      onClick={onClose}
    >
      <div
        className="print-only-sheet relative max-h-[90vh] w-full max-w-3xl overflow-y-auto border border-[#E4E4E7] bg-white p-6 md:p-8 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action bar (hidden when printing) */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#E4E4E7] pb-4">
          <div className="text-xs font-mono-num text-[#52525B]">
            A4 Calibration Packet
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadMd}
              className="no-wrap-control inline-flex items-center gap-1.5 border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export .md</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="no-wrap-control inline-flex items-center gap-1.5 border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export .txt</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-wrap-control inline-flex items-center gap-1.5 bg-[#3730A3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#312E81]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print A4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close packet preview"
              className="no-wrap-control border border-[#E4E4E7] p-1.5 text-[#52525B] hover:text-[#09090B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Swiss Editorial Packet */}
        <div className="space-y-6">
          <div className="border-b border-[#09090B] pb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="a4-packet-title" className="text-2xl font-semibold text-[#09090B]">
                {employee.name}
              </h2>
              <span className="font-mono-num text-xs text-[#3730A3]">
                {cycleName}
              </span>
            </div>
            <p className="mt-1 text-sm text-[#52525B]">
              {employee.roleTitle} · {employee.department} · {employee.currentLevel} to {employee.targetLevel} · Manager: {managerName}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 border border-[#E4E4E7] divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E7]">
            <div className="p-3">
              <div className="text-[11px] text-[#71717A]">Calibrated Rating</div>
              <div className="mt-1 font-mono-num text-sm font-semibold text-[#09090B]">
                {employee.finalRating} ({RATING_LABELS[employee.finalRating]})
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[#71717A]">Specificity Density</div>
              <div className="mt-1 font-mono-num text-sm font-semibold text-[#09090B]">
                {verification.specificityDensity}% ({verification.verifiedAndDatedCount}/{verification.totalClaims})
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[#71717A]">Packet Gate</div>
              <div className="mt-1 font-mono-num text-sm font-semibold text-[#09090B]">
                {employee.packetStatus}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-[#71717A]">Merit Adjustment</div>
              <div className="mt-1 font-mono-num text-sm font-semibold text-[#3730A3]">
                {allocation
                  ? `+${allocation.totalRaisePct.toFixed(2)}% (EUR ${allocation.newSalaryEur.toLocaleString("en-US")})`
                  : `EUR ${employee.baseSalaryEur.toLocaleString("en-US")}`}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#09090B]">Manager Summary</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-[#27272A]">
              {employee.managerSummary}
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#09090B]">Verified Competency Evidence</h3>
            {verification.claims.map((claim) => (
              <div
                key={claim.id}
                className="border border-[#E4E4E7] p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#09090B]">
                    {claim.competency}
                  </span>
                  <span className="font-mono-num text-[11px] text-[#52525B]">
                    {claim.sourceLabel} · {claim.evidenceDate} ·{" "}
                    {claim.verified ? "VERIFIED" : "UNVERIFIED_CLAIM"}
                  </span>
                </div>
                <p className="text-sm text-[#09090B]">{claim.narrative}</p>
                <blockquote className="border-t border-[#E4E4E7] pt-1.5 text-xs italic text-[#52525B]">
                  &ldquo;{claim.evidenceQuote}&rdquo;
                </blockquote>
              </div>
            ))}
          </div>

          <div className="border-t border-[#E4E4E7] pt-3 text-xs font-mono-num text-[#71717A] flex flex-wrap justify-between gap-2">
            <span>
              Committee Sign-off:{" "}
              {employee.lockedBy
                ? `${employee.lockedBy} (${employee.lockedAt?.slice(0, 10)})`
                : "Pending Lock"}
            </span>
            <span>Open Bias Flags: {biasFlags.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
