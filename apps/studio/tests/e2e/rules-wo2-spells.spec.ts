import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/**
 * RULES-WO2 (B3) — the first complete Spell construction journey, through the REAL Studio UI, on a workspace that
 * installed the RULES-WO2 candidate pack (scripts/distribution/rules-wo2-e2e-world.mjs: prepare → export → a fresh
 * workspace previews and installs the .prowesspack). A second production server of the SAME build serves that workspace.
 *
 * An Arcana-Trained Human (created on the installed Release) builds Direct Damage (s842) twice and finalizes both:
 *   1. Attack Roll, 2 Character Dice, Single Target: 2 × 4 + 3 = 11 MP; outcome hit = full, miss = none.
 *   2. Saving Throw (Agility chosen), 3 dice: 3 × 4 + 3 = 15 MP; failed Save = full, successful Save = half.
 * AP = max(1, floor(MP ÷ PRO)) (s650). The review shows the chosen Save, the outcomes and the Arcana Trained prerequisite,
 * and says the outcome is calculated, not applied. Each Spell keeps its cost and choices after a reload.
 */
test.describe.configure({ mode: "serial" });
const ROOT = path.resolve(process.cwd(), "../.."); // Playwright runs from apps/studio
const PORT = 3101;
const BASE = `http://127.0.0.1:${PORT}`;
type World = { releaseId: string; casterId: string; pro: number; workspaceUrl: string };
let world: World;
let server: ChildProcess | null = null;
const world_ = (command: "up" | "down") => spawnSync(process.execPath, ["scripts/distribution/rules-wo2-e2e-world.mjs", command], { cwd: ROOT, encoding: "utf8", env: process.env, timeout: 900_000, maxBuffer: 8_000_000 });

test.beforeAll(async () => {
  test.setTimeout(900_000);
  const up = world_("up");
  expect(up.status, `${up.stdout}\n${up.stderr}`).toBe(0);
  world = JSON.parse(up.stdout.trim().split("\n").at(-1)!) as World;
  server = spawn("./node_modules/.bin/next", ["start", "-p", String(PORT), "--hostname", "127.0.0.1"], { cwd: process.cwd(), env: { ...process.env, DATABASE_URL: world.workspaceUrl, APP_URL: BASE, LOG_LEVEL: "warn", DEVELOPMENT_MODE: "false" }, stdio: "ignore" });
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`${BASE}/api/characters/${world.casterId}/sheet`)).ok) return; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("the workspace server did not start");
});
test.afterAll(async () => {
  server?.kill("SIGTERM");
  world_("down");
});

