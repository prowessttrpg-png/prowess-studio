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
 * A third journey (W2-G05) records a chosen Saving Throw bonus for the same Character on its sheet.
 * AP = max(1, floor(MP ÷ PRO)) (s650). The review shows the chosen Save, the outcomes and the Arcana Trained prerequisite,
 * and says the outcome is calculated, not applied. Each Spell keeps its cost and choices after a reload.
 */
test.describe.configure({ mode: "serial" });
const ROOT = path.resolve(process.cwd(), "../.."); // Playwright runs from apps/studio
const PORT = 3101;
const BASE = `http://127.0.0.1:${PORT}`;
type World = { releaseId: string; casterId: string; martialistId: string; draftId: string; advancerId: string; healerId: string; expertHealerId: string; debufferId: string; bufferId: string; pro: number; workspaceUrl: string };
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

// RULES-WO2 (W2-G05) — chosen Saving Throw bonuses on the SAME installed candidate pack. The caster is Trained in Athletics
// (s225: choose +1 STR, CON or AGI), Martial (s355), Arcana (s188: PRO, RES or PER) and Awareness (s243: a fixed +1
// Perception Save). The sheet shows the fixed bonus applied and each choice pending (not applied); the player records the
// Athletics choice (Agility) through the sheet; only the AGI Save changes, by +1, as the server computes; after a reload
// the choice is shown as recorded; changing it is not offered (a temporary restriction while W2-C20 is open, not canon).
type SheetJson = { mechanics: { stats: Array<{ stat: string; savingThrow: { value: number } }>; savingThrowBonuses: { bonuses: Array<{ benefit: { entityVersionId: string; canonicalKey: string }; bonusKey: string; status: string; stat: string | null }> } } };
const sheetOf = async () => (await (await fetch(`${BASE}/api/characters/${world.casterId}/sheet`)).json()).data as SheetJson;
const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));

// RULES-WO2 (B3 Healing, W2-G17): a Medicine-Trained healer (Arcana Expert) builds Direct Healing (s920) from the installed
// candidate. 2 Character Dice: 6 + 6 MP, Single Target 3 MP, Medicine — Trained −1 MP = 14 MP. The healing is calculated,
// not applied; the reduction is its own row in the cost breakdown, and it survives finalize and reload.
test("RULES-WO2 Direct Healing with Medicine's −1 MP: built, finalized and kept after a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${BASE}/characters/${world.healerId}?view=abilities`);
  await expect(page.getByTestId("abilities-panel")).toBeVisible();
  await page.getByTestId("abilities-new-spell").click();
  await page.getByTestId("spell-new-name").fill("Mending Touch");
  await page.getByTestId("spell-new-start").click();
  await expect(page.getByTestId("spell-builder")).toBeVisible();
  await step(page, "AUTHORITY");
  await page.getByTestId("spell-authority-ARCANE_AUTHORITY").check();
  await step(page, "TARGETING");
  await option(page, "spell-targeting-picker", "Single Target (Spell)").getByRole("radio").check();
  await step(page, "EFFECTS");
  const pick = option(page, "spell-effect-picker", "Direct Healing");
  await expect(pick.getByTestId("spell-option-eligibility")).toHaveAttribute("data-status", "ELIGIBLE"); // Arcana Expert + Medicine Trained
  await pick.getByTestId("spell-option-add").click();
  const effect = page.getByTestId("spell-effect");
  await effect.getByTestId("spell-parameter-dice").fill("2");
  await step(page, "DURATION");
  await option(page, "spell-duration-picker", "Instant").getByRole("radio").check();
  await saved(page);
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("14 MP");
  await page.getByText("Inspect cost").first().click();
  const row = page.getByTestId("spell-cost-inspector").first().getByTestId("spell-cost-row").filter({ hasText: "Medicine" });
  await expect(row.getByTestId("spell-cost-row-value")).toHaveText("−1 MP");
  await step(page, "FINALIZE");
  await page.getByTestId("spell-finalize").click();
  await expect(page.getByTestId("spell-detail")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("spell-detail-status")).toHaveText("Active");
  await page.reload();
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("14 MP");
});

