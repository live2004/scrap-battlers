import { NAME_CORES, NAME_PREFIXES, NAME_SUFFIXES, RARITY_BALANCE } from "./constants";
import { environmentTags } from "./environment";
import { fnv1a, mulberry32, randomInt, sha256Short } from "./hash";
import { RARITIES, SLOTS, TAGS, type BarcodeFormat, type GenerationContext, type Part, type Rarity, type Tag } from "../types";

export function canonicalPartKey(format: BarcodeFormat, code: string, context: GenerationContext): string {
  return [
    "part:v1",
    `format=${format}`,
    `code=${code}`,
    `bucket=${context.hourBucket}`,
    `weather=${context.weatherCode}`,
    `wind=${context.wind}`,
    `geo=${context.geohash ?? "none"}`,
  ].join("|");
}

function chooseRarity(value: number): Rarity {
  return RARITIES.find((rarity) => value < RARITY_BALANCE[rarity].threshold) ?? "legendary";
}

function chooseTags(random: () => number, count: number, context: GenerationContext): Tag[] {
  const activeTags = new Set(environmentTags(context));
  const available = TAGS.map((tag) => ({ tag, weight: activeTags.has(tag) ? 3 : 1 }));
  const selected: Tag[] = [];
  while (selected.length < count && available.length) {
    const total = available.reduce((sum, item) => sum + item.weight, 0);
    let cursor = random() * total;
    let index = 0;
    for (; index < available.length; index += 1) {
      cursor -= available[index].weight;
      if (cursor < 0) break;
    }
    const [choice] = available.splice(Math.min(index, available.length - 1), 1);
    selected.push(choice.tag);
  }
  return selected;
}

export async function generatePart(format: BarcodeFormat, code: string, context: GenerationContext, acquiredAt = Date.now()): Promise<Part> {
  const key = canonicalPartKey(format, code, context);
  const random = mulberry32(fnv1a(key));
  const slot = SLOTS[Math.floor(random() * SLOTS.length)];
  const rarity = chooseRarity(random());
  const balance = RARITY_BALANCE[rarity];
  const name = `${NAME_PREFIXES[Math.floor(random() * NAME_PREFIXES.length)]}・${NAME_CORES[Math.floor(random() * NAME_CORES.length)]}${NAME_SUFFIXES[Math.floor(random() * NAME_SUFFIXES.length)]}`;
  const part: Part = {
    id: `p_${await sha256Short(key)}`,
    slot,
    name: name.slice(0, 24),
    power: randomInt(random, ...balance.power),
    defense: randomInt(random, ...balance.defense),
    speed: randomInt(random, ...balance.speed),
    powerDraw: randomInt(random, ...balance.powerDraw),
    tags: chooseTags(random, balance.tagCount, context),
    rarity,
    sourceKind: "scan",
    sourceCode: code,
    sourceFormat: format,
    appearanceId: randomInt(random, 0, 5),
    genContext: context,
    acquiredAt,
  };
  if (slot === "head") part.generatorOutput = randomInt(random, ...balance.generatorOutput);
  return part;
}
