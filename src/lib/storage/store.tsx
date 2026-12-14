"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createSeedState } from "../data/seed";
import { lintPacketBias } from "../domain/bias-linter";
import { computeOrgCalibration, OrgCalibrationReport } from "../domain/calibration";
import {
  evaluatePacketGateStatus,
  PacketVerificationSummary,
  verifyPacketClaims,
} from "../domain/evidence-verifier";
import { MeritPoolSummary, solveMeritPool } from "../domain/merit-solver";
import {
  clearLocalState,
  getOrCreateLocalWorkspaceId,
  loadLocalState,
  saveLocalState,
} from "./local-store";
import {
  AuditEvent,
  BiasFlag,
  BiasLexiconRule,
  CalibraState,
  CalibrationPolicy,
  CompetencyLadder,
  EmployeePacket,
  OrdinalRating,
  OutboxMessage,
} from "./types";

function prependAudit(
  existing: AuditEvent[],
  event: Omit<AuditEvent, "id" | "timestamp">
): AuditEvent[] {
  return [
    {
      id: `aud-${Date.now()}`,
      timestamp: new Date().toISOString(),
      ...event,
    },
    ...existing,
  ].slice(0, 50);
}

export interface PacketComputed {
  employee: EmployeePacket;
  verification: PacketVerificationSummary;
  biasFlags: BiasFlag[];
  readyToSubmit: boolean;
}

interface ToastItem {
  id: string;
  tone: "info" | "success" | "error";
  message: string;
}

interface CalibraContextValue {
  state: CalibraState;
  storageMode: "supabase" | "local";
  workspaceId: string;
  hydrated: boolean;
  saving: boolean;
  syncError: boolean;
  aiApiKey: string;
  aiProvider: "auto" | "gemini" | "openai" | "anthropic" | "deterministic";
  webhookUrl: string;
  setAiConfig: (cfg: {
    apiKey: string;
    provider: "auto" | "gemini" | "openai" | "anthropic" | "deterministic";
    webhookUrl: string;
  }) => void;
  calibrationReport: OrgCalibrationReport;
  meritSummary: MeritPoolSummary;
  packetComputedMap: Map<string, PacketComputed>;
  redlineQueue: Array<{
    employee: EmployeePacket;
    managerName: string;
    flags: BiasFlag[];
    verification: PacketVerificationSummary;
  }>;
  selectEmployee: (employeeId: string) => void;
  updateEmployeePacket: (
    employeeId: string,
    updater: (prev: EmployeePacket) => EmployeePacket,
    auditSummary?: string,
    workflow?: AuditEvent["workflow"]
  ) => void;
  applyBiasRewrite: (employeeId: string, flag: BiasFlag) => void;
  submitPacketToCalibration: (employeeId: string, managerName: string) => void;
  setCommitteeRating: (
    employeeId: string,
    finalRating: OrdinalRating,
    promotionProposed: boolean
  ) => void;
  toggleLockPacket: (employeeId: string, lock: boolean) => void;
  lockAllReadyPackets: () => void;
  addEmployeePacket: (input: {
    name: string;
    roleTitle: string;
    department: string;
    currentLevel: EmployeePacket["currentLevel"];
    targetLevel: EmployeePacket["targetLevel"];
    managerId: string;
    baseSalaryEur: number;
    proposedRating: OrdinalRating;
    promotionProposed: boolean;
    rawEvidenceText: string;
  }) => void;
  updatePolicy: (nextPolicy: CalibrationPolicy, summary?: string, logAudit?: boolean) => void;
  updateLadders: (ladders: CompetencyLadder[]) => void;
  updateBiasLexicon: (lexicon: BiasLexiconRule[]) => void;
  dispatchOutboxWebhook: (params: {
    eventType: string;
    subject: string;
    bodyPreview: string;
    payload: Record<string, unknown>;
    channel?: OutboxMessage["channel"];
    recipient?: string;
    workflow?: string;
  }) => Promise<void>;
  resetDemoWorkspace: () => Promise<void>;
  toasts: ToastItem[];
  pushToast: (tone: ToastItem["tone"], message: string) => void;
  dismissToast: (id: string) => void;
}

