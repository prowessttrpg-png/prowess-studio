import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type { World } from "./m6-wo5-world";
import { martialCharacter, seedWeapons } from "./m6-wo6-world";

/**
 * RULES-WO2 (W2-G10) — worn Armor through the REAL Studio UI and API, end to end. A capable Release (the M6-WO6 E2E world)
 * also pins two of the packet's armors (Reinforced Coat, Heavy Tactical Plate — copied from the RULES-WO2 candidate
 * content) and one test-only Medium armor with a tight Dodge cap (2), so the cap visibly changes this Character's Dodge.
 * The player equips, replaces and removes armor in the Equipment & Gear slot; every sheet value is compared with the
 * server's sheet, and each state survives a reload.
 */
test.describe.configure({ mode: "serial" });
const ARMOR_CONTENT = path.resolve(process.cwd(), "../../content/core-playtest/b2-armor.json"); // Playwright runs from apps/studio
let world: World;

test.beforeAll(async ({ playwright, baseURL }) => {
  test.setTimeout(420_000);
  const request = await playwright.request.newContext({ baseURL });
  const rows = (JSON.parse(readFileSync(ARMOR_CONTENT, "utf8")) as { definitions: Array<{ canonicalKey: string; displayName: string; payload: Record<string, unknown> }> }).definitions;
  const packet = (k: string) => rows.find((r) => r.canonicalKey === k)!;
  world = await seedWeapons(request, async (add) => {
    for (const k of ["armor.reinforced_coat", "armor.heavy_tactical_plate"]) await add(k, "ARMOR", packet(k).payload, packet(k).displayName);
    await add("armor.e2e_tight_mail", "ARMOR", { ...packet("armor.tactical_plating").payload, armorKey: "E2E_TIGHT_MAIL", maxAgiForDodge: 2 }, "Tight Mail (E2E)");
  });
  await request.dispose();
});

type Combat = { armor: { value: number }; dodge: { value: number }; movement: { value: number }; wornArmor?: { definition: { entityVersionId: string }; effects: string[] } };
async function combat(request: APIRequestContext, id: string): Promise<Combat> {
  const r = await request.get(`/api/characters/${id}/sheet`);
  expect(r.ok()).toBe(true);
  return ((await r.json()).data as { mechanics: { combat: Combat } }).mechanics.combat;
}
const core = (page: Page, key: string) => page.getByTestId(`sheet-core-${key}`).locator("dd");
async function expectSheet(page: Page, c: Combat) {
  await expect(core(page, "armor")).toHaveText(String(c.armor.value));
  await expect(core(page, "dodge")).toHaveText(String(c.dodge.value));
  await expect(core(page, "movement")).toContainText(String(c.movement.value));
}
async function wear(page: Page, label: RegExp | "None") {
  await page.getByTestId("sheet-armor-edit").click();
  const select = page.getByTestId("sheet-armor-select");
  if (label === "None") await select.selectOption({ label: "None" });
  else {
    const option = select.locator("option", { hasText: label });
    await select.selectOption({ label: (await option.textContent()) as string });
  }
  await page.getByTestId("sheet-armor-save").click();
  await expect(page.getByTestId("sheet-armor-form")).toHaveCount(0);
}

test("RULES-WO2 a player equips, replaces and removes worn Armor; the sheet follows the server and survives reloads", async ({ page, request }) => {
  test.setTimeout(240_000);
  const c = await martialCharacter(request, world, `Armored ${world.tag}`);
  const bare = await combat(request, c.id);
  const sheet = await (await request.get(`/api/characters/${c.id}/sheet`)).json();
  const agi = (sheet.data.mechanics.stats as Array<{ stat: string; total: number }>).find((s) => s.stat === "AGI")!.total;
  const str = (sheet.data.mechanics.stats as Array<{ stat: string; total: number }>).find((s) => s.stat === "STR")!.total;
  expect(agi).toBeGreaterThan(2); // the tight cap of 2 must bite
  expect(str).toBeGreaterThanOrEqual(5); // Heavy Tactical Plate's Strength Requirement is met

  await page.goto(`/characters/${c.id}`);
  await expect(page.getByTestId("sheet-page-1")).toBeVisible();
  await expect(page.getByTestId("sheet-armor")).toHaveText("Not equipped");
  await expectSheet(page, bare);

  // The editor lists exactly the Release's three armors from the server (in the server's order).
  await page.getByTestId("sheet-armor-edit").click();
  await expect(page.getByTestId("sheet-armor-select").locator("option")).toHaveText(["None", "Tight Mail (E2E) (Medium, Armor 3)", "Heavy Tactical Plate (Heavy, Armor 5)", "Reinforced Coat (Light, Armor 1)"]);
  await page.getByRole("button", { name: "Cancel" }).last().click();

  // 1. Equip Light armor: +1 Armor; Dodge and Movement unchanged.
  await wear(page, /^Reinforced Coat/);
  await expect(page.getByTestId("sheet-armor")).toContainText("Reinforced Coat");
  await expect(page.getByTestId("sheet-armor")).toContainText("Light · Armor +1");
  const coat = await combat(request, c.id);
  expect([coat.armor.value, coat.dodge.value, coat.movement.value]).toEqual([bare.armor.value + 1, bare.dodge.value, bare.movement.value]);
  await expectSheet(page, coat);
  await page.reload();
  await expect(page.getByTestId("sheet-armor")).toContainText("Reinforced Coat");
  await expectSheet(page, coat);

  // 2. Replace with the tight-cap Medium armor: +3 Armor, Dodge counts only 2 Agility (s554), Movement unchanged.
  await wear(page, /^Tight Mail/);
  await expect(page.getByTestId("sheet-armor")).toContainText("Tight Mail (E2E)");
  await expect(page.getByTestId("sheet-armor")).toContainText("Dodge counts Agility up to 2");
  const mail = await combat(request, c.id);
  expect([mail.armor.value, mail.dodge.value, mail.movement.value]).toEqual([bare.armor.value + 3, bare.dodge.value - (agi - 2), bare.movement.value]);
  await expectSheet(page, mail);

  // 3. Replace with Heavy armor: +5 Armor, –5 ft Movement, the Stealth signal; AGI within the cap of 5 leaves Dodge alone.
  await wear(page, /^Heavy Tactical Plate/);
  await expect(page.getByTestId("sheet-armor")).toContainText("Heavy Tactical Plate");
  await expect(page.getByTestId("sheet-armor")).toContainText("Movement −5 ft");
  await expect(page.getByTestId("sheet-armor")).toContainText("Disadvantage on Stealth checks");
  const plate = await combat(request, c.id);
  expect([plate.armor.value, plate.movement.value]).toEqual([bare.armor.value + 5, bare.movement.value - 5]);
  expect(plate.dodge.value).toBe(agi <= 5 ? bare.dodge.value : bare.dodge.value - (agi - 5));
  await expectSheet(page, plate);
  await page.reload();
  await expect(page.getByTestId("sheet-armor")).toContainText("Heavy Tactical Plate");
  await expectSheet(page, plate);

  // 4. Remove it: the slot is empty and every value is back to the unarmored sheet, after a reload too.
  await wear(page, "None");
  await expect(page.getByTestId("sheet-armor")).toHaveText("Not equipped");
  expect(await combat(request, c.id)).toEqual(bare);
  await expectSheet(page, bare);
  await page.reload();
  await expect(page.getByTestId("sheet-armor")).toHaveText("Not equipped");
  await expectSheet(page, bare);
  const stored = await (await request.get(`/api/characters/${c.id}/armor`)).json();
  expect(stored.data).toMatchObject({ status: "NONE", worn: null, version: 4 });
});
