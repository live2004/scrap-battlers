import { describe, expect, it } from "vitest";
import { validateEan } from "./ean";

describe("validateEan", () => {
  it("accepts valid EAN-13 and EAN-8", () => {
    expect(validateEan("4901234567894")).toEqual({ value: "4901234567894", format: "ean13" });
    expect(validateEan("55123457")).toEqual({ value: "55123457", format: "ean8" });
  });

  it("normalizes separators and rejects invalid checksums", () => {
    expect(validateEan("490-1234-567894")?.value).toBe("4901234567894");
    expect(validateEan("4901234567890")).toBeNull();
    expect(validateEan("1234ABCD")).toBeNull();
  });
});
