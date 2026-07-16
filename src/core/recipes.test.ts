import { describe, expect, it } from "vitest";
import { createInitialState } from "./starter";
import { detectHiddenRecipes, NORMAL_RECIPES, suggestBuild } from "./recipes";
import type { Part } from "../types";

describe("recipes", () => {
  it("suggests owned parts and never grants new inventory", () => {
    const state = createInitialState(1);
    const before = state.inventory.length;
    const suggested = suggestBuild(NORMAL_RECIPES[0], state.inventory, state.builds[0]);
    expect(state.inventory).toHaveLength(before);
    expect(suggested.parts.head).toBe("starter_head");
    expect(suggested.parts.rightArm).toBe("starter_rightArm");
    expect(suggested.parts.weapon).toBe("starter_weapon");
  });

  it("finds the all-rust hidden title on save", () => {
    const state = createInitialState(1);
    state.inventory = state.inventory.map((part): Part => ({ ...part, tags: ["錆"] }));
    expect(detectHiddenRecipes(state.builds[0], state.inventory)).toContain("hidden-rust-king");
  });
});
