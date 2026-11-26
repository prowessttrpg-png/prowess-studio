import { describe, expect, it } from "vitest";
import { buildCharacterMechanicalProfile, buildCharacterSheetMechanics, resolveWornArmor, withWornArmor, wornArmorOptions, type CharacterMechanicalProfile } from "./index";
import { advancementFixture, type AdvancementFixture } from "./testing/advancement-fixtures.js";
import type { FixtureRow } from "./testing/character-fixtures.js";

/**
 * RULES-WO2 (W2-G10) — worn Armor (s540, s553–s557). One exact ARMOR Definition of the Character's Release, worn: its
 * Armor joins the Armor total; Dodge counts AGI only up to the armor's cap; the Movement penalty is subtracted after
 * Movement from Agility; Heavy armor signals Disadvantage on Stealth; an unmet Strength Requirement refuses the armor.
 * Without worn armor the profile and sheet are exactly as before.
 */
const TIMEOUT = 60_000;
const armorRow = (key: string, p: Record<string, unknown>): FixtureRow => ({
  canonicalKey: `test.rules_wo2.armor.${key}`, definitionKind: "ARMOR", schemaVersion: 1,
  payload: { armorKey: key.toUpperCase(), category: "LIGHT", armorValue: 1, strengthRequirement: null, maxAgiForDodge: null, movementPenaltyFeet: 0, stealth: "NORMAL", notes: [], source: { locators: ["s540"], conflicts: [] }, ...p },
});
const ROWS = [
  armorRow("coat", { category: "LIGHT", armorValue: 2 }),
  armorRow("plating", { category: "MEDIUM", armorValue: 4, strengthRequirement: 1, maxAgiForDodge: 1 }),
  armorRow("plate", { category: "HEAVY", armorValue: 6, strengthRequirement: 1, maxAgiForDodge: 1, movementPenaltyFeet: 5, stealth: "DISADVANTAGE" }),
  armorRow("too_heavy", { category: "HEAVY", armorValue: 6, strengthRequirement: 99, maxAgiForDodge: 5, movementPenaltyFeet: 5, stealth: "DISADVANTAGE" }),
];
const fx = advancementFixture({ extra: ROWS });
const profile = (f: AdvancementFixture, equipment?: unknown): CharacterMechanicalProfile => {
  const built = buildCharacterMechanicalProfile({ bundle: f.bundle, ruleset: f.ruleset, character: { creation: f.creation, level: 1, history: [] }, ...(equipment === undefined ? {} : { equipment: equipment as never }) });
  expect(built.issues).toEqual([]);
  return built.profile as CharacterMechanicalProfile;
};
const base = profile(fx);
const ref = (key: string) => { const d = fx.bundle.definitions.find((x) => x.canonicalKey === `test.rules_wo2.armor.${key}`)!; return { entityId: d.entityId, entityVersionId: d.entityVersionId }; };
const wearing = (key: string) => profile(fx, withWornArmor(null, resolveWornArmor({ bundle: fx.bundle, profile: base, armor: ref(key) })));
const derived = (p: CharacterMechanicalProfile, s: string) => p.derivedStatistics.find((d) => d.statistic === s)!.value;
const sheet = (p: CharacterMechanicalProfile) => buildCharacterSheetMechanics({ bundle: fx.bundle, ruleset: fx.ruleset, profile: p }).combat;
const agi = base.stats.find((s) => s.stat === "AGI")!.final;
const strengthArmor = derived(base, "STRENGTH_ARMOR");

describe("RULES-WO2 worn Armor (W2-G10)", { timeout: TIMEOUT }, () => {
  it("Light armor: Armor = Strength Armor + the armor's value; Dodge and Movement unchanged; no Stealth penalty", () => {
    const p = wearing("coat");
    expect(sheet(p).armor.value).toBe(strengthArmor + 2);
    expect([derived(p, "DODGE"), derived(p, "MOVEMENT")]).toEqual([derived(base, "DODGE"), derived(base, "MOVEMENT")]);
    expect(sheet(p).wornArmor).toMatchObject({ category: "LIGHT", armorValue: 2, maxAgiForDodge: null, agiCountedForDodge: agi, movementPenaltyFeet: 0, stealthDisadvantage: false, effects: ["Armor +2"] });
  });

  it("a Dodge cap counts AGI only up to the cap (s554); AGI itself is unchanged", () => {
    expect(agi).toBeGreaterThan(1);
    const p = wearing("plating");
    expect(derived(p, "DODGE")).toBe(derived(base, "DODGE") - (agi - 1));
    expect(p.stats.find((s) => s.stat === "AGI")!.final).toBe(agi);
    expect(sheet(p).armor.value).toBe(strengthArmor + 4);
    expect(sheet(p).wornArmor?.agiCountedForDodge).toBe(1);
  });

  it("Heavy armor: –5 ft Movement after Movement from Agility (s556) and a Stealth Disadvantage signal (s555)", () => {
    const p = wearing("plate");
    expect(derived(p, "MOVEMENT")).toBe(derived(base, "MOVEMENT") - 5);
    expect(sheet(p).wornArmor?.stealthDisadvantage).toBe(true);
    expect(sheet(p).wornArmor?.effects).toEqual(["Armor +6", "Dodge counts Agility up to 1", "Movement −5 ft", "Disadvantage on Stealth checks"]);
    expect(p.equipment?.explicitBonuses.map((b) => [b.bonusKey, b.appliesTo, b.value])).toEqual([["worn_armor_dodge_cap", "DODGE", -(agi - 1)], ["worn_armor_movement", "MOVEMENT", -5]]);
  });

  it("an unmet Strength Requirement refuses the armor; an armor of another Release is refused; nothing is applied", () => {
    const refused = resolveWornArmor({ bundle: fx.bundle, profile: base, armor: ref("too_heavy") });
    expect(refused).toMatchObject({ status: "INVALID", issues: [{ code: "PROWESS_ARMOR.STRENGTH_REQUIREMENT_NOT_MET" }] });
    expect(withWornArmor(null, refused)).toBeNull();
    expect(resolveWornArmor({ bundle: fx.bundle, profile: base, armor: { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002" } })).toMatchObject({ status: "INVALID", issues: [{ code: "PROWESS_ARMOR.ARMOR_NOT_IN_RELEASE" }] });
    expect(wornArmorOptions({ bundle: fx.bundle, profile: base }).map((o) => [o.definition.canonicalKey, o.wearable])).toEqual([
      ["test.rules_wo2.armor.coat", true], ["test.rules_wo2.armor.plate", true], ["test.rules_wo2.armor.plating", true], ["test.rules_wo2.armor.too_heavy", false],
    ]);
  });

  it("no worn armor: the profile and sheet are byte-identical to before (no wornArmor key)", () => {
    expect(resolveWornArmor({ bundle: fx.bundle, profile: base, armor: null }).status).toBe("NONE");
    const none = profile(fx, withWornArmor(null, resolveWornArmor({ bundle: fx.bundle, profile: base, armor: null })));
    expect(JSON.stringify(none)).toBe(JSON.stringify(base));
    expect("wornArmor" in sheet(base)).toBe(false);
    // A Release without ARMOR Definitions offers nothing.
    expect(wornArmorOptions({ bundle: advancementFixture().bundle, profile: base })).toEqual([]);
  });
});
