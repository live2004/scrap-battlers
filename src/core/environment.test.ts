import { describe, expect, it } from "vitest";
import { encodeGeohash, environmentTags, geohashCenter, hourBucket } from "./environment";
import type { GenerationContext } from "../types";

const context = (overrides: Partial<GenerationContext>): GenerationContext => ({
  version: 1,
  localDate: "2026-07-16",
  hourBucket: 12,
  weatherCode: "fallback",
  wind: "normal",
  source: "fallback",
  ...overrides,
});

describe("environment", () => {
  it("uses four-hour boundaries", () => {
    expect([0, 3, 4, 19, 20, 23].map(hourBucket)).toEqual([0, 0, 4, 16, 20, 20]);
  });

  it("maps weather, wind, and night to tags without fallback bonuses", () => {
    expect(environmentTags(context({ weatherCode: 0 }))).toEqual(["熱"]);
    expect(environmentTags(context({ weatherCode: 61, wind: "strong", hourBucket: 20 }))).toEqual(["錆", "風", "電気"]);
    expect(environmentTags(context({ weatherCode: 73 }))).toEqual(["磁力"]);
    expect(environmentTags(context({ weatherCode: "fallback", hourBucket: 12 }))).toEqual([]);
  });

  it("round-trips a position to a coarse geohash cell center", () => {
    const hash = encodeGeohash(34.6937, 135.5023, 3);
    const center = geohashCenter(hash);
    expect(hash).toHaveLength(3);
    expect(Math.abs(center.latitude - 34.6937)).toBeLessThan(1.5);
    expect(Math.abs(center.longitude - 135.5023)).toBeLessThan(1.5);
  });
});
