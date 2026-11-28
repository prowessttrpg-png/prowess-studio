import { describe, expect, it } from "vitest";
import { buildCharacterMechanicalProfile, buildCharacterSheetMechanics, savingThrowChoiceProblem, validateStoredProwessDefinition, type CharacterMechanicalProfile, type SavingThrowChoice } from "./index";
import { advancementFixture, type AdvancementFixture } from "./testing/advancement-fixtures.js";
import { characterFixture, type FixtureRow } from "./testing/character-fixtures.js";

/**
 * RULES-WO2 (W2-G05) — chosen and fixed Saving Throw bonuses of version-2 Skill benefits. One listed Save is a fixed bonus
 * (Awareness: "+1 to Perception Saves", s243); several are a choice the Character records once (Athletics: "choose +1 to
 * Strength, Constitution, or Agility Saves", s225). Each applied bonus is added to that Save's total through the
 * Release's own SAVING_THROW procedure (M4). A pending choice applies nothing. A Release without such bonuses gives
 * exactly the sheet it gave before.
 */
const TIMEOUT = 60_000;
const ATHLETICS = characterFixture().ref("test.m6wo3.skill.athletics");
const benefit = (key: string, rank: string, saves?: unknown[]) => ({
  benefitKey: key, skill: ATHLETICS, minimumRankKey: rank, contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Illustrative.", source: { locators: ["s225"], conflicts: [] }, bonuses: [], ...(saves === undefined ? {} : { savingThrowBonuses: saves }),
});
const row = (key: string, rank: string, saves?: unknown[]): FixtureRow => ({ canonicalKey: `test.rules_wo2.benefit.${key.toLowerCase()}`, definitionKind: "SKILL_BENEFIT", schemaVersion: 2, payload: benefit(key, rank, saves) as unknown as Record<string, unknown> });
const CHOSEN = [{ bonusKey: "save", amount: 1, stats: ["STR", "CON", "AGI"] }];
const FIXED = [{ bonusKey: "perception_save", amount: 1, stats: ["PER"] }];
const stored = (version: number, payload: unknown) => validateStoredProwessDefinition({ entityType: "GENERIC_RULE", structuredData: { prowessDefinition: { schemaVersion: version, systemFamily: "SKILL", definitionKind: "SKILL_BENEFIT", payload } } });
const profileOf = (f: AdvancementFixture): CharacterMechanicalProfile => {
  const built = buildCharacterMechanicalProfile({ bundle: f.bundle, ruleset: f.ruleset, character: { creation: f.creation, level: 1, history: [] } });
  expect(built.issues).toEqual([]);
  return built.profile as CharacterMechanicalProfile;
};
const sheetOf = (f: AdvancementFixture, choices?: SavingThrowChoice[]) => buildCharacterSheetMechanics({ bundle: f.bundle, ruleset: f.ruleset, profile: profileOf(f), ...(choices === undefined ? {} : { savingThrowChoices: choices }) });
const saves = (s: ReturnType<typeof sheetOf>) => Object.fromEntries(s.stats.map((x) => [x.stat, x.savingThrow.value]));
const pin = (f: AdvancementFixture, key: string) => { const d = f.bundle.definitions.find((x) => x.canonicalKey === key)!; return { entityId: d.entityId, entityVersionId: d.entityVersionId }; };

