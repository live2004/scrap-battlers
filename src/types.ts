export const SLOTS = ["head", "rightArm", "leftArm", "legs", "weapon"] as const;
export type Slot = (typeof SLOTS)[number];

export const TAGS = ["熱", "電気", "磁力", "錆", "風", "重力"] as const;
export type Tag = (typeof TAGS)[number];

export const RARITIES = ["common", "rare", "epic", "legendary"] as const;
export type Rarity = (typeof RARITIES)[number];
export type BarcodeFormat = "ean8" | "ean13";

export interface GenerationContext {
  version: 1;
  localDate: string;
  hourBucket: 0 | 4 | 8 | 12 | 16 | 20;
  weatherCode: number | "fallback";
  wind: "normal" | "strong";
  geohash?: string;
  source: "live" | "cached" | "fallback";
}

export interface Part {
  id: string;
  slot: Slot;
  name: string;
  power: number;
  defense: number;
  speed: number;
  powerDraw: number;
  tags: Tag[];
  rarity: Rarity;
  sourceKind: "starter" | "scan";
  sourceCode?: string;
  sourceFormat?: BarcodeFormat;
  appearanceId: number;
  generatorOutput?: number;
  genContext: GenerationContext;
  acquiredAt: number;
}

export interface RobotBuild {
  id: string;
  name: string;
  parts: Record<Slot, string | null>;
  title?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Profile {
  nickname: string;
  activeBuildId: string;
}

export interface SharedPartV1 {
  slot: Slot;
  name: string;
  power: number;
  defense: number;
  speed: number;
  powerDraw: number;
  tags: Tag[];
  rarity: Rarity;
  appearanceId: number;
  generatorOutput?: number;
}

export interface SharedBuildV1 {
  v: 1;
  ownerName: string;
  buildName: string;
  title?: string;
  parts: Record<Slot, SharedPartV1>;
}

export interface BattleEnvironment {
  key: string;
  label: string;
  tags: Tag[];
  context: GenerationContext;
}

export type BattleSide = "challenger" | "defender";
export type BattleWinner = BattleSide | "draw";

export type BattleEvent =
  | { type: "round"; round: number }
  | { type: "shutdown"; round: number; actor: BattleSide; chance: number }
  | { type: "spark"; round: number; actor: BattleSide; target: BattleSide; damage: number; challengerHp: number; defenderHp: number }
  | { type: "attack"; round: number; actor: BattleSide; targetSlot: Slot; damage: number; critical: boolean; overdrive: boolean; fieldBoost: boolean; challengerHp: number; defenderHp: number }
  | { type: "end"; round: number; winner: BattleWinner };

export interface BattleResult {
  id: string;
  winner: BattleWinner;
  rounds: number;
  challengerHp: number;
  defenderHp: number;
  challengerMaxHp: number;
  defenderMaxHp: number;
  challengerScore: number;
  events: BattleEvent[];
}

export interface BattleSummary {
  id: string;
  playedAt: number;
  opponentName: string;
  result: "win" | "lose" | "draw";
  score: number;
  rounds: number;
}

export interface LatestBattle {
  challenger: SharedBuildV1;
  defender: SharedBuildV1;
  environment: BattleEnvironment;
  result: BattleResult;
}

export interface AppStateV1 {
  version: 1;
  profile: Profile;
  inventory: Part[];
  builds: RobotBuild[];
  discoveredRecipeIds: string[];
  battleHistory: BattleSummary[];
  latestBattle?: LatestBattle;
}

export interface WeatherCacheEntry {
  key: string;
  localDate: string;
  hourBucket: GenerationContext["hourBucket"];
  weatherCode: number;
  wind: "normal" | "strong";
  geohash: string;
  savedAt: number;
}

export interface RecipeRequirement {
  slot: Slot;
  tag: Tag;
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  requirements: RecipeRequirement[];
  hidden: boolean;
  title: string;
}
