import LZString from "lz-string";
import { describe, expect, it } from "vitest";
import { CPU_BUILDS } from "./cpu";
import { crc32 } from "./hash";
import { decodeSharedBuild, encodeSharedBuild, parseAppHash } from "./share";

const { compressToEncodedURIComponent } = LZString;

describe("share payload", () => {
  it("round-trips a versioned build", () => {
    const encoded = encodeSharedBuild(CPU_BUILDS[0]);
    expect(decodeSharedBuild(encoded)).toEqual(CPU_BUILDS[0]);
    expect(parseAppHash(`#r=${encoded}`)).toEqual({ type: "robot", build: CPU_BUILDS[0] });
  });

  it("rejects corruption and out-of-range values", () => {
    const encoded = encodeSharedBuild(CPU_BUILDS[0]);
    expect(() => decodeSharedBuild(`${encoded}broken`)).toThrow();
    const invalid = structuredClone(CPU_BUILDS[0]);
    invalid.parts.weapon.power = 999;
    expect(() => encodeSharedBuild(invalid)).toThrow("共有できない");
  });

  it("rejects extra fields even with a valid CRC", () => {
    const value = { ...CPU_BUILDS[0], cheat: true };
    const data = JSON.stringify(value);
    const encoded = `v1.${compressToEncodedURIComponent(JSON.stringify({ data, crc: crc32(data) }))}`;
    expect(() => decodeSharedBuild(encoded)).toThrow("不正な値");
  });

  it("accepts only catalog recipe hashes", () => {
    expect(parseAppHash("#recipe=v1.furnace")).toEqual({ type: "recipe", recipeId: "furnace" });
    expect(() => parseAppHash("#recipe=v1.free-form-cheat")).toThrow("未対応");
  });
});
