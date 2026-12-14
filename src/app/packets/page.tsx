"use client";

import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileUp,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useCalibra } from "@/lib/storage/store";
import {
  COMPETENCY_NAMES,
  CompetencyClaim,
  CompetencyName,
  OrdinalRating,
  RATING_LABELS,
  ROLE_LEVELS,
  RoleLevel,
} from "@/lib/storage/types";
import { MAX_EVIDENCE_CHARS, parseEvidenceUpload } from "@/lib/domain/intake-parser";
import { PacketStatusBadge } from "@/components/shared/StatusBadge";
import { ActionLoader } from "@/components/shared/ActionLoader";

function createClaimId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? `c-${crypto.randomUUID().slice(0, 8)}`
    : `c-${Math.random().toString(36).slice(2, 10)}`;
}

const SAMPLE_DELIVERY_LOG = `[2026-08-19] [PR-4410] (Release Log) Migrated 14 multi-tenant billing workers to cell-based partitioning with zero customer downtime and p99 latency reduced from 410ms to 135ms.
[2026-09-12] [RFC-092] (Architecture Board) Authored the Cross-Region Idempotency RFC approved by 4 product engineering directors.
[2026-10-04] [PEER-360] (D. Patel, Staff SRE) Led the post-mortem on INC-804 and delivered automated canary rollback checks before the Q4 freeze.
[2026-10-28] [PEER-360] (R. Lin, L4 Engineer) Paired weekly for 8 weeks on distributed tracing instrumentation, helping me ship my first L4 telemetry service.`;

