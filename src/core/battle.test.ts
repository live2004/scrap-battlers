import { describe, expect, it } from "vitest";
import { CPU_BUILDS } from "./cpu";
import { calculateAttackDamage, simulateBattle } from "./battle";
import type { BattleEnvironment } from "../types";

const environment = (key = "test"): BattleEnvironment => ({
  key,
  label: "中立 / TEST",
  tags: [],
  context: { version: 1, localDate: "2026-07-16", hourBucket: 12, weatherCode: "fallback", wind: "normal", source: "fallback" },
});

describe("battle simulation", () => {
  it("applies overdrive, critical, and field multipliers", () => {
    const normal = calculateAttackDamage(60, 50, false, false, false);
    expect(calculateAttackDamage(60, 50, true, false, false)).toBeGreaterThan(normal);
    expect(calculateAttackDamage(60, 50, false, true, false)).toBeGreaterThan(normal);
    expect(calculateAttackDamage(60, 50, false, false, true)).toBeGreaterThan(normal);
    expect(calculateAttackDamage(60, 1000, false, false, false)).toBeGreaterThanOrEqual(1);
  });

  it("replays the same log for the same builds and environment", () => {
    const first = simulateBattle(CPU_BUILDS[1], CPU_BUILDS[2], environment("same"));
    const second = simulateBattle(CPU_BUILDS[1], CPU_BUILDS[2], environment("same"));
    expect(second).toEqual(first);
    expect(first.rounds).toBeLessThanOrEqual(20);
    expect(first.events.at(-1)?.type).toBe("end");
  });

  it("emits seeded shutdown and spark events for risky builds", () => {
    let shutdown = false;
    let spark = false;
    for (let index = 0; index < 80 && (!shutdown || !spark); index += 1) {
      const result = simulateBattle(CPU_BUILDS[2], CPU_BUILDS[4], environment(`risk-${index}`));
      shutdown ||= result.events.some((event) => event.type === "shutdown");
      spark ||= result.events.some((event) => event.type === "spark");
    }
    expect(shutdown).toBe(true);
    expect(spark).toBe(true);
  });
});
