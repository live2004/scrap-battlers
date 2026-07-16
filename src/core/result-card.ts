import QRCode from "qrcode";
import type { LatestBattle, SharedBuildV1 } from "../types";

const RARITY_COLORS: Record<string, string> = {
  common: "#9e9b8e",
  rare: "#3dd6c6",
  epic: "#b873ff",
  legendary: "#ffb72e",
};

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fill();
}

function drawRobot(context: CanvasRenderingContext2D, build: SharedBuildV1, centerX: number, top: number, scale: number): void {
  const color = (slot: keyof SharedBuildV1["parts"]) => RARITY_COLORS[build.parts[slot].rarity];
  context.save();
  context.strokeStyle = "#15120e";
  context.lineWidth = 8 * scale;
  context.fillStyle = color("head");
  roundedRect(context, centerX - 55 * scale, top, 110 * scale, 70 * scale, 10 * scale);
  context.fillStyle = "#f6c945";
  context.fillRect(centerX - 28 * scale, top + 25 * scale, 18 * scale, 10 * scale);
  context.fillRect(centerX + 10 * scale, top + 25 * scale, 18 * scale, 10 * scale);
  context.fillStyle = "#49463f";
  roundedRect(context, centerX - 75 * scale, top + 78 * scale, 150 * scale, 125 * scale, 15 * scale);
  context.fillStyle = color("leftArm");
  roundedRect(context, centerX - 120 * scale, top + 92 * scale, 40 * scale, 105 * scale, 8 * scale);
  context.fillStyle = color("rightArm");
  roundedRect(context, centerX + 80 * scale, top + 92 * scale, 40 * scale, 105 * scale, 8 * scale);
  context.fillStyle = color("weapon");
  roundedRect(context, centerX + 118 * scale, top + 105 * scale, 80 * scale, 30 * scale, 6 * scale);
  context.fillStyle = color("legs");
  roundedRect(context, centerX - 65 * scale, top + 208 * scale, 55 * scale, 80 * scale, 8 * scale);
  roundedRect(context, centerX + 10 * scale, top + 208 * scale, 55 * scale, 80 * scale, 8 * scale);
  context.restore();
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

export async function createResultCard(latest: LatestBattle, challengeUrl: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("結果カードを生成できません");

  const gradient = context.createLinearGradient(0, 0, 1200, 630);
  gradient.addColorStop(0, "#17140f");
  gradient.addColorStop(1, "#383026");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1200, 630);
  context.fillStyle = "#f4c84a";
  context.fillRect(0, 0, 1200, 18);
  context.fillRect(0, 612, 1200, 18);
  context.fillStyle = "rgba(255,255,255,.04)";
  for (let x = -600; x < 1200; x += 140) {
    context.save();
    context.translate(x, 0);
    context.rotate(-0.35);
    context.fillRect(0, 0, 42, 1000);
    context.restore();
  }

  context.fillStyle = "#eee8d8";
  context.font = "800 34px sans-serif";
  context.fillText("SCRAP BATTLERS // BATTLE REPORT", 52, 68);
  const won = latest.result.winner === "challenger";
  const draw = latest.result.winner === "draw";
  context.fillStyle = won ? "#f4c84a" : draw ? "#b9b2a3" : "#e85d4a";
  context.font = "900 76px sans-serif";
  context.fillText(won ? "VICTORY" : draw ? "DRAW" : "DEFEAT", 52, 155);

  drawRobot(context, latest.challenger, 260, 205, 0.78);
  drawRobot(context, latest.defender, 650, 205, 0.78);
  context.font = "700 25px sans-serif";
  context.fillStyle = "#eee8d8";
  context.textAlign = "center";
  context.fillText(latest.challenger.buildName.slice(0, 18), 260, 485);
  context.fillText(latest.defender.buildName.slice(0, 18), 650, 485);
  context.font = "600 19px sans-serif";
  context.fillStyle = "#aaa394";
  context.fillText(`${latest.result.challengerHp}/${latest.result.challengerMaxHp} HP`, 260, 518);
  context.fillText(`${latest.result.defenderHp}/${latest.result.defenderMaxHp} HP`, 650, 518);
  context.textAlign = "left";
  context.fillStyle = "#eee8d8";
  context.font = "800 28px sans-serif";
  context.fillText(`SCORE ${latest.result.challengerScore}`, 52, 575);
  context.font = "500 20px sans-serif";
  context.fillStyle = "#aaa394";
  context.fillText(`ROUND ${latest.result.rounds}  /  ${latest.environment.label}`, 355, 575);

  const qrData = await QRCode.toDataURL(challengeUrl, { width: 220, margin: 1, color: { dark: "#17140f", light: "#f4c84a" } });
  const qr = await loadImage(qrData);
  context.fillStyle = "#f4c84a";
  roundedRect(context, 915, 78, 234, 274, 10);
  context.drawImage(qr, 922, 85, 220, 220);
  context.fillStyle = "#17140f";
  context.textAlign = "center";
  context.font = "800 19px sans-serif";
  context.fillText("SCAN TO CHALLENGE", 1032, 330);
  context.textAlign = "left";
  context.fillStyle = "#aaa394";
  context.font = "500 18px sans-serif";
  context.fillText("このQRは位置情報・商品コードを含みません", 835, 390);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("画像を保存できません")), "image/png"));
}
