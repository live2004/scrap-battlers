import type { Rarity, Slot, Tag } from "../types";

export const SLOT_LABELS: Record<Slot, string> = {
  head: "頭部",
  rightArm: "右腕",
  leftArm: "左腕",
  legs: "脚部",
  weapon: "武器",
};

export const RARITY_LABELS: Record<Rarity, string> = {
  common: "COMMON",
  rare: "RARE",
  epic: "EPIC",
  legendary: "LEGENDARY",
};

export interface RarityBalance {
  threshold: number;
  power: [number, number];
  defense: [number, number];
  speed: [number, number];
  powerDraw: [number, number];
  generatorOutput: [number, number];
  tagCount: number;
}

export const RARITY_BALANCE: Record<Rarity, RarityBalance> = {
  common: { threshold: 0.6, power: [6, 12], defense: [6, 12], speed: [5, 10], powerDraw: [8, 13], generatorOutput: [15, 24], tagCount: 1 },
  rare: { threshold: 0.85, power: [10, 17], defense: [9, 16], speed: [8, 14], powerDraw: [12, 19], generatorOutput: [22, 32], tagCount: 1 },
  epic: { threshold: 0.97, power: [16, 24], defense: [15, 23], speed: [13, 20], powerDraw: [18, 27], generatorOutput: [30, 42], tagCount: 2 },
  legendary: { threshold: 1, power: [24, 34], defense: [22, 32], speed: [20, 28], powerDraw: [26, 38], generatorOutput: [40, 55], tagCount: 2 },
};

export const WEAKNESS: Record<Tag, Tag> = {
  熱: "錆",
  電気: "磁力",
  風: "重力",
  錆: "電気",
  磁力: "風",
  重力: "熱",
};

export const CONFLICTS: Array<[Tag, Tag]> = [
  ["熱", "錆"],
  ["電気", "磁力"],
  ["風", "重力"],
];

export const NAME_PREFIXES = [
  "赤錆", "黒鉄", "廃炉", "電光", "磁界", "熱砂", "残骸", "鋼殻", "暴風", "重圧",
  "煙突", "断線", "溶接", "油圧", "鉄屑", "逆流", "夜光", "震電", "焦熱", "零式",
] as const;

export const NAME_CORES = [
  "ボルト", "ギア", "ピストン", "クレーン", "ハウンド", "モグラ", "バレル", "ワーカー", "ジャンク", "リベット",
  "タービン", "ドリル", "アンカー", "クラッシャー", "レンチ", "コンテナ", "スプロケット", "ブレイカー", "アーム", "コイル",
] as const;

export const NAME_SUFFIXES = [
  "壱型", "弐型", "改", "試作", "カスタム", "ブースト", "ゼロ", "マークII", "ヘビー", "ライト",
  "ワイルド", "ノイズ", "ラッシュ", "ガード", "スパーク", "テンペスト", "フォージ", "リミット", "オーバー", "レトロ",
] as const;

export const MAX_BUILDS = 10;
export const STATE_KEY = "sb.state.v1";
export const WEATHER_CACHE_KEY = "sb.weatherCache.v1";