const CalibraContext = createContext<CalibraContextValue | null>(null);

const AI_KEY_STORAGE = "calibra.byok.key";
const AI_PROVIDER_STORAGE = "calibra.byok.provider";
const WEBHOOK_URL_STORAGE = "calibra.webhook.url";

function recomputePacket(
  emp: EmployeePacket,
  lexicon: BiasLexiconRule[],
  minDensity: number
): PacketComputed {
  const verification = verifyPacketClaims(emp.claims, emp.rawEvidenceText);
  const biasFlags = lintPacketBias({
    claims: verification.claims,
    managerSummary: emp.managerSummary,
    lexicon,
  });
  const computedStatus = evaluatePacketGateStatus({
    verification,
    biasFlagCount: biasFlags.length,
    minSpecificityDensity: minDensity,
    currentlyLocked: emp.packetStatus === "LOCKED",
  });
  const updatedEmp: EmployeePacket = {
    ...emp,
    claims: verification.claims,
    packetStatus: computedStatus,
  };
  return {
    employee: updatedEmp,
    verification,
    biasFlags,
    readyToSubmit:
      verification.totalClaims > 0 &&
      verification.unverifiedCount === 0 &&
      biasFlags.length === 0 &&
      verification.specificityDensity >= minDensity,
  };
}