// RULES-WO2 (W2-G17 regression): Arcana Expert / Medicine Expert — Medicine Trained and Expert are two separate −1 MP
// rows: 3 + 12 − 2 = 13 MP; kept after finalize and reload.
test("RULES-WO2 Direct Healing for a Medicine Expert: two attributed −1 MP rows, 13 MP, kept after a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${BASE}/characters/${world.expertHealerId}?view=abilities`);
  await expect(page.getByTestId("abilities-panel")).toBeVisible();
  await page.getByTestId("abilities-new-spell").click();
  await page.getByTestId("spell-new-name").fill("Expert Mending");
  await page.getByTestId("spell-new-start").click();
  await expect(page.getByTestId("spell-builder")).toBeVisible();
  await step(page, "AUTHORITY");
  await page.getByTestId("spell-authority-ARCANE_AUTHORITY").check();
  await step(page, "TARGETING");
  await option(page, "spell-targeting-picker", "Single Target (Spell)").getByRole("radio").check();
  await step(page, "EFFECTS");
  await option(page, "spell-effect-picker", "Direct Healing").getByTestId("spell-option-add").click();
  await page.getByTestId("spell-effect").getByTestId("spell-parameter-dice").fill("2");
  await step(page, "DURATION");
  await option(page, "spell-duration-picker", "Instant").getByRole("radio").check();
  await saved(page);
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("13 MP");
  await step(page, "FINALIZE");
  await page.getByTestId("spell-finalize").click();
  await expect(page.getByTestId("spell-detail")).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("13 MP");
  await page.getByText("Inspect cost").first().click();
  const inspector = page.getByTestId("spell-cost-inspector").first();
  for (const name of ["Medicine — Trained", "Medicine — Expert"]) await expect(inspector.getByTestId("spell-cost-row").filter({ hasText: name }).getByTestId("spell-cost-row-value")).toHaveText("−1 MP");
});

// RULES-WO2 B3 (checkpoint 17): a Casting Condition from the installed candidate. Verbal (−10% MP, s672) on the Medicine
// Expert's Direct Healing (Arcane Authority, base 13): one net percentage 90%; 13 × 0.9 = 11.7 → 12 MP; kept after reload.
test("RULES-WO2 Direct Healing with the Verbal Casting Condition: 13 × 90% = 11.7 → 12 MP, kept after a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${BASE}/characters/${world.expertHealerId}?view=abilities`);
  await expect(page.getByTestId("abilities-panel")).toBeVisible();
  await page.getByTestId("abilities-new-spell").click();
  await page.getByTestId("spell-new-name").fill("Spoken Mending");
  await page.getByTestId("spell-new-start").click();
  await expect(page.getByTestId("spell-builder")).toBeVisible();
  await step(page, "AUTHORITY");
  await page.getByTestId("spell-authority-ARCANE_AUTHORITY").check();
  await step(page, "TARGETING");
  await option(page, "spell-targeting-picker", "Single Target (Spell)").getByRole("radio").check();
  await step(page, "EFFECTS");
  await option(page, "spell-effect-picker", "Direct Healing").getByTestId("spell-option-add").click();
  await page.getByTestId("spell-effect").getByTestId("spell-parameter-dice").fill("2");
  await step(page, "DURATION");
  // The Timed Durations are offered by the Release; Direct Healing is Instant.
  await expect(option(page, "spell-duration-picker", "Rounds")).toHaveCount(1);
  await option(page, "spell-duration-picker", "Instant").getByRole("radio").check();
  await step(page, "CASTING_CONDITIONS");
  await option(page, "spell-condition-picker", "Verbal").getByTestId("spell-option-add").click();
  await expect(page.getByTestId("spell-condition").filter({ hasText: "Verbal" })).toHaveCount(1);
  await saved(page);
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("12 MP");
  await step(page, "FINALIZE");
  await page.getByTestId("spell-finalize").click();
  await expect(page.getByTestId("spell-detail")).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("12 MP");
});

// RULES-WO2 B3 (checkpoint 18): a Debuff with the Save chosen when the Spell is built and the Rounds Duration's count.
// Encumbering Pressure, Single Target, Constitution, 2 rounds: 10 + 3 + 4 = 17 MP; kept after reload.
test("RULES-WO2 Encumbering Pressure: Save chosen now, 2 rounds from the Rounds Duration, 17 MP, kept after a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${BASE}/characters/${world.debufferId}?view=abilities`);
  await expect(page.getByTestId("abilities-panel")).toBeVisible();
  await page.getByTestId("abilities-new-spell").click();
  await page.getByTestId("spell-new-name").fill("Heavy Steps");
  await page.getByTestId("spell-new-start").click();
  await expect(page.getByTestId("spell-builder")).toBeVisible();
  await step(page, "AUTHORITY");
  await page.getByTestId("spell-authority-ARCANE_AUTHORITY").check();
  await step(page, "TARGETING");
  await option(page, "spell-targeting-picker", "Single Target (Spell)").getByRole("radio").check();
  await step(page, "EFFECTS");
  await option(page, "spell-effect-picker", "Encumbering Pressure").getByTestId("spell-option-add").click();
  const effect = page.getByTestId("spell-effect");
  await expect(effect.getByTestId("spell-resolution-save-only")).toBeVisible();
  await expect(effect.getByTestId("spell-resolution-attack")).toHaveCount(0);
  await expect(effect.getByTestId("spell-parameter-rounds")).toHaveCount(0); // set by the Rounds Duration
  await effect.getByTestId("spell-resolution-save-stat").selectOption("CON");
  await step(page, "DURATION");
  await option(page, "spell-duration-picker", "Rounds").getByRole("radio").check();
  await page.getByTestId("spell-panel-DURATION").getByTestId("spell-parameter-rounds").fill("2");
  await saved(page);
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("17 MP");
  await expect(page.getByTestId("spell-review-resolution").first()).toContainText("Constitution");
  await step(page, "FINALIZE");
  await page.getByTestId("spell-finalize").click();
  await expect(page.getByTestId("spell-detail")).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("17 MP");
});

