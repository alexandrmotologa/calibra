import { createSeedState } from "../data/seed";
import { CalibraState, CalibraStateSchema } from "./types";

const STATE_KEY = "calibra.workspace.state.v1";
const WORKSPACE_ID_KEY = "calibra.workspace.id.v1";

export function getOrCreateLocalWorkspaceId(): string {
  if (typeof window === "undefined") return "default";
  const existing = window.localStorage.getItem(WORKSPACE_ID_KEY);
  if (existing && /^[a-zA-Z0-9_-]{3,32}$/.test(existing)) {
    return existing;
  }
  const generated = `ws-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem(WORKSPACE_ID_KEY, generated);
  return generated;
}

export function loadLocalState(): CalibraState {
  if (typeof window === "undefined") return createSeedState();
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return createSeedState();
    const parsed = CalibraStateSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : createSeedState();
  } catch {
    return createSeedState();
  }
}

export function saveLocalState(state: CalibraState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalState(): CalibraState {
  const seed = createSeedState();
  saveLocalState(seed);
  return seed;
}
