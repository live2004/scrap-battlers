import { describe, expect, it } from "vitest";
import { STATE_KEY } from "./constants";
import { createInitialState } from "./starter";
import { loadState, saveState } from "./storage";

describe("storage", () => {
  it("creates starter data for an empty store", () => {
    const loaded = loadState({ getItem: () => null });
    expect(loaded.isNew).toBe(true);
    expect(loaded.state.inventory).toHaveLength(5);
    expect(loaded.state.builds[0].parts.weapon).toBe("starter_weapon");
  });

  it("preserves corrupt raw data and returns a locked recovery state", () => {
    const loaded = loadState({ getItem: (key) => key === STATE_KEY ? "{broken" : null });
    expect(loaded.corruptedRaw).toBe("{broken");
    expect(loaded.state.inventory).toHaveLength(5);
  });

  it("reports quota failures", () => {
    const result = saveState(createInitialState(), { setItem: () => { throw new DOMException("full", "QuotaExceededError"); } });
    expect(result.ok).toBe(false);
  });
});
