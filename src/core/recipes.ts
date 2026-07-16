import { SLOTS, type Part, type Recipe, type RobotBuild, type Slot } from "../types";
import { deriveBuildStats } from "./builds";

export const NORMAL_RECIPES: Recipe[] = [
  { id: "furnace", name: "三連焼却炉", description: "頭部・右腕・武器を熱で接続する設計。", requirements: [{ slot: "head", tag: "熱" }, { slot: "rightArm", tag: "熱" }, { slot: "weapon", tag: "熱" }], hidden: false, title: "炉心の" },
  { id: "thunder", name: "雷装ランナー", description: "頭部・脚部・武器を電気で統一する設計。", requirements: [{ slot: "head", tag: "電気" }, { slot: "legs", tag: "電気" }, { slot: "weapon", tag: "電気" }], hidden: false, title: "雷走の" },
  { id: "magnet", name: "磁気要塞", description: "頭部と両腕に磁力を集める設計。", requirements: [{ slot: "head", tag: "磁力" }, { slot: "rightArm", tag: "磁力" }, { slot: "leftArm", tag: "磁力" }], hidden: false, title: "磁界の" },
  { id: "gale", name: "旋風機関", description: "右腕・脚部・武器で風を操る設計。", requirements: [{ slot: "rightArm", tag: "風" }, { slot: "legs", tag: "風" }, { slot: "weapon", tag: "風" }], hidden: false, title: "疾風の" },
  { id: "heavy-rust", name: "重錆工兵", description: "錆びた両端と重力脚を組み合わせる設計。", requirements: [{ slot: "leftArm", tag: "錆" }, { slot: "legs", tag: "重力" }, { slot: "weapon", tag: "錆" }], hidden: false, title: "重錆の" },
];

export const HIDDEN_RECIPES: Recipe[] = [
  { id: "hidden-rust-king", name: "赤錆の王", description: "全パーツに錆を宿した機体。", requirements: [], hidden: true, title: "赤錆の王" },
  { id: "hidden-blackout", name: "ブラックアウト", description: "全パーツが電気、かつ限界を30%以上超えた機体。", requirements: [], hidden: true, title: "ブラックアウト" },
  { id: "hidden-zero-gravity", name: "ゼロ・グラビティ", description: "重力3点と風2点を同居させた機体。", requirements: [], hidden: true, title: "ゼロ・グラビティ" },
];

export const ALL_RECIPES = [...NORMAL_RECIPES, ...HIDDEN_RECIPES];

export function recipeById(id: string): Recipe | undefined {
  return ALL_RECIPES.find((recipe) => recipe.id === id);
}

export function suggestBuild(recipe: Recipe, inventory: Part[], current: RobotBuild): RobotBuild {
  const parts = { ...current.parts };
  for (const requirement of recipe.requirements) {
    const candidates = inventory
      .filter((part) => part.slot === requirement.slot && part.tags.includes(requirement.tag))
      .sort((a, b) => (b.power + b.defense + b.speed) - (a.power + a.defense + a.speed));
    parts[requirement.slot] = candidates[0]?.id ?? null;
  }
  return { ...current, parts, updatedAt: Date.now() };
}

export function detectHiddenRecipes(build: RobotBuild, inventory: Part[]): string[] {
  const byId = new Map(inventory.map((part) => [part.id, part]));
  const equipped = SLOTS.map((slot) => build.parts[slot] ? byId.get(build.parts[slot]!) : undefined).filter((part): part is Part => Boolean(part));
  if (equipped.length !== 5) return [];
  const found: string[] = [];
  if (equipped.every((part) => part.tags.includes("錆"))) found.push("hidden-rust-king");
  const stats = deriveBuildStats(build, inventory);
  if (equipped.every((part) => part.tags.includes("電気")) && stats.powerDraw >= stats.generatorCapacity * 1.3) found.push("hidden-blackout");
  const gravity = equipped.filter((part) => part.tags.includes("重力")).length;
  const wind = equipped.filter((part) => part.tags.includes("風")).length;
  if (gravity >= 3 && wind >= 2) found.push("hidden-zero-gravity");
  return found;
}

export function missingRecipeSlots(recipe: Recipe, inventory: Part[]): Slot[] {
  return recipe.requirements.filter((requirement) => !inventory.some((part) => part.slot === requirement.slot && part.tags.includes(requirement.tag))).map((requirement) => requirement.slot);
}
