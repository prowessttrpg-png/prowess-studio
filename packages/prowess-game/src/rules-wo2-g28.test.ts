import { describe, expect, it } from "vitest";
import { createProwessDefinitionBundle, validateStoredProwessDefinition } from "./index";
import type { CharacterMechanicalProfile } from "./character/advancement.js";
import { emptySignatureSpellDraft, evaluateCharacterSignatureSpell, type CharacterSpellSubject, type SignatureSpellDraft } from "./character/signature-spell.js";
import { readEffectRules } from "./definition/effect-payload.js";
import { Problems } from "./internal/problems.js";
import { spellCostCharacter } from "./testing/spell-cost-fixtures.js";
import { signatureSpellFixture } from "./testing/signature-spell-fixtures.js";

/**
 * RULES-WO2 W2-G28 (checkpoint 22) — construction rules the Effect contract could not express, added to SPELL_EFFECT
 * version 2 and checked as M4 requirement steps when the Spell is built:
 *   (a) saveChoice.distinctFrom — the resisting Save may not equal another chosen Save (Saving Throw Distortion, s992 b17);
 *   (b) saveChoice.byParameter — the valid Saves follow a chosen mode (Control Zone, s1106);
 *   (c) a Rounds parameter whose minimum is above 1 (Corrode: "Duration 3 rounds", s998);
 *   (e) durationTier.requirements — a Duration tier needs a Stat (Ongoing Healing: "Combat Duration … Prowess 4+", s923).
 * The world is the M6-WO7 Signature Spell fixture with the Direct Damage identity re-authored as each test Effect.
 */
const TIMEOUT = 60_000;
const f = signatureSpellFixture();
const ref = (key: string) => f.ref(key);
const SIX = ["STR", "AGI", "CON", "PRO", "PER", "RES"];
const debuff = (effect: Record<string, unknown>, costs: unknown[] = [{ contributionKey: "base", currency: "MP", data: { kind: "FIXED", amount: 6 } }, { contributionKey: "rounds", currency: "MP", data: { kind: "PER_UNIT", parameter: "rounds", amount: 4, includedUnits: 1 } }]) => ({
  effectFamily: "DEBUFF", resolution: { mode: "SAVING_THROW", data: {} },
  outcomes: [{ outcomeKey: "SUCCESS", data: { operations: [{ kind: "MODIFY_VALUE", data: { direction: "IMPOSE", target: "DISADVANTAGE", applied: false } }] } }, { outcomeKey: "FAILURE", data: { operations: [{ kind: "NO_EFFECT", data: {} }] } }],
  keywords: ["keyword.damage"], parameters: {}, compatibility: [{ relation: "TARGETING", allow: ["SINGLE_TARGET"] }], costContributions: costs,
  rules: {
    construction: { prerequisites: [{ prerequisiteKey: "SKILL_ARCANA_TRAINED", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: "TRAINED" }], stacking: { stackable: false } },
    effect: { branch: "SPELL", effectSubfamily: "MODIFICATION", targetCategories: ["CREATURE"], resolutionPolicy: "OWN", attackType: null, saveProfile: null, formulas: [], targetingConversion: null, restrictions: [], duration: { allowed: ["ROUNDS"], default: "ROUNDS", sustainEligible: false, manaLockEligible: false }, durationRounds: { parameter: "rounds" }, ...effect },
  },
});
const rounds = (minimum = 1) => ({ parameter: "rounds", kind: "COUNT", minimum, maximum: null, increment: 1, default: null });
const token = (parameter: string, allowed: string[]) => ({ parameter, kind: "TOKEN", allowed, default: null });
const DISTINCT = debuff({ parameters: [rounds(), token("save", ["RES", "PRO", "PER"]), token("affectedSave", SIX)], saveChoice: { parameter: "save", validSaves: ["RES", "PRO", "PER"], distinctFrom: "affectedSave" } });
const MODES = { PUSH: ["STR", "AGI"], LOCK: ["RES", "PER"] };
const BY_MODE = debuff({ parameters: [rounds(), token("save", ["STR", "AGI", "RES", "PER"]), token("mode", ["PUSH", "LOCK"])], saveChoice: { parameter: "save", validSaves: ["STR", "AGI", "RES", "PER"], byParameter: { parameter: "mode", saves: MODES } } });
const THREE_ROUNDS = debuff({ parameters: [rounds(3), token("save", ["CON"])], saveChoice: { parameter: "save", validSaves: ["CON"] } }, [{ contributionKey: "base", currency: "MP", data: { kind: "FIXED", amount: 8 } }, { contributionKey: "rounds", currency: "MP", data: { kind: "PER_UNIT", parameter: "rounds", amount: 3, includedUnits: 3 } }]);
const TIER = debuff({ parameters: [rounds(), token("save", ["CON"]), token("tier", ["ROUNDS"])], saveChoice: { parameter: "save", validSaves: ["CON"] }, durationTier: { parameter: "tier", requirements: { ROUNDS: { stat: "PRO", minimum: 5 } } } }, [{ contributionKey: "base", currency: "MP", data: { kind: "FIXED", amount: 6 } }, { contributionKey: "tier", currency: "MP", data: { kind: "PER_SELECTION", parameter: "tier", amounts: { ROUNDS: 0 } } }, { contributionKey: "rounds", currency: "MP", data: { kind: "PER_UNIT", parameter: "rounds", amount: 4, includedUnits: 1 } }]);

