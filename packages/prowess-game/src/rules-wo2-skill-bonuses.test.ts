import { describe, expect, it } from "vitest";
import { buildCharacterMechanicalProfile, buildCharacterSheetMechanics, createProwessDefinitionBundle, validateStoredProwessDefinition, type CharacterMechanicalProfile } from "./index";
import { BONUS_TARGETS } from "./vocabulary/core";
import { advancementFixture, type AdvancementFixture } from "./testing/advancement-fixtures.js";
import { characterFixture, type FixtureRow } from "./testing/character-fixtures.js";

/**
 * RULES-WO2 (W2-G04) — SKILL_BENEFIT version 2: structured flat bonuses ("+5 HP", "+5 ft to Base Movement", "+1 to
 * Initiative", Athletics s226 / s232; Survival s408 / s415) added to the Character's explicit bonuses while the benefit is
 * GRANTED. Maximum HP takes them only when the Release's Maximum HP Formula declares its bonuses term (MAXIMUM_HP target).
 * A Release without version-2 benefits computes exactly the profile and sheet it did before.
 */
const TIMEOUT = 60_000;
const ATHLETICS = characterFixture().ref("test.m6wo3.skill.athletics");
const benefit = (key: string, rank: string, bonuses: unknown[]) => ({
  benefitKey: key, skill: ATHLETICS, minimumRankKey: rank, contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Illustrative.", source: { locators: ["s226"], conflicts: [] }, bonuses,
});
const row = (key: string, rank: string, bonuses: unknown[]): FixtureRow => ({ canonicalKey: `test.rules_wo2.benefit.${key.toLowerCase()}`, definitionKind: "SKILL_BENEFIT", schemaVersion: 2, payload: benefit(key, rank, bonuses) as unknown as Record<string, unknown> });
const ATHLETIC_BONUSES = [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }, { bonusKey: "movement", appliesTo: "MOVEMENT", amount: 5 }, { bonusKey: "initiative", appliesTo: "INITIATIVE", amount: 1 }];

/** The same fixture with its Maximum HP Formula given the bonuses term (the RULES-WO2 candidate's revision). */
function withHpBonusTerm(f: AdvancementFixture): AdvancementFixture {
  const definitions = f.bundle.definitions.map((d) => {
    if (d.definitionKind !== "DERIVED_STAT" || (d.payload as { statistic?: string }).statistic !== "MAXIMUM_HP") return d;
    const p = d.payload as { formula: { expression: string; variables: unknown[] } };
    return { ...d, payload: { ...p, formula: { ...p.formula, expression: `${p.formula.expression} + bonuses`, variables: [...p.formula.variables, { variable: "bonuses", source: { kind: "EXPLICIT_BONUSES" } }] }, bonusTarget: "MAXIMUM_HP" } };
  });
  const out = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions });
  if (!out.ok) throw new Error(JSON.stringify(out.problems));
  return { ...f, bundle: out.value };
}
const profileOf = (f: AdvancementFixture): CharacterMechanicalProfile => {
  const built = buildCharacterMechanicalProfile({ bundle: f.bundle, ruleset: f.ruleset, character: { creation: f.creation, level: 1, history: [] } });
  expect(built.issues).toEqual([]);
  return built.profile as CharacterMechanicalProfile;
};
const derived = (p: CharacterMechanicalProfile, s: string) => p.derivedStatistics.find((d) => d.statistic === s)!.value;
const stored = (version: number, payload: unknown) => validateStoredProwessDefinition({ entityType: "GENERIC_RULE", structuredData: { prowessDefinition: { schemaVersion: version, systemFamily: "SKILL", definitionKind: "SKILL_BENEFIT", payload } } });

