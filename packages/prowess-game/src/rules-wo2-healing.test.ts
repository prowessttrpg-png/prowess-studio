import { describe, expect, it } from "vitest";
import { buildCharacterMechanicalProfile, skillSpellCostReductionsFor, validateStoredProwessDefinition, type CharacterMechanicalProfile } from "./index";
import { advancementFixture, type AdvancementFixture } from "./testing/advancement-fixtures.js";
import { characterFixture, type FixtureRow } from "./testing/character-fixtures.js";

/**
 * RULES-WO2 (B3 Healing, W2-G17) — the Healing Spell Effects' stored contract and the Skill-benefit spell-cost reduction
 * (Medicine "−1 to Base MP Cost … of Healing Spell Effects"; Expert "−2 (Total)" = another −1). The reduction matches
 * Effect uses by their Effect family (HEALING), only for GRANTED benefits; the cost stage subtracts it (proven on the
 * installed candidate by the pack proof). Play applies no healing (RULES-WO3).
 */
const TIMEOUT = 60_000;
const SKILL = characterFixture().ref("test.m6wo3.skill.athletics");
const benefit = (key: string, rank: string, reductions?: unknown[]): FixtureRow => ({ canonicalKey: `test.rules_wo2.benefit.${key.toLowerCase()}`, definitionKind: "SKILL_BENEFIT", schemaVersion: 2, payload: { benefitKey: key, skill: SKILL, minimumRankKey: rank, contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Illustrative.", source: { locators: ["s377"], conflicts: [] }, bonuses: [], ...(reductions === undefined ? {} : { spellCostReductions: reductions }) } as unknown as Record<string, unknown> });
const effect = (key: string, family: string): FixtureRow => ({ canonicalKey: `test.rules_wo2.effect.${key}`, definitionKind: "SPELL_EFFECT", schemaVersion: 1, payload: { effectFamily: family, resolution: { mode: "AUTOMATIC", data: {} }, outcomes: [], keywords: [], parameters: {}, compatibility: [{ relation: "TARGETING", allow: ["TOUCH"] }], costContributions: [{ contributionKey: "base", currency: "MP", data: { kind: "FIXED", amount: 10 } }], rules: { construction: { prerequisites: [], stacking: { stackable: false } }, effect: { branch: "SPELL", effectSubfamily: "RESTORATION", targetCategories: ["CREATURE"], resolutionPolicy: "OWN", attackType: null, saveProfile: null, parameters: [], formulas: [], duration: { allowed: ["INSTANT"], default: "INSTANT", sustainEligible: false, manaLockEligible: false }, targetingConversion: null, restrictions: [] } } } as unknown as Record<string, unknown> });
const HEAL = [{ reductionKey: "healing_base_mp", effectFamily: "HEALING", amount: 1 }];
const profileOf = (f: AdvancementFixture): CharacterMechanicalProfile => {
  const built = buildCharacterMechanicalProfile({ bundle: f.bundle, ruleset: f.ruleset, character: { creation: f.creation, level: 1, history: [] } });
  expect(built.issues).toEqual([]);
  return built.profile as CharacterMechanicalProfile;
};
const use = (f: AdvancementFixture, key: string, componentKey: string) => { const d = f.bundle.definitions.find((x) => x.canonicalKey === key)!; return { componentKey, definition: { entityId: d.entityId, entityVersionId: d.entityVersionId } }; };

describe("RULES-WO2 SKILL_BENEFIT version 2 — spellCostReductions: the stored contract", { timeout: TIMEOUT }, () => {
  const stored = (version: number, payload: unknown) => validateStoredProwessDefinition({ entityType: "GENERIC_RULE", structuredData: { prowessDefinition: { schemaVersion: version, systemFamily: "SKILL", definitionKind: "SKILL_BENEFIT", payload } } });
  it("version 2 accepts it (optional); malformed entries are refused; version 1 refuses the field", () => {
    expect(stored(2, benefit("B", "TRAINED", HEAL).payload).ok).toBe(true);
    for (const bad of [[{ reductionKey: "x", effectFamily: "HEAL", amount: 1 }], [{ reductionKey: "x", effectFamily: "HEALING", amount: 0 }], [{ reductionKey: "x", effectFamily: "HEALING", amount: -1 }], [{ reductionKey: "Bad", effectFamily: "HEALING", amount: 1 }], [...HEAL, ...HEAL], [{ ...HEAL[0], appliesTo: "SUSTAIN" }], [{ reductionKey: "x", effectKeyword: "keyword.healing", amount: 1 }]]) expect(stored(2, benefit("B", "TRAINED", bad).payload).ok, JSON.stringify(bad)).toBe(false);
    const { bonuses: _b, ...v1 } = benefit("B", "TRAINED", HEAL).payload as Record<string, unknown>;
    void _b;
    expect(stored(1, v1).ok).toBe(false);
  });
});

describe("RULES-WO2 Skill-benefit spell-cost reduction — matching (W2-G17)", { timeout: TIMEOUT }, () => {
  it("each GRANTED benefit reduces each Effect use of the HEALING family once; other Effects and ungranted benefits add nothing", () => {
    const f = advancementFixture({ extra: [benefit("MED_TRAINED", "TRAINED", HEAL), benefit("MED_SECOND", "TRAINED", HEAL), benefit("MED_MASTER", "MASTER", HEAL), effect("heal", "HEALING"), effect("other", "BUFF")] });
    const profile = profileOf(f);
    const out = skillSpellCostReductionsFor({ bundle: f.bundle, profile, effects: [use(f, "test.rules_wo2.effect.heal", "effect1"), use(f, "test.rules_wo2.effect.other", "effect2"), use(f, "test.rules_wo2.effect.heal", "effect3")] });
    expect(out.map((r) => [r.componentKey, r.benefit.canonicalKey, r.amount]).sort()).toEqual([
      ["effect1", "test.rules_wo2.benefit.med_second", 1],
      ["effect1", "test.rules_wo2.benefit.med_trained", 1],
      ["effect3", "test.rules_wo2.benefit.med_second", 1],
      ["effect3", "test.rules_wo2.benefit.med_trained", 1],
    ]);
  });
  it("a Release without such benefits has none", () => {
    const f = advancementFixture({ extra: [effect("heal", "HEALING")] });
    expect(skillSpellCostReductionsFor({ bundle: f.bundle, profile: profileOf(f), effects: [use(f, "test.rules_wo2.effect.heal", "effect1")] })).toEqual([]);
  });
});
