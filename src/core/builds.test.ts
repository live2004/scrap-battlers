import { describe, expect, it } from "vitest";
import { createInitialState } from "./starter";
import { deriveBuildStats, sharedBuildStats, toSharedBuild } from "./builds";
import { CPU_BUILDS } from "./cpu";

describe("build stats", () => {
  it("derives capacity and gives the starter no overload", () => {
    const state = createInitialState(1);
    const stats = deriveBuildStats(state.builds[0], state.inventory);
    expect(stats.complete).toBe(true);
    expect(stats.generatorCapacity).toBe(70);
    expect(stats.powerDraw).toBeLessThan(stats.generatorCapacity);
    expect(stats.shutdownChance).toBe(0);
    expect(stats.tags.熱).toBe(3);
  });

  it("caps shutdown chance at fifty percent", () => {
    expect(sharedBuildStats(CPU_BUILDS[4]).shutdownChance).toBe(0.5);
  });

  it("shares a complete combat snapshot without source metadata", () => {
    const state = createInitialState(1);
    const shared = toSharedBuild(state.builds[0], state.inventory, "テスト");
    expect(shared?.ownerName).toBe("テスト");
    expect(JSON.stringify(shared)).not.toContain("sourceCode");
    expect(JSON.stringify(shared)).not.toContain("geohash");
  });
});
