import { SLOT_LABELS } from "../core/constants";
import { SLOTS, type SharedPartV1, type Slot } from "../types";

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char] ?? char);
}

export function robotFigure(parts: Partial<Record<Slot, Pick<SharedPartV1, "name" | "rarity" | "appearanceId" | "tags">>>, label: string, compact = false): string {
  const partClass = (slot: Slot) => {
    const part = parts[slot];
    return part ? `rarity-${part.rarity} variant-${part.appearanceId}` : "part-empty";
  };
  const title = (slot: Slot) => {
    const part = parts[slot];
    return part ? `${SLOT_LABELS[slot]}: ${part.name} [${part.tags.join("/")}]` : `${SLOT_LABELS[slot]}: 未装着`;
  };
  return `
    <figure class="robot-figure ${compact ? "robot-compact" : ""}" aria-label="${escapeHtml(label)}">
      <div class="robot-stage">
        <div class="robot-part robot-head ${partClass("head")}" title="${escapeHtml(title("head"))}"><span></span></div>
        <div class="robot-part robot-arm robot-arm-left ${partClass("leftArm")}" title="${escapeHtml(title("leftArm"))}"><span></span></div>
        <div class="robot-torso"><span class="reactor"></span></div>
        <div class="robot-part robot-arm robot-arm-right ${partClass("rightArm")}" title="${escapeHtml(title("rightArm"))}"><span></span></div>
        <div class="robot-part robot-weapon ${partClass("weapon")}" title="${escapeHtml(title("weapon"))}"><span></span></div>
        <div class="robot-part robot-legs ${partClass("legs")}" title="${escapeHtml(title("legs"))}"><span></span></div>
      </div>
      <figcaption>${escapeHtml(label)}</figcaption>
    </figure>`;
}

export function robotPartsFromArray(parts: Array<SharedPartV1>): Partial<Record<Slot, SharedPartV1>> {
  return Object.fromEntries(SLOTS.map((slot) => [slot, parts.find((part) => part.slot === slot)]).filter(([, part]) => Boolean(part))) as Partial<Record<Slot, SharedPartV1>>;
}
