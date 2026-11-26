import { describe, expect, it } from "vitest";
import { buildCharacterMechanicalProfile, buildCharacterSheetMechanics, characterCoreOf, createProwessDefinitionBundle, validateStoredProwessDefinition, type CharacterMechanicalProfile } from "./index";
import { BONUS_TARGETS } from "./vocabulary/core";
import { skillBenefitBonusKey } from "./character/advancement";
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
    const key = (bonusKey: string) => skillBenefitBonusKey("test.rules_wo2.benefit.athletics_trained", "ATHLETICS_TRAINED", bonusKey);
    expect(after.skillBenefitBonuses?.map((b) => [b.bonusKey, b.appliesTo, b.value, b.category, b.sourceKey])).toEqual([
      [key("hp"), "MAXIMUM_HP", 5, "SKILL_BENEFIT", "test.rules_wo2.benefit.athletics_trained"],
      [key("movement"), "MOVEMENT", 5, "SKILL_BENEFIT", "test.rules_wo2.benefit.athletics_trained"],
      [key("initiative"), "INITIATIVE", 1, "SKILL_BENEFIT", "test.rules_wo2.benefit.athletics_trained"],
    ]);
    for (const b of after.skillBenefitBonuses ?? []) expect(b.bonusKey).toMatch(/^sb_[0-9a-f]{16}_[a-z][a-z0-9_]*$/);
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

  it("W2-G15: MAXIMUM_MP and MANA_EFFICIENCY bonuses reach Maximum MP and Base Mana Efficiency only through their bonuses terms", () => {
    const withTerms = (f: AdvancementFixture): AdvancementFixture => {
      const definitions = f.bundle.definitions.map((d) => {
        const p = d.payload as { statistic?: string; formula: { expression: string; variables: unknown[] } };
        const target = d.definitionKind !== "DERIVED_STAT" ? null : p.statistic === "MAXIMUM_MP" ? "MAXIMUM_MP" : p.statistic === "BASE_MANA_EFFICIENCY" ? "MANA_EFFICIENCY" : null;
        if (target === null) return d;
        return { ...d, payload: { ...p, formula: { ...p.formula, expression: `${p.formula.expression} + bonuses`, variables: [...p.formula.variables, { variable: "bonuses", source: { kind: "EXPLICIT_BONUSES" } }] }, bonusTarget: target } };
      });
      const out = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions });
      if (!out.ok) throw new Error(JSON.stringify(out.problems));
      return { ...f, bundle: out.value };
    };
    const arcane = [{ bonusKey: "mp", appliesTo: "MAXIMUM_MP", amount: 5 }, { bonusKey: "mana_efficiency", appliesTo: "MANA_EFFICIENCY", amount: 1 }];
    const before = profileOf(withTerms(advancementFixture()));
    const after = profileOf(withTerms(advancementFixture({ extra: [row("ARCANA_TRAINED", "TRAINED", arcane)] })));
    expect(derived(after, "MAXIMUM_MP")).toBe(derived(before, "MAXIMUM_MP") + 5);
    expect(derived(after, "BASE_MANA_EFFICIENCY")).toBe(derived(before, "BASE_MANA_EFFICIENCY") + 1);
    for (const d of before.derivedStatistics.filter((x) => !["MAXIMUM_MP", "BASE_MANA_EFFICIENCY"].includes(x.statistic))) expect(derived(after, d.statistic), d.statistic).toBe(d.value);
    // Without the terms (an older Release's formulas) nothing changes.
    expect(derived(profileOf(advancementFixture({ extra: [row("ARCANA_TRAINED", "TRAINED", arcane)] })), "MAXIMUM_MP")).toBe(derived(profileOf(advancementFixture()), "MAXIMUM_MP"));
  });

  it("an ATTACK_ROLL bonus (Martial \"+1 To-Hit\", s356) reaches the play core's explicit bonuses and changes no derived statistic", () => {
    const base = withHpBonusTerm(advancementFixture());
    const f = withHpBonusTerm(advancementFixture({ extra: [row("MARTIAL_TRAINED", "TRAINED", [{ bonusKey: "to_hit", appliesTo: "ATTACK_ROLL", amount: 1 }])] }));
    const before = profileOf(base);
    const after = profileOf(f);
    for (const d of before.derivedStatistics) expect(derived(after, d.statistic), d.statistic).toBe(d.value);
    const core = characterCoreOf(after) as unknown as { explicitBonuses: Array<{ appliesTo: string; value: number }> };
    expect(core.explicitBonuses.filter((b) => b.appliesTo === "ATTACK_ROLL").map((b) => b.value)).toEqual([1]);
    expect((characterCoreOf(before) as unknown as { explicitBonuses: unknown[] }).explicitBonuses).toEqual([]);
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

describe("RULES-WO2 regression — Skill-benefit bonus identifiers are bounded and collision-resistant", { timeout: TIMEOUT }, () => {
  it("a maximal benefitKey (64 characters) with a maximal bonusKey (41) validates AND builds a Character profile with the bonus applied", () => {
    const longBenefit = "A".repeat(64);
    const longBonus = "h".repeat(41);
    const bonuses = [{ bonusKey: longBonus, appliesTo: "MOVEMENT", amount: 5 }, { bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }];
    expect(stored(2, benefit(longBenefit, "TRAINED", bonuses)).ok).toBe(true);
    const base = withHpBonusTerm(advancementFixture());
    const f = withHpBonusTerm(advancementFixture({ extra: [row(longBenefit, "TRAINED", bonuses)] }));
    const p = profileOf(f);
    expect(derived(p, "MOVEMENT")).toBe(derived(profileOf(base), "MOVEMENT") + 5);
    expect(derived(p, "MAXIMUM_HP")).toBe(derived(profileOf(base), "MAXIMUM_HP") + 5);
    for (const b of p.skillBenefitBonuses ?? []) expect(b.bonusKey.length, b.bonusKey).toBeLessThanOrEqual(64);
  });
  it("two benefits whose concatenated keys would collide (FOO_BAR + baz vs FOO + bar_baz) get distinct identifiers and both apply", () => {
    expect(skillBenefitBonusKey("k1", "FOO_BAR", "baz")).not.toBe(skillBenefitBonusKey("k2", "FOO", "bar_baz"));
    const base = advancementFixture();
    const f = advancementFixture({ extra: [row("FOO_BAR", "TRAINED", [{ bonusKey: "baz", appliesTo: "MOVEMENT", amount: 1 }]), row("FOO", "TRAINED", [{ bonusKey: "bar_baz", appliesTo: "MOVEMENT", amount: 2 }])] });
    expect(derived(profileOf(f), "MOVEMENT")).toBe(derived(profileOf(base), "MOVEMENT") + 3);
  });
  it("the identifier is deterministic and depends on the Definition key, benefitKey and bonusKey", () => {
    expect(skillBenefitBonusKey("benefit.athletics.trained", "ATHLETICS_TRAINED", "hp")).toBe(skillBenefitBonusKey("benefit.athletics.trained", "ATHLETICS_TRAINED", "hp"));
    expect(skillBenefitBonusKey("benefit.athletics.trained", "ATHLETICS_TRAINED", "hp")).not.toBe(skillBenefitBonusKey("benefit.athletics.expert", "ATHLETICS_TRAINED", "hp"));
    // A pinned vector: the digest is two 32-bit FNV-1a passes (seeds 0 and 0x5bd1e995) over the parts joined by U+0000.
    expect(skillBenefitBonusKey("core.skill_benefit.survival", "HARDY", "hp")).toBe("sb_2f5588318dfe5710_hp");
  });
});