const stored = (payload: unknown, schemaVersion = 2) => validateStoredProwessDefinition({ entityType: "SPELL_EFFECT", structuredData: { prowessDefinition: { schemaVersion, systemFamily: "SPELL", definitionKind: "SPELL_EFFECT", payload } } });
function world(effect: Record<string, unknown>) {
  const definitions = f.bundle.definitions.map((d) => (d.canonicalKey === "spell.effect.direct_damage" ? { ...d, schemaVersion: 2, payload: effect } : d));
  const built = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions: definitions as never });
  if (!built.ok) throw new Error(JSON.stringify(built.problems, null, 2));
  return built.value;
}
const subject: CharacterSpellSubject = { kind: "CHARACTER_SIGNATURE_SPELL", characterId: "00000000-0000-4000-8000-0000000c0002", signatureAbilityId: null, revisionNumber: null };
const draft = (parameters: Record<string, unknown>, roundCount: number): SignatureSpellDraft => ({
  ...emptySignatureSpellDraft("Test"), authority: "ARCANE_AUTHORITY",
  targeting: { definition: ref("spell.targeting.single_target"), parameters: {} },
  effects: [{ componentKey: "effect1", order: 1, definition: ref("spell.effect.direct_damage"), parameters }],
  duration: { definition: ref("spell.duration.rounds"), parameters: { rounds: roundCount } },
} as SignatureSpellDraft);
function evaluate(effect: Record<string, unknown>, parameters: Record<string, unknown>, roundCount = 1, pro = 4) {
  const character = spellCostCharacter(pro);
  const request = (f as unknown as { request: (k: string, c: object) => { keywords: unknown; ruleset: unknown } }).request("fixture.spell.simple", character);
  return evaluateCharacterSignatureSpell({ bundle: world(effect), ruleset: request.ruleset, profile: { constructionContext: character } as unknown as CharacterMechanicalProfile, keywords: request.keywords, draft: draft(parameters, roundCount), usedSlots: 0, subject });
}
const issues = (e: ReturnType<typeof evaluate>) => JSON.stringify(e.issues);