const ap = (mp: number) => Math.max(1, Math.floor(mp / world.pro));
const option = (page: Page, picker: string, name: string) => page.getByTestId(picker).getByTestId("spell-option").filter({ hasText: name });
async function step(page: Page, key: string) {
  await page.getByTestId(`spell-step-${key}`).click();
  await expect(page.getByTestId(`spell-panel-${key}`)).toBeVisible();
}
async function saved(page: Page) {
  await expect(page.getByTestId("spell-save-state")).toHaveAttribute("data-save", "saved", { timeout: 20_000 });
}
async function buildDirectDamage(page: Page, name: string, dice: number, save: "AGI" | null) {
  await page.goto(`${BASE}/characters/${world.casterId}?view=abilities`);
  await expect(page.getByTestId("abilities-panel")).toBeVisible();
  await page.getByTestId("abilities-new-spell").click();
  await page.getByTestId("spell-new-name").fill(name);
  await page.getByTestId("spell-new-start").click();
  await expect(page.getByTestId("spell-builder")).toBeVisible();
  await step(page, "AUTHORITY");
  await page.getByTestId("spell-authority-ARCANE_AUTHORITY").check();
  await step(page, "TARGETING");
  await option(page, "spell-targeting-picker", "Single Target (Spell)").getByRole("radio").check();
  await step(page, "EFFECTS");
  const pick = option(page, "spell-effect-picker", "Direct Damage");
  await expect(pick.getByTestId("spell-option-eligibility")).toHaveAttribute("data-status", "ELIGIBLE"); // Arcana Trained
  await pick.getByTestId("spell-option-add").click();
  const effect = page.getByTestId("spell-effect");
  await expect(effect).toHaveCount(1);
  // Nothing is chosen by default: the Effect says what is missing.
  await expect(effect.getByTestId("spell-resolution-pending")).toBeVisible();
  await effect.getByTestId("spell-parameter-dice").fill(String(dice));
  if (save === null) await effect.getByTestId("spell-resolution-attack").check();
  else {
    await effect.getByTestId("spell-resolution-save").check();
    await expect(effect.getByTestId("spell-resolution-save-stat")).toHaveValue(""); // no Save is assumed
    await effect.getByTestId("spell-resolution-save-stat").selectOption(save);
  }
  await step(page, "DURATION");
  await option(page, "spell-duration-picker", "Instant").getByRole("radio").check();
  await saved(page);
  await step(page, "REVIEW");
}
async function expectReview(page: Page, mp: number, resolution: string, lines: string[]) {
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText(`${mp} MP`);
  await expect(page.getByTestId("spell-final-ap").first()).toHaveText(`${ap(mp)} AP`);
  const outcome = page.getByTestId("spell-review-outcome").first();
  await expect(outcome.getByTestId("spell-review-resolution")).toHaveText(resolution);
  await expect(outcome.getByTestId("spell-review-damage-type")).toContainText("Bludgeoning (default)");
  await expect(outcome.getByTestId("spell-review-outcome-lines").locator("li")).toHaveText(lines);
  await expect(outcome.getByTestId("spell-review-not-applied")).toContainText("play does not apply this damage");
  await expect(page.getByTestId("spell-review-prerequisite").first()).toHaveAttribute("data-met", "true");
  await expect(page.getByTestId("spell-review-prerequisite").first()).toContainText("Arcana Trained");
}

test("RULES-WO2 an Attack-based Direct Damage Spell is built from the installed candidate pack, finalized and kept after a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await buildDirectDamage(page, "Raw Mana Bolt", 2, null);
  const lines = ["Hit: full damage (2 Character Dice, Bludgeoning)", "Miss: no damage"];
  await expectReview(page, 11, "Attack Roll", lines);
  await step(page, "FINALIZE");
  await page.getByTestId("spell-finalize").click();
  await expect(page.getByTestId("spell-detail")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("spell-detail-status")).toHaveText("Active");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("11 MP");
  await page.reload();
  await expect(page.getByTestId("spell-detail")).toBeVisible();
  await expectReview(page, 11, "Attack Roll", lines);
});

test("RULES-WO2 a Save-based Direct Damage Spell (Agility chosen) is built, finalized and kept after a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await buildDirectDamage(page, "Crushing Pressure", 3, "AGI");
  const lines = ["Failed Save: full damage (3 Character Dice, Bludgeoning)", "Successful Save: half damage (3 Character Dice, Bludgeoning)"];
  await expectReview(page, 15, "Saving Throw: Agility (AGI)", lines);
  await step(page, "FINALIZE");
  await page.getByTestId("spell-finalize").click();
  await expect(page.getByTestId("spell-detail")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("spell-detail-status")).toHaveText("Active");
  await page.reload();
  await expect(page.getByTestId("spell-detail")).toBeVisible();
  await expectReview(page, 15, "Saving Throw: Agility (AGI)", lines);
  // Both finalized Spells are listed with their costs in Abilities.
  await page.goto(`${BASE}/characters/${world.casterId}?view=abilities`);
  await expect(page.getByTestId("abilities-spell-row").filter({ hasText: "Raw Mana Bolt" }).getByTestId("abilities-spell-mp")).toHaveText("11");
  await expect(page.getByTestId("abilities-spell-row").filter({ hasText: "Crushing Pressure" }).getByTestId("abilities-spell-mp")).toHaveText("15");
});
