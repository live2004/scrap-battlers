import type { AppStateV1 } from "../types";
import { STATE_KEY } from "./constants";
import { createInitialState } from "./starter";

export interface LoadedState {
  state: AppStateV1;
  corruptedRaw?: string;
  isNew: boolean;
}

export function isStateV1(value: unknown): value is AppStateV1 {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<AppStateV1>;
  return state.version === 1
    && Boolean(state.profile && typeof state.profile.nickname === "string" && typeof state.profile.activeBuildId === "string")
    && Array.isArray(state.inventory)
    && Array.isArray(state.builds)
    && Array.isArray(state.discoveredRecipeIds)
    && Array.isArray(state.battleHistory);
}

export function loadState(storage: Pick<Storage, "getItem"> = localStorage): LoadedState {
  const raw = storage.getItem(STATE_KEY);
  if (raw === null) return { state: createInitialState(), isNew: true };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isStateV1(parsed)) return { state: createInitialState(), corruptedRaw: raw, isNew: false };
    return { state: parsed, isNew: false };
  } catch {
    return { state: createInitialState(), corruptedRaw: raw, isNew: false };
  }
}

export function saveState(state: AppStateV1, storage: Pick<Storage, "setItem"> = localStorage): { ok: true } | { ok: false; error: Error } {
  try {
    storage.setItem(STATE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error : new Error("保存できませんでした") };
  }
}

export function resetState(storage: Pick<Storage, "setItem"> = localStorage): AppStateV1 {
  const state = createInitialState();
  storage.setItem(STATE_KEY, JSON.stringify(state));
  return state;
}
