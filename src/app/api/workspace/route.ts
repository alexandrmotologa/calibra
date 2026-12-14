import { NextRequest, NextResponse } from "next/server";
import { CalibraStateSchema } from "@/lib/storage/types";
import { createSeedState } from "@/lib/data/seed";
import {
  isSupabaseConfigured,
  loadWorkspaceFromSupabase,
  resetWorkspaceInSupabase,
  sanitizeWorkspaceId,
  saveWorkspaceToSupabase,
} from "@/lib/storage/supabase-server";

function getWorkspaceId(req: NextRequest): string {
  const fromQuery = req.nextUrl.searchParams.get("workspaceId");
  const fromHeader = req.headers.get("x-calibra-workspace-id");
  return sanitizeWorkspaceId(fromQuery ?? fromHeader ?? "default");
}

export async function GET(req: NextRequest) {
  const workspaceId = getWorkspaceId(req);
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      storage: "local",
      workspaceId,
      state: createSeedState(),
    });
  }

  try {
    const state = await loadWorkspaceFromSupabase(workspaceId);
    return NextResponse.json({
      storage: "supabase",
      workspaceId,
      state,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load workspace.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const workspaceId = getWorkspaceId(req);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const candidate =
    typeof body === "object" && body !== null && "state" in body
      ? (body as { state: unknown }).state
      : body;

  const parsed = CalibraStateSchema.safeParse(candidate);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Workspace validation failed.",
        issues: parsed.error.issues.slice(0, 5),
      },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      storage: "local",
      workspaceId,
      saved: true,
    });
  }

  try {
    await saveWorkspaceToSupabase(workspaceId, parsed.data);
    return NextResponse.json({
      storage: "supabase",
      workspaceId,
      saved: true,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to save workspace.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const workspaceId = getWorkspaceId(req);
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      storage: "local",
      workspaceId,
      state: createSeedState(),
    });
  }

  try {
    const state = await resetWorkspaceInSupabase(workspaceId);
    return NextResponse.json({
      storage: "supabase",
      workspaceId,
      state,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to reset workspace.",
      },
      { status: 500 }
    );
  }
}
