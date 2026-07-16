import { SLOTS, type Part, type RobotBuild, type SharedBuildV1, type SharedPartV1, type Slot, type Tag } from "../types";

export interface BuildStats {
  complete: boolean;
  power: number;
  defense: number;
  speed: number;
  powerDraw: number;
  generatorCapacity: number;
  shutdownChance: number;
  tags: Record<Tag, number>;
}

export function partMap(inventory: Part[]): Map<string, Part> {
  return new Map(inventory.map((part) => [part.id, part]));
}

export function buildParts(build: RobotBuild, inventory: Part[]): Partial<Record<Slot, Part>> {
  const byId = partMap(inventory);
  return Object.fromEntries(SLOTS.flatMap((slot) => {
    const id = build.parts[slot];
    const part = id ? byId.get(id) : undefined;
    return part ? [[slot, part]] : [];
  })) as Partial<Record<Slot, Part>>;
}

export function deriveBuildStats(build: RobotBuild, inventory: Part[]): BuildStats {
  const parts = buildParts(build, inventory);
  const values = Object.values(parts);
  const powerDraw = values.reduce((sum, part) => sum + part.powerDraw, 0);
  const generatorCapacity = 50 + (parts.head?.generatorOutput ?? 0);
  const tags = { 熱: 0, 電気: 0, 磁力: 0, 錆: 0, 風: 0, 重力: 0 } satisfies Record<Tag, number>;
  for (const part of values) for (const tag of part.tags) tags[tag] += 1;
  return {
    complete: SLOTS.every((slot) => Boolean(parts[slot])),
    power: values.reduce((sum, part) => sum + part.power, 0),
    defense: values.reduce((sum, part) => sum + part.defense, 0),
    speed: values.reduce((sum, part) => sum + part.speed, 0),
    powerDraw,
    generatorCapacity,
    shutdownChance: powerDraw > generatorCapacity ? Math.min(0.5, (powerDraw - generatorCapacity) / generatorCapacity) : 0,
    tags,
  };
}

export function toSharedBuild(build: RobotBuild, inventory: Part[], ownerName: string): SharedBuildV1 | null {
  const parts = buildParts(build, inventory);
  if (!SLOTS.every((slot) => Boolean(parts[slot]))) return null;
  const sharedParts = Object.fromEntries(SLOTS.map((slot) => {
    const part = parts[slot]!;
    const shared: SharedPartV1 = {
      slot: part.slot,
      name: part.name,
      power: part.power,
      defense: part.defense,
      speed: part.speed,
      powerDraw: part.powerDraw,
      tags: [...part.tags],
      rarity: part.rarity,
      appearanceId: part.appearanceId,
      ...(part.generatorOutput === undefined ? {} : { generatorOutput: part.generatorOutput }),
    };
    return [slot, shared];
  })) as Record<Slot, SharedPartV1>;
  return { v: 1, ownerName: ownerName.slice(0, 16), buildName: build.name.slice(0, 24), ...(build.title ? { title: build.title.slice(0, 24) } : {}), parts: sharedParts };
}

export function sharedBuildStats(build: SharedBuildV1): Omit<BuildStats, "complete"> {
  const values = Object.values(build.parts);
  const powerDraw = values.reduce((sum, part) => sum + part.powerDraw, 0);
  const generatorCapacity = 50 + (build.parts.head.generatorOutput ?? 0);
  const tags = { 熱: 0, 電気: 0, 磁力: 0, 錆: 0, 風: 0, 重力: 0 } satisfies Record<Tag, number>;
  for (const part of values) for (const tag of part.tags) tags[tag] += 1;
  return {
    power: values.reduce((sum, part) => sum + part.power, 0),
    defense: values.reduce((sum, part) => sum + part.defense, 0),
    speed: values.reduce((sum, part) => sum + part.speed, 0),
    powerDraw,
    generatorCapacity,
    shutdownChance: powerDraw > generatorCapacity ? Math.min(0.5, (powerDraw - generatorCapacity) / generatorCapacity) : 0,
    tags,
  };
}