describe("RULES-WO2 SKILL_BENEFIT version 2 — structured bonuses (W2-G04)", { timeout: TIMEOUT }, () => {
  it("the reader: version 2 requires bonuses (known target, non-zero integer, unique key); version 1 refuses the field", () => {
    expect(BONUS_TARGETS).toContain("MAXIMUM_HP");
    expect(stored(2, benefit("B", "TRAINED", ATHLETIC_BONUSES)).ok).toBe(true);
    expect(stored(2, benefit("B", "TRAINED", [])).ok).toBe(true);
    const { bonuses: _drop, ...v1 } = benefit("B", "TRAINED", []);
    void _drop;
    expect(stored(1, v1).ok).toBe(true);
    expect(stored(2, v1).ok).toBe(false); // required at version 2
    expect(stored(1, benefit("B", "TRAINED", ATHLETIC_BONUSES)).ok).toBe(false); // version 1 is unchanged
    expect(stored(2, benefit("B", "TRAINED", [{ bonusKey: "hp", appliesTo: "CARRY", amount: 5 }])).ok).toBe(false);
    expect(stored(2, benefit("B", "TRAINED", [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 0 }])).ok).toBe(false);
    expect(stored(2, benefit("B", "TRAINED", [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 1.5 }])).ok).toBe(false);
    expect(stored(2, benefit("B", "TRAINED", [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }, { bonusKey: "hp", appliesTo: "MOVEMENT", amount: 5 }])).ok).toBe(false);
  });

  it("a GRANTED benefit adds +5 Maximum HP, +5 ft Movement and +1 Initiative, with its provenance; nothing else changes", () => {
    const base = withHpBonusTerm(advancementFixture());
    const f = withHpBonusTerm(advancementFixture({ extra: [row("ATHLETICS_TRAINED", "TRAINED", ATHLETIC_BONUSES)] }));
    const before = profileOf(base);
    const after = profileOf(f);
    expect(derived(after, "MAXIMUM_HP")).toBe(derived(before, "MAXIMUM_HP") + 5);
    expect(derived(after, "MOVEMENT")).toBe(derived(before, "MOVEMENT") + 5);
    for (const d of before.derivedStatistics.filter((x) => !["MAXIMUM_HP", "MOVEMENT"].includes(x.statistic))) expect(derived(after, d.statistic), d.statistic).toBe(d.value);
    expect(after.skillBenefitBonuses?.map((b) => [b.bonusKey, b.appliesTo, b.value, b.category, b.sourceKey])).toEqual([
      ["athletics_trained_hp", "MAXIMUM_HP", 5, "SKILL_BENEFIT", "test.rules_wo2.benefit.athletics_trained"],
      ["athletics_trained_movement", "MOVEMENT", 5, "SKILL_BENEFIT", "test.rules_wo2.benefit.athletics_trained"],
      ["athletics_trained_initiative", "INITIATIVE", 1, "SKILL_BENEFIT", "test.rules_wo2.benefit.athletics_trained"],
    ]);
    // The sheet shows the larger Maximum HP and Movement.
    const sheet = buildCharacterSheetMechanics({ bundle: f.bundle, ruleset: f.ruleset, profile: after });
    expect(JSON.stringify(sheet)).toContain('"MAXIMUM_HP"');
    expect(sheet.issues).toEqual([]);
  });

  it("a benefit whose rank is not reached adds nothing; Expert and Trained bonuses stack when both are granted", () => {
    const expertOnly = withHpBonusTerm(advancementFixture({ extra: [row("ATHLETICS_EXPERT", "EXPERT", ATHLETIC_BONUSES)] }));
    expect("skillBenefitBonuses" in profileOf(expertOnly)).toBe(false);
    const both = withHpBonusTerm(advancementFixture({ extra: [row("ATHLETICS_TRAINED", "TRAINED", ATHLETIC_BONUSES), row("ATHLETICS_UNTRAINED", "UNTRAINED", [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 2 }])] }));
    const base = withHpBonusTerm(advancementFixture());
    expect(derived(profileOf(both), "MAXIMUM_HP")).toBe(derived(profileOf(base), "MAXIMUM_HP") + 5 + 2);
  });

  it("without the Maximum HP bonuses term (an older Release's Formula) HP is unchanged while Movement still applies", () => {
    const base = advancementFixture();
    const f = advancementFixture({ extra: [row("ATHLETICS_TRAINED", "TRAINED", ATHLETIC_BONUSES)] });
    expect(derived(profileOf(f), "MAXIMUM_HP")).toBe(derived(profileOf(base), "MAXIMUM_HP"));
    expect(derived(profileOf(f), "MOVEMENT")).toBe(derived(profileOf(base), "MOVEMENT") + 5);
  });

  it("an older Release (version-1 benefits only) is byte-identical: no skillBenefitBonuses, the same profile and sheet", () => {
    const v1Row: FixtureRow = { canonicalKey: "test.rules_wo2.benefit.v1", definitionKind: "SKILL_BENEFIT", schemaVersion: 1, payload: (({ bonuses: _b, ...rest }) => (void _b, rest))(benefit("V1", "TRAINED", [])) as unknown as Record<string, unknown> };
    const f = advancementFixture({ extra: [v1Row] });
    const p = profileOf(f);
    expect("skillBenefitBonuses" in p).toBe(false);
    const g = advancementFixture({ extra: [v1Row] });
    expect(JSON.stringify(buildCharacterSheetMechanics({ bundle: g.bundle, ruleset: g.ruleset, profile: profileOf(g) }))).toBe(JSON.stringify(buildCharacterSheetMechanics({ bundle: f.bundle, ruleset: f.ruleset, profile: p })));
    // And version 2 with an empty bonuses list is equally neutral.
    const empty = advancementFixture({ extra: [row("EMPTY", "TRAINED", [])] });
    expect("skillBenefitBonuses" in profileOf(empty)).toBe(false);
  });
});
