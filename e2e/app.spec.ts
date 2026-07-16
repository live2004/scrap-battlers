import { expect, test } from "@playwright/test";
import { CPU_BUILDS } from "../src/core/cpu";
import { encodeSharedBuild } from "../src/core/share";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (_success: PositionCallback, error: PositionErrorCallback) => error({ code: 1, message: "denied", PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError),
      },
    });
  });
});

test("スターター配布直後から格納庫を操作できる", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "スターター壱号" })).toBeVisible();
  await expect(page.getByText("5 PARTS")).toBeVisible();
  await expect(page.getByText("停止率").locator("..").getByText("0%"), "starter should not overload").toBeVisible();
});

test("手入力スキャンは同一条件の重複を追加しない", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-action="nav"][data-view="scan"]').last().click();
  await page.locator("#manual-code").fill("4901234567894");
  await page.locator("#manual-scan-form").getByRole("button", { name: "解析" }).click();
  await expect(page.getByText("PART SALVAGED")).toBeVisible();
  await page.locator('[data-action="nav"][data-view="scan"]').last().click();
  await page.locator("#manual-code").fill("4901234567894");
  await page.locator("#manual-scan-form").getByRole("button", { name: "解析" }).click();
  await expect(page.getByText("ALREADY ACQUIRED")).toBeVisible();
});

test("CPU戦から結果カードまで到達できる", async ({ page }) => {
  await page.goto("/");
  await page.locator('[data-action="nav"][data-view="battle"]').last().click();
  await page.locator('[data-action="challenge-cpu"][data-cpu-index="0"]').click();
  await expect(page.locator(".battle-result h1")).toHaveText(/VICTORY|DEFEAT|DRAW/);
  await expect(page.locator("#result-card-placeholder img")).toBeVisible();
  await expect(page.getByText("戦闘ログを表示")).toBeVisible();
});

test("レシピURLは内蔵カタログだけを解放する", async ({ page }) => {
  await page.goto("/#recipe=v1.furnace");
  await expect(page.getByRole("heading", { name: "三連焼却炉" })).toBeVisible();
  await expect(page.getByText("BLUEPRINT UNLOCKED")).toBeVisible();
});

test("共有URLからゴースト挑戦画面を直接開く", async ({ page }) => {
  const payload = encodeSharedBuild(CPU_BUILDS[1]);
  await page.goto(`/#r=${payload}`);
  await expect(page.getByText("INCOMING GHOST")).toBeVisible();
  await expect(page.getByRole("heading", { name: "サビクイ・ワーカー" })).toBeVisible();
  await expect(page.getByRole("button", { name: "ゴーストに挑む" })).toBeEnabled();
});

test("主要画面の視覚スモークショットを生成する", async ({ page }) => {
  await page.goto("/");
  await page.waitForTimeout(200);
  await page.screenshot({ path: "test-results/visual-home.png", fullPage: false });
  await page.locator('[data-action="nav"][data-view="battle"]').last().click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: "test-results/visual-battle-select.png", fullPage: false });
  await page.locator('[data-action="challenge-cpu"][data-cpu-index="0"]').click();
  await expect(page.locator(".battle-result h1")).toBeVisible();
  await expect(page.locator("#result-card-placeholder img")).toBeVisible();
  await page.waitForTimeout(200);
  await page.screenshot({ path: "test-results/visual-result.png", fullPage: false });
});
