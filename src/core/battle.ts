import { CONFLICTS, WEAKNESS } from "./constants";
import { sharedBuildStats } from "./builds";
import { fnv1a, mulberry32, stableStringify } from "./hash";
import { SLOTS, type BattleEnvironment, type BattleEvent, type BattleResult, type BattleSide, type BattleWinner, type SharedBuildV1, type Tag } from "../types";

function hasConflict(tags: Record<Tag, number>): boolean {
  return CONFLICTS.some(([left, right]) => tags[left] > 0 && tags[right] > 0);
}

function winnerFromHp(challengerHp: number, defenderHp: number, challengerMaxHp: number, defenderMaxHp: number): BattleWinner {
  if (challengerHp <= 0 && defenderHp <= 0) return "draw";
  if (defenderHp <= 0) return "challenger";
  if (challengerHp <= 0) return "defender";
  const challengerRatio = challengerHp / challengerMaxHp;
  const defenderRatio = defenderHp / defenderMaxHp;
  if (Math.abs(challengerRatio - defenderRatio) < 1e-12) return "draw";
  return challengerRatio > defenderRatio ? "challenger" : "defender";
}

export function calculateAttackDamage(power: number, defense: number, overdrive: boolean, critical: boolean, fieldBoost: boolean): number {
  const mitigation = 1 - defense / (defense + 100);
  return Math.max(1, Math.round((8 + power * 0.45) * (overdrive ? 1.3 : 1) * (critical ? 1.5 : 1) * (fieldBoost ? 1.15 : 1) * mitigation));
}

export function simulateBattle(challenger: SharedBuildV1, defender: SharedBuildV1, environment: BattleEnvironment): BattleResult {
  const seedInput = `battle:v1|${stableStringify(challenger)}|${stableStringify(defender)}|${environment.key}`;
  const random = mulberry32(fnv1a(seedInput));
  const builds = { challenger, defender };
  const stats = { challenger: sharedBuildStats(challenger), defender: sharedBuildStats(defender) };
  const maxHp = { challenger: 100 + stats.challenger.defense * 2, defender: 100 + stats.defender.defense * 2 };
  const hp = { ...maxHp };
  const events: BattleEvent[] = [];
  let finalRound = 20;

  for (let round = 1; round <= 20; round += 1) {
    events.push({ type: "round", round });
    const order: BattleSide[] = stats.challenger.speed === stats.defender.speed
      ? (random() < 0.5 ? ["challenger", "defender"] : ["defender", "challenger"])
      : (stats.challenger.speed > stats.defender.speed ? ["challenger", "defender"] : ["defender", "challenger"]);

    for (const actor of order) {
      const target: BattleSide = actor === "challenger" ? "defender" : "challenger";
      if (hp[actor] <= 0 || hp[target] <= 0) continue;
      if (stats[actor].shutdownChance > 0 && random() < stats[actor].shutdownChance) {
        events.push({ type: "shutdown", round, actor, chance: stats[actor].shutdownChance });
        continue;
      }
      if (hasConflict(stats[actor].tags) && random() < 0.1) {
        const sparkTarget: BattleSide = random() < 0.5 ? target : actor;
        const damage = Math.max(1, Math.round(maxHp[sparkTarget] * 0.2));
        hp[sparkTarget] = Math.max(0, hp[sparkTarget] - damage);
        events.push({ type: "spark", round, actor, target: sparkTarget, damage, challengerHp: hp.challenger, defenderHp: hp.defender });
        continue;
      }

      const targetSlot = SLOTS[Math.floor(random() * SLOTS.length)];
      const weaponTags = builds[actor].parts.weapon.tags;
      const overdrive = weaponTags.some((tag) => stats[actor].tags[tag] >= 3);
      const critical = weaponTags.some((tag) => builds[target].parts[targetSlot].tags.includes(WEAKNESS[tag]));
      const fieldBoost = weaponTags.some((tag) => environment.tags.includes(tag));
      const damage = calculateAttackDamage(stats[actor].power, stats[target].defense, overdrive, critical, fieldBoost);
      hp[target] = Math.max(0, hp[target] - damage);
      events.push({ type: "attack", round, actor, targetSlot, damage, critical, overdrive, fieldBoost, challengerHp: hp.challenger, defenderHp: hp.defender });
    }

    if (hp.challenger <= 0 || hp.defender <= 0) {
      finalRound = round;
      break;
    }
  }

  const winner = winnerFromHp(hp.challenger, hp.defender, maxHp.challenger, maxHp.defender);
  const challengerScore = (winner === "challenger" ? 1000 : 0) + Math.round((hp.challenger / maxHp.challenger) * 500) + (20 - finalRound) * 20;
  events.push({ type: "end", round: finalRound, winner });
  return {
    id: `b_${fnv1a(seedInput).toString(16).padStart(8, "0")}`,
    winner,
    rounds: finalRound,
    challengerHp: hp.challenger,
    defenderHp: hp.defender,
    challengerMaxHp: maxHp.challenger,
    defenderMaxHp: maxHp.defender,
    challengerScore,
    events,
  };
}
