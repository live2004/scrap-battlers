import { describe, expect, it } from "vitest";
import type { GenerationContext } from "../types";
import { canonicalPartKey, generatePart } from "./generator";

const context: GenerationContext = {
  version: 1,
  localDate: "2026-07-16",
  hourBucket: 16,
  weatherCode: 61,
  wind: "strong",
  geohash: "xn0",
  source: "live",
};

describe("part generation", () => {
  it("is deterministic for an identical condition key", async () => {
    const first = await generatePart("ean13", "4901234567894", context, 100);
    const second = await generatePart("ean13", "4901234567894", context, 999);
    expect({ ...first, acquiredAt: 0 }).toEqual({ ...second, acquiredAt: 0 });
    expect(first.id).toMatch(/^p_[a-f0-9]{32}$/);
  });

  it("uses explicit delimiters and context fields", () => {
    expect(canonicalPartKey("ean13", "4901234567894", context)).toBe("part:v1|format=ean13|code=4901234567894|bucket=16|weather=61|wind=strong|geo=xn0");
  });
});
