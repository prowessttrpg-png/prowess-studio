import { describe, expect, it } from "vitest";
import { buildCharacterSheetMechanics, createProwessDefinitionBundle, equipmentContextOf, resolveWeaponLoadout, validateStoredProwessDefinition, type CharacterMechanicalProfile } from "./index";
import { TEST_ANCESTRY_KEY } from "./testing/character-fixtures";
import { martialProfile, weaponFixture, type WeaponFixture } from "./testing/weapon-fixtures";

/**
 * RULES-WO2 — ANCESTRY version 2 (Armor grants, e.g. the Dwarves' Stone Build "+2 Armor", s176). The grant is read from the
 * exact pinned Ancestry and added to the sheet's Armor through the same M4 Modifier total the equipped Armor modifiers use.
 * A version-1 Ancestry (every Release published before RULES-WO2) produces exactly the profile and sheet it did before.
 */
const TIMEOUT = 60_000;
const f = weaponFixture();
const ancestryIndex = f.bundle.definitions.findIndex((d) => d.canonicalKey === TEST_ANCESTRY_KEY);

/** The same Release with its Ancestry re-pinned at version 2 carrying the given Armor grants (same exact ids). */
function withArmorGrants(grants: unknown[]): WeaponFixture {
  const definitions = f.bundle.definitions.map((d, i) => (i === ancestryIndex ? { ...d, schemaVersion: 2, payload: { ...(d.payload as object), armorGrants: grants } } : d));
  const out = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions });
  if (!out.ok) throw new Error(JSON.stringify(out.problems));
  return { ...f, bundle: out.value };
}
const sheet = (fx: WeaponFixture, p: CharacterMechanicalProfile) => buildCharacterSheetMechanics({ bundle: fx.bundle, ruleset: fx.ruleset, profile: p }).combat;
const strengthArmor = (p: CharacterMechanicalProfile) => p.derivedStatistics.find((d) => d.statistic === "STRENGTH_ARMOR")!.value;
const stored = (version: number, payload: unknown) => validateStoredProwessDefinition({ entityType: "GENERIC_RULE", structuredData: { prowessDefinition: { schemaVersion: version, systemFamily: "ANCESTRY", definitionKind: "ANCESTRY", payload } } });
const v1 = f.bundle.definitions[ancestryIndex]!.payload as Record<string, unknown>;

describe("RULES-WO2 ANCESTRY version 2 — Armor grants", { timeout: TIMEOUT }, () => {
  it("the reader: version 2 requires armorGrants (amount ≥ 1, unique grant keys); version 1 refuses the field", () => {
    expect(stored(2, { ...v1, armorGrants: [{ grantKey: "stone_build", amount: 2 }] }).ok).toBe(true);
    expect(stored(2, { ...v1, armorGrants: [] }).ok).toBe(true);
    expect(stored(2, v1).ok).toBe(false); // the field is required at version 2
    expect(stored(1, { ...v1, armorGrants: [{ grantKey: "stone_build", amount: 2 }] }).ok).toBe(false); // version 1 is unchanged
    expect(stored(2, { ...v1, armorGrants: [{ grantKey: "stone_build", amount: 0 }] }).ok).toBe(false);
    expect(stored(2, { ...v1, armorGrants: [{ grantKey: "stone_build", amount: 2.5 }] }).ok).toBe(false);
    expect(stored(2, { ...v1, armorGrants: [{ grantKey: "orcani_strength", amount: 1 }] }).ok).toBe(false); // collides with a Stat grant key
    expect(stored(2, { ...v1, armorGrants: [{ grantKey: "stone_build", amount: 2, note: "x" }] }).ok).toBe(false);
  });

  it("Stone Build: the sheet's Armor is STRENGTH_ARMOR + 2, with the grant's provenance", () => {
    const fx = withArmorGrants([{ grantKey: "stone_build", amount: 2 }]);
    const p = martialProfile(fx, "TRAINED");
    expect(p.armor).toEqual({ base: strengthArmor(p), total: strengthArmor(p) + 2, contributions: [{ source: "ANCESTRY", definition: expect.objectContaining({ canonicalKey: TEST_ANCESTRY_KEY }), key: "stone_build", value: 2 }] });
    expect(sheet(fx, p).armor.value).toBe(strengthArmor(p) + 2);
    // Every other statistic is unchanged by an Armor grant.
    expect(p.derivedStatistics).toEqual(martialProfile(f, "TRAINED").derivedStatistics);
  });

  it("Stone Build stacks with an equipped Shield's Armor modifier in one total (Light Shield +1)", () => {
    const fx = withArmorGrants([{ grantKey: "stone_build", amount: 2 }]);
    const trained = martialProfile(fx, "TRAINED");
    const loadout = { mainHand: fx.sel("weapon.long_blade"), mainHandGrip: "ONE_HANDED" as const, offHand: fx.sel("weapon.light_shield") };
    const shielded = martialProfile(fx, "TRAINED", equipmentContextOf(resolveWeaponLoadout({ bundle: fx.bundle, profile: trained, loadout })));
    expect(sheet(fx, shielded).armor.value).toBe(strengthArmor(trained) + 2 + 1);
    expect(shielded.armor?.contributions.map((c) => [c.source, c.value])).toEqual([["ANCESTRY", 2], ["EQUIPMENT", 1]]);
  });

  it("an older Release (version-1 Ancestry) is byte-identical: no armor field, the same profile and sheet as before", () => {
    const p = martialProfile(f, "TRAINED");
    expect("armor" in p).toBe(false);
    expect(sheet(f, p).armor.value).toBe(strengthArmor(p));
    // Version 2 with no grants is equally neutral.
    const none = withArmorGrants([]);
    expect(JSON.stringify(sheet(none, martialProfile(none, "TRAINED")))).toBe(JSON.stringify(sheet(f, p)));
  });
});
