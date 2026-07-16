import { SLOTS, type Rarity, type SharedBuildV1, type SharedPartV1, type Slot, type Tag } from "../types";

function part(slot: Slot, name: string, rarity: Rarity, tag: Tag, power: number, defense: number, speed: number, powerDraw: number, appearanceId: number, secondary?: Tag, generatorOutput?: number): SharedPartV1 {
  return {
    slot,
    name,
    rarity,
    tags: secondary ? [tag, secondary] : [tag],
    power,
    defense,
    speed,
    powerDraw,
    appearanceId,
    ...(slot === "head" ? { generatorOutput: generatorOutput ?? 20 } : {}),
  };
}

function build(ownerName: string, buildName: string, title: string, parts: SharedPartV1[]): SharedBuildV1 {
  return { v: 1, ownerName, buildName, title, parts: Object.fromEntries(parts.map((item) => [item.slot, item])) as Record<Slot, SharedPartV1> };
}

export const CPU_BUILDS: SharedBuildV1[] = [
  build("整備AI", "ブリキ・モグラ", "訓練機", [
    part("head", "ブリキ頭蓋", "common", "熱", 7, 8, 6, 8, 0, undefined, 20),
    part("rightArm", "レンチ右腕", "common", "熱", 8, 7, 6, 8, 0),
    part("leftArm", "リベット左腕", "common", "電気", 7, 8, 6, 8, 1),
    part("legs", "台車脚", "common", "風", 6, 8, 8, 8, 1),
    part("weapon", "空缶砲", "common", "熱", 9, 6, 6, 9, 2),
  ]),
  build("廃品番人", "サビクイ・ワーカー", "錆の作業長", [
    part("head", "腐食センサー", "rare", "錆", 11, 13, 9, 13, 1, undefined, 27),
    part("rightArm", "錆爪クロー", "common", "錆", 10, 9, 7, 10, 2),
    part("leftArm", "鉄屑シールド", "rare", "錆", 10, 15, 8, 13, 3),
    part("legs", "重量キャタピラ", "common", "重力", 7, 12, 5, 10, 2),
    part("weapon", "腐食スプレー", "rare", "錆", 15, 9, 10, 15, 3),
  ]),
  build("漏電個体", "ボルト・ハウンド", "暴発実験機", [
    part("head", "漏電アンテナ", "rare", "電気", 14, 12, 13, 16, 2, undefined, 29),
    part("rightArm", "磁気ナックル", "rare", "磁力", 15, 11, 12, 15, 3),
    part("leftArm", "高圧コイル", "epic", "電気", 19, 16, 15, 20, 4, "磁力"),
    part("legs", "放電ホイール", "rare", "電気", 13, 10, 14, 16, 3),
    part("weapon", "誘導ボルト砲", "epic", "電気", 22, 16, 16, 23, 4, "磁力"),
  ]),
  build("気象観測塔", "テンペスト・クレーン", "暴風の吊り上げ機", [
    part("head", "風見レーダー", "epic", "風", 17, 20, 17, 20, 3, "電気", 39),
    part("rightArm", "旋回クレーン", "epic", "風", 22, 18, 16, 22, 4, "重力"),
    part("leftArm", "乱気流ファン", "rare", "風", 16, 13, 14, 17, 5),
    part("legs", "浮遊アウトリガー", "epic", "風", 18, 21, 19, 21, 4, "磁力"),
    part("weapon", "テンペスト砲", "epic", "風", 24, 16, 20, 26, 5, "電気"),
  ]),
  build("スクラップ王", "キング・スクラップ", "限界超越の王", [
    part("head", "王冠リアクター", "legendary", "重力", 29, 28, 22, 32, 5, "熱", 48),
    part("rightArm", "圧壊プレス", "legendary", "重力", 33, 29, 21, 36, 5, "風"),
    part("leftArm", "溶鉱シールド", "legendary", "熱", 27, 32, 20, 33, 4, "錆"),
    part("legs", "要塞キャタピラ", "epic", "重力", 20, 23, 13, 25, 5, "磁力"),
    part("weapon", "廃都クラッシャー", "legendary", "重力", 34, 26, 23, 38, 5, "風"),
  ]),
];

if (CPU_BUILDS.some((cpu) => SLOTS.some((slot) => cpu.parts[slot].slot !== slot))) {
  throw new Error("CPU build slot mismatch");
}
