import { describe, expect, it } from "vitest";
import { buildCharacterMechanicalProfile, resistanceChoiceProblem, resistancesFor, releaseHasResistanceChoices, validateStoredProwessDefinition, type CharacterMechanicalProfile, type ResistanceChoice } from "./index";
import { advancementFixture, type AdvancementFixture } from "./testing/advancement-fixtures.js";
import { characterFixture, type FixtureRow } from "./testing/character-fixtures.js";

/**
 * RULES-WO2 (W2-G06) — Skill-benefit Resistance of version-2 Skill benefits. "Gain Resistance 1 to one Damage Type of your
 * choice" (s408) is a choice recorded for that benefit; "Gain Resistance 1 to another Damage Type (May stack or
 * diversify)" (s415) is a second benefit with its own choice — the same Damage Type stacks, another diversifies. Damage
 * Types are the shared DAMAGE_TYPES identities. A pending choice contributes nothing. Play does not reduce damage by it.
 */
const TIMEOUT = 60_000;
const ANY = ["SLASHING", "PIERCING", "BLUDGEONING", "FIRE", "ENERGY", "SHOCK", "ELEMENTAL"];
const SKILL = characterFixture().ref("test.m6wo3.skill.athletics");
const benefit = (key: string, rank: string, resistances?: unknown[]) => ({
  benefitKey: key, skill: SKILL, minimumRankKey: rank, contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Illustrative.", source: { locators: ["s408"], conflicts: [] }, bonuses: [], ...(resistances === undefined ? {} : { resistanceChoices: resistances }),
});
const row = (key: string, rank: string, resistances?: unknown[]): FixtureRow => ({ canonicalKey: `test.rules_wo2.benefit.${key.toLowerCase()}`, definitionKind: "SKILL_BENEFIT", schemaVersion: 2, payload: benefit(key, rank, resistances) as unknown as Record<string, unknown> });
const CHOSEN = [{ choiceKey: "resistance", amount: 1, damageTypes: ANY }];
const stored = (version: number, payload: unknown) => validateStoredProwessDefinition({ entityType: "GENERIC_RULE", structuredData: { prowessDefinition: { schemaVersion: version, systemFamily: "SKILL", definitionKind: "SKILL_BENEFIT", payload } } });
const profileOf = (f: AdvancementFixture): CharacterMechanicalProfile => {
  const built = buildCharacterMechanicalProfile({ bundle: f.bundle, ruleset: f.ruleset, character: { creation: f.creation, level: 1, history: [] } });
  expect(built.issues).toEqual([]);
  return built.profile as CharacterMechanicalProfile;
};
const pin = (f: AdvancementFixture, key: string) => { const d = f.bundle.definitions.find((x) => x.canonicalKey === key)!; return { entityId: d.entityId, entityVersionId: d.entityVersionId }; };
const of = (f: AdvancementFixture, choices: ResistanceChoice[] = []) => resistancesFor({ bundle: f.bundle, profile: profileOf(f), choices });
const totals = (r: ReturnType<typeof of>) => r.totals.map((t) => [t.damageType, t.total, t.sources.length]);

describe("RULES-WO2 SKILL_BENEFIT version 2 — Resistance: the stored contract", { timeout: TIMEOUT }, () => {
  it("version 2 accepts resistanceChoices (optional) with governed Damage Types; version 1 refuses the field; malformed entries are refused", () => {
    expect(stored(2, benefit("B", "TRAINED")).ok).toBe(true);
    expect(stored(2, benefit("B", "TRAINED", CHOSEN)).ok).toBe(true);
    expect(stored(2, benefit("B", "TRAINED", [{ choiceKey: "fire", amount: 1, damageTypes: ["FIRE"] }])).ok).toBe(true);
    const { bonuses: _b, ...v1 } = benefit("B", "TRAINED", CHOSEN);
    void _b;
    expect(stored(1, v1).ok).toBe(false);
    for (const bad of [
      [{ choiceKey: "r", amount: 1, damageTypes: [] }],
      [{ choiceKey: "r", amount: 1, damageTypes: ["FIRE", "FIRE"] }],
      [{ choiceKey: "r", amount: 1, damageTypes: ["PSYCHIC"] }], // not a governed Damage Type
      [{ choiceKey: "r", amount: 0, damageTypes: ["FIRE"] }],
      [{ choiceKey: "r", amount: -1, damageTypes: ["FIRE"] }],
      [{ choiceKey: "r", amount: 1, damageTypes: ["FIRE"] }, { choiceKey: "r", amount: 1, damageTypes: ["SHOCK"] }],
      [{ choiceKey: "Bad Key", amount: 1, damageTypes: ["FIRE"] }],
    ]) expect(stored(2, benefit("B", "TRAINED", bad)).ok, JSON.stringify(bad)).toBe(false);
  });
});

