import { createSeedState } from "../data/seed";
import {
  AuditEvent,
  BiasLexiconRule,
  CalibraState,
  CalibraStateSchema,
  CalibrationPolicy,
  CompetencyClaim,
  CompetencyLadder,
  EmployeePacket,
  ManagerProfile,
  OutboxMessage,
} from "./types";

export interface SupabaseServerConfig {
  url: string;
  apiKey: string;
  serverSecret: string;
}

export function getSupabaseConfig(): SupabaseServerConfig | null {
  const url = process.env.SUPABASE_URL?.trim();
  const apiKey = process.env.SUPABASE_API_KEY?.trim();
  const serverSecret = process.env.CALIBRA_SERVER_DB_SECRET?.trim();
  if (!url || !apiKey || !serverSecret) return null;
  return { url: url.replace(/\/$/, ""), apiKey, serverSecret };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function sanitizeWorkspaceId(raw?: string | null): string {
  const clean = (raw ?? "default")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 32);
  return clean || "default";
}

export async function sbFetch<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase server configuration is not available.");
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", cfg.apiKey);
  headers.set("Authorization", `Bearer ${cfg.apiKey}`);
  headers.set("x-calibra-server-secret", cfg.serverSecret);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supabase REST ${res.status}: ${errText.slice(0, 200)}`);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

interface WorkspaceRow {
  id: string;
  version: number;
  cycle_name: string;
  selected_employee_id: string;
  policy: CalibrationPolicy;
  ladders: CompetencyLadder[];
  bias_lexicon: BiasLexiconRule[];
}

interface ManagerRow {
  workspace_id: string;
  id: string;
  name: string;
  department: string;
  title: string;
  sort_order: number;
}

interface EmployeeRow {
  workspace_id: string;
  id: string;
  name: string;
  role_title: string;
  department: string;
  current_level: EmployeePacket["currentLevel"];
  target_level: EmployeePacket["targetLevel"];
  manager_id: string;
  base_salary_eur: number | string;
  proposed_rating: EmployeePacket["proposedRating"];
  final_rating: EmployeePacket["finalRating"];
  promotion_proposed: boolean;
  packet_status: EmployeePacket["packetStatus"];
  locked_by: string | null;
  locked_at: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  raw_evidence_text: string;
  manager_summary: string;
  claims: CompetencyClaim[];
  sort_order: number;
}

interface AuditRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  actor: AuditEvent["actor"];
  actor_name: string;
  workflow: AuditEvent["workflow"];
  summary: string;
}

interface OutboxRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  channel: OutboxMessage["channel"];
  recipient: string;
  subject: string;
  body_preview: string;
  payload_json: Record<string, unknown>;
  delivery_status: OutboxMessage["deliveryStatus"];
  workflow: string;
}

async function replaceChildRows<T extends { id: string }>(
  table: string,
  workspaceId: string,
  rows: T[]
): Promise<void> {
  const encodedWs = encodeURIComponent(workspaceId);
  if (rows.length === 0) {
    await sbFetch(`${table}?workspace_id=eq.${encodedWs}`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    });
    return;
  }

  await sbFetch(`${table}?on_conflict=workspace_id,id`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(rows),
  });

  const keepList = rows
    .map((r) => `"${r.id.replace(/[^a-zA-Z0-9_-]/g, "")}"`)
    .join(",");
  await sbFetch(
    `${table}?workspace_id=eq.${encodedWs}&id=not.in.(${encodeURIComponent(keepList)})`,
    {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    }
  );
}

export async function saveWorkspaceToSupabase(
  rawWorkspaceId: string,
  state: CalibraState
): Promise<void> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  const validated = CalibraStateSchema.parse(state);

  await sbFetch("calibra_workspaces?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: workspaceId,
      version: validated.version,
      cycle_name: validated.cycleName,
      selected_employee_id: validated.selectedEmployeeId,
      policy: validated.policy,
      ladders: validated.ladders,
      bias_lexicon: validated.biasLexicon,
      updated_at: new Date().toISOString(),
    }),
  });

  await Promise.all([
    replaceChildRows(
      "calibra_managers",
      workspaceId,
      validated.managers.map((m, idx) => ({
        workspace_id: workspaceId,
        id: m.id,
        name: m.name,
        department: m.department,
        title: m.title,
        sort_order: idx,
      }))
    ),
    replaceChildRows(
      "calibra_employees",
      workspaceId,
      validated.employees.map((e, idx) => ({
        workspace_id: workspaceId,
        id: e.id,
        name: e.name,
        role_title: e.roleTitle,
        department: e.department,
        current_level: e.currentLevel,
        target_level: e.targetLevel,
        manager_id: e.managerId,
        base_salary_eur: e.baseSalaryEur,
        proposed_rating: e.proposedRating,
        final_rating: e.finalRating,
        promotion_proposed: e.promotionProposed,
        packet_status: e.packetStatus,
        locked_by: e.lockedBy,
        locked_at: e.lockedAt,
        submitted_by: e.submittedBy,
        submitted_at: e.submittedAt,
        raw_evidence_text: e.rawEvidenceText,
        manager_summary: e.managerSummary,
        claims: e.claims,
        sort_order: idx,
      }))
    ),
    replaceChildRows(
      "calibra_audit_log",
      workspaceId,
      validated.auditLog.slice(0, 60).map((a) => ({
        workspace_id: workspaceId,
        id: a.id,
        timestamp: a.timestamp,
        actor: a.actor,
        actor_name: a.actorName,
        workflow: a.workflow,
        summary: a.summary,
      }))
    ),
    replaceChildRows(
      "calibra_outbox",
      workspaceId,
      validated.outbox.slice(0, 60).map((m) => ({
        workspace_id: workspaceId,
        id: m.id,
        timestamp: m.timestamp,
        channel: m.channel,
        recipient: m.recipient,
        subject: m.subject,
        body_preview: m.bodyPreview,
        payload_json: m.payloadJson,
        delivery_status: m.deliveryStatus,
        workflow: m.workflow,
      }))
    ),
  ]);
}

export async function loadWorkspaceFromSupabase(
  rawWorkspaceId: string
): Promise<CalibraState> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  const encoded = encodeURIComponent(workspaceId);
  const wsRows = await sbFetch<WorkspaceRow[]>(
    `calibra_workspaces?id=eq.${encoded}&select=*`
  );

  if (!wsRows || wsRows.length === 0) {
    const seed = createSeedState();
    await saveWorkspaceToSupabase(workspaceId, seed);
    return seed;
  }

  const ws = wsRows[0];
  const [mgrRows, empRows, auditRows, outboxRows] = await Promise.all([
    sbFetch<ManagerRow[]>(
      `calibra_managers?workspace_id=eq.${encoded}&order=sort_order.asc&select=*`
    ),
    sbFetch<EmployeeRow[]>(
      `calibra_employees?workspace_id=eq.${encoded}&order=sort_order.asc&select=*`
    ),
    sbFetch<AuditRow[]>(
      `calibra_audit_log?workspace_id=eq.${encoded}&order=timestamp.desc&select=*`
    ),
    sbFetch<OutboxRow[]>(
      `calibra_outbox?workspace_id=eq.${encoded}&order=timestamp.desc&select=*`
    ),
  ]);

  const seed = createSeedState();
  const assembled: CalibraState = {
    version: ws.version,
    cycleName: ws.cycle_name,
    selectedEmployeeId: ws.selected_employee_id,
    policy: ws.policy,
    ladders: ws.ladders.length > 0 ? ws.ladders : seed.ladders,
    biasLexicon: ws.bias_lexicon ?? seed.biasLexicon,
    managers:
      mgrRows.length > 0
        ? mgrRows.map(
            (m): ManagerProfile => ({
              id: m.id,
              name: m.name,
              department: m.department,
              title: m.title,
            })
          )
        : seed.managers,
    employees:
      empRows.length > 0
        ? empRows.map(
            (e): EmployeePacket => ({
              id: e.id,
              name: e.name,
              roleTitle: e.role_title,
              department: e.department,
              currentLevel: e.current_level,
              targetLevel: e.target_level,
              managerId: e.manager_id,
              baseSalaryEur: Number(e.base_salary_eur),
              proposedRating: e.proposed_rating,
              finalRating: e.final_rating,
              promotionProposed: e.promotion_proposed,
              packetStatus: e.packet_status,
              lockedBy: e.locked_by,
              lockedAt: e.locked_at,
              submittedBy: e.submitted_by,
              submittedAt: e.submitted_at,
              rawEvidenceText: e.raw_evidence_text,
              managerSummary: e.manager_summary,
              claims: e.claims,
            })
          )
        : seed.employees,
    auditLog: auditRows.map((a) => ({
      id: a.id,
      timestamp: a.timestamp,
      actor: a.actor,
      actorName: a.actor_name,
      workflow: a.workflow,
      summary: a.summary,
    })),
    outbox: outboxRows.map((m) => ({
      id: m.id,
      timestamp: m.timestamp,
      channel: m.channel,
      recipient: m.recipient,
      subject: m.subject,
      bodyPreview: m.body_preview,
      payloadJson: m.payload_json,
      deliveryStatus: m.delivery_status,
      workflow: m.workflow,
    })),
  };

  return CalibraStateSchema.parse(assembled);
}

export async function resetWorkspaceInSupabase(
  rawWorkspaceId: string
): Promise<CalibraState> {
  const seed = createSeedState();
  await saveWorkspaceToSupabase(rawWorkspaceId, seed);
  return seed;
}
