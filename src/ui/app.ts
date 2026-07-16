import QRCode from "qrcode";
import { deriveBuildStats, buildParts, toSharedBuild } from "../core/builds";
import { simulateBattle } from "../core/battle";
import { SLOT_LABELS, RARITY_LABELS, MAX_BUILDS } from "../core/constants";
import { CPU_BUILDS } from "../core/cpu";
import { validateEan } from "../core/ean";
import { environmentLabel, environmentTags, resolveEnvironment } from "../core/environment";
import { generatePart } from "../core/generator";
import { ALL_RECIPES, HIDDEN_RECIPES, NORMAL_RECIPES, detectHiddenRecipes, missingRecipeSlots, recipeById, suggestBuild } from "../core/recipes";
import { createResultCard } from "../core/result-card";
import { parseAppHash, parseScannedValue, recipeShareUrl, robotShareUrl } from "../core/share";
import type { ScannerSession } from "../core/scanner";
import { loadState, resetState, saveState } from "../core/storage";
import { SLOTS, type AppStateV1, type BattleEnvironment, type BattleEvent, type BattleSummary, type LatestBattle, type Part, type RobotBuild, type SharedBuildV1, type Slot } from "../types";
import { robotFigure } from "./robot";

type View = "home" | "scan" | "acquired" | "build" | "battle" | "result" | "codex" | "share" | "data";

interface AcquiredState {
  part: Part;
  duplicate: boolean;
}

const NAV_ITEMS: Array<{ view: View; icon: string; label: string }> = [
  { view: "home", icon: "⌂", label: "格納庫" },
  { view: "scan", icon: "⌁", label: "スキャン" },
  { view: "build", icon: "⌘", label: "ビルド" },
  { view: "battle", icon: "⚔", label: "対戦" },
  { view: "codex", icon: "▦", label: "図鑑" },
];

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char] ?? char);
}