describe("RULES-WO2 Resistance — totals and sources (s408, s415)", { timeout: TIMEOUT }, () => {
  it("a pending choice contributes nothing; the recorded Damage Type gets the Resistance, with its source", () => {
    const f = advancementFixture({ extra: [row("SURVIVAL_TRAINED", "TRAINED", CHOSEN)] });
    const pending = of(f);
    expect(pending.resistances.map((r) => [r.kind, r.damageType, r.status, r.options.length])).toEqual([["CHOSEN", null, "CHOICE_NEEDED", 7]]);
    expect(pending.totals).toEqual([]);
    expect(pending.appliedInPlay).toBe(false);
    const chosen = of(f, [{ benefit: pin(f, "test.rules_wo2.benefit.survival_trained"), choiceKey: "resistance", damageType: "FIRE" }]);
    expect(totals(chosen)).toEqual([["FIRE", 1, 1]]);
    expect(chosen.totals[0]!.sources[0]!.benefit.canonicalKey).toBe("test.rules_wo2.benefit.survival_trained");
  });
  it("two benefits, each with its own recorded choice: the same Damage Type stacks; another diversifies", () => {
    const f = advancementFixture({ extra: [row("SURVIVAL_TRAINED", "TRAINED", CHOSEN), row("SURVIVAL_SECOND", "TRAINED", CHOSEN)] });
    const a = pin(f, "test.rules_wo2.benefit.survival_trained"), b = pin(f, "test.rules_wo2.benefit.survival_second");
    expect(totals(of(f, [{ benefit: a, choiceKey: "resistance", damageType: "FIRE" }, { benefit: b, choiceKey: "resistance", damageType: "FIRE" }]))).toEqual([["FIRE", 2, 2]]);
    expect(totals(of(f, [{ benefit: a, choiceKey: "resistance", damageType: "FIRE" }, { benefit: b, choiceKey: "resistance", damageType: "SHOCK" }]))).toEqual([["FIRE", 1, 1], ["SHOCK", 1, 1]]);
  });
  it("a benefit whose rank is not reached adds nothing; a fixed Resistance applies without a choice", () => {
    const f = advancementFixture({ extra: [row("SURVIVAL_EXPERT", "EXPERT", CHOSEN), row("FIRE_WARD", "TRAINED", [{ choiceKey: "fire", amount: 1, damageTypes: ["FIRE"] }])] });
    const r = of(f);
    expect(r.resistances.map((x) => [x.benefitKey, x.kind, x.damageType])).toEqual([["FIRE_WARD", "FIXED", "FIRE"]]);
    expect(totals(r)).toEqual([["FIRE", 1, 1]]);
  });
  it("a recorded choice that does not match (a Damage Type not offered, another Release's benefit) is reported and never applied", () => {
    const f = advancementFixture({ extra: [row("SURVIVAL_TRAINED", "TRAINED", [{ choiceKey: "resistance", amount: 1, damageTypes: ["FIRE", "SHOCK"] }])] });
    const r = of(f, [{ benefit: pin(f, "test.rules_wo2.benefit.survival_trained"), choiceKey: "resistance", damageType: "PIERCING" }, { benefit: { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002" }, choiceKey: "resistance", damageType: "FIRE" }]);
    expect(r.totals).toEqual([]);
    expect(r.unmatched.length).toBe(2);
  });
  it("Release isolation: a Release without Resistance choices has none", () => {
    const base = advancementFixture();
    expect(releaseHasResistanceChoices(base.bundle)).toBe(false);
    expect(of(base).resistances).toEqual([]);
  });
});

describe("RULES-WO2 Resistance — recording a choice", { timeout: TIMEOUT }, () => {
  it("only a GRANTED choice of the Character's own Release, with an offered Damage Type, once per benefit", () => {
    const f = advancementFixture({ extra: [row("SURVIVAL_TRAINED", "TRAINED", CHOSEN), row("SURVIVAL_EXPERT", "EXPERT", CHOSEN), row("FIRE_WARD", "TRAINED", [{ choiceKey: "fire", amount: 1, damageTypes: ["FIRE"] }])] });
    const profile = profileOf(f);
    const t = pin(f, "test.rules_wo2.benefit.survival_trained");
    const check = (choice: ResistanceChoice, existing: ResistanceChoice[] = []) => resistanceChoiceProblem({ bundle: f.bundle, profile, existing, choice });
    expect(check({ benefit: t, choiceKey: "resistance", damageType: "ELEMENTAL" })).toBeNull();
    expect(check({ benefit: t, choiceKey: "resistance", damageType: "PSYCHIC" as never })).toMatch(/applies to one of/);
    expect(check({ benefit: t, choiceKey: "other", damageType: "FIRE" })).toMatch(/no such Resistance/);
    expect(check({ benefit: pin(f, "test.rules_wo2.benefit.fire_ward"), choiceKey: "fire", damageType: "FIRE" })).toMatch(/fixed Damage Type/);
    expect(check({ benefit: pin(f, "test.rules_wo2.benefit.survival_expert"), choiceKey: "resistance", damageType: "FIRE" })).toMatch(/does not have this Skill benefit yet/);
    expect(check({ benefit: { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002" }, choiceKey: "resistance", damageType: "FIRE" })).toMatch(/not part of this Character's Release/);
    expect(check({ benefit: t, choiceKey: "resistance", damageType: "SHOCK" }, [{ benefit: t, choiceKey: "resistance", damageType: "FIRE" }])).toMatch(/already been recorded/);
  });
});
