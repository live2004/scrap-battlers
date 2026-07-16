import LZString from "lz-string";
import { RARITIES, SLOTS, TAGS, type SharedBuildV1, type SharedPartV1, type Slot } from "../types";
import { crc32 } from "./hash";
import { NORMAL_RECIPES } from "./recipes";

const MAX_COMPRESSED_LENGTH = 2048;
const MAX_JSON_LENGTH = 16 * 1024;
const { compressToEncodedURIComponent, decompressFromEncodedURIComponent } = LZString;

function exactKeys(value: Record<string, unknown>, required: string[], optional: string[] = []): boolean {
  const keys = Object.keys(value);
  return required.every((key) => keys.includes(key)) && keys.every((key) => required.includes(key) || optional.includes(key));
}

function isFiniteInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function isSharedPart(value: unknown, expectedSlot: Slot): value is SharedPartV1 {
  if (!value || typeof value !== "object") return false;
  const part = value as Record<string, unknown>;
  if (!exactKeys(part, ["slot", "name", "power", "defense", "speed", "powerDraw", "tags", "rarity", "appearanceId"], ["generatorOutput"])) return false;
  if (part.slot !== expectedSlot || typeof part.name !== "string" || part.name.length < 1 || part.name.length > 24) return false;
  if (!isFiniteInteger(part.power, 0, 34) || !isFiniteInteger(part.defense, 0, 32) || !isFiniteInteger(part.speed, 0, 28) || !isFiniteInteger(part.powerDraw, 0, 38)) return false;
  if (!Array.isArray(part.tags) || part.tags.length < 1 || part.tags.length > 2 || new Set(part.tags).size !== part.tags.length || !part.tags.every((tag) => TAGS.includes(tag))) return false;
  if (!RARITIES.includes(part.rarity as (typeof RARITIES)[number]) || !isFiniteInteger(part.appearanceId, 0, 5)) return false;
  if (expectedSlot === "head") return isFiniteInteger(part.generatorOutput, 0, 55);
  return part.generatorOutput === undefined;
}

export function isSharedBuild(value: unknown): value is SharedBuildV1 {
  if (!value || typeof value !== "object") return false;
  const build = value as Record<string, unknown>;
  if (!exactKeys(build, ["v", "ownerName", "buildName", "parts"], ["title"])) return false;
  if (build.v !== 1 || typeof build.ownerName !== "string" || build.ownerName.length < 1 || build.ownerName.length > 16) return false;
  if (typeof build.buildName !== "string" || build.buildName.length < 1 || build.buildName.length > 24) return false;
  if (build.title !== undefined && (typeof build.title !== "string" || build.title.length > 24)) return false;
  if (!build.parts || typeof build.parts !== "object") return false;
  const parts = build.parts as Record<string, unknown>;
  if (!exactKeys(parts, [...SLOTS])) return false;
  return SLOTS.every((slot) => isSharedPart(parts[slot], slot));
}

export function encodeSharedBuild(build: SharedBuildV1): string {
  if (!isSharedBuild(build)) throw new Error("共有できない機体データです");
  const json = JSON.stringify(build);
  const envelope = JSON.stringify({ data: json, crc: crc32(json) });
  const compressed = compressToEncodedURIComponent(envelope);
  if (compressed.length > MAX_COMPRESSED_LENGTH) throw new Error("共有データが大きすぎます");
  return `v1.${compressed}`;
}

export function decodeSharedBuild(encoded: string): SharedBuildV1 {
  if (!encoded.startsWith("v1.")) throw new Error("未対応の共有データです");
  const compressed = encoded.slice(3);
  if (!compressed || compressed.length > MAX_COMPRESSED_LENGTH) throw new Error("共有データのサイズが不正です");
  const envelopeJson = decompressFromEncodedURIComponent(compressed);
  if (!envelopeJson || envelopeJson.length > MAX_JSON_LENGTH) throw new Error("共有データを展開できません");
  if (compressToEncodedURIComponent(envelopeJson) !== compressed) throw new Error("共有データが破損しています");
  let envelope: unknown;
  try {
    envelope = JSON.parse(envelopeJson);
  } catch {
    throw new Error("共有データが破損しています");
  }
  if (!envelope || typeof envelope !== "object" || !exactKeys(envelope as Record<string, unknown>, ["data", "crc"])) throw new Error("共有データの形式が不正です");
  const { data, crc } = envelope as { data: unknown; crc: unknown };
  if (typeof data !== "string" || data.length > MAX_JSON_LENGTH || typeof crc !== "string" || crc32(data) !== crc) throw new Error("共有データの検査に失敗しました");
  let build: unknown;
  try {
    build = JSON.parse(data);
  } catch {
    throw new Error("機体データが破損しています");
  }
  if (!isSharedBuild(build)) throw new Error("機体データに不正な値があります");
  return build;
}

export function parseAppHash(hash: string): { type: "robot"; build: SharedBuildV1 } | { type: "recipe"; recipeId: string } | null {
  const normalized = hash.startsWith("#") ? hash.slice(1) : hash;
  if (normalized.startsWith("r=")) return { type: "robot", build: decodeSharedBuild(normalized.slice(2)) };
  if (normalized.startsWith("recipe=v1.")) {
    const recipeId = normalized.slice("recipe=v1.".length);
    if (!NORMAL_RECIPES.some((recipe) => recipe.id === recipeId)) throw new Error("未対応のレシピです");
    return { type: "recipe", recipeId };
  }
  return null;
}

export function parseScannedValue(raw: string): ReturnType<typeof parseAppHash> {
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith("#") || value.startsWith("r=") || value.startsWith("recipe=")) return parseAppHash(value);
  try {
    return parseAppHash(new URL(value).hash);
  } catch {
    return null;
  }
}

export function publicAppBase(): string {
  const configured = import.meta.env.VITE_PUBLIC_APP_URL?.trim();
  if (configured) return configured.endsWith("/") ? configured : `${configured}/`;
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}

export function robotShareUrl(build: SharedBuildV1): string {
  return `${publicAppBase()}#r=${encodeSharedBuild(build)}`;
}

export function recipeShareUrl(recipeId: string): string {
  if (!NORMAL_RECIPES.some((recipe) => recipe.id === recipeId)) throw new Error("未対応のレシピです");
  return `${publicAppBase()}#recipe=v1.${recipeId}`;
}