describe("W2-G28 — the stored contract", { timeout: TIMEOUT }, () => {
  it.each([["distinctFrom", DISTINCT], ["byParameter", BY_MODE], ["a Rounds minimum of 3", THREE_ROUNDS], ["a Duration tier requirement", TIER]])("version 2 accepts %s", (_l, payload) => {
    const out = stored(payload);
    expect(out.ok ? "ok" : JSON.stringify(out.problems)).toBe("ok");
  });
  it("the version-1 Effect reading refuses them (no earlier Effect carries them)", () => {
    for (const payload of [DISTINCT, BY_MODE, TIER]) { const p = new Problems(); expect(readEffectRules(payload.rules.effect, "DEBUFF", "SPELL", payload.resolution as never, ["rules", "effect"], p, 1)).toBeNull(); }
  });
  it.each([
    ["distinctFrom naming the Save itself", { ...DISTINCT.rules.effect, saveChoice: { parameter: "save", validSaves: ["RES", "PRO", "PER"], distinctFrom: "save" } }],
    ["distinctFrom naming an unknown parameter", { ...DISTINCT.rules.effect, saveChoice: { parameter: "save", validSaves: ["RES", "PRO", "PER"], distinctFrom: "missing" } }],
    ["byParameter missing a mode", { ...BY_MODE.rules.effect, saveChoice: { parameter: "save", validSaves: ["STR", "AGI", "RES", "PER"], byParameter: { parameter: "mode", saves: { PUSH: ["STR"] } } } }],
    ["byParameter with a Save outside validSaves", { ...BY_MODE.rules.effect, saveChoice: { parameter: "save", validSaves: ["STR", "AGI", "RES", "PER"], byParameter: { parameter: "mode", saves: { PUSH: ["STR", "CON"], LOCK: ["RES", "PER", "AGI"] } } } }],
    ["byParameter not covering validSaves", { ...BY_MODE.rules.effect, saveChoice: { parameter: "save", validSaves: ["STR", "AGI", "RES", "PER"], byParameter: { parameter: "mode", saves: { PUSH: ["STR"], LOCK: ["RES"] } } } }],
    ["a Rounds minimum of 0", { ...THREE_ROUNDS.rules.effect, parameters: [rounds(0), token("save", ["CON"])] }],
    ["a tier requirement for a Duration the Effect does not allow", { ...TIER.rules.effect, durationTier: { parameter: "tier", requirements: { MISSION: { stat: "PRO", minimum: 7 } } } }],
    ["a tier requirement with no minimum", { ...TIER.rules.effect, durationTier: { parameter: "tier", requirements: { ROUNDS: { stat: "PRO" } } } }],
  ])("refuses %s", (_l, effect) => {
    const base = _l.startsWith("distinct") ? DISTINCT : _l.startsWith("byParameter") ? BY_MODE : _l.startsWith("a Rounds") ? THREE_ROUNDS : TIER;
    expect(stored({ ...base, rules: { ...base.rules, effect } }).ok).toBe(false);
  });
});

describe("W2-G28 — checked when the Spell is built", { timeout: TIMEOUT }, () => {
  it("(a) the resisting Save may not equal the affected Save; a different pair builds", () => {
    const same = evaluate(DISTINCT, { save: "RES", affectedSave: "RES" });
    expect(same.state).toBe("INVALID");
    expect(issues(same)).toMatch(/distinct_from\.affectedSave/);
    expect(evaluate(DISTINCT, { save: "RES", affectedSave: "AGI" }).state).toBe("VALID");
  });
  it("(b) the chosen Save must be in the chosen mode's list", () => {
    const wrong = evaluate(BY_MODE, { save: "RES", mode: "PUSH" });
    expect(wrong.state).toBe("INVALID");
    expect(issues(wrong)).toMatch(/valid_for\.mode/);
    expect(evaluate(BY_MODE, { save: "STR", mode: "PUSH" }).state).toBe("VALID");
    expect(evaluate(BY_MODE, { save: "RES", mode: "LOCK" }).state).toBe("VALID");
  });
  it("(c) a 3-round base Duration refuses 2 rounds and prices 3 and 4 rounds from the included 3", () => {
    expect(evaluate(THREE_ROUNDS, { save: "CON" }, 2).state).toBe("INVALID");
    const three = evaluate(THREE_ROUNDS, { save: "CON" }, 3), four = evaluate(THREE_ROUNDS, { save: "CON" }, 4);
    expect([three.state, three.cost!.finalMpCost, four.cost!.finalMpCost]).toEqual(["VALID", 8 + 3, 8 + 3 + 3]);
  });
  it("(e) a Duration tier's Stat requirement: Prowess 4 is refused, Prowess 5 builds", () => {
    const low = evaluate(TIER, { save: "CON" }, 1, 4);
    expect(low.state).toBe("INVALID");
    expect(issues(low)).toMatch(/duration_tier\.ROUNDS\.PRO\.minimum/);
    expect(evaluate(TIER, { save: "CON" }, 1, 5).state).toBe("VALID");
  });
});