describe("RULES-WO2 SKILL_BENEFIT version 2 — Saving Throw bonuses: the stored contract", { timeout: TIMEOUT }, () => {
  it("version 2 accepts savingThrowBonuses (optional); version 1 refuses the field; malformed entries are refused", () => {
    expect(stored(2, benefit("B", "TRAINED")).ok).toBe(true); // every earlier version-2 benefit reads unchanged
    expect(stored(2, benefit("B", "TRAINED", CHOSEN)).ok).toBe(true);
    expect(stored(2, benefit("B", "TRAINED", FIXED)).ok).toBe(true);
    const { bonuses: _b, ...v1 } = benefit("B", "TRAINED", CHOSEN);
    void _b;
    expect(stored(1, v1).ok).toBe(false);
    for (const bad of [[{ bonusKey: "save", amount: 1, stats: [] }], [{ bonusKey: "save", amount: 1, stats: ["STR", "STR"] }], [{ bonusKey: "save", amount: 1, stats: ["INFLUENCE"] }], [{ bonusKey: "save", amount: 0, stats: ["STR"] }], [{ bonusKey: "save", amount: 1, stats: ["STR"] }, { bonusKey: "save", amount: 1, stats: ["AGI"] }]]) {
      expect(stored(2, benefit("B", "TRAINED", bad)).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("RULES-WO2 Saving Throw bonuses — the sheet calculation (s225, s243)", { timeout: TIMEOUT }, () => {
  const base = advancementFixture();
  it("a fixed bonus: +1 to the Perception Save only, applied without a choice", () => {
    const f = advancementFixture({ extra: [row("AWARENESS_LIKE", "TRAINED", FIXED)] });
    const before = saves(sheetOf(base)), after = sheetOf(f);
    expect(saves(after)).toEqual({ ...before, PER: (before.PER as number) + 1 });
    expect(after.savingThrowBonuses?.bonuses.map((b) => [b.kind, b.stat, b.status, b.amount])).toEqual([["FIXED", "PER", "APPLIED", 1]]);
  });
  it("a choice not yet made is listed and applies nothing; the recorded Save gets +1 and no other Save changes", () => {
    const f = advancementFixture({ extra: [row("ATHLETICS_TRAINED", "TRAINED", CHOSEN)] });
    const before = saves(sheetOf(base));
    const pending = sheetOf(f);
    expect(saves(pending)).toEqual(before);
    expect(pending.savingThrowBonuses?.bonuses.map((b) => [b.kind, b.options, b.stat, b.status])).toEqual([["CHOSEN", ["STR", "AGI", "CON"], null, "CHOICE_NEEDED"]]);
    const chosen = sheetOf(f, [{ benefit: pin(f, "test.rules_wo2.benefit.athletics_trained"), bonusKey: "save", stat: "AGI" }]);
    expect(saves(chosen)).toEqual({ ...before, AGI: (before.AGI as number) + 1 });
    expect(chosen.savingThrowBonuses?.bonuses[0]).toMatchObject({ stat: "AGI", status: "APPLIED" });
    expect(chosen.issues).toEqual([]);
  });
  it("a benefit whose rank is not reached adds nothing; the reached one applies its recorded Save", () => {
    const f = advancementFixture({ extra: [row("ATHLETICS_TRAINED", "TRAINED", CHOSEN), row("ATHLETICS_EXPERT", "EXPERT", CHOSEN)] });
    const s = sheetOf(f, [{ benefit: pin(f, "test.rules_wo2.benefit.athletics_trained"), bonusKey: "save", stat: "STR" }]);
    expect(s.savingThrowBonuses?.bonuses.length).toBe(1); // Expert is not reached by the fixture Character
    expect(saves(s).STR).toBe((saves(sheetOf(base)).STR as number) + 1);
  });
  it("a recorded choice that does not match (a Save the benefit does not offer, another Release's benefit) is reported and never applied", () => {
    const f = advancementFixture({ extra: [row("ATHLETICS_TRAINED", "TRAINED", CHOSEN)] });
    const s = sheetOf(f, [{ benefit: pin(f, "test.rules_wo2.benefit.athletics_trained"), bonusKey: "save", stat: "PER" }, { benefit: { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002" }, bonusKey: "save", stat: "STR" }]);
    expect(saves(s)).toEqual(saves(sheetOf(base)));
    expect(s.savingThrowBonuses?.unmatched.length).toBe(2);
    expect(s.savingThrowBonuses?.bonuses[0]?.status).toBe("CHOICE_NEEDED");
  });
  it("Release isolation: a Release without Saving Throw bonuses gives the identical sheet, with or without recorded choices", () => {
    expect(JSON.stringify(sheetOf(base, [{ benefit: { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002" }, bonusKey: "save", stat: "STR" }]))).toBe(JSON.stringify(sheetOf(base)));
    expect("savingThrowBonuses" in sheetOf(base)).toBe(false);
  });
});

describe("RULES-WO2 Saving Throw bonuses — recording a choice", { timeout: TIMEOUT }, () => {
  it("only a GRANTED choice of the Character's own Release, with a listed Save, once", () => {
    const f = advancementFixture({ extra: [row("ATHLETICS_TRAINED", "TRAINED", CHOSEN), row("AWARENESS_LIKE", "TRAINED", FIXED), row("ATHLETICS_EXPERT", "EXPERT", CHOSEN)] });
    const profile = profileOf(f);
    const t = pin(f, "test.rules_wo2.benefit.athletics_trained");
    const check = (choice: SavingThrowChoice, existing: SavingThrowChoice[] = []) => savingThrowChoiceProblem({ bundle: f.bundle, profile, existing, choice });
    expect(check({ benefit: t, bonusKey: "save", stat: "CON" })).toBeNull();
    expect(check({ benefit: t, bonusKey: "save", stat: "PER" })).toMatch(/one of STR, CON, AGI/);
    expect(check({ benefit: t, bonusKey: "other", stat: "CON" })).toMatch(/no such Saving Throw bonus/);
    expect(check({ benefit: pin(f, "test.rules_wo2.benefit.awareness_like"), bonusKey: "perception_save", stat: "PER" })).toMatch(/fixed Save/);
    expect(check({ benefit: pin(f, "test.rules_wo2.benefit.athletics_expert"), bonusKey: "save", stat: "STR" })).toMatch(/does not have this Skill benefit/);
    expect(check({ benefit: { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002" }, bonusKey: "save", stat: "STR" })).toMatch(/not part of this Character's Release/);
    expect(check({ benefit: t, bonusKey: "save", stat: "STR" }, [{ benefit: t, bonusKey: "save", stat: "CON" }])).toMatch(/already been recorded/);
  });
});
