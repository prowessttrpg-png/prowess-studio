import { describe, expect, it } from "vitest";
import { buildCharacterMechanicalProfile, buildCharacterSheetMechanics, createProwessDefinitionBundle, resolveWornArmor, withWornArmor, wornArmorOptions, type CharacterMechanicalProfile } from "./index";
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
  armorRow("roomy", { category: "MEDIUM", armorValue: 3, strengthRequirement: 1, maxAgiForDodge: 99 }),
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
    expect(sheet(p).wornArmor).toMatchObject({ category: "LIGHT", armorValue: 2, maxAgiForDodge: null, agiCountedForDodge: null, dodgeCap: "NONE", movementPenalty: "NONE", reasons: [], movementPenaltyFeet: 0, stealthDisadvantage: false, effects: ["Armor +2"] });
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
    // The Dodge cap is not a bonus: only the Movement penalty is an explicit bonus.
    expect(p.equipment?.explicitBonuses.map((b) => [b.bonusKey, b.appliesTo, b.value])).toEqual([["worn_armor_movement", "MOVEMENT", -5]]);
    expect(p.equipment?.wornArmor).toMatchObject({ dodgeCap: "APPLIED", movementPenalty: "APPLIED", reasons: [] });
  });

  it("an unmet Strength Requirement refuses the armor; an armor of another Release is refused; nothing is applied", () => {
    const refused = resolveWornArmor({ bundle: fx.bundle, profile: base, armor: ref("too_heavy") });
    expect(refused).toMatchObject({ status: "INVALID", issues: [{ code: "PROWESS_ARMOR.STRENGTH_REQUIREMENT_NOT_MET" }] });
    expect(withWornArmor(null, refused)).toBeNull();
    expect(resolveWornArmor({ bundle: fx.bundle, profile: base, armor: { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002" } })).toMatchObject({ status: "INVALID", issues: [{ code: "PROWESS_ARMOR.ARMOR_NOT_IN_RELEASE" }] });
    expect(wornArmorOptions({ bundle: fx.bundle, profile: base }).map((o) => [o.definition.canonicalKey, o.wearable])).toEqual([
      ["test.rules_wo2.armor.coat", true], ["test.rules_wo2.armor.plate", true], ["test.rules_wo2.armor.plating", true], ["test.rules_wo2.armor.roomy", true], ["test.rules_wo2.armor.too_heavy", false],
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

/**
 * RULES-WO2 regression — the Dodge cap applies to the Release's ACTUAL Agility contribution (s554: "use the lower value
 * between the character's AGI Score and the armor's Max AGI contribution, then calculate Dodge normally"). The Dodge formula
 * is evaluated again with MIN(AGI, cap) in place of its own Agility term; nothing is assumed about its presence or
 * coefficient. Formulas where Agility reaches Dodge another way are reported, never silently mis-calculated.
 */
type Variable = { variable: string; source: Record<string, unknown> };
function withDodge(expression: string, variables: Variable[], extraDerived?: { statistic: string; expression: string; variables: Variable[] }) {
  const f = advancementFixture({ extra: ROWS });
  const definitions = f.bundle.definitions.map((d) => {
    if (d.definitionKind !== "DERIVED_STAT") return d;
    const p = d.payload as { statistic: string; formula: Record<string, unknown> };
    if (p.statistic === "DODGE") return { ...d, payload: { ...p, formula: { ...p.formula, expression, variables } } };
    if (extraDerived !== undefined && p.statistic === extraDerived.statistic) return { ...d, payload: { ...p, formula: { ...p.formula, expression: extraDerived.expression, variables: extraDerived.variables } } };
    return d;
  });
  const out = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions });
  if (!out.ok) throw new Error(JSON.stringify(out.problems));
  return { ...f, bundle: out.value };
}
const HALF: Variable = { variable: "half_character_die", source: { kind: "DERIVED", statistic: "HALF_CHARACTER_DIE" } };
const BONUSES: Variable = { variable: "bonuses", source: { kind: "EXPLICIT_BONUSES" } };
const STAT = (stat: string): Variable => ({ variable: stat.toLowerCase(), source: { kind: "STAT", stat } });
function compare(g: ReturnType<typeof withDodge>, key: string) {
  const plain = profile(g);
  const d = g.bundle.definitions.find((x) => x.canonicalKey === `test.rules_wo2.armor.${key}`)!;
  const worn = profile(g, withWornArmor(null, resolveWornArmor({ bundle: g.bundle, profile: plain, armor: { entityId: d.entityId, entityVersionId: d.entityVersionId } })));
  const value = (p: CharacterMechanicalProfile, s: string) => p.derivedStatistics.find((x) => x.statistic === s)!.value;
  // The Character's Agility and every statistic other than Dodge and Movement are untouched by the armor.
  expect(worn.stats).toEqual(plain.stats);
  for (const x of plain.derivedStatistics.filter((y) => !["DODGE", "MOVEMENT"].includes(y.statistic))) expect(value(worn, x.statistic), x.statistic).toBe(x.value);
  return { plain, worn, dodge: [value(plain, "DODGE"), value(worn, "DODGE")] as const, agi: plain.stats.find((s) => s.stat === "AGI")!.final };
}

describe("RULES-WO2 regression — the Dodge cap follows the Release's Dodge formula", { timeout: TIMEOUT }, () => {
  it("standard formula (½ Character Die + AGI + …): Dodge loses exactly AGI − cap", () => {
    const r = compare(withDodge("half_character_die + agi + bonuses", [HALF, STAT("AGI"), BONUSES]), "plating");
    expect(r.agi).toBeGreaterThan(1);
    expect(r.dodge[1]).toBe(r.dodge[0] - (r.agi - 1));
    expect(r.worn.equipment?.wornArmor).toMatchObject({ dodgeCap: "APPLIED", agiCountedForDodge: 1, reasons: [] });
  });

  it("an edited formula without Agility (RES-based): Dodge is unchanged and the cap is reported as not applicable", () => {
    const r = compare(withDodge("half_character_die + res + bonuses", [HALF, STAT("RES"), BONUSES]), "plating");
    expect(r.dodge[1]).toBe(r.dodge[0]);
    expect(r.worn.equipment?.wornArmor).toMatchObject({ dodgeCap: "NOT_APPLICABLE", agiCountedForDodge: null, reasons: ["this Release's Dodge formula has no Agility term; the armor's Dodge cap changes nothing"] });
    const s = buildCharacterSheetMechanics({ bundle: withDodge("half_character_die + res + bonuses", [HALF, STAT("RES"), BONUSES]).bundle, ruleset: fx.ruleset, profile: r.worn }).combat.wornArmor;
    expect(s?.effects).not.toContain("Dodge counts Agility up to 1");
  });

  it("a scaled Agility contribution (2 × AGI): Dodge loses 2 × (AGI − cap)", () => {
    const r = compare(withDodge("half_character_die + 2 * agi + bonuses", [HALF, STAT("AGI"), BONUSES]), "plating");
    expect(r.dodge[1]).toBe(r.dodge[0] - 2 * (r.agi - 1));
    expect(r.worn.equipment?.wornArmor).toMatchObject({ dodgeCap: "APPLIED", agiCountedForDodge: 1 });
  });

  it("Agility within the cap: the formula is evaluated with the Character's own Agility (no change)", () => {
    const r = compare(withDodge("half_character_die + agi + bonuses", [HALF, STAT("AGI"), BONUSES]), "roomy");
    expect(r.dodge[1]).toBe(r.dodge[0]);
  });

  it("Agility reaching Dodge only through another statistic is reported and NOT applied (no silent guess)", () => {
    const g = withDodge("half_character_die + movement_score + bonuses", [HALF, { variable: "movement_score", source: { kind: "DERIVED", statistic: "MOVEMENT" } }, BONUSES]);
    const r = compare(g, "plating");
    expect(r.dodge[1]).toBe(r.dodge[0] - 0); // Dodge unchanged by the cap (Movement's own penalty is a Movement bonus only when supported)
    expect(r.worn.equipment?.wornArmor?.dodgeCap).toBe("UNSUPPORTED");
    expect(r.worn.equipment?.wornArmor?.reasons[0]).toMatch(/reads Agility through MOVEMENT; .* not applied/);
  });

  it("a Movement formula without a bonuses term: the Movement penalty is reported and NOT applied", () => {
    const f = advancementFixture({ extra: ROWS });
    const definitions = f.bundle.definitions.map((d) => {
      const p = d.payload as { statistic?: string; formula: { variables: Variable[] } };
      if (d.definitionKind !== "DERIVED_STAT" || p.statistic !== "MOVEMENT") return d;
      return { ...d, payload: { ...p, bonusTarget: null, formula: { ...p.formula, expression: "base_movement * agi", variables: p.formula.variables.filter((v) => v.source.kind !== "EXPLICIT_BONUSES") } } };
    });
    const out = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions });
    if (!out.ok) throw new Error(JSON.stringify(out.problems));
    const g = { ...f, bundle: out.value };
    const r = compare(g as ReturnType<typeof withDodge>, "plate");
    expect(r.worn.derivedStatistics.find((x) => x.statistic === "MOVEMENT")!.value).toBe(r.plain.derivedStatistics.find((x) => x.statistic === "MOVEMENT")!.value);
    expect(r.worn.equipment?.wornArmor).toMatchObject({ movementPenalty: "UNSUPPORTED", reasons: ["this Release's Movement formula has no bonuses term; the armor's Movement penalty is not applied"] });
    expect(r.worn.equipment?.explicitBonuses).toEqual([]);
  });
});