export function CalibraProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<CalibraState>(() => createSeedState());
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("local");
  const [workspaceId, setWorkspaceId] = useState<string>("default");
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [aiApiKey, setAiApiKey] = useState<string>("");
  const [aiProvider, setAiProvider] = useState<
    "auto" | "gemini" | "openai" | "anthropic" | "deterministic"
  >("auto");
  const [webhookUrl, setWebhookUrl] = useState<string>("");

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushToast = useCallback((tone: ToastItem["tone"], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const wsId = getOrCreateLocalWorkspaceId();
      const storedKey = window.localStorage.getItem(AI_KEY_STORAGE) ?? "";
      const storedProvider =
        (window.localStorage.getItem(AI_PROVIDER_STORAGE) as
          | "auto"
          | "gemini"
          | "openai"
          | "anthropic"
          | "deterministic") ?? "auto";
      const storedWebhook = window.localStorage.getItem(WEBHOOK_URL_STORAGE) ?? "";

      try {
        const res = await fetch(
          `/api/workspace?workspaceId=${encodeURIComponent(wsId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Workspace load failed");
        const data = (await res.json()) as {
          storage: "supabase" | "local";
          state: CalibraState;
        };
        if (cancelled) return;
        setWorkspaceId(wsId);
        setAiApiKey(storedKey);
        setAiProvider(storedProvider);
        setWebhookUrl(storedWebhook);
        setStorageMode(data.storage);
        if (data.storage === "supabase") {
          setState(data.state);
          saveLocalState(data.state);
        } else {
          const local = loadLocalState();
          setState(local);
        }
      } catch {
        if (!cancelled) {
          setWorkspaceId(wsId);
          setAiApiKey(storedKey);
          setAiProvider(storedProvider);
          setWebhookUrl(storedWebhook);
          setStorageMode("local");
          setState(loadLocalState());
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const persistState = useCallback(
    (next: CalibraState) => {
      saveLocalState(next);
      if (storageMode !== "supabase") return;

      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        setSaving(true);
        try {
          const res = await fetch(
            `/api/workspace?workspaceId=${encodeURIComponent(workspaceId)}`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ state: next }),
            }
          );
          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          setSyncError(false);
        } catch {
          setSyncError(true);
          pushToast(
            "error",
            "Remote workspace sync failed. Edits remain saved in this browser."
          );
        } finally {
          setSaving(false);
        }
      }, 350);
    },
    [pushToast, storageMode, workspaceId]
  );

  const commitState = useCallback(
    (updater: (prev: CalibraState) => CalibraState) => {
      setState((prev) => {
        const next = updater(prev);
        persistState(next);
        return next;
      });
    },
    [persistState]
  );

  const setAiConfig = useCallback(
    (cfg: {
      apiKey: string;
      provider: "auto" | "gemini" | "openai" | "anthropic" | "deterministic";
      webhookUrl: string;
    }) => {
      setAiApiKey(cfg.apiKey);
      setAiProvider(cfg.provider);
      setWebhookUrl(cfg.webhookUrl);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(AI_KEY_STORAGE, cfg.apiKey);
        window.localStorage.setItem(AI_PROVIDER_STORAGE, cfg.provider);
        window.localStorage.setItem(WEBHOOK_URL_STORAGE, cfg.webhookUrl);
      }
      pushToast("success", "Workspace AI and webhook preferences saved.");
    },
    [pushToast]
  );

  const packetComputedMap = useMemo(() => {
    const map = new Map<string, PacketComputed>();
    for (const emp of state.employees) {
      map.set(
        emp.id,
        recomputePacket(emp, state.biasLexicon, state.policy.minSpecificityDensity)
      );
    }
    return map;
  }, [state.employees, state.biasLexicon, state.policy.minSpecificityDensity]);

  const normalizedEmployees = useMemo(
    () =>
      state.employees.map(
        (e) => packetComputedMap.get(e.id)?.employee ?? e
      ),
    [state.employees, packetComputedMap]
  );

  const calibrationReport = useMemo(
    () =>
      computeOrgCalibration({
        employees: normalizedEmployees,
        managers: state.managers,
        policy: state.policy,
      }),
    [normalizedEmployees, state.managers, state.policy]
  );

  const meritSummary = useMemo(
    () =>
      solveMeritPool({
        employees: normalizedEmployees,
        policy: state.policy,
      }),
    [normalizedEmployees, state.policy]
  );

  const redlineQueue = useMemo(() => {
    const mgrMap = new Map(state.managers.map((m) => [m.id, m.name]));
    return normalizedEmployees
      .map((emp) => {
        const computed = packetComputedMap.get(emp.id)!;
        return {
          employee: computed.employee,
          managerName: mgrMap.get(emp.managerId) ?? emp.managerId,
          flags: computed.biasFlags,
          verification: computed.verification,
        };
      })
      .filter(
        (item) =>
          item.employee.packetStatus === "NEEDS_EVIDENCE_REWRITE" ||
          item.flags.length > 0 ||
          item.verification.unverifiedCount > 0
      )
      .sort((a, b) => b.flags.length - a.flags.length);
  }, [normalizedEmployees, packetComputedMap, state.managers]);

  const selectEmployee = useCallback(
    (employeeId: string) => {
      commitState((prev) => ({
        ...prev,
        selectedEmployeeId: employeeId,
      }));
    },
    [commitState]
  );

  const updateEmployeePacket = useCallback(
    (
      employeeId: string,
      updater: (prev: EmployeePacket) => EmployeePacket,
      auditSummary?: string,
      workflow: AuditEvent["workflow"] = "packets"
    ) => {
      commitState((prev) => {
        const nextEmployees = prev.employees.map((emp) => {
          if (emp.id !== employeeId) return emp;
          const updated = updater(emp);
          return recomputePacket(
            updated,
            prev.biasLexicon,
            prev.policy.minSpecificityDensity
          ).employee;
        });
        const nextAudit = auditSummary
          ? [
              {
                id: `aud-${Date.now()}`,
                timestamp: new Date().toISOString(),
                actor: "manager" as const,
                actorName: "Review Editor",
                workflow,
                summary: auditSummary,
              },
              ...prev.auditLog,
            ].slice(0, 50)
          : prev.auditLog;
        return {
          ...prev,
          employees: nextEmployees,
          auditLog: nextAudit,
        };
      });
    },
    [commitState]
  );

  const applyBiasRewrite = useCallback(
    (employeeId: string, flag: BiasFlag) => {
      updateEmployeePacket(
        employeeId,
        (prev) => {
          if (flag.claimId === "summary") {
            return {
              ...prev,
              managerSummary: flag.suggestedRewrite,
              lockedBy: null,
              lockedAt: null,
            };
          }
          return {
            ...prev,
            lockedBy: null,
            lockedAt: null,
            claims: prev.claims.map((c) =>
              c.id === flag.claimId
                ? { ...c, narrative: flag.suggestedRewrite }
                : c
            ),
          };
        },
        `Applied observable rewrite for "${flag.matchedPhrase}" in ${employeeId}.`
      );
      pushToast("success", `Replaced "${flag.matchedPhrase}" with observable evidence.`);
    },
    [pushToast, updateEmployeePacket]
  );

  const submitPacketToCalibration = useCallback(
    (employeeId: string, managerName: string) => {
      const computed = packetComputedMap.get(employeeId);
      if (!computed || !computed.readyToSubmit) {
        pushToast(
          "error",
          "Resolve open bias flags, unverified quotes, and 70% specificity before submitting."
        );
        return;
      }
      commitState((prev) => ({
        ...prev,
        employees: prev.employees.map((emp) =>
          emp.id === employeeId
            ? {
                ...emp,
                packetStatus: "READY_FOR_CALIBRATION",
                submittedBy: managerName,
                submittedAt: new Date().toISOString(),
              }
            : emp
        ),
        auditLog: prependAudit(prev.auditLog, {
          actor: "manager",
          actorName: managerName,
          workflow: "packets",
          summary: `Confirmed verified evidence and submitted ${computed.employee.name} to calibration.`,
        }),
      }));
      pushToast("success", `${computed.employee.name} submitted to calibration queue.`);
    },
    [commitState, packetComputedMap, pushToast]
  );

  const setCommitteeRating = useCallback(
    (employeeId: string, finalRating: OrdinalRating, promotionProposed: boolean) => {
      const target = state.employees.find((e) => e.id === employeeId);
      if (!target) return;
      commitState((prev) => ({
        ...prev,
        employees: prev.employees.map((emp) =>
          emp.id === employeeId
            ? {
                ...emp,
                finalRating,
                promotionProposed: finalRating === 1 ? false : promotionProposed,
              }
            : emp
        ),
        auditLog: prependAudit(prev.auditLog, {
          actor: "committee",
          actorName: "Calibration Chair",
          workflow: "calibration",
          summary: `Adjusted ${target.name} final rating to ${finalRating} (promo: ${
            finalRating === 1 ? "no" : promotionProposed ? "yes" : "no"
          }).`,
        }),
      }));
    },
    [commitState, state.employees]
  );

  const toggleLockPacket = useCallback(
    (employeeId: string, lock: boolean) => {
      const computed = packetComputedMap.get(employeeId);
      if (!computed) return;
      if (lock && !computed.readyToSubmit) {
        pushToast(
          "error",
          `Cannot lock ${computed.employee.name}: open bias flags or unverified quotes remain.`
        );
        return;
      }
      commitState((prev) => ({
        ...prev,
        employees: prev.employees.map((emp) =>
          emp.id === employeeId
            ? {
                ...emp,
                packetStatus: lock ? "LOCKED" : "READY_FOR_CALIBRATION",
                lockedBy: lock ? "Calibration Committee" : null,
                lockedAt: lock ? new Date().toISOString() : null,
              }
            : emp
        ),
        auditLog: prependAudit(prev.auditLog, {
          actor: "committee",
          actorName: "Calibration Committee",
          workflow: "calibration",
          summary: lock
            ? `Locked final rating (${computed.employee.finalRating}) for ${computed.employee.name}.`
            : `Reopened calibration lock for ${computed.employee.name}.`,
        }),
      }));
      pushToast(
        "success",
        lock
          ? `Locked final calibration for ${computed.employee.name}.`
          : `Reopened ${computed.employee.name} for calibration edits.`
      );
    },
    [commitState, packetComputedMap, pushToast]
  );

  const lockAllReadyPackets = useCallback(() => {
    const readyIds = Array.from(packetComputedMap.values())
      .filter((c) => c.employee.packetStatus === "READY_FOR_CALIBRATION" && c.readyToSubmit)
      .map((c) => c.employee.id);

    if (readyIds.length === 0) {
      pushToast("info", "No unlocked READY_FOR_CALIBRATION packets to lock.");
      return;
    }

    const readySet = new Set(readyIds);
    const nowIso = new Date().toISOString();
    commitState((prev) => ({
      ...prev,
      employees: prev.employees.map((emp) =>
        readySet.has(emp.id)
          ? {
              ...emp,
              packetStatus: "LOCKED",
              lockedBy: "Calibration Committee",
              lockedAt: nowIso,
            }
          : emp
      ),
      auditLog: prependAudit(prev.auditLog, {
        actor: "committee",
        actorName: "Calibration Committee",
        workflow: "calibration",
        summary: `Batch-locked ${readyIds.length} verified employee calibration packets.`,
      }),
    }));
    pushToast("success", `Locked ${readyIds.length} verified packets.`);
  }, [commitState, packetComputedMap, pushToast]);

  const addEmployeePacket = useCallback(
    (input: {
      name: string;
      roleTitle: string;
      department: string;
      currentLevel: EmployeePacket["currentLevel"];
      targetLevel: EmployeePacket["targetLevel"];
      managerId: string;
      baseSalaryEur: number;
      proposedRating: OrdinalRating;
      promotionProposed: boolean;
      rawEvidenceText: string;
    }) => {
      const id = `emp-${Date.now().toString(36)}`;
      const newEmp: EmployeePacket = {
        id,
        name: input.name.trim(),
        roleTitle: input.roleTitle.trim() || "Software Engineer",
        department: input.department.trim() || "Engineering",
        currentLevel: input.currentLevel,
        targetLevel: input.targetLevel,
        managerId: input.managerId,
        baseSalaryEur: Math.max(20_000, input.baseSalaryEur),
        proposedRating: input.proposedRating,
        finalRating: input.proposedRating,
        promotionProposed: input.proposedRating === 1 ? false : input.promotionProposed,
        packetStatus: "NEEDS_EVIDENCE_REWRITE",
        lockedBy: null,
        lockedAt: null,
        submittedBy: null,
        submittedAt: null,
        rawEvidenceText: input.rawEvidenceText,
        managerSummary: "",
        claims: [],
      };

      commitState((prev) => ({
        ...prev,
        selectedEmployeeId: id,
        employees: [
          recomputePacket(newEmp, prev.biasLexicon, prev.policy.minSpecificityDensity)
            .employee,
          ...prev.employees,
        ],
        auditLog: prependAudit(prev.auditLog, {
          actor: "manager",
          actorName:
            prev.managers.find((m) => m.id === input.managerId)?.name ?? "Manager",
          workflow: "intake",
          summary: `Added ${newEmp.name} (${newEmp.currentLevel} to ${newEmp.targetLevel}) to calibration cycle.`,
        }),
      }));
      pushToast("success", `Added ${newEmp.name} to calibration cycle.`);
    },
    [commitState, pushToast]
  );

  const updatePolicy = useCallback(
    (nextPolicy: CalibrationPolicy, summary?: string, logAudit = true) => {
      commitState((prev) => ({
        ...prev,
        policy: nextPolicy,
        auditLog: logAudit
          ? prependAudit(prev.auditLog, {
              actor: "people_ops",
              actorName: "People Ops",
              workflow: "frameworks",
              summary:
                summary ?? "Updated calibration policy thresholds and merit pool settings.",
            })
          : prev.auditLog,
      }));
    },
    [commitState]
  );

  const updateLadders = useCallback(
    (ladders: CompetencyLadder[]) => {
      commitState((prev) => ({
        ...prev,
        ladders,
        auditLog: prependAudit(prev.auditLog, {
          actor: "people_ops",
          actorName: "People Ops",
          workflow: "frameworks",
          summary: "Updated role competency ladder expectations.",
        }),
      }));
      pushToast("success", "Competency ladder expectations saved.");
    },
    [commitState, pushToast]
  );

  const updateBiasLexicon = useCallback(
    (biasLexicon: BiasLexiconRule[]) => {
      commitState((prev) => ({
        ...prev,
        biasLexicon,
        auditLog: prependAudit(prev.auditLog, {
          actor: "people_ops",
          actorName: "People Ops",
          workflow: "frameworks",
          summary: `Updated anti-bias lexicon (${biasLexicon.length} active rules).`,
        }),
      }));
      pushToast("success", "Anti-bias lexicon updated and re-applied across packets.");
    },
    [commitState, pushToast]
  );

  const dispatchOutboxWebhook = useCallback(
    async (params: {
      eventType: string;
      subject: string;
      bodyPreview: string;
      payload: Record<string, unknown>;
      channel?: OutboxMessage["channel"];
      recipient?: string;
      workflow?: string;
    }) => {
      let status: OutboxMessage["deliveryStatus"] = "queued";
      let errorDetail: string | null = null;
      try {
        const res = await fetch("/api/webhooks/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            webhookUrl: webhookUrl.trim() || undefined,
            eventType: params.eventType,
            subject: params.subject,
            payload: params.payload,
          }),
        });
        const data = (await res.json()) as {
          status?: OutboxMessage["deliveryStatus"];
          error?: string;
        };
        if (data.status) status = data.status;
        if (!res.ok && data.error) {
          status = "blocked";
          errorDetail = data.error;
        }
      } catch {
        status = "failed";
      }

      commitState((prev) => ({
        ...prev,
        outbox: [
          {
            id: `out-${Date.now()}`,
            timestamp: new Date().toISOString(),
            channel: params.channel ?? (webhookUrl.trim() ? "webhook" : "committee_slack"),
            recipient: params.recipient ?? (webhookUrl.trim() || "#calibration-committee"),
            subject: params.subject,
            bodyPreview: params.bodyPreview,
            payloadJson: params.payload,
            deliveryStatus: status,
            workflow: params.workflow ?? "calibration",
          },
          ...prev.outbox,
        ].slice(0, 50),
      }));

      if (errorDetail) {
        pushToast("error", `Webhook blocked: ${errorDetail}`);
      } else if (status === "delivered") {
        pushToast("success", "Outbox payload delivered.");
      } else {
        pushToast("info", "Notification recorded in committee outbox.");
      }
    },
    [commitState, pushToast, webhookUrl]
  );

  const resetDemoWorkspace = useCallback(async () => {
    try {
      if (storageMode === "supabase") {
        const res = await fetch(
          `/api/workspace?workspaceId=${encodeURIComponent(workspaceId)}`,
          { method: "DELETE" }
        );
        if (res.ok) {
          const data = (await res.json()) as { state: CalibraState };
          setState(data.state);
          saveLocalState(data.state);
          pushToast("success", "Workspace reset to 2026 H2 baseline cycle.");
          return;
        }
      }
      const seed = clearLocalState();
      setState(seed);
      pushToast("success", "Workspace reset to 2026 H2 baseline cycle.");
    } catch {
      const seed = clearLocalState();
      setState(seed);
      pushToast("info", "Workspace restored to default cycle.");
    }
  }, [pushToast, storageMode, workspaceId]);

  return (
    <CalibraContext.Provider
      value={{
        state: { ...state, employees: normalizedEmployees },
        storageMode,
        workspaceId,
        hydrated,
        saving,
        syncError,
        aiApiKey,
        aiProvider,
        webhookUrl,
        setAiConfig,
        calibrationReport,
        meritSummary,
        packetComputedMap,
        redlineQueue,
        selectEmployee,
        updateEmployeePacket,
        applyBiasRewrite,
        submitPacketToCalibration,
        setCommitteeRating,
        toggleLockPacket,
        lockAllReadyPackets,
        addEmployeePacket,
        updatePolicy,
        updateLadders,
        updateBiasLexicon,
        dispatchOutboxWebhook,
        resetDemoWorkspace,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </CalibraContext.Provider>
  );
}

export function useCalibra(): CalibraContextValue {
  const ctx = useContext(CalibraContext);
  if (!ctx) {
    throw new Error("useCalibra must be used inside CalibraProvider.");
  }
  return ctx;
}