// Armor Reinforcement under Affinity Authority (Enhancement Trained), Single Target, Combat Duration (checkpoint 19, W2-G25):
// (6 + 3 + 10) × 90% = 17.1 → 17 MP; the price tier and the round count are set by the Duration, never chosen on the Effect.
test("RULES-WO2 Armor Reinforcement through Enhancement for a Combat: the Duration sets its price, 17 MP, kept after a reload", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${BASE}/characters/${world.bufferId}?view=abilities`);
  await expect(page.getByTestId("abilities-panel")).toBeVisible();
  await page.getByTestId("abilities-new-spell").click();
  await page.getByTestId("spell-new-name").fill("Stone Skin");
  await page.getByTestId("spell-new-start").click();
  await expect(page.getByTestId("spell-builder")).toBeVisible();
  await step(page, "AUTHORITY");
  await page.getByTestId("spell-authority-AFFINITY_AUTHORITY").check();
  await page.getByTestId("spell-affinity-option").filter({ hasText: "Enhancement" }).getByRole("radio").check();
  await step(page, "TARGETING");
  await option(page, "spell-targeting-picker", "Single Target (Spell)").getByRole("radio").check();
  await step(page, "EFFECTS");
  await option(page, "spell-effect-picker", "Armor Reinforcement").getByTestId("spell-option-add").click();
  const effect = page.getByTestId("spell-effect");
  await expect(effect.getByTestId("spell-parameter-durationTier")).toHaveCount(0); // set by the Spell's Duration
  await expect(effect.getByTestId("spell-parameter-rounds")).toHaveCount(0);
  await step(page, "DURATION");
  await option(page, "spell-duration-picker", "Combat").getByRole("radio").check();
  await saved(page);
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("17 MP");
  await step(page, "FINALIZE");
  await page.getByTestId("spell-finalize").click();
  await expect(page.getByTestId("spell-detail")).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("17 MP");
});

// RULES-WO2 (W2-G14): typed Signature capacity — the Arcana-Trained caster has a Spell-only slot beside the shared
// capacity; the server allocates both finalized Spells; the Abilities panel says so in plain words.
test("RULES-WO2 the Abilities panel shows the Signature capacity: shared slots plus Arcana's Spell-only slot, allocated by the server", async ({ page }) => {
  test.setTimeout(120_000);
  const view = (await (await fetch(`${BASE}/api/characters/${world.casterId}/abilities`)).json()).data as { signature: { capacity: number; used: number; total: number; free: number; byScope: Array<{ scope: string; total: number; free: number }> } };
  const spellOnly = view.signature.byScope.find((x) => x.scope === "SPELL_ONLY")!;
  // Both Spells are finalized; one sits in the Spell-only slot (restricted slots are used first).
  expect([view.signature.used, spellOnly.total, spellOnly.free]).toEqual([2, 1, 0]);
  await page.goto(`${BASE}/characters/${world.casterId}?view=abilities`);
  await expect(page.getByTestId("abilities-signature-capacity")).toBeVisible();
  await expect(page.getByTestId("abilities-signature-capacity-total")).toHaveText(`Signature slots: 2 of ${view.signature.total} used.`);
  await expect(page.getByTestId("abilities-signature-capacity-shared")).toContainText(`${view.signature.capacity} shared (a Spell or a Maneuver)`);
  await expect(page.getByTestId("abilities-signature-capacity-slot-SPELL_ONLY")).toHaveText("1 Spell-only — from Arcana — Trained");
  await expect(page.getByTestId("abilities-signature-capacity-free")).toContainText("placed in slots automatically");
});

// The Character Sheet is computed on the server for each load and after each recorded choice (it re-reads the Release and
// evaluates every Signature Spell): measured at 2.3–3.5 s per sheet request on the checkpoint-18 / 19 candidates, with
// the page visible 3.5–4.5 s after navigation. Those waits get SHEET_LOAD instead of the 5 s default, so the test fails
// on a wrong sheet, never on the server's sheet time (recorded as W2-G27). Every assertion is unchanged.
const SHEET_LOAD = { timeout: 20_000 };
test("RULES-WO2 a player records a chosen Saving Throw bonus on the sheet; only that Save gains +1, as the server computes, after a reload", async ({ page }) => {
  test.setTimeout(180_000);
  const before = await sheetOf();
  const bonus = (s: SheetJson, key: string) => s.mechanics.savingThrowBonuses.bonuses.find((b) => b.benefit.canonicalKey === key)!;
  const save = (s: SheetJson, stat: string) => s.mechanics.stats.find((x) => x.stat === stat)!.savingThrow.value;
  expect([bonus(before, "benefit.awareness.trained").status, bonus(before, "benefit.athletics.trained").status, bonus(before, "benefit.martial.trained").status, bonus(before, "benefit.arcana.trained").status]).toEqual(["APPLIED", "CHOICE_NEEDED", "CHOICE_NEEDED", "CHOICE_NEEDED"]);
  const athletics = bonus(before, "benefit.athletics.trained");
  const id = `sheet-save-choice-${athletics.benefit.entityVersionId}-${athletics.bonusKey}`;

  await page.goto(`${BASE}/characters/${world.casterId}`);
  await expect(page.getByTestId("sheet-save-bonuses")).toBeVisible(SHEET_LOAD);
  const awareness = bonus(before, "benefit.awareness.trained");
  await expect(page.getByTestId(`sheet-save-bonus-${awareness.benefit.entityVersionId}-${awareness.bonusKey}`)).toHaveAttribute("data-applied", "true");
  await expect(page.getByTestId(`sheet-save-bonus-${awareness.benefit.entityVersionId}-${awareness.bonusKey}`)).toContainText("+1 PER Save");
  const row = page.getByTestId(`sheet-save-bonus-${athletics.benefit.entityVersionId}-${athletics.bonusKey}`);
  await expect(row).toHaveAttribute("data-applied", "false");
  await expect(row).toContainText("not chosen yet; not applied");
  for (const stat of ["STR", "AGI", "CON", "PER", "RES", "PRO"]) await expect(page.getByTestId(`sheet-save-${stat}`)).toHaveText(signed(save(before, stat)));
  // The guided control offers exactly the Saves the benefit lists; nothing is chosen by default.
  await expect(page.getByTestId(`${id}-select`).locator("option")).toHaveText(["Not chosen", "STR Save", "AGI Save", "CON Save"]);
  await expect(page.getByTestId(`${id}-save`)).toBeDisabled();
  await page.getByTestId(`${id}-select`).selectOption("AGI");
  await page.getByTestId(`${id}-save`).click();
  await expect(row).toHaveAttribute("data-applied", "true", SHEET_LOAD);
  await expect(row).toContainText("+1 AGI Save (chosen)");

  const after = await sheetOf();
  expect(Object.fromEntries(after.mechanics.stats.map((s) => [s.stat, s.savingThrow.value]))).toEqual({ ...Object.fromEntries(before.mechanics.stats.map((s) => [s.stat, s.savingThrow.value])), AGI: save(before, "AGI") + 1 });
  await expect(page.getByTestId("sheet-save-AGI")).toHaveText(signed(save(after, "AGI")));
  await page.reload();
  await expect(page.getByTestId("sheet-save-bonuses")).toBeVisible(SHEET_LOAD);
  await expect(row).toContainText("+1 AGI Save (chosen)");
  await expect(page.getByTestId(`${id}-form`)).toHaveCount(0); // recorded once
  for (const stat of ["STR", "AGI", "CON", "PER", "RES", "PRO"]) await expect(page.getByTestId(`sheet-save-${stat}`)).toHaveText(signed(save(after, stat)));
  // The server refuses a second choice for the same bonus.
  const again = await fetch(`${BASE}/api/characters/${world.casterId}/saving-throws`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify({ benefit: { entityId: (after.mechanics.savingThrowBonuses.bonuses.find((b) => b.benefit.canonicalKey === "benefit.athletics.trained")!.benefit as unknown as { entityId: string }).entityId, entityVersionId: athletics.benefit.entityVersionId }, bonusKey: athletics.bonusKey, stat: "STR" }) });
  expect(again.status).toBe(422);
});

// RULES-WO2 (W2-G05) — the same choices are asked for where the rules grant them: when Core Creation is completed and
// when an advancement adds a Skill rank. Both use the sheet's validated control; a choice left for later stays unapplied.
const savingThrowsOf = async (id: string) => (await (await fetch(`${BASE}/api/characters/${id}/saving-throws`)).json()).data as { bonuses: Array<{ benefit: { entityVersionId: string; canonicalKey: string }; bonusKey: string; status: string; stat: string | null; options: string[] }> };
const resistancesOf = async (id: string) => (await (await fetch(`${BASE}/api/characters/${id}/resistances`)).json()).data as { resistances: Array<{ benefit: { entityId: string; entityVersionId: string; canonicalKey: string }; choiceKey: string; status: string; damageType: string | null }>; totals: Array<{ damageType: string; total: number }> };
const savesOf = async (id: string) => Object.fromEntries(((await (await fetch(`${BASE}/api/characters/${id}/sheet`)).json()).data as SheetJson).mechanics.stats.map((s) => [s.stat, s.savingThrow.value]));

test("RULES-WO2 completing Core Creation asks for the Character's Saving Throw choices; one is recorded, the others stay unapplied", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(`${BASE}/characters/${world.draftId}/create`);
  await page.getByRole("button", { name: /6\. Review/ }).click();
  await page.getByRole("button", { name: "Check Character" }).click();
  await expect(page.getByTestId("check-ready")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Complete Core Creation" }).click();
  await expect(page.getByTestId("save-prompt")).toBeVisible({ timeout: 30_000 });
  // The Dwarf is Trained in Crafting (RES or PER), Athletics and Martial (STR, AGI or CON); Survival's list is held.
  const view = await savingThrowsOf(world.draftId);
  const pending = view.bonuses.filter((b) => b.status === "CHOICE_NEEDED");
  expect(pending.map((b) => b.benefit.canonicalKey).sort()).toEqual(["benefit.athletics.trained", "benefit.crafting.trained", "benefit.martial.trained"]);
  for (const b of pending) await expect(page.getByTestId(`save-prompt-pending-${b.benefit.entityVersionId}-${b.bonusKey}`)).toContainText("not chosen yet; not applied");
  const before = await savesOf(world.draftId);
  const athletics = pending.find((b) => b.benefit.canonicalKey === "benefit.athletics.trained")!;
  const id = `save-prompt-choice-${athletics.benefit.entityVersionId}-${athletics.bonusKey}`;
  await expect(page.getByTestId(`${id}-select`).locator("option")).toHaveText(["Not chosen", "STR Save", "AGI Save", "CON Save"]);
  await page.getByTestId(`${id}-select`).selectOption("CON");
  await page.getByTestId(`${id}-save`).click();
  await expect(page.getByTestId(`save-prompt-applied-${athletics.benefit.entityVersionId}-${athletics.bonusKey}`)).toContainText("+1 CON Save (chosen)");
  expect(await savesOf(world.draftId)).toEqual({ ...before, CON: before.CON! + 1 });
  await page.getByTestId("save-prompt-continue").click();
  // RULES-WO2 (W2-G06): then the Resistance choice — the Dwarf is Trained in Survival ("Resistance 1 to one Damage Type of
  // your choice", s408). Plain Damage Type names, nothing chosen; a pending choice adds nothing; play does not apply it.
  await expect(page.getByTestId("wizard-resist-prompt")).toBeVisible({ timeout: 30_000 });
  const survival = (await resistancesOf(world.draftId)).resistances.find((r) => r.benefit.canonicalKey === "benefit.survival.trained")!;
  expect([survival.status, (await resistancesOf(world.draftId)).totals]).toEqual(["CHOICE_NEEDED", []]);
  await expect(page.getByTestId("resist-prompt-not-in-play")).toContainText("play does not yet reduce damage by Resistance");
  const rid = `resist-prompt-choice-${survival.benefit.entityVersionId}-${survival.choiceKey}`;
  await expect(page.getByTestId(`${rid}-select`).locator("option")).toHaveText(["Not chosen", "Slashing", "Piercing", "Bludgeoning", "Fire", "Energy", "Shock", "Elemental"]);
  await expect(page.getByTestId(`${rid}-save`)).toBeDisabled();
  await page.getByTestId(`${rid}-select`).selectOption("FIRE");
  await page.getByTestId(`${rid}-save`).click();
  await expect(page.getByTestId(`resist-prompt-applied-${survival.benefit.entityVersionId}-${survival.choiceKey}`)).toContainText("Resistance 1 to Fire (chosen)");
  await page.getByTestId("resist-prompt-continue").click();
  await expect(page).toHaveURL(new RegExp(`/characters/${world.draftId}$`));
  await expect(page.getByTestId("sheet-save-bonuses")).toBeVisible();
  for (const b of pending.filter((x) => x !== athletics)) await expect(page.getByTestId(`sheet-save-bonus-${b.benefit.entityVersionId}-${b.bonusKey}`)).toHaveAttribute("data-applied", "false");
  await page.reload();
  await expect(page.getByTestId("sheet-resist-total-FIRE-value")).toHaveText("1");
  await expect(page.getByTestId("sheet-resist-total-FIRE")).toContainText("Survival");
  await expect(page.getByTestId("sheet-resist-not-in-play")).toBeVisible();
});

test("RULES-WO2 an advancement that trains a new Skill asks for that Skill's Saving Throw choice, through the same control", async ({ page }) => {
  test.setTimeout(180_000);
  const before = await savingThrowsOf(world.advancerId);
  expect(before.bonuses.some((b) => b.benefit.canonicalKey === "benefit.insight.trained")).toBe(false);
  await page.goto(`${BASE}/characters/${world.advancerId}/advance`);
  await expect(page.getByTestId("advancement-wizard")).toBeVisible();
  for (let i = 0; i < 6; i++) {
    if (await page.getByTestId("advance-review").isVisible()) break;
    if (await page.getByRole("button", { name: "Add a point to PER" }).isVisible()) await page.getByRole("button", { name: "Add a point to PER" }).click();
    const insight = page.getByTestId("skill-train-option").filter({ hasText: "Insight" });
    if (await insight.isVisible()) await insight.getByRole("radio").check();
    const affinity = page.getByTestId("affinity-option").first();
    if (await affinity.isVisible()) await affinity.getByRole("radio").check();
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await expect(page.getByTestId("advance-ready")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Advance Character" }).click();
  await expect(page.getByTestId("advancement-save-prompt")).toBeVisible({ timeout: 30_000 });
  const after = await savingThrowsOf(world.advancerId);
  const insight = after.bonuses.find((b) => b.benefit.canonicalKey === "benefit.insight.trained")!;
  expect([insight.status, insight.options]).toEqual(["CHOICE_NEEDED", ["PER", "RES"]]);
  const row = page.getByTestId(`save-prompt-pending-${insight.benefit.entityVersionId}-${insight.bonusKey}`);
  await expect(row).toContainText("not chosen yet; not applied");
  const saves = await savesOf(world.advancerId);
  const id = `save-prompt-choice-${insight.benefit.entityVersionId}-${insight.bonusKey}`;
  await page.getByTestId(`${id}-select`).selectOption("RES");
  await page.getByTestId(`${id}-save`).click();
  await expect(page.getByTestId(`save-prompt-applied-${insight.benefit.entityVersionId}-${insight.bonusKey}`)).toContainText("+1 RES Save (chosen)");
  expect(await savesOf(world.advancerId)).toEqual({ ...saves, RES: saves.RES! + 1 });
  // The same choice cannot be recorded twice through the shared route (a temporary restriction while W2-C20 is open).
  const again = await fetch(`${BASE}/api/characters/${world.advancerId}/saving-throws`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify({ benefit: { entityId: (insight.benefit as unknown as { entityId: string }).entityId, entityVersionId: insight.benefit.entityVersionId }, bonusKey: insight.bonusKey, stat: "PER" }) });
  expect(again.status).toBe(422);
  await page.getByTestId("save-prompt-continue").click();
  // RULES-WO2 (W2-G06): the Character's Survival Resistance choice (from creation) is still to make; it is offered next and
  // may be left for the sheet, where it adds nothing until it is recorded.
  await expect(page.getByTestId("advancement-resist-prompt")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("resist-prompt-continue")).toHaveText("Continue — choose the rest later");
  await page.getByTestId("resist-prompt-continue").click();
  await expect(page).toHaveURL(new RegExp(`/characters/${world.advancerId}$`));
  const survival = (await resistancesOf(world.advancerId)).resistances.find((r) => r.benefit.canonicalKey === "benefit.survival.trained")!;
  const resistRow = `sheet-resist-${survival.benefit.entityVersionId}-${survival.choiceKey}`;
  await expect(page.getByTestId(resistRow)).toHaveAttribute("data-applied", "false");
  await expect(page.getByTestId("sheet-resist-none")).toBeVisible();
  const sid = `sheet-resist-choice-${survival.benefit.entityVersionId}-${survival.choiceKey}`;
  await page.getByTestId(`${sid}-select`).selectOption("SHOCK");
  await page.getByTestId(`${sid}-save`).click();
  await expect(page.getByTestId(resistRow)).toHaveAttribute("data-applied", "true");
  await expect(page.getByTestId("sheet-resist-total-SHOCK-value")).toHaveText("1");
  await page.reload();
  await expect(page.getByTestId("sheet-resist-total-SHOCK-value")).toHaveText("1");
  await expect(page.getByTestId(`${sid}-form`)).toHaveCount(0); // recorded once
  // The same choice cannot be recorded twice (a temporary restriction while W2-C22 is open).
  const twice = await fetch(`${BASE}/api/characters/${world.advancerId}/resistances`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify({ benefit: { entityId: survival.benefit.entityId, entityVersionId: survival.benefit.entityVersionId }, choiceKey: survival.choiceKey, damageType: "FIRE" }) });
  expect(twice.status).toBe(422);
});

// Checkpoint 22 (owner decisions W2-C15 and the Cone Attack Conversion correction): a complete Signature Maneuver, built and
// finalized through the REAL Maneuver builder on the installed candidate. A Martial Expert Human attacks with the Long Blade
// and adds Impact Driver (s2038, +1 AP) with the Instant Duration; the server prices it and the history shows Revision 1.
test("RULES-WO2 a Martial Expert builds and finalizes a Signature Maneuver from the installed candidate (W2-C15)", async ({ page }) => {
  test.setTimeout(180_000);
  const tab = (name: string) => page.getByRole("tab", { name, exact: true }).click();
  const savedNow = async () => { await page.getByRole("button", { name: "Save now", exact: true }).click(); await expect(page.getByTestId("maneuver-save-state")).toHaveText("Saved", { timeout: 20_000 }); };
  await page.goto(`${BASE}/characters/${world.martialistId}/maneuvers/new`);
  await page.getByLabel("Maneuver name").fill("Driving Cut");
  await page.getByRole("button", { name: "Start building" }).click();
  await tab("Action Selection");
  const attacks = page.getByRole("region", { name: "Weapon Attack" });
  await attacks.getByRole("button", { name: /^Add / }).and(page.locator(":enabled")).first().click();
  // W2-C15: the approved cost extension is present and the Movement and Defense foundations are authored (s1983), so
  // neither limitation is shown. No Performance Condition is added (the owner's W2-C15 decision), so that limitation stays.
  const limitations = page.getByRole("region", { name: "Release limitations" });
  await expect(limitations).toContainText("does not pin the approved structured Performance Condition");
  await expect(limitations).not.toContainText("lacks the approved M6-WO8-A policy");
  await expect(limitations).not.toContainText("No exact movement Action Foundation");
  await expect(limitations).not.toContainText("No exact defense Action Foundation");
  await tab("Effects");
  await page.getByRole("button", { name: "Select Impact Driver", exact: true }).click();
  await page.getByLabel("Attach effects1 to").selectOption({ index: 1 });
  await tab("Duration");
  await page.getByRole("button", { name: "Select Instant", exact: true }).click();
  await savedNow();
  await tab("Review");
  await expect(page.getByTestId("maneuver-cost-inspector")).toBeVisible({ timeout: 20_000 });
  await tab("Finalize");
  const finalize = page.getByRole("button", { name: "Finalize Maneuver", exact: true });
  await expect(finalize).toBeEnabled({ timeout: 20_000 });
  await finalize.click();
  await expect(page.getByTestId("maneuver-detail")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("maneuver-history-revision")).toContainText("Revision 1 (current)");
  await expect(page.getByTestId("maneuver-detail")).toContainText("Impact Driver");
  // The API agrees: one finalized Maneuver, with the Effect and the server's cost.
  const abilities = (await (await fetch(`${BASE}/api/characters/${world.martialistId}/abilities`)).json()).data as { maneuvers?: unknown[] };
  expect(abilities.maneuvers?.length).toBe(1);
  expect(JSON.stringify(abilities.maneuvers)).toContain("Driving Cut");
});

// Checkpoint 23 (W2-G31): Bleeding Cut needs a Slashing or Piercing weapon, checked against the Action it is attached to.
// One Maneuver holds the Long Blade's Slash AND its Bash. Attached to the Slash the Maneuver is valid; moved to the Bash of
// the SAME Maneuver it is refused for that Action — the Slash beside it does not satisfy the requirement. Not finalized.
test("RULES-WO2 W2-G31: Bleeding Cut is valid on the Slash and refused on the Bash of the same Maneuver", async ({ page }) => {
  test.setTimeout(180_000);
  const tab = (name: string) => page.getByRole("tab", { name, exact: true }).click();
  const savedNow = async () => { await page.getByRole("button", { name: "Save now", exact: true }).click(); await expect(page.getByTestId("maneuver-save-state")).toHaveText("Saved", { timeout: 20_000 }); };
  const attachTo = async (move: string) => {
    const select = page.getByLabel("Attach effects1 to");
    const value = await select.locator("option", { hasText: move }).first().getAttribute("value");
    await select.selectOption(value!);
  };
  const validate = async () => { await page.getByRole("button", { name: "Validate Maneuver", exact: true }).click(); await expect(page.getByRole("button", { name: "Validate Maneuver", exact: true })).toBeEnabled({ timeout: 20_000 }); };
  await page.goto(`${BASE}/characters/${world.martialistId}/maneuvers/new`);
  await page.getByLabel("Maneuver name").fill("Opening Cut");
  await page.getByRole("button", { name: "Start building" }).click();
  await tab("Action Selection");
  const attacks = page.getByRole("region", { name: "Weapon Attack" });
  await attacks.getByRole("button", { name: /Long Blade — Slash/ }).click();
  await attacks.getByRole("button", { name: /Long Blade — Bash/ }).click();
  await tab("Effects");
  const offer = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Select Bleeding Cut", exact: true }) });
  await expect(offer.getByTestId("maneuver-option-action-requirement")).toContainText("checked against the Action it is attached to");
  await expect(offer.getByTestId("maneuver-option-action-requirement")).toContainText("Slashing weapon; Piercing weapon");
  await page.getByRole("button", { name: "Select Bleeding Cut", exact: true }).click();
  await attachTo("Slash");
  await tab("Duration");
  await page.getByRole("button", { name: "Select Instant", exact: true }).click();
  await savedNow();
  await tab("Review");
  await validate();
  await expect(page.getByTestId("maneuver-issues")).toHaveCount(0);
  await tab("Finalize");
  await expect(page.getByRole("button", { name: "Finalize Maneuver", exact: true })).toBeEnabled({ timeout: 20_000 });
  // The same Effect moved to the Bash (Bludgeoning) of the same Maneuver.
  await tab("Effects");
  await attachTo("Bash");
  await savedNow();
  await validate();
  // The requirement fails for the Bash (action2) only; the Slash (action1) beside it is never consulted.
  await expect(page.getByTestId("maneuver-issues")).toContainText("prerequisite.effects1.requirement.action2");
  await expect(page.getByTestId("maneuver-issues")).not.toContainText("prerequisite.effects1.requirement.action1");
  await tab("Finalize");
  await expect(page.getByRole("button", { name: "Finalize Maneuver", exact: true })).toBeDisabled();
  // The server agrees after a reload: the saved draft is refused for that Action only.
  await page.reload();
  await expect(page.getByTestId("maneuver-issues")).toContainText("prerequisite.effects1.requirement.action2", { timeout: 20_000 });
});

// Checkpoint 23 (W2-G29, SPELL_TRAIT version 2): Lingering Pressure (+8 MP) on Encumbering Pressure with the Rounds
// Duration: 17 + 8 = 25 MP. The Trait is compatible only with a round-based Duration (s1012): switching the Spell to the
// Combat Duration is refused with the Trait's own constraint. Not finalized.
test("RULES-WO2 W2-G29: Lingering Pressure adds 8 MP to a Rounds Debuff and is refused with the Combat Duration", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`${BASE}/characters/${world.debufferId}?view=abilities`);
  await expect(page.getByTestId("abilities-panel")).toBeVisible();
  await page.getByTestId("abilities-new-spell").click();
  await page.getByTestId("spell-new-name").fill("Lingering Steps");
  await page.getByTestId("spell-new-start").click();
  await expect(page.getByTestId("spell-builder")).toBeVisible();
  await step(page, "AUTHORITY");
  await page.getByTestId("spell-authority-ARCANE_AUTHORITY").check();
  await step(page, "TARGETING");
  await option(page, "spell-targeting-picker", "Single Target (Spell)").getByRole("radio").check();
  await step(page, "EFFECTS");
  await option(page, "spell-effect-picker", "Encumbering Pressure").getByTestId("spell-option-add").click();
  await page.getByTestId("spell-effect").getByTestId("spell-resolution-save-stat").selectOption("CON");
  await step(page, "DURATION");
  await option(page, "spell-duration-picker", "Rounds").getByRole("radio").check();
  await page.getByTestId("spell-panel-DURATION").getByTestId("spell-parameter-rounds").fill("2");
  await saved(page);
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("17 MP");
  await step(page, "TRAITS");
  await option(page, "spell-trait-picker", "Lingering Pressure").getByTestId("spell-option-add").click();
  await expect(page.getByTestId("spell-trait")).toHaveCount(1);
  await saved(page);
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-final-mp").first()).toHaveText("25 MP");
  await expect(page.getByTestId("spell-issues")).toHaveCount(0);
  await step(page, "DURATION");
  await option(page, "spell-duration-picker", "Combat").getByRole("radio").check();
  await saved(page);
  await expect(page.getByRole("tab", { name: /Traits \(needs attention\)/ })).toBeVisible();
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-issues")).toContainText("trait.trait1.constraint.duration", { timeout: 20_000 });
  await page.reload();
  await step(page, "REVIEW");
  await expect(page.getByTestId("spell-issues")).toContainText("trait.trait1.constraint.duration", { timeout: 20_000 });
});
