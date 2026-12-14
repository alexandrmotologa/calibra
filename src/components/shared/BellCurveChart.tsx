"use client";

import React from "react";
import { OrgCalibrationReport } from "@/lib/domain/calibration";

export function BellCurveChart({ report }: { report: OrgCalibrationReport }) {
  const width = 640;
  const height = 256;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 36;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxPct = Math.max(
    80,
    ...report.buckets.map((b) => Math.max(b.actualPct, b.targetPct))
  );
  const maxDensity = Math.max(
    0.6,
    ...report.bellCurve.map((pt) => Math.max(pt.actualDensity, pt.targetDensity))
  );

  const xScale = (ratingVal: number) =>
    padLeft + ((ratingVal - 0.5) / 4.0) * plotW;

  const yPctScale = (pct: number) =>
    padTop + plotH - (pct / maxPct) * plotH;

  const yDensityScale = (density: number) =>
    padTop + plotH - (density / maxDensity) * (plotH * 0.88);

  const actualPath = report.bellCurve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${xScale(pt.x).toFixed(1)},${yDensityScale(pt.actualDensity).toFixed(1)}`)
    .join(" ");

  const targetPath = report.bellCurve
    .map((pt, i) => `${i === 0 ? "M" : "L"}${xScale(pt.x).toFixed(1)},${yDensityScale(pt.targetDensity).toFixed(1)}`)
    .join(" ");

  const barWidth = Math.min(54, plotW / 6.2);

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label="Organization rating distribution compared against target bell curve"
      >
        {/* Minimal hairline horizontal grid */}
        {[25, 50, 75].map((pct) => {
          const y = yPctScale(pct);
          return (
            <g key={pct}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E4E4E7"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-[#71717A] text-[10px]"
                style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}
              >
                {pct}%
              </text>
            </g>
          );
        })}

        {/* Baseline */}
        <line
          x1={padLeft}
          y1={padTop + plotH}
          x2={width - padRight}
          y2={padTop + plotH}
          stroke="#D4D4D8"
          strokeWidth="1"
        />

        {/* Actual bars + Target benchmark tick */}
        {report.buckets.map((bucket) => {
          const cx = xScale(bucket.rating);
          const barTop = yPctScale(bucket.actualPct);
          const barH = Math.max(2, padTop + plotH - barTop);
          const targetY = yPctScale(bucket.targetPct);
          const isOver = bucket.rating >= 3 && bucket.deltaPct > 4;

          return (
            <g key={bucket.rating}>
              <rect
                x={cx - barWidth / 2}
                y={barTop}
                width={barWidth}
                height={barH}
                fill={isOver ? "#EEF2FF" : "#F4F4F5"}
                stroke={isOver ? "#3730A3" : "#A1A1AA"}
                strokeWidth="1"
              />
              {/* Target distribution benchmark crossbar */}
              <line
                x1={cx - barWidth / 2 - 4}
                y1={targetY}
                x2={cx + barWidth / 2 + 4}
                y2={targetY}
                stroke="#09090B"
                strokeWidth="1.5"
                strokeDasharray="3 2"
              />
              {/* Actual share label above bar */}
              <text
                x={cx}
                y={Math.max(14, barTop - 8)}
                textAnchor="middle"
                className="fill-[#09090B] text-[11px] font-medium"
                style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}
              >
                {bucket.actualPct.toFixed(1)}%
              </text>
              {/* X axis bucket label */}
              <text
                x={cx}
                y={padTop + plotH + 17}
                textAnchor="middle"
                className="fill-[#09090B] text-[11px] font-medium"
                style={{ fontFamily: "var(--font-space-grotesk), sans-serif" }}
              >
                {bucket.rating} {bucket.label}
              </text>
              <text
                x={cx}
                y={padTop + plotH + 31}
                textAnchor="middle"
                className="fill-[#71717A] text-[10px]"
                style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}
              >
                n={bucket.actualCount} · tgt {bucket.targetPct}%
              </text>
            </g>
          );
        })}

        {/* Target Gaussian Bell Curve */}
        <path
          d={targetPath}
          fill="none"
          stroke="#71717A"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Actual Gaussian Bell Curve */}
        <path
          d={actualPath}
          fill="none"
          stroke="#3730A3"
          strokeWidth="2.2"
        />

        {/* Direct corner key in top-right whitespace (clear of bars and curve) */}
        <g transform={`translate(${width - padRight - 148}, 12)`}>
          <line x1="0" y1="6" x2="18" y2="6" stroke="#3730A3" strokeWidth="2.2" />
          <text
            x="24"
            y="9.5"
            className="fill-[#3730A3] text-[10.5px] font-semibold"
            style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}
          >
            Actual μ {report.orgMean.toFixed(2)}
          </text>
          <line x1="0" y1="22" x2="18" y2="22" stroke="#71717A" strokeWidth="1.5" strokeDasharray="3 3" />
          <text
            x="24"
            y="25.5"
            className="fill-[#52525B] text-[10.5px]"
            style={{ fontFamily: "var(--font-jetbrains-mono), monospace" }}
          >
            Target μ {report.targetMean.toFixed(2)}
          </text>
        </g>
      </svg>
    </div>
  );
}