function newId(prefix: string): string {
  const id = crypto.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(16).slice(2)}`;
  return `${prefix}_${id}`;
}

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function eventText(event: BattleEvent): string {
  const side = (value: "challenger" | "defender") => value === "challenger" ? "自機" : "敵機";
  if (event.type === "round") return `ROUND ${String(event.round).padStart(2, "0")}`;
  if (event.type === "shutdown") return `${side(event.actor)}が出力超過でシャットダウン（${percent(event.chance)}）`;
  if (event.type === "spark") return `${side(event.actor)}がスパーク暴発！ ${side(event.target)}に${event.damage}ダメージ`;
  if (event.type === "attack") {
    const effects = [event.overdrive ? "OD" : "", event.critical ? "CRITICAL" : "", event.fieldBoost ? "FIELD" : ""].filter(Boolean).join("+");
    return `${side(event.actor)} → ${SLOT_LABELS[event.targetSlot]} ${event.damage}ダメージ${effects ? ` [${effects}]` : ""}`;
  }
  return event.winner === "draw" ? "判定：DRAW" : `勝者：${side(event.winner)}`;
}

export class ScrapBattlersApp {
  private state: AppStateV1;
  private view: View = "home";
  private toast = "";
  private scanBusy = false;
  private battleBusy = false;
  private acquired?: AcquiredState;
  private importedGhost?: SharedBuildV1;
  private scanner?: ScannerSession;
  private corruptedRaw?: string;
  private cardBlob?: Blob;
  private cardObjectUrl?: string;
  private renderedView?: View;

  constructor(private readonly root: HTMLDivElement) {
    const loaded = loadState();
    this.state = loaded.state;
    this.corruptedRaw = loaded.corruptedRaw;
    if (loaded.isNew) saveState(this.state);
  }

  start(): void {
    this.root.addEventListener("click", (event) => void this.onClick(event));
    this.root.addEventListener("submit", (event) => void this.onSubmit(event));
    this.root.addEventListener("change", (event) => this.onChange(event));
    window.addEventListener("hashchange", () => this.consumeHash());
    this.consumeHash();
    this.render();
  }

  private activeBuild(): RobotBuild {
    return this.state.builds.find((build) => build.id === this.state.profile.activeBuildId) ?? this.state.builds[0];
  }

  private persist(): boolean {
    if (this.corruptedRaw !== undefined) {
      this.notify("破損データを保護中です。データ管理から退避して初期化してください。");
      return false;
    }
    const result = saveState(this.state);
    if (!result.ok) {
      this.notify("保存容量が不足しています。今回の変更は保存されませんでした。");
      return false;
    }
    return true;
  }

  private notify(message: string): void {
    this.toast = message;
    this.render();
    window.setTimeout(() => {
      if (this.toast === message) {
        this.toast = "";
        const toast = this.root.querySelector(".toast");
        toast?.remove();
      }
    }, 3600);
  }

  private navigate(view: View): void {
    if (view !== "scan") this.stopCamera();
    this.view = view;
    this.render();
  }

  private consumeHash(): void {
    if (!location.hash) return;
    try {
      const parsed = parseAppHash(location.hash);
      if (!parsed) return;
      if (parsed.type === "robot") {
        this.importedGhost = parsed.build;
        this.view = "battle";
        this.toast = `${parsed.build.ownerName}の機体が挑戦してきた！`;
      } else {
        this.unlockRecipe(parsed.recipeId);
      }
    } catch (error) {
      this.toast = error instanceof Error ? error.message : "QRを読み取れませんでした";
    }
  }

  private unlockRecipe(recipeId: string): void {
    const recipe = recipeById(recipeId);
    if (!recipe || recipe.hidden) throw new Error("未対応のレシピです");
    const already = this.state.discoveredRecipeIds.includes(recipeId);
    if (!already) {
      this.state.discoveredRecipeIds.push(recipeId);
      if (!this.persist()) this.state.discoveredRecipeIds = this.state.discoveredRecipeIds.filter((id) => id !== recipeId);
    }
    this.view = "codex";
    this.toast = already ? `${recipe.name}は解放済みです` : `設計図「${recipe.name}」を解放！`;
  }

  private render(): void {
    const viewChanged = this.renderedView !== this.view;
    this.renderedView = this.view;
    const active = this.activeBuild();
    const stats = deriveBuildStats(active, this.state.inventory);
    const screen = this.renderView();
    this.root.innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <button class="brand" data-action="nav" data-view="home" aria-label="格納庫へ">
            <span class="brand-mark">SB</span><span>SCRAP<br>BATTLERS</span>
          </button>
          <div class="power-chip ${stats.shutdownChance > 0 ? "danger" : ""}" title="現在の出力">
            <span>OUTPUT</span><strong>${stats.powerDraw}/${stats.generatorCapacity}</strong>
          </div>
          <button class="icon-button" data-action="nav" data-view="data" aria-label="データ管理">⋮</button>
        </header>
        ${this.corruptedRaw !== undefined ? `<button class="corruption-banner" data-action="nav" data-view="data">保存データの破損を検出しました。変更はロック中です →</button>` : ""}
        <main class="screen view-${this.view}">${screen}</main>
        <nav class="bottom-nav" aria-label="メインメニュー">
          ${NAV_ITEMS.map((item) => `<button data-action="nav" data-view="${item.view}" ${this.view === item.view || (this.view === "acquired" && item.view === "scan") || (this.view === "result" && item.view === "battle") ? 'aria-current="page"' : ""}><span>${item.icon}</span>${item.label}</button>`).join("")}
        </nav>
        ${this.toast ? `<div class="toast" role="status">${escapeHtml(this.toast)}</div>` : ""}
      </div>`;

    if (this.view === "share") void this.populateShareQr();
    if (this.view === "result") void this.populateResultCard();
    if (viewChanged) window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "auto" }));
  }

  private renderView(): string {
    switch (this.view) {
      case "home": return this.renderHome();
      case "scan": return this.renderScan();
      case "acquired": return this.renderAcquired();
      case "build": return this.renderBuild();
      case "battle": return this.renderBattleSelect();
      case "result": return this.renderBattleResult();
      case "codex": return this.renderCodex();
      case "share": return this.renderShare();
      case "data": return this.renderData();
    }
  }

  private renderHome(): string {
    const build = this.activeBuild();
    const parts = buildParts(build, this.state.inventory);
    const stats = deriveBuildStats(build, this.state.inventory);
    const scanned = this.state.inventory.filter((part) => part.sourceKind === "scan").length;
    const latest = this.state.battleHistory[0];
    return `
      <section class="hero-panel panel riveted">
        <div class="eyebrow">HANGAR // ACTIVE BUILD</div>
        ${robotFigure(parts, build.title ? `${build.title} ${build.name}` : build.name)}
        <div class="build-title"><span>${escapeHtml(this.state.profile.nickname)}</span><h1>${escapeHtml(build.name)}</h1></div>
        <div class="stat-strip">
          <div><span>POW</span><strong>${stats.power}</strong></div>
          <div><span>DEF</span><strong>${stats.defense}</strong></div>
          <div><span>SPD</span><strong>${stats.speed}</strong></div>
          <div><span>停止率</span><strong>${percent(stats.shutdownChance)}</strong></div>
        </div>
      </section>
      <section class="quick-grid">
        <button class="action-tile scan-tile" data-action="nav" data-view="scan"><span class="tile-icon">⌁</span><strong>パーツを探す</strong><small>EAN-8 / EAN-13</small></button>
        <button class="action-tile" data-action="nav" data-view="build"><span class="tile-icon">⌘</span><strong>組み替える</strong><small>${this.state.inventory.length} PARTS</small></button>
        <button class="action-tile" data-action="nav" data-view="battle"><span class="tile-icon">⚔</span><strong>戦わせる</strong><small>${stats.complete ? "READY" : "5部位必要"}</small></button>
        <button class="action-tile" data-action="nav" data-view="share"><span class="tile-icon">⌁</span><strong>QR名刺</strong><small>GHOST SHARE</small></button>
      </section>
      <section class="panel status-panel">
        <div><span class="eyebrow">COLLECTION</span><strong>${scanned}</strong><small>スキャン獲得</small></div>
        <div><span class="eyebrow">RECIPES</span><strong>${this.state.discoveredRecipeIds.length}/${ALL_RECIPES.length}</strong><small>発見済み</small></div>
        <div><span class="eyebrow">LAST MATCH</span><strong>${latest ? latest.result.toUpperCase() : "—"}</strong><small>${latest ? `${latest.score} pts` : "未対戦"}</small></div>
      </section>
      <aside class="info-strip"><strong>環境同期型ジェネレーター</strong><span>バーコード・4時間枠・天候・大まかな地域が同じなら、同じパーツが生成されます。</span></aside>`;
  }

  private renderScan(): string {
    return `
      <div class="screen-heading"><span class="eyebrow">SALVAGE SCANNER</span><h1>スクラップを発掘</h1><p>商品バーコードから、今この場所だけのパーツを生成します。</p></div>
      <section class="permission-card panel">
        <div class="permission-row"><span>▣</span><div><strong>カメラ</strong><small>コード読取にのみ使用。映像は保存しません。</small></div></div>
        <div class="permission-row"><span>⌖</span><div><strong>おおまかな地域と天候</strong><small>geohash精度3へ変換後、生の座標は破棄します。拒否しても簡易生成できます。</small></div></div>
      </section>
      <section class="scanner-frame panel">
        <video id="scanner-video" muted playsinline></video>
        <div class="scan-reticle"><i></i><i></i><i></i><i></i><span>コードを枠内に合わせる</span></div>
        ${this.scanBusy ? `<div class="loading-plate"><span class="spinner"></span><strong>環境とパーツを解析中…</strong></div>` : ""}
      </section>
      <div class="button-row">
        <button class="button primary" data-action="start-camera" ${this.scanBusy ? "disabled" : ""}>カメラを起動</button>
        <button class="button ghost" data-action="stop-camera">停止</button>
      </div>
      <div class="or-divider"><span>または手入力</span></div>
      <form id="manual-scan-form" class="manual-form panel">
        <label for="manual-code">EANコード / QRのURL</label>
        <div><input id="manual-code" name="code" inputmode="text" autocomplete="off" placeholder="例: 4901234567894" required><button class="button compact" ${this.scanBusy ? "disabled" : ""}>解析</button></div>
        <small>EAN-8/EAN-13はチェックディジットを検証します。QR文字列も貼り付け可能です。</small>
      </form>`;
  }

  private renderAcquired(): string {
    if (!this.acquired) return this.renderScan();
    const { part, duplicate } = this.acquired;
    const source = environmentLabel(part.genContext);
    return `
      <section class="acquired-hero rarity-bg-${part.rarity}">
        <div class="eyebrow">${duplicate ? "ALREADY ACQUIRED" : "PART SALVAGED"}</div>
        <div class="loot-burst"><div class="part-emblem variant-${part.appearanceId}">${SLOT_LABELS[part.slot].slice(0, 1)}</div></div>
        <span class="rarity-label rarity-${part.rarity}">${RARITY_LABELS[part.rarity]}</span>
        <h1>${escapeHtml(part.name)}</h1>
        <p>${SLOT_LABELS[part.slot]} // ${part.tags.join("・")}</p>
      </section>
      <section class="panel stat-card">
        <div><span>POWER</span><strong>${part.power}</strong></div>
        <div><span>DEFENSE</span><strong>${part.defense}</strong></div>
        <div><span>SPEED</span><strong>${part.speed}</strong></div>
        <div><span>DRAW</span><strong>${part.powerDraw}</strong></div>
        ${part.generatorOutput !== undefined ? `<div><span>OUTPUT+</span><strong>${part.generatorOutput}</strong></div>` : ""}
      </section>
      <section class="condition-card panel"><span class="eyebrow">GENERATION CONTEXT</span><strong>${escapeHtml(source)}</strong><small>${part.genContext.geohash ? `地域セル ${escapeHtml(part.genContext.geohash)} / ` : "位置情報なし / "}${part.genContext.localDate}</small></section>
      <div class="stacked-actions">
        ${duplicate ? "" : `<button class="button primary" data-action="equip-acquired">この${SLOT_LABELS[part.slot]}を装着</button>`}
        <button class="button" data-action="nav" data-view="scan">続けてスキャン</button>
        <button class="button ghost" data-action="nav" data-view="home">格納庫へ戻る</button>
      </div>`;
  }

  private renderBuild(): string {
    const build = this.activeBuild();
    const stats = deriveBuildStats(build, this.state.inventory);
    const equipped = buildParts(build, this.state.inventory);
    const recipes = NORMAL_RECIPES.filter((recipe) => this.state.discoveredRecipeIds.includes(recipe.id));
    return `
      <div class="screen-heading"><span class="eyebrow">ASSEMBLY DECK</span><h1>ビルド編集</h1><p>高性能パーツほど消費電力が増えます。</p></div>
      <section class="preset-bar panel">
        <select id="active-build-select" aria-label="保存ビルド">
          ${this.state.builds.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === build.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
        </select>
        <button class="mini-button" data-action="new-build" ${this.state.builds.length >= MAX_BUILDS ? "disabled" : ""}>＋ 複製</button>
        <button class="mini-button danger-text" data-action="delete-build" ${this.state.builds.length <= 1 ? "disabled" : ""}>削除</button>
      </section>
      ${robotFigure(equipped, build.name, true)}
      <section class="output-meter panel ${stats.shutdownChance > 0 ? "overload" : ""}">
        <div><span>GENERATOR OUTPUT</span><strong>${stats.powerDraw} / ${stats.generatorCapacity}</strong></div>
        <progress max="${Math.max(stats.generatorCapacity, stats.powerDraw)}" value="${stats.powerDraw}"></progress>
        <small>${stats.shutdownChance > 0 ? `毎行動 ${percent(stats.shutdownChance)} で停止` : "出力は安定しています"}</small>
      </section>
      <form id="build-form" class="build-form">
        <label class="build-name-field">機体名<input name="buildName" value="${escapeHtml(build.name)}" maxlength="24" required></label>
        ${SLOTS.map((slot) => {
          const choices = this.state.inventory.filter((part) => part.slot === slot).sort((a, b) => (b.power + b.defense + b.speed) - (a.power + a.defense + a.speed));
          return `<label class="slot-picker panel"><span class="slot-code">${SLOT_LABELS[slot]}</span><select name="slot-${slot}"><option value="">未装着</option>${choices.map((part) => `<option value="${escapeHtml(part.id)}" ${build.parts[slot] === part.id ? "selected" : ""}>[${RARITY_LABELS[part.rarity]}] ${escapeHtml(part.name)} / ${part.tags.join("・")} / P${part.power} D${part.defense} S${part.speed} ⚡${part.powerDraw}</option>`).join("")}</select></label>`;
        }).join("")}
        <button class="button primary wide">ビルドを保存</button>
      </form>
      ${recipes.length ? `<section class="recipe-shortcuts"><h2>解放済み設計図</h2>${recipes.map((recipe) => `<button class="recipe-chip" data-action="suggest-recipe" data-recipe-id="${recipe.id}">${escapeHtml(recipe.name)}で提案</button>`).join("")}</section>` : ""}`;
  }

  private renderBattleSelect(): string {
    const build = this.activeBuild();
    const shared = toSharedBuild(build, this.state.inventory, this.state.profile.nickname);
    return `
      <div class="screen-heading"><span class="eyebrow">AUTO BATTLE ARENA</span><h1>対戦相手を選択</h1><p>対戦時の天候と時間がフィールドへ反映されます。</p></div>
      ${!shared ? `<div class="alert panel">5部位を装着した完全なビルドが必要です。<button data-action="nav" data-view="build">ビルドへ</button></div>` : ""}
      ${this.importedGhost ? `<section class="challenge-card panel warning-tape"><span class="eyebrow">INCOMING GHOST</span>${robotFigure(this.importedGhost.parts, this.importedGhost.buildName, true)}<h2>${escapeHtml(this.importedGhost.ownerName)}からの挑戦</h2><p>${escapeHtml(this.importedGhost.title ?? "無冠")} // ${escapeHtml(this.importedGhost.buildName)}</p><button class="button primary wide" data-action="challenge-ghost" ${!shared || this.battleBusy ? "disabled" : ""}>ゴーストに挑む</button></section>` : ""}
      <section class="cpu-list">
        <h2>CPUスクラップヤード</h2>
        ${CPU_BUILDS.map((cpu, index) => `<article class="cpu-card panel"><div class="cpu-rank">${String(index + 1).padStart(2, "0")}</div>${robotFigure(cpu.parts, cpu.buildName, true)}<div><span class="eyebrow">${escapeHtml(cpu.title ?? "CPU")}</span><h3>${escapeHtml(cpu.buildName)}</h3><p>${index === 0 ? "スターター向け" : index === 4 ? "危険：出力限界超過" : "シナジー構成"}</p></div><button class="mini-button" data-action="challenge-cpu" data-cpu-index="${index}" ${!shared || this.battleBusy ? "disabled" : ""}>挑戦</button></article>`).join("")}
      </section>
      ${this.battleBusy ? `<div class="modal-loading"><span class="spinner"></span><strong>現在の戦場環境を取得中…</strong><small>位置情報を拒否しても簡易環境で続行します</small></div>` : ""}`;
  }

  private renderBattleResult(): string {
    const latest = this.state.latestBattle;
    if (!latest) return `<div class="empty-state"><h1>対戦記録がありません</h1><button class="button" data-action="nav" data-view="battle">対戦相手を選ぶ</button></div>`;
    const resultWord = latest.result.winner === "challenger" ? "VICTORY" : latest.result.winner === "draw" ? "DRAW" : "DEFEAT";
    return `
      <section class="battle-result result-${latest.result.winner}">
        <span class="eyebrow">BATTLE COMPLETE // ${escapeHtml(latest.environment.label)}</span>
        <h1>${resultWord}</h1>
        <div class="versus-grid">
          <div>${robotFigure(latest.challenger.parts, latest.challenger.buildName, true)}<strong>${latest.result.challengerHp}/${latest.result.challengerMaxHp} HP</strong></div>
          <span>VS</span>
          <div>${robotFigure(latest.defender.parts, latest.defender.buildName, true)}<strong>${latest.result.defenderHp}/${latest.result.defenderMaxHp} HP</strong></div>
        </div>
        <div class="score-stamp"><span>SCORE</span><strong>${latest.result.challengerScore}</strong><small>${latest.result.rounds} ROUNDS</small></div>
      </section>
      <section class="card-preview panel"><div class="eyebrow">SHARE CARD</div><div id="result-card-placeholder"><span class="spinner"></span>生成中…</div></section>
      <div class="button-row result-actions">
        <button class="button primary" data-action="share-card">結果画像を共有</button>
        <button class="button" data-action="download-card">画像を保存</button>
      </div>
      <details class="battle-log panel"><summary>戦闘ログを表示</summary><ol>${latest.result.events.map((event, index) => `<li style="--delay:${Math.min(index * 35, 900)}ms" class="event-${event.type}">${escapeHtml(eventText(event))}</li>`).join("")}</ol></details>
      <div class="stacked-actions"><button class="button" data-action="battle-again">同じ相手と再戦</button><button class="button ghost" data-action="nav" data-view="home">格納庫へ</button></div>`;
  }

  private renderCodex(): string {
    const scanned = this.state.inventory.filter((part) => part.sourceKind === "scan");
    return `
      <div class="screen-heading"><span class="eyebrow">SALVAGE ARCHIVE</span><h1>スクラップ図鑑</h1><p>獲得パーツと発見した設計図を確認できます。</p></div>
      <section class="collection-summary panel"><div><strong>${this.state.inventory.length}</strong><span>総パーツ</span></div><div><strong>${new Set(scanned.map((part) => part.sourceCode)).size}</strong><span>商品コード</span></div><div><strong>${this.state.inventory.filter((part) => part.rarity === "legendary").length}</strong><span>LEGENDARY</span></div></section>
      <section class="codex-section"><h2>PARTS</h2><div class="part-list">${this.state.inventory.slice().sort((a, b) => b.acquiredAt - a.acquiredAt).map((part) => `<article class="part-row panel"><div class="part-mini variant-${part.appearanceId} rarity-${part.rarity}">${SLOT_LABELS[part.slot][0]}</div><div><span class="eyebrow">${RARITY_LABELS[part.rarity]} // ${SLOT_LABELS[part.slot]}</span><h3>${escapeHtml(part.name)}</h3><p>${part.tags.join("・")}　P${part.power} D${part.defense} S${part.speed} ⚡${part.powerDraw}</p></div></article>`).join("")}</div></section>
      <section class="codex-section"><h2>RECIPES</h2><div class="recipe-list">${NORMAL_RECIPES.map((recipe) => {
        const unlocked = this.state.discoveredRecipeIds.includes(recipe.id);
        const missing = missingRecipeSlots(recipe, this.state.inventory);
        return `<article class="recipe-card panel ${unlocked ? "unlocked" : "locked"}"><span class="eyebrow">${unlocked ? "BLUEPRINT UNLOCKED" : "LOCKED QR BLUEPRINT"}</span><h3>${unlocked ? escapeHtml(recipe.name) : "？？？？？？"}</h3><p>${unlocked ? escapeHtml(recipe.description) : "対応するレシピQRをスキャンしてください。"}</p>${unlocked ? `<small>${missing.length ? `不足: ${missing.map((slot) => SLOT_LABELS[slot]).join("・")}` : "提案ビルドを作成できます"}</small><div><button class="mini-button" data-action="suggest-recipe" data-recipe-id="${recipe.id}">ビルド提案</button><button class="mini-button" data-action="copy-recipe" data-recipe-id="${recipe.id}">QR URLをコピー</button></div>` : ""}</article>`;
      }).join("")}${HIDDEN_RECIPES.map((recipe) => {
        const unlocked = this.state.discoveredRecipeIds.includes(recipe.id);
        return `<article class="recipe-card panel ${unlocked ? "unlocked hidden-found" : "locked hidden-recipe"}"><span class="eyebrow">HIDDEN SYNERGY</span><h3>${unlocked ? escapeHtml(recipe.name) : "████████"}</h3><p>${unlocked ? escapeHtml(recipe.description) : "条件はノーヒント。ビルド保存時に発見されます。"}</p></article>`;
      }).join("")}</div></section>`;
  }

  private renderShare(): string {
    const build = this.activeBuild();
    const shared = toSharedBuild(build, this.state.inventory, this.state.profile.nickname);
    if (!shared) return `<div class="empty-state"><h1>共有するには5部位が必要です</h1><p>未装着の部位を埋めてから名刺QRを発行してください。</p><button class="button primary" data-action="nav" data-view="build">ビルドへ</button></div>`;
    return `
      <div class="screen-heading"><span class="eyebrow">GHOST BUSINESS CARD</span><h1>マイロボ名刺</h1><p>QRを読んだ相手は、インストールなしでこの機体に挑戦できます。</p></div>
      <section class="share-card panel warning-tape">${robotFigure(shared.parts, shared.buildName, true)}<span class="eyebrow">${escapeHtml(shared.ownerName)}</span><h2>${escapeHtml(shared.title ?? "SCRAP BATTLER")}<br>${escapeHtml(shared.buildName)}</h2><div id="share-qr"><span class="spinner"></span></div></section>
      <div class="stacked-actions"><button class="button primary" data-action="copy-share">挑戦URLをコピー</button><button class="button" data-action="native-share-url">URLを共有</button></div>
      <aside class="privacy-note"><strong>QRに含まれないもの</strong><span>元の商品コード、生の位置情報、geohash、取得日時、対戦履歴</span></aside>`;
  }

  private renderData(): string {
    return `
      <div class="screen-heading"><span class="eyebrow">LOCAL DATA BAY</span><h1>データ管理</h1><p>すべてのデータはこのブラウザ内に保存されます。</p></div>
      ${this.corruptedRaw !== undefined ? `<section class="panel danger-panel"><h2>保存データが破損しています</h2><p>元データを上書きしないよう、ゲーム内の変更をロックしています。raw JSONを退避してから初期化してください。</p><button class="button" data-action="export-corrupt">raw JSONを保存</button></section>` : ""}
      <form id="profile-form" class="panel settings-form"><label>パイロット名<input name="nickname" maxlength="16" value="${escapeHtml(this.state.profile.nickname)}" required></label><button class="button">名前を保存</button></form>
      <section class="panel data-stats"><h2>ローカル記録</h2><dl><div><dt>パーツ</dt><dd>${this.state.inventory.length}</dd></div><div><dt>ビルド</dt><dd>${this.state.builds.length}/${MAX_BUILDS}</dd></div><div><dt>対戦</dt><dd>${this.state.battleHistory.length}</dd></div></dl></section>
      <section class="history-list"><h2>直近の対戦</h2>${this.state.battleHistory.length ? this.state.battleHistory.map((battle) => `<div class="history-row panel"><span class="result-pill ${battle.result}">${battle.result.toUpperCase()}</span><div><strong>${escapeHtml(battle.opponentName)}</strong><small>${new Date(battle.playedAt).toLocaleString("ja-JP")}</small></div><b>${battle.score}</b></div>`).join("") : `<p class="muted">まだ対戦記録がありません。</p>`}</section>
      <section class="danger-zone panel"><h2>データを初期化</h2><p>スターター配布直後の状態に戻します。この操作は取り消せません。</p><button class="button danger" data-action="reset-data">確認して初期化</button></section>`;
  }

  private async onClick(event: Event): Promise<void> {
    const button = (event.target as Element).closest<HTMLElement>("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    if (action === "nav") return this.navigate(button.dataset.view as View);
    if (action === "start-camera") return this.startCamera();
    if (action === "stop-camera") return this.stopCamera();
    if (action === "equip-acquired") return this.equipAcquired();
    if (action === "new-build") return this.newBuild();
    if (action === "delete-build") return this.deleteBuild();
    if (action === "suggest-recipe") return this.applyRecipe(button.dataset.recipeId ?? "");
    if (action === "challenge-cpu") return this.startBattle(CPU_BUILDS[Number(button.dataset.cpuIndex)]);
    if (action === "challenge-ghost" && this.importedGhost) return this.startBattle(this.importedGhost);
    if (action === "battle-again") {
      const latest = this.state.latestBattle;
      if (latest) return this.startBattle(latest.defender);
    }
    if (action === "copy-share") return this.copyCurrentShareUrl();
    if (action === "native-share-url") return this.nativeShareUrl();
    if (action === "copy-recipe") return this.copyText(recipeShareUrl(button.dataset.recipeId ?? ""), "レシピURLをコピーしました");
    if (action === "share-card") return this.shareCard();
    if (action === "download-card") return this.downloadCard();
    if (action === "export-corrupt") return this.exportCorrupt();
    if (action === "reset-data") return this.resetData();
  }

  private async onSubmit(event: SubmitEvent): Promise<void> {
    const form = event.target as HTMLFormElement;
    event.preventDefault();
    const data = new FormData(form);
    if (form.id === "manual-scan-form") return this.handleScannedValue(String(data.get("code") ?? ""));
    if (form.id === "build-form") return this.saveBuild(data);
    if (form.id === "profile-form") {
      const nickname = String(data.get("nickname") ?? "").trim().slice(0, 16);
      if (!nickname) return this.notify("パイロット名を入力してください");
      const previous = this.state.profile.nickname;
      this.state.profile.nickname = nickname;
      if (!this.persist()) this.state.profile.nickname = previous;
      else this.notify("パイロット名を保存しました");
    }
  }

  private onChange(event: Event): void {
    const select = event.target as HTMLSelectElement;
    if (select.id !== "active-build-select") return;
    if (!this.state.builds.some((build) => build.id === select.value)) return;
    const previous = this.state.profile.activeBuildId;
    this.state.profile.activeBuildId = select.value;
    if (!this.persist()) this.state.profile.activeBuildId = previous;
    this.render();
  }

  private async handleScannedValue(raw: string): Promise<void> {
    if (this.scanBusy) return;
    try {
      const shared = parseScannedValue(raw);
      if (shared?.type === "robot") {
        this.importedGhost = shared.build;
        this.navigate("battle");
        this.notify(`${shared.build.ownerName}のゴーストを読み込みました`);
        return;
      }
      if (shared?.type === "recipe") {
        this.unlockRecipe(shared.recipeId);
        this.render();
        return;
      }
    } catch (error) {
      this.notify(error instanceof Error ? error.message : "QRを読み取れませんでした");
      return;
    }
    const ean = validateEan(raw);
    if (!ean) {
      this.notify("有効なEAN-8/EAN-13またはScrap Battlers QRではありません");
      return;
    }
    this.scanBusy = true;
    this.stopCamera();
    this.render();
    try {
      const context = await resolveEnvironment();
      const generated = await generatePart(ean.format, ean.value, context);
      const existing = this.state.inventory.find((part) => part.id === generated.id);
      if (existing) {
        this.acquired = { part: existing, duplicate: true };
      } else {
        this.state.inventory.push(generated);
        if (!this.persist()) {
          this.state.inventory = this.state.inventory.filter((part) => part.id !== generated.id);
          return;
        }
        this.acquired = { part: generated, duplicate: false };
      }
      this.view = "acquired";
    } catch {
      this.toast = "パーツ生成に失敗しました。もう一度試してください。";
    } finally {
      this.scanBusy = false;
      this.render();
    }
  }

  private async startCamera(): Promise<void> {
    const video = this.root.querySelector<HTMLVideoElement>("#scanner-video");
    if (!video || this.scanner) return;
    try {
      const { startScanner } = await import("../core/scanner");
      this.scanner = await startScanner(video, (value) => {
        this.scanner = undefined;
        void this.handleScannedValue(value);
      }, (message) => {
        this.scanner = undefined;
        this.notify(message);
      });
      this.notify("カメラを起動しました");
    } catch {
      this.scanner = undefined;
    }
  }

  private stopCamera(): void {
    this.scanner?.stop();
    this.scanner = undefined;
    const video = this.root.querySelector<HTMLVideoElement>("#scanner-video");
    if (video?.srcObject instanceof MediaStream) video.srcObject.getTracks().forEach((track) => track.stop());
  }

  private equipAcquired(): void {
    if (!this.acquired || this.acquired.duplicate) return;
    const build = this.activeBuild();
    const previous = build.parts[this.acquired.part.slot];
    build.parts[this.acquired.part.slot] = this.acquired.part.id;
    build.updatedAt = Date.now();
    if (!this.persist()) build.parts[this.acquired.part.slot] = previous;
    else {
      this.view = "build";
      this.notify(`${SLOT_LABELS[this.acquired.part.slot]}へ装着しました`);
    }
  }

  private newBuild(): void {
    if (this.state.builds.length >= MAX_BUILDS) return this.notify("保存できるビルドは10件までです");
    const source = this.activeBuild();
    const build: RobotBuild = { ...source, id: newId("build"), name: `${source.name} COPY`.slice(0, 24), parts: { ...source.parts }, createdAt: Date.now(), updatedAt: Date.now() };
    const previousActive = this.state.profile.activeBuildId;
    this.state.builds.push(build);
    this.state.profile.activeBuildId = build.id;
    if (!this.persist()) {
      this.state.builds.pop();
      this.state.profile.activeBuildId = previousActive;
    } else this.notify("ビルドを複製しました");
  }

  private deleteBuild(): void {
    if (this.state.builds.length <= 1) return;
    const build = this.activeBuild();
    if (!window.confirm(`「${build.name}」を削除しますか？`)) return;
    const index = this.state.builds.indexOf(build);
    this.state.builds.splice(index, 1);
    this.state.profile.activeBuildId = this.state.builds[0].id;
    if (!this.persist()) {
      this.state.builds.splice(index, 0, build);
      this.state.profile.activeBuildId = build.id;
    } else this.notify("ビルドを削除しました");
  }

  private saveBuild(form: FormData): void {
    const build = this.activeBuild();
    const previous = structuredClone(build);
    build.name = String(form.get("buildName") ?? "").trim().slice(0, 24);
    if (!build.name) return this.notify("機体名を入力してください");
    for (const slot of SLOTS) {
      const value = String(form.get(`slot-${slot}`) ?? "");
      build.parts[slot] = value && this.state.inventory.some((part) => part.id === value && part.slot === slot) ? value : null;
    }
    build.updatedAt = Date.now();
    const newlyFound = detectHiddenRecipes(build, this.state.inventory).filter((id) => !this.state.discoveredRecipeIds.includes(id));
    for (const id of newlyFound) this.state.discoveredRecipeIds.push(id);
    if (newlyFound.length) build.title = recipeById(newlyFound.at(-1)!)?.title;
    if (!this.persist()) Object.assign(build, previous);
    else this.notify(newlyFound.length ? `隠しレシピ「${recipeById(newlyFound[0])?.name}」を発見！` : "ビルドを保存しました");
  }

  private applyRecipe(recipeId: string): void {
    const recipe = recipeById(recipeId);
    if (!recipe || !this.state.discoveredRecipeIds.includes(recipeId)) return;
    const current = this.activeBuild();
    const index = this.state.builds.indexOf(current);
    const suggested = suggestBuild(recipe, this.state.inventory, current);
    suggested.title = recipe.title;
    this.state.builds[index] = suggested;
    if (!this.persist()) this.state.builds[index] = current;
    else {
      this.view = "build";
      this.notify(`${recipe.name}の提案を反映しました。確認して保存してください。`);
    }
  }

  private async startBattle(defender: SharedBuildV1): Promise<void> {
    if (this.battleBusy) return;
    const challenger = toSharedBuild(this.activeBuild(), this.state.inventory, this.state.profile.nickname);
    if (!challenger) return this.notify("5部位を装着してください");
    this.battleBusy = true;
    this.render();
    try {
      const context = await resolveEnvironment();
      const environment: BattleEnvironment = {
        key: `env:v1|date=${context.localDate}|bucket=${context.hourBucket}|weather=${context.weatherCode}|wind=${context.wind}|geo=${context.geohash ?? "none"}`,
        label: environmentLabel(context),
        tags: environmentTags(context),
        context,
      };
      const result = simulateBattle(challenger, defender, environment);
      const latest: LatestBattle = { challenger, defender, environment, result };
      const previousLatest = this.state.latestBattle;
      const previousHistory = [...this.state.battleHistory];
      this.state.latestBattle = latest;
      const summary: BattleSummary = { id: result.id, playedAt: Date.now(), opponentName: defender.buildName, result: result.winner === "challenger" ? "win" : result.winner === "defender" ? "lose" : "draw", score: result.challengerScore, rounds: result.rounds };
      this.state.battleHistory = [summary, ...this.state.battleHistory].slice(0, 20);
      if (!this.persist()) {
        this.state.latestBattle = previousLatest;
        this.state.battleHistory = previousHistory;
        return;
      }
      this.view = "result";
    } finally {
      this.battleBusy = false;
      this.render();
    }
  }

  private currentShareUrl(): string | null {
    const shared = toSharedBuild(this.activeBuild(), this.state.inventory, this.state.profile.nickname);
    return shared ? robotShareUrl(shared) : null;
  }

  private async populateShareQr(): Promise<void> {
    const container = this.root.querySelector<HTMLDivElement>("#share-qr");
    const url = this.currentShareUrl();
    if (!container || !url) return;
    try {
      const source = await QRCode.toDataURL(url, { width: 280, margin: 1, color: { dark: "#17140f", light: "#f4c84a" } });
      if (container.isConnected) container.innerHTML = `<img src="${source}" alt="この機体への挑戦QR">`;
    } catch {
      if (container.isConnected) container.textContent = "QR生成に失敗しました";
    }
  }

  private async populateResultCard(): Promise<void> {
    const latest = this.state.latestBattle;
    const url = this.currentShareUrl();
    const placeholder = this.root.querySelector<HTMLDivElement>("#result-card-placeholder");
    if (!latest || !url || !placeholder) return;
    try {
      this.cardBlob = await createResultCard(latest, url);
      if (this.cardObjectUrl) URL.revokeObjectURL(this.cardObjectUrl);
      this.cardObjectUrl = URL.createObjectURL(this.cardBlob);
      if (placeholder.isConnected) placeholder.innerHTML = `<img src="${this.cardObjectUrl}" alt="対戦結果カード。長押しでも保存できます">`;
    } catch {
      if (placeholder.isConnected) placeholder.textContent = "結果カードを生成できませんでした";
    }
  }

  private async copyCurrentShareUrl(): Promise<void> {
    const url = this.currentShareUrl();
    if (url) await this.copyText(url, "挑戦URLをコピーしました");
  }

  private async copyText(value: string, message: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.createElement("textarea");
      input.value = value;
      document.body.append(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    this.notify(message);
  }

  private async nativeShareUrl(): Promise<void> {
    const url = this.currentShareUrl();
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Scrap Battlersからの挑戦", text: `${this.activeBuild().name}と対戦しよう`, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await this.copyText(url, "共有に未対応のためURLをコピーしました");
  }

  private async shareCard(): Promise<void> {
    if (!this.cardBlob) await this.populateResultCard();
    if (!this.cardBlob) return this.notify("結果カードを生成できませんでした");
    const file = new File([this.cardBlob], "scrap-battlers-result.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: "Scrap Battlers 戦闘結果", files: [file] });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    this.downloadCard();
    this.notify("画像共有に未対応のため、保存を開始しました");
  }

  private downloadCard(): void {
    if (!this.cardObjectUrl) return this.notify("結果カードを生成中です");
    const anchor = document.createElement("a");
    anchor.href = this.cardObjectUrl;
    anchor.download = "scrap-battlers-result.png";
    anchor.click();
  }

  private exportCorrupt(): void {
    if (this.corruptedRaw === undefined) return;
    const url = URL.createObjectURL(new Blob([this.corruptedRaw], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `scrap-battlers-corrupt-${Date.now()}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private resetData(): void {
    if (!window.confirm("獲得パーツ・ビルド・対戦履歴をすべて初期化します。続けますか？")) return;
    this.state = resetState();
    this.corruptedRaw = undefined;
    this.importedGhost = undefined;
    history.replaceState(null, "", location.pathname + location.search);
    this.view = "home";
    this.notify("データを初期化し、スターターを再配布しました");
  }
}