export default function EvidencePacketsPage() {
  const {
    state,
    packetComputedMap,
    selectEmployee,
    updateEmployeePacket,
    applyBiasRewrite,
    submitPacketToCalibration,
    addEmployeePacket,
    aiApiKey,
    aiProvider,
    pushToast,
  } = useCalibra();

  const [compiling, setCompiling] = useState(false);
  const [compileNotice, setCompileNotice] = useState<string | null>(null);
  const [showAddReviewee, setShowAddReviewee] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRoleTitle, setNewRoleTitle] = useState("Software Engineer");
  const [newLevel, setNewLevel] = useState<RoleLevel>("L4");
  const [newTargetLevel, setNewTargetLevel] = useState<RoleLevel>("L5");
  const [newManagerId, setNewManagerId] = useState(state.managers[0]?.id ?? "mgr-elena");
  const [newBaseSalary, setNewBaseSalary] = useState(88000);
  const [newProposedRating, setNewProposedRating] = useState<OrdinalRating>(3);
  const [newPromo, setNewPromo] = useState(false);
  const [activeMatchRange, setActiveMatchRange] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [editSourceMode, setEditSourceMode] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeQuoteRef = useRef<HTMLElement | null>(null);

  const selectedComputed =
    packetComputedMap.get(state.selectedEmployeeId) ??
    packetComputedMap.get(state.employees[0]?.id);

  const selectedEmployee = selectedComputed?.employee;
  const verification = selectedComputed?.verification;
  const biasFlags = selectedComputed?.biasFlags ?? [];

  const managerName = selectedEmployee
    ? state.managers.find((m) => m.id === selectedEmployee.managerId)?.name ??
      selectedEmployee.managerId
    : "";

  if (!selectedEmployee || !verification) return null;

  const summaryFlags = biasFlags.filter((f) => f.claimId === "summary");

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseEvidenceUpload({
        fileName: file.name,
        content,
        byteLength: file.size,
      });
      updateEmployeePacket(
        selectedEmployee.id,
        (prev) => ({
          ...prev,
          rawEvidenceText: parsed.normalizedEvidenceText,
          lockedBy: null,
          lockedAt: null,
        }),
        `Ingested ${parsed.entries.length} source entries from ${file.name} for ${selectedEmployee.name}.`
      );
      setEditSourceMode(false);
      setActiveMatchRange(null);
      pushToast(
        "success",
        `Loaded ${parsed.entries.length} entries from ${file.name}${
          parsed.truncated ? " (truncated to 25,000 chars)" : ""
        }.`
      );
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Failed to parse uploaded log.");
    } finally {
      e.target.value = "";
    }
  };

  const handleCompilePacket = async () => {
    if (!selectedEmployee.rawEvidenceText.trim()) {
      pushToast("error", "Upload or paste delivery and 360 logs before compiling.");
      return;
    }
    setCompiling(true);
    setCompileNotice(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (aiApiKey.trim()) {
        headers["x-calibra-ai-key"] = aiApiKey.trim();
      }
      const res = await fetch("/api/ai/synthesize-packet", {
        method: "POST",
        headers,
        body: JSON.stringify({
          employeeName: selectedEmployee.name,
          roleTitle: selectedEmployee.roleTitle,
          currentLevel: selectedEmployee.currentLevel,
          targetLevel: selectedEmployee.targetLevel,
          rawEvidenceText: selectedEmployee.rawEvidenceText.slice(0, MAX_EVIDENCE_CHARS),
          managerDraftNotes: selectedEmployee.managerSummary,
          biasLexicon: state.biasLexicon,
          aiProvider,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        mode?: "ai" | "deterministic";
        provider?: string;
        fallbackReason?: string;
        managerSummary?: string;
        claims?: CompetencyClaim[];
      };
      if (!res.ok || !data.claims) {
        throw new Error(data.error ?? "Synthesis failed");
      }

      updateEmployeePacket(
        selectedEmployee.id,
        (prev) => ({
          ...prev,
          managerSummary: data.managerSummary ?? prev.managerSummary,
          claims: data.claims ?? prev.claims,
          lockedBy: null,
          lockedAt: null,
        }),
        `Compiled ${data.claims.length} evidence-grounded claims (${data.provider}) for ${selectedEmployee.name}.`
      );

      setCompileNotice(
        data.fallbackReason
          ? `Compiled via deterministic NLP fallback (${data.fallbackReason}).`
          : `Compiled via ${data.provider}.`
      );
      pushToast("success", `Compiled ${data.claims.length} grounded competency claims.`);
    } catch (err) {
      pushToast("error", err instanceof Error ? err.message : "Packet compilation failed.");
    } finally {
      setCompiling(false);
    }
  };

  const handleLocateQuote = (claim: CompetencyClaim) => {
    if (!claim.verified || claim.matchStart === null || claim.matchEnd === null) {
      pushToast("error", "Quote does not match any substring in the current source text.");
      return;
    }
    setEditSourceMode(false);
    setActiveMatchRange({ start: claim.matchStart, end: claim.matchEnd });
    setTimeout(() => {
      activeQuoteRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const handleAddClaim = () => {
    const newClaim: CompetencyClaim = {
      id: createClaimId(),
      competency: "Execution",
      narrative: "Delivered scoped objective backed by dated log entry.",
      evidenceQuote: "",
      evidenceDate: "2026-10-15",
      sourceLabel: "PR-0000",
      verified: false,
      dateAnchored: true,
      matchStart: null,
      matchEnd: null,
      ratingSignal: selectedEmployee.proposedRating,
    };
    updateEmployeePacket(selectedEmployee.id, (prev) => ({
      ...prev,
      claims: [...prev.claims, newClaim],
    }));
  };

  const renderHighlightedSource = () => {
    const text = selectedEmployee.rawEvidenceText;
    if (!text.trim()) {
      return (
        <p className="text-xs text-[#71717A]">
          No delivery or 360 log text loaded. Upload a CSV/TXT/MD/JSON file or paste logs in edit mode.
        </p>
      );
    }

    const spans: Array<{ start: number; end: number; active: boolean }> = [];
    for (const claim of verification.claims) {
      if (claim.verified && claim.matchStart !== null && claim.matchEnd !== null) {
        const isActive =
          activeMatchRange !== null &&
          activeMatchRange.start === claim.matchStart &&
          activeMatchRange.end === claim.matchEnd;
        spans.push({ start: claim.matchStart, end: claim.matchEnd, active: isActive });
      }
    }
    spans.sort((a, b) => a.start - b.start);

    // Merge overlaps cleanly
    const cleanSpans: Array<{ start: number; end: number; active: boolean }> = [];
    for (const sp of spans) {
      const prev = cleanSpans[cleanSpans.length - 1];
      if (!prev || sp.start >= prev.end) {
        cleanSpans.push({ ...sp });
      } else {
        prev.end = Math.max(prev.end, sp.end);
        prev.active = prev.active || sp.active;
      }
    }

    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    cleanSpans.forEach((sp, idx) => {
      if (sp.start > cursor) {
        nodes.push(<span key={`t-${idx}`}>{text.slice(cursor, sp.start)}</span>);
      }
      nodes.push(
        <mark
          key={`m-${idx}`}
          ref={sp.active ? activeQuoteRef : undefined}
          className={
            sp.active
              ? "bg-[#3730A3] px-1 text-white font-medium"
              : "bg-[#EEF2FF] px-0.5 text-[#1E1B4B] border-b border-[#3730A3]/40"
          }
        >
          {text.slice(sp.start, sp.end)}
        </mark>
      );
      cursor = sp.end;
    });
    if (cursor < text.length) {
      nodes.push(<span key="tail">{text.slice(cursor)}</span>);
    }

    return (
      <pre className="whitespace-pre-wrap break-words font-mono-num text-xs leading-6 text-[#27272A]">
        {nodes}
      </pre>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Intake & Employee Switcher Bar */}
      <section className="border border-[#E4E4E7] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#09090B]">
              Evidence Compiler &amp; Anti-Bias Linter
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt,.md,.json"
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
              id="evidence-file-upload"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="no-wrap-control inline-flex items-center gap-1.5 border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
            >
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload CSV/TXT/MD</span>
            </button>
            <button
              type="button"
              onClick={() => {
                updateEmployeePacket(selectedEmployee.id, (prev) => ({
                  ...prev,
                  rawEvidenceText: SAMPLE_DELIVERY_LOG,
                }));
                setEditSourceMode(false);
                pushToast("info", "Loaded sample delivery & 360 log.");
              }}
              className="no-wrap-control border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
            >
              Load Sample Log
            </button>
            <button
              type="button"
              onClick={() => setShowAddReviewee((v) => !v)}
              className="no-wrap-control inline-flex items-center gap-1.5 border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showAddReviewee ? "Close Intake" : "Add Reviewee"}</span>
            </button>
            <button
              type="button"
              disabled={compiling}
              onClick={() => void handleCompilePacket()}
              className="no-wrap-control inline-flex items-center gap-1.5 bg-[#3730A3] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#312E81] disabled:opacity-60"
            >
              {compiling ? (
                <ActionLoader label="Compiling" />
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Compile Packet</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showAddReviewee && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (newName.trim().length < 2) {
                pushToast("error", "Enter a reviewee full name.");
                return;
              }
              const mgr = state.managers.find((m) => m.id === newManagerId);
              addEmployeePacket({
                name: newName,
                roleTitle: newRoleTitle,
                department: mgr?.department ?? "Engineering",
                currentLevel: newLevel,
                targetLevel: newTargetLevel,
                managerId: newManagerId,
                baseSalaryEur: newBaseSalary,
                proposedRating: newProposedRating,
                promotionProposed: newPromo,
                rawEvidenceText: SAMPLE_DELIVERY_LOG,
              });
              setNewName("");
              setShowAddReviewee(false);
            }}
            className="border border-[#E4E4E7] bg-[#FAFAFA] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
          >
            <div className="lg:col-span-2">
              <label htmlFor="new-rev-name" className="block text-[11px] font-medium text-[#52525B]">
                Reviewee Full Name
              </label>
              <input
                id="new-rev-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Andrei Ionescu"
                className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs text-[#09090B]"
              />
            </div>
            <div>
              <label htmlFor="new-rev-role" className="block text-[11px] font-medium text-[#52525B]">
                Role Title
              </label>
              <input
                id="new-rev-role"
                type="text"
                value={newRoleTitle}
                onChange={(e) => setNewRoleTitle(e.target.value)}
                className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs text-[#09090B]"
              />
            </div>
            <div>
              <label htmlFor="new-rev-mgr" className="block text-[11px] font-medium text-[#52525B]">
                Manager
              </label>
              <select
                id="new-rev-mgr"
                value={newManagerId}
                onChange={(e) => setNewManagerId(e.target.value)}
                className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs text-[#09090B]"
              >
                {state.managers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="new-rev-lvl" className="block text-[11px] font-medium text-[#52525B]">
                  From
                </label>
                <select
                  id="new-rev-lvl"
                  value={newLevel}
                  onChange={(e) => setNewLevel(e.target.value as RoleLevel)}
                  className="mt-1 w-full border border-[#E4E4E7] bg-white px-2 py-1.5 font-mono-num text-xs text-[#09090B]"
                >
                  {ROLE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-rev-target" className="block text-[11px] font-medium text-[#52525B]">
                  Target
                </label>
                <select
                  id="new-rev-target"
                  value={newTargetLevel}
                  onChange={(e) => setNewTargetLevel(e.target.value as RoleLevel)}
                  className="mt-1 w-full border border-[#E4E4E7] bg-white px-2 py-1.5 font-mono-num text-xs text-[#09090B]"
                >
                  {ROLE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label htmlFor="new-rev-salary" className="block text-[11px] font-medium text-[#52525B]">
                  Base EUR
                </label>
                <input
                  id="new-rev-salary"
                  type="number"
                  min={20000}
                  step={1000}
                  value={newBaseSalary}
                  onChange={(e) => setNewBaseSalary(Number(e.target.value) || 60000)}
                  className="mt-1 w-full border border-[#E4E4E7] bg-white px-2 py-1.5 font-mono-num text-xs text-[#09090B]"
                />
              </div>
              <button
                type="submit"
                className="no-wrap-control bg-[#3730A3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#312E81]"
              >
                Create
              </button>
            </div>
            <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-center gap-2">
                <label htmlFor="new-rev-rating" className="text-[11px] font-medium text-[#52525B]">
                  Proposed Rating
                </label>
                <select
                  id="new-rev-rating"
                  value={newProposedRating}
                  onChange={(e) => setNewProposedRating(Number(e.target.value) as OrdinalRating)}
                  className="border border-[#E4E4E7] bg-white px-2 py-1 font-mono-num text-xs text-[#09090B]"
                >
                  {([1, 2, 3, 4] as OrdinalRating[]).map((r) => (
                    <option key={r} value={r}>
                      {r} {RATING_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs text-[#09090B]">
                <input
                  type="checkbox"
                  checked={newPromo}
                  disabled={newProposedRating === 1}
                  onChange={(e) => setNewPromo(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#3730A3]"
                />
                <span>Promotion Proposed</span>
              </label>
            </div>
          </form>
        )}

        {/* Employee Selector Strip */}
        <div className="flex flex-wrap items-center gap-3 border-t border-[#E4E4E7] pt-3">
          <label
            htmlFor="packet-employee-select"
            className="text-xs font-medium text-[#52525B]"
          >
            Active Employee Packet
          </label>
          <select
            id="packet-employee-select"
            value={selectedEmployee.id}
            onChange={(e) => {
              selectEmployee(e.target.value);
              setActiveMatchRange(null);
              setCompileNotice(null);
            }}
            className="border border-[#E4E4E7] bg-white px-3 py-1.5 text-sm font-medium text-[#09090B]"
          >
            {state.employees.map((emp) => {
              const comp = packetComputedMap.get(emp.id);
              const flagCount = comp?.biasFlags.length ?? 0;
              return (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.currentLevel} to {emp.targetLevel}) · {emp.packetStatus}
                  {flagCount > 0 ? ` (${flagCount} bias)` : ""}
                </option>
              );
            })}
          </select>

          <div className="flex flex-wrap items-center gap-3 font-mono-num text-xs text-[#52525B]">
            <span>Manager: {managerName}</span>
            <span>Specificity: {verification.specificityDensity}%</span>
            <span>
              Verified: {verification.verifiedCount}/{verification.totalClaims}
            </span>
            <label htmlFor="packet-proposed-rating" className="sr-only">
              Proposed Rating
            </label>
            <select
              id="packet-proposed-rating"
              disabled={selectedEmployee.packetStatus === "LOCKED"}
              value={selectedEmployee.proposedRating}
              onChange={(e) => {
                const nextRating = Number(e.target.value) as OrdinalRating;
                updateEmployeePacket(
                  selectedEmployee.id,
                  (prev) => ({
                    ...prev,
                    proposedRating: nextRating,
                    finalRating: nextRating,
                    promotionProposed: nextRating === 1 ? false : prev.promotionProposed,
                  }),
                  `Updated proposed rating for ${selectedEmployee.name} to ${nextRating} (${RATING_LABELS[nextRating]}).`
                );
              }}
              className="border border-[#E4E4E7] bg-white px-2 py-1 text-xs text-[#09090B] disabled:bg-[#F4F4F5]"
            >
              {([1, 2, 3, 4] as OrdinalRating[]).map((r) => (
                <option key={r} value={r}>
                  Proposed: {r} {RATING_LABELS[r]}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 text-xs text-[#09090B]">
              <input
                type="checkbox"
                disabled={
                  selectedEmployee.packetStatus === "LOCKED" ||
                  selectedEmployee.proposedRating === 1
                }
                checked={
                  selectedEmployee.promotionProposed && selectedEmployee.proposedRating >= 2
                }
                onChange={(e) =>
                  updateEmployeePacket(
                    selectedEmployee.id,
                    (prev) => ({
                      ...prev,
                      promotionProposed: e.target.checked,
                    }),
                    `${e.target.checked ? "Marked" : "Cleared"} promotion proposal for ${selectedEmployee.name}.`
                  )
                }
                className="h-3.5 w-3.5 accent-[#3730A3]"
              />
              <span>Promo</span>
            </label>
            <PacketStatusBadge status={selectedEmployee.packetStatus} />
          </div>
        </div>

        {compileNotice && (
          <div className="border border-[#3730A3]/30 bg-[#EEF2FF] px-3 py-2 text-xs text-[#1E1B4B]">
            {compileNotice}
          </div>
        )}
      </section>

      {/* Split-Screen Reviewer: Scorecard + Bias Alerts (Left) | Source Logs (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5 min-w-0">
          {/* Manager Summary with Bias Linter */}
          <section className="border border-[#E4E4E7] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="manager-summary-input"
                className="text-sm font-semibold text-[#09090B]"
              >
                Manager Calibration Summary
              </label>
              <span className="font-mono-num text-xs text-[#52525B]">
                {summaryFlags.length} summary bias flags
              </span>
            </div>

            <textarea
              id="manager-summary-input"
              rows={3}
              value={selectedEmployee.managerSummary}
              onChange={(e) =>
                updateEmployeePacket(selectedEmployee.id, (prev) => ({
                  ...prev,
                  managerSummary: e.target.value,
                }))
              }
              className="w-full border border-[#E4E4E7] bg-white p-2.5 text-sm text-[#09090B]"
            />

            {summaryFlags.map((flag) => (
              <div
                key={flag.id}
                className="border border-[#DC2626]/40 bg-[#FEF2F2] p-3 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[#991B1B]">
                  <span className="font-medium">
                    [{flag.category}] {flag.reason}
                  </span>
                  <button
                    type="button"
                    onClick={() => applyBiasRewrite(selectedEmployee.id, flag)}
                    className="no-wrap-control bg-[#3730A3] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#312E81]"
                  >
                    Apply Observable Rewrite
                    <span className="sr-only"> for {flag.matchedPhrase}</span>
                  </button>
                </div>
                <div className="text-[#52525B]">
                  Suggested: <span className="text-[#09090B]">{flag.suggestedRewrite}</span>
                </div>
              </div>
            ))}
          </section>

          {/* Competency Claims Scorecard */}
          <section className="border border-[#E4E4E7] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] px-4 py-3">
              <h2 className="text-sm font-semibold text-[#09090B]">
                Competency Claims ({verification.claims.length})
              </h2>
              <button
                type="button"
                onClick={handleAddClaim}
                className="no-wrap-control inline-flex items-center gap-1 border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Claim</span>
              </button>
            </div>

            <div className="divide-y divide-[#E4E4E7]">
              {verification.claims.map((claim, idx) => {
                const claimFlags = biasFlags.filter((f) => f.claimId === claim.id);
                return (
                  <div key={claim.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Competency for claim ${idx + 1}`}
                          value={claim.competency}
                          onChange={(e) =>
                            updateEmployeePacket(selectedEmployee.id, (prev) => ({
                              ...prev,
                              claims: prev.claims.map((c) =>
                                c.id === claim.id
                                  ? { ...c, competency: e.target.value as CompetencyName }
                                  : c
                              ),
                            }))
                          }
                          className="border border-[#E4E4E7] bg-white px-2 py-1 text-xs font-semibold text-[#09090B]"
                        >
                          {COMPETENCY_NAMES.map((comp) => (
                            <option key={comp} value={comp}>
                              {comp}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label={`Signal rating for claim ${idx + 1}`}
                          value={claim.ratingSignal}
                          onChange={(e) =>
                            updateEmployeePacket(selectedEmployee.id, (prev) => ({
                              ...prev,
                              claims: prev.claims.map((c) =>
                                c.id === claim.id
                                  ? {
                                      ...c,
                                      ratingSignal: Number(e.target.value) as OrdinalRating,
                                    }
                                  : c
                              ),
                            }))
                          }
                          className="border border-[#E4E4E7] bg-white px-2 py-1 font-mono-num text-xs text-[#09090B]"
                        >
                          <option value={1}>1 Below</option>
                          <option value={2}>2 Meets</option>
                          <option value={3}>3 Exceeds</option>
                          <option value={4}>4 Redefines</option>
                        </select>

                        {claim.verified ? (
                          <span className="no-wrap-control inline-flex items-center gap-1 border border-[#059669]/30 bg-[#ECFDF5] px-2 py-0.5 font-mono-num text-[11px] text-[#065F46]">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            <span>VERIFIED</span>
                          </span>
                        ) : (
                          <span className="no-wrap-control inline-flex items-center gap-1 border border-[#DC2626]/30 bg-[#FEF2F2] px-2 py-0.5 font-mono-num text-[11px] text-[#B91C1C]">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            <span>UNVERIFIED_CLAIM</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleLocateQuote(claim)}
                          className="no-wrap-control inline-flex items-center gap-1 border border-[#E4E4E7] bg-white px-2 py-1 text-xs text-[#09090B] hover:bg-[#F4F4F5]"
                        >
                          <Search className="h-3 w-3" aria-hidden="true" />
                          <span>
                            Locate Quote
                            <span className="sr-only"> for {claim.competency}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove claim ${idx + 1} (${claim.competency})`}
                          onClick={() =>
                            updateEmployeePacket(selectedEmployee.id, (prev) => ({
                              ...prev,
                              claims: prev.claims.filter((c) => c.id !== claim.id),
                            }))
                          }
                          className="no-wrap-control border border-[#E4E4E7] p-1 text-[#71717A] hover:text-[#DC2626]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`claim-narrative-${claim.id}`}
                        className="block text-[11px] font-medium text-[#52525B]"
                      >
                        Behavioral Narrative
                      </label>
                      <textarea
                        id={`claim-narrative-${claim.id}`}
                        rows={2}
                        value={claim.narrative}
                        onChange={(e) =>
                          updateEmployeePacket(selectedEmployee.id, (prev) => ({
                            ...prev,
                            claims: prev.claims.map((c) =>
                              c.id === claim.id ? { ...c, narrative: e.target.value } : c
                            ),
                          }))
                        }
                        className="mt-1 w-full border border-[#E4E4E7] bg-white p-2 text-sm text-[#09090B]"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-6">
                        <label
                          htmlFor={`claim-quote-${claim.id}`}
                          className="block text-[11px] font-medium text-[#52525B]"
                        >
                          Verbatim Evidence Quote
                        </label>
                        <input
                          id={`claim-quote-${claim.id}`}
                          type="text"
                          value={claim.evidenceQuote}
                          onChange={(e) =>
                            updateEmployeePacket(selectedEmployee.id, (prev) => ({
                              ...prev,
                              claims: prev.claims.map((c) =>
                                c.id === claim.id
                                  ? { ...c, evidenceQuote: e.target.value }
                                  : c
                              ),
                            }))
                          }
                          className="mt-1 w-full border border-[#E4E4E7] bg-[#FAFAFA] px-2.5 py-1.5 font-mono-num text-xs text-[#09090B]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`claim-source-${claim.id}`}
                          className="block text-[11px] font-medium text-[#52525B]"
                        >
                          Source ID
                        </label>
                        <input
                          id={`claim-source-${claim.id}`}
                          type="text"
                          value={claim.sourceLabel}
                          onChange={(e) =>
                            updateEmployeePacket(selectedEmployee.id, (prev) => ({
                              ...prev,
                              claims: prev.claims.map((c) =>
                                c.id === claim.id
                                  ? { ...c, sourceLabel: e.target.value }
                                  : c
                              ),
                            }))
                          }
                          className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 font-mono-num text-xs text-[#09090B]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`claim-date-${claim.id}`}
                          className="block text-[11px] font-medium text-[#52525B]"
                        >
                          Evidence Date
                        </label>
                        <input
                          id={`claim-date-${claim.id}`}
                          type="text"
                          value={claim.evidenceDate}
                          onChange={(e) =>
                            updateEmployeePacket(selectedEmployee.id, (prev) => ({
                              ...prev,
                              claims: prev.claims.map((c) =>
                                c.id === claim.id
                                  ? { ...c, evidenceDate: e.target.value }
                                  : c
                              ),
                            }))
                          }
                          className="mt-1 w-full border border-[#E4E4E7] bg-white px-2.5 py-1.5 font-mono-num text-xs text-[#09090B]"
                        />
                      </div>
                    </div>

                    {claimFlags.map((flag) => (
                      <div
                        key={flag.id}
                        className="border border-[#DC2626]/40 bg-[#FEF2F2] p-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="text-[#991B1B] font-medium">{flag.reason}</span>
                        <button
                          type="button"
                          onClick={() => applyBiasRewrite(selectedEmployee.id, flag)}
                          className="no-wrap-control bg-[#3730A3] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#312E81]"
                        >
                          Apply Rewrite
                          <span className="sr-only"> for {flag.matchedPhrase}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Human Gate Footer */}
          <section className="border border-[#E4E4E7] bg-[#FAFAFA] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#52525B]">
              {selectedComputed?.readyToSubmit
                ? "All quotes verified, zero bias flags, and specificity meets threshold."
                : `Blocked: ${verification.unverifiedCount} unverified quotes, ${biasFlags.length} bias flags, ${verification.specificityDensity}% specificity (need ${state.policy.minSpecificityDensity}%).`}
            </div>
            <button
              type="button"
              disabled={!selectedComputed?.readyToSubmit}
              onClick={() => submitPacketToCalibration(selectedEmployee.id, managerName)}
              className="no-wrap-control bg-[#3730A3] px-4 py-2 text-xs font-medium text-white hover:bg-[#312E81] disabled:bg-[#D4D4D8] disabled:text-[#71717A] disabled:cursor-not-allowed"
            >
              Confirm Evidence &amp; Submit to Calibration
            </button>
          </section>
        </div>

        {/* Right Pane: Raw Source Logs with Verbatim Quote Highlights */}
        <aside className="lg:col-span-5 border border-[#E4E4E7] bg-white min-w-0 lg:sticky lg:top-28">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E4E7] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#09090B]">
              Source Delivery &amp; 360 Logs
            </h2>
            <div className="flex items-center gap-2">
              <span className="font-mono-num text-[11px] text-[#71717A]">
                {selectedEmployee.rawEvidenceText.length}/{MAX_EVIDENCE_CHARS} chars
              </span>
              <button
                type="button"
                onClick={() => setEditSourceMode((v) => !v)}
                className="no-wrap-control border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-[#09090B] hover:bg-[#F4F4F5]"
              >
                {editSourceMode ? "View Highlights" : "Edit Raw Log"}
              </button>
            </div>
          </div>

          <div className="p-4 max-h-[680px] overflow-y-auto">
            {editSourceMode ? (
              <textarea
                aria-label="Raw delivery and 360 evidence text"
                rows={18}
                maxLength={MAX_EVIDENCE_CHARS}
                value={selectedEmployee.rawEvidenceText}
                onChange={(e) =>
                  updateEmployeePacket(selectedEmployee.id, (prev) => ({
                    ...prev,
                    rawEvidenceText: e.target.value,
                  }))
                }
                className="w-full border border-[#E4E4E7] bg-[#FAFAFA] p-3 font-mono-num text-xs leading-relaxed text-[#09090B]"
              />
            ) : (
              renderHighlightedSource()
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
