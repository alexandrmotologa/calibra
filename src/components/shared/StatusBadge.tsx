import React from "react";
import { PacketStatus } from "@/lib/storage/types";
import { ManagerSkewStatus } from "@/lib/domain/calibration";

export function PacketStatusBadge({ status }: { status: PacketStatus }) {
  if (status === "LOCKED") {
    return (
      <span className="no-wrap-control inline-flex items-center border border-[#3730A3] bg-[#3730A3] px-2 py-0.5 text-[11px] font-medium text-white">
        Locked
      </span>
    );
  }
  if (status === "READY_FOR_CALIBRATION") {
    return (
      <span className="no-wrap-control inline-flex items-center border border-[#059669]/30 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46]">
        Ready
      </span>
    );
  }
  return (
    <span className="no-wrap-control inline-flex items-center border border-[#DC2626]/30 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#B91C1C]">
      Needs Rewrite
    </span>
  );
}

export function SkewStatusBadge({ status }: { status: ManagerSkewStatus }) {
  if (status === "LENIENCY_SKEW") {
    return (
      <span className="no-wrap-control inline-flex items-center border border-[#DC2626]/40 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-medium text-[#B91C1C]">
        Leniency Skew
      </span>
    );
  }
  if (status === "SEVERITY_SKEW") {
    return (
      <span className="no-wrap-control inline-flex items-center border border-[#D97706]/40 bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
        Severity Skew
      </span>
    );
  }
  if (status === "INSUFFICIENT_SAMPLE") {
    return (
      <span className="no-wrap-control inline-flex items-center border border-[#E4E4E7] bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
        n &lt; 3
      </span>
    );
  }
  return (
    <span className="no-wrap-control inline-flex items-center border border-[#059669]/30 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46]">
      Calibrated
    </span>
  );
}
