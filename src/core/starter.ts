import type { AppStateV1, GenerationContext, Part, RobotBuild, Slot, Tag } from "../types";

const STARTER_CONTEXT: GenerationContext = {
  version: 1,
  localDate: "starter",
  hourBucket: 12,
  weatherCode: "fallback",
  wind: "normal",
  source: "fallback",
};

const STARTER_DATA: Array<[Slot, string, Tag, number, number, number, number, number?]> = [
  ["head", "溶接・ボルト壱型", "熱", 8, 9, 7, 9, 20],
  ["rightArm", "赤錆・レンチ改", "熱", 9, 7, 7, 9],
  ["leftArm", "黒鉄・リベット壱型", "電気", 7, 10, 6, 8],
  ["legs", "鉄屑・ピストン改", "風", 7, 8, 9, 9],
  ["weapon", "廃炉・バレル試作", "熱", 10, 6, 6, 10],
];

export function createStarterParts(now = Date.now()): Part[] {
  return STARTER_DATA.map(([slot, name, tag, power, defense, speed, powerDraw, generatorOutput], index) => ({
    id: `starter_${slot}`,
    slot,
    name,
    power,
    defense,
    speed,
    powerDraw,
    tags: [tag],
    rarity: "common",
    sourceKind: "starter",
    appearanceId: index % 6,
    ...(generatorOutput === undefined ? {} : { generatorOutput }),
    genContext: STARTER_CONTEXT,
    acquiredAt: now,
  }));
}

export function createInitialState(now = Date.now()): AppStateV1 {
  const inventory = createStarterParts(now);
  const buildId = "build_starter";
  const parts = Object.fromEntries(inventory.map((part) => [part.slot, part.id])) as RobotBuild["parts"];
  return {
    version: 1,
    profile: { nickname: "パイロット", activeBuildId: buildId },
    inventory,
    builds: [{ id: buildId, name: "スターター壱号", parts, createdAt: now, updatedAt: now }],
    discoveredRecipeIds: [],
    battleHistory: [],
  };
}
