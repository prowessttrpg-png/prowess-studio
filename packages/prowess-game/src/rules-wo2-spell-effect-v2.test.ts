import { describe, expect, it } from "vitest";
import { createProwessDefinitionBundle, validateStoredProwessDefinition } from "./index";
import type { CharacterMechanicalProfile } from "./character/advancement.js";
import { emptySignatureSpellDraft, evaluateCharacterSignatureSpell, type CharacterSpellSubject, type SignatureSpellDraft } from "./character/signature-spell.js";
import { spellCostCharacter } from "./testing/spell-cost-fixtures.js";
import { signatureSpellFixture } from "./testing/signature-spell-fixtures.js";

/**
 * RULES-WO2 (B3) — SPELL_EFFECT version 2: the construction-time Attack / Save choice (s838, s842 b11–b14), the explicit
 * success / failure damage outcomes in the shared Damage outcome vocabulary (s839–s840), the governed default Damage Type
 * with its Keyword and Trait conversion (s835–s836), and Affinity access by rank (s842 t2). Version 1 reads as before.
 * The world is the M6-WO7 Signature Spell test fixture; only the Direct Damage Effect is re-authored as version 2.
 */
const TIMEOUT = 60_000;
const f = signatureSpellFixture();
const ref = (key: string) => f.ref(key);
// The fixture's Keyword catalog has no Bludgeoning Keyword; keyword.direct_damage stands in as the default Damage Type
// Keyword here (any exact Keyword identity of the catalog works the same way).
const DAMAGE_KEYWORD = "keyword.direct_damage";
const SAVES = ["STR", "AGI", "CON", "PRO", "PER", "RES"];
const v2Payload = (over: Record<string, unknown> = {}) => ({
  effectFamily: "DAMAGE",
  resolution: null,
  outcomes: [],
  keywords: ["keyword.damage", DAMAGE_KEYWORD],
  parameters: {},
  compatibility: [{ relation: "TARGETING", allow: ["SINGLE_TARGET", "TOUCH", "PROJECTILE"] }],
  costContributions: [{ contributionKey: "effect.damage.dice", currency: "MP", data: { kind: "PER_UNIT", parameter: "dice", amount: 4, includedUnits: 0 } }],
  rules: {
    construction: { prerequisites: [{ prerequisiteKey: "SKILL_ARCANA_TRAINED", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: "TRAINED" }], affinityAccess: [{ affinity: ref("affinity.evocation"), minimumRank: "TRAINED" }, { affinity: ref("affinity.manipulation"), minimumRank: "EXPERT" }] },
    effect: {
      branch: "SPELL", effectSubfamily: "DIRECT", targetCategories: ["CREATURE", "OBJECT"], resolutionPolicy: "OWN", attackType: null, saveProfile: null,
      parameters: [
        { parameter: "dice", kind: "COUNT", minimum: 1, maximum: { kind: "STAT", stat: "PRO" }, increment: 1, default: 1 },
        { parameter: "resolution", kind: "TOKEN", allowed: ["ATTACK_ROLL", "SAVING_THROW"], default: null },
        { parameter: "save", kind: "TOKEN", allowed: SAVES, default: null },
      ],
      formulas: [], duration: { allowed: ["INSTANT"], default: "INSTANT", sustainEligible: false, manaLockEligible: false }, targetingConversion: null, restrictions: [],
      resolutionChoice: { parameter: "resolution", attack: { attackType: "ABILITY_ATTACK" }, save: { validSaves: SAVES, parameter: "save" } },
      damage: { diceParameter: "dice", damageType: { default: "BLUDGEONING", keyword: DAMAGE_KEYWORD, conversion: "DAMAGE_TYPE_TRAIT" }, outcomes: { ATTACK_ROLL: { SUCCESS: "FULL", FAILURE: "NO_DAMAGE" }, SAVING_THROW: { SUCCESS: "FULL", FAILURE: "HALF" } } },
    },
  },
  ...over,
});
const validate = (schemaVersion: number, payload: unknown) => validateStoredProwessDefinition({ entityType: "SPELL_EFFECT", structuredData: { prowessDefinition: { schemaVersion, systemFamily: "SPELL", definitionKind: "SPELL_EFFECT", payload } } });
const messages = (o: ReturnType<typeof validate>) => (o.ok ? [] : o.problems.map((q) => `${q.path} ${q.message}`));

/** The fixture world with Direct Damage re-authored as version 2 (same exact identity), optional extra access on components. */
function world(effect: Record<string, unknown> = v2Payload(), access: string[] = []) {
  const withAccess = (payload: Record<string, unknown>) => {
    if (access.length === 0) return payload;
    const rules = payload.rules as Record<string, unknown>;
    const c = (rules.construction ?? { prerequisites: [], stacking: { stackable: false } }) as Record<string, unknown>;
    return { ...payload, rules: { ...rules, construction: { ...c, affinityAccess: [...((c.affinityAccess as unknown[]) ?? []), ...access.map(ref)] } } };
  };
  const definitions = f.bundle.definitions.map((d) =>
    d.canonicalKey === "spell.effect.direct_damage" ? { ...d, schemaVersion: 2, payload: effect } : ["spell.targeting.single_target", "spell.duration.instant"].includes(d.canonicalKey) ? { ...d, payload: withAccess(d.payload as Record<string, unknown>) } : d,
  );
  const built = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions: definitions as never });
  if (!built.ok) throw new Error(JSON.stringify(built.problems, null, 2));
  return built.value;
}
const subject: CharacterSpellSubject = { kind: "CHARACTER_SIGNATURE_SPELL", characterId: "00000000-0000-4000-8000-0000000c0002", signatureAbilityId: null, revisionNumber: null };
function draft(parameters: Record<string, unknown>, extra: Partial<SignatureSpellDraft> = {}): SignatureSpellDraft {
  return {
    ...emptySignatureSpellDraft("Raw Mana Bolt"),
    authority: "ARCANE_AUTHORITY",
    targeting: { definition: ref("spell.targeting.single_target"), parameters: {} },
    effects: [{ componentKey: "effect1", order: 1, definition: ref("spell.effect.direct_damage"), parameters }],
    duration: { definition: ref("spell.duration.instant"), parameters: {} },
    ...extra,
  } as SignatureSpellDraft;
}
function evaluate(bundle: ReturnType<typeof world>, d: SignatureSpellDraft, character: object = spellCostCharacter(4)) {
  const request = (f as unknown as { request: (k: string, c: object) => { keywords: unknown; ruleset: unknown } }).request("fixture.spell.simple", character);
  return evaluateCharacterSignatureSpell({ bundle, ruleset: request.ruleset, profile: { constructionContext: character } as unknown as CharacterMechanicalProfile, keywords: request.keywords, draft: d, usedSlots: 0, subject });
}
const bundle = world();

describe("RULES-WO2 SPELL_EFFECT version 2 — the stored contract", { timeout: TIMEOUT }, () => {
  it("the version-2 Direct Damage payload is accepted; a version-1 Effect carrying the version-2 fields does not compile", () => {
    expect(messages(validate(2, v2Payload()))).toEqual([]);
    // Version 1 stays structure-only when stored (unchanged); its executable reader refuses the version-2 fields.
    const asV1 = createProwessDefinitionBundle({ ruleset: f.ruleset, definitions: f.bundle.definitions.map((d) => (d.canonicalKey === "spell.effect.direct_damage" ? { ...d, payload: v2Payload() } : d)) as never });
    if (!asV1.ok) throw new Error(JSON.stringify(asV1.problems));
    const a = evaluate(asV1.value, draft({ dice: 1, resolution: "ATTACK_ROLL" }));
    expect(a.state).toBe("INVALID");
    expect(JSON.stringify(a.issues)).toMatch(/resolutionChoice|damage/);
  });
  it("version 1 Effects read exactly as before (no new checks)", () => {
    const shipped = f.bundle.definitions.find((d) => d.canonicalKey === "spell.effect.direct_damage")!;
    expect(shipped.schemaVersion).toBe(1);
    expect(messages(validate(1, JSON.parse(JSON.stringify(shipped.payload))))).toEqual([]);
  });
  it("a version-2 Effect that uses no version-2 rule validates exactly like version 1 (an unfinished draft is not refused for it)", () => {
    const shipped = f.bundle.definitions.find((d) => d.canonicalKey === "spell.effect.direct_damage")!;
    const plain = JSON.parse(JSON.stringify(shipped.payload));
    expect(messages(validate(2, plain))).toEqual(messages(validate(1, plain)));
    // An incomplete Saving Throw Effect with no Saves yet: version 1 and version 2 give the same (structural) answer.
    const draftLike = { ...plain, resolution: { mode: "SAVING_THROW", data: {} }, rules: { ...plain.rules, effect: { ...plain.rules.effect, attackType: null, saveProfile: { validSaves: [], selectionPolicy: "" }, duration: { allowed: [], default: null, sustainEligible: false, manaLockEligible: false } } } };
    expect(messages(validate(2, draftLike))).toEqual(messages(validate(1, draftLike)));
  });
  it("refuses a chosen resolution with its own resolution, attack type or a default choice", () => {
    expect(messages(validate(2, v2Payload({ resolution: { mode: "ATTACK_ROLL", data: {} } }))).join()).toMatch(/resolution unset/);
    const rules = v2Payload().rules as { effect: Record<string, unknown> };
    const withDefault = { ...rules, effect: { ...rules.effect, parameters: (rules.effect.parameters as Array<Record<string, unknown>>).map((q) => (q.parameter === "resolution" ? { ...q, default: "ATTACK_ROLL" } : q)) } };
    expect(messages(validate(2, v2Payload({ rules: withDefault }))).join()).toMatch(/no default/);
    const typed = { ...rules, effect: { ...rules.effect, attackType: "ABILITY_ATTACK" } };
    expect(messages(validate(2, v2Payload({ rules: typed }))).join()).toMatch(/attack type and Saves itself|attackType only on ATTACK_ROLL/);
  });
  it("damage outcomes are derived: authored outcomes, a missing Damage Type Keyword or an unknown Damage Type are refused", () => {
    expect(messages(validate(2, v2Payload({ outcomes: [{ outcomeKey: "SUCCESS", data: { operations: [{ kind: "NO_EFFECT", data: {} }] } }] }))).join()).toMatch(/derives its success and failure outcomes/);
    expect(messages(validate(2, v2Payload({ keywords: ["keyword.damage"] }))).join()).toMatch(/default Damage Type Keyword/);
    const rules = v2Payload().rules as { effect: { damage: Record<string, unknown> } };
    const bad = { ...rules, effect: { ...rules.effect, damage: { ...rules.effect.damage, damageType: { default: "RADIANT", keyword: DAMAGE_KEYWORD, conversion: "DAMAGE_TYPE_TRAIT" } } } };
    expect(messages(validate(2, v2Payload({ rules: bad }))).join()).toMatch(/default Damage Type/);
    const half = { ...rules, effect: { ...rules.effect, damage: { ...rules.effect.damage, outcomes: { ATTACK_ROLL: { SUCCESS: "FULL", FAILURE: "NO_DAMAGE" } } } } };
    expect(messages(validate(2, v2Payload({ rules: half }))).length).toBeGreaterThan(0); // both chosen resolutions need outcomes
  });
  it("ranked Affinity access names an owned rank, once per Affinity", () => {
    const rules = v2Payload().rules as { construction: Record<string, unknown> };
    const none = { ...rules, construction: { ...rules.construction, affinityAccess: [{ affinity: ref("affinity.evocation"), minimumRank: "NONE" }] } };
    expect(messages(validate(2, v2Payload({ rules: none }))).join()).toMatch(/owned rank/);
    const twice = { ...rules, construction: { ...rules.construction, affinityAccess: [ref("affinity.evocation"), { affinity: ref("affinity.evocation"), minimumRank: "EXPERT" }] } };
    expect(messages(validate(2, v2Payload({ rules: twice }))).join()).toMatch(/listed once/);
  });
});

describe("RULES-WO2 SPELL_EFFECT version 2 — a built Spell", { timeout: TIMEOUT }, () => {
  it("an Attack Roll Spell: 2 dice × 4 MP + Single Target 3 MP; hit = full damage, miss = no damage; nothing is applied", () => {
    const a = evaluate(bundle, draft({ dice: 2, resolution: "ATTACK_ROLL" }));
    expect(a.state).toBe("VALID");
    expect(a.cost!.finalMpCost).toBe(2 * 4 + 3);
    const e = a.authored!.effects[0]!.result;
    expect([e.resolution, e.attackType, e.validSaves]).toEqual(["ATTACK_ROLL", "ABILITY_ATTACK", []]);
    expect(e.outcomes.map((o) => [o.outcomeKey, o.operations[0]!.kind, (o.operations[0]!.data as { amount: string }).amount, (o.operations[0]!.data as { applied: boolean }).applied])).toEqual([["SUCCESS", "DAMAGE", "FULL", false], ["FAILURE", "DAMAGE", "NO_DAMAGE", false]]);
    expect(e.damage).toMatchObject({ dice: 2, damageType: "BLUDGEONING", keyword: DAMAGE_KEYWORD, convertedBy: null });
    expect(e.resolutionChoice).toMatchObject({ chosen: "ATTACK_ROLL", chosenSave: null });
  });
  it("a Saving Throw Spell with the chosen Save: the Save is fixed; failed Save = full, successful Save = half", () => {
    const a = evaluate(bundle, draft({ dice: 1, resolution: "SAVING_THROW", save: "AGI" }));
    expect(a.state).toBe("VALID");
    expect(a.cost!.finalMpCost).toBe(4 + 3);
    const e = a.authored!.effects[0]!.result;
    expect([e.resolution, e.attackType, e.validSaves, e.saveSelectionPolicy]).toEqual(["SAVING_THROW", null, ["AGI"], "FIXED"]);
    expect(e.outcomes.map((o) => [o.outcomeKey, (o.operations[0]!.data as { amount: string }).amount])).toEqual([["SUCCESS", "FULL"], ["FAILURE", "HALF"]]);
  });
  it("an open choice is an incomplete Effect, named — never a default resolution or Save", () => {
    const open = evaluate(bundle, draft({ dice: 1 }));
    expect(open.state).toBe("INVALID");
    expect(open.authored!.effects[0]!.result.problems).toContain("resolution.choice");
    const noSave = evaluate(bundle, draft({ dice: 1, resolution: "SAVING_THROW" }));
    expect(noSave.state).toBe("INVALID");
    expect(noSave.authored!.effects[0]!.result.problems).toContain("resolution.save_choice");
  });
  it("dice above the caster's Prowess are refused (s834); the Arcana Trained prerequisite is checked", () => {
    expect(evaluate(bundle, draft({ dice: 5, resolution: "ATTACK_ROLL" })).state).toBe("INVALID");
    const untrained = evaluate(bundle, draft({ dice: 1, resolution: "ATTACK_ROLL" }), { ...spellCostCharacter(4), skillRanks: {} });
    expect(untrained.state).not.toBe("VALID");
  });
});

describe("RULES-WO2 SPELL_EFFECT version 2 — the governed Damage Type (s835–s836)", { timeout: TIMEOUT }, () => {
  const converting = (damageType: string) => draft({ dice: 1, resolution: "ATTACK_ROLL" }, { traits: [{ componentKey: "trait1", order: 1, definition: ref("fixture.trait.spell"), parameters: { damageType }, appliesTo: { scope: "EFFECT_SPECIFIC", componentKey: "effect1" } }] } as Partial<SignatureSpellDraft>);
  it("a Damage Type Trait converts the default Bludgeoning to its shared Damage Type; the default Keyword is replaced", () => {
    const a = evaluate(bundle, converting("FIRE"));
    const e = a.authored!.effects[0]!.result;
    expect(e.damage).toMatchObject({ damageType: "FIRE", keyword: null, convertedBy: "trait1" });
    expect(e.keywords.map((k) => k.canonicalKey)).not.toContain(DAMAGE_KEYWORD);
    expect(e.outcomes.every((o) => (o.operations[0]!.data as { damageType: string }).damageType === "FIRE")).toBe(true);
  });
  it("a conversion outside the shared Damage Types (the fixture's ICE) is refused, never a new vocabulary", () => {
    const a = evaluate(bundle, converting("ICE"));
    expect(a.state).toBe("INVALID");
    expect(JSON.stringify(a.issues)).toMatch(/shared Damage Types/);
  });
});

describe("RULES-WO2 SPELL_EFFECT version 2 — Affinity access by rank", { timeout: TIMEOUT }, () => {
  const affinityDraft = (affinity: string) => draft({ dice: 1, resolution: "ATTACK_ROLL" }, { authority: "AFFINITY_AUTHORITY", affinity: ref(affinity) } as Partial<SignatureSpellDraft>);
  // Keywords no Manipulation Strength or Weakness matches, so only the ranked native access can grant it.
  const ranked = world(v2Payload({ keywords: [DAMAGE_KEYWORD] }), ["affinity.manipulation", "affinity.evocation"]);
  const access = (a: ReturnType<typeof evaluate>) => a.authored!.construction.affinityAccess.find((x) => x.componentKey === "effect1")!.satisfied;
  it("Manipulation (native access from Expert): refused at Trained, granted at Expert", () => {
    expect(access(evaluate(ranked, affinityDraft("affinity.manipulation"), spellCostCharacter(4, [ref("affinity.manipulation"), "TRAINED"])))).toBe(false);
    expect(access(evaluate(ranked, affinityDraft("affinity.manipulation"), spellCostCharacter(4, [ref("affinity.manipulation"), "EXPERT"])))).toBe(true);
  });
  it("Evocation (native access from Trained) is granted at Trained", () => {
    expect(access(evaluate(ranked, affinityDraft("affinity.evocation"), spellCostCharacter(4, [ref("affinity.evocation"), "TRAINED"])))).toBe(true);
  });
  // Owner decision W2-C29 (checkpoint 19): "keep the stated Affinity rank requirements" — a listed Affinity's stated rank
  // applies even when the Effect's Keyword matches that Affinity's Strength (here keyword.direct_damage, Evocation's).
  // Owner decision W2-C31 option (a) (checkpoint 20): with a Native Affinity Access table, an UNLISTED governing Affinity
  // gains no access through its Strength (here keyword.direct_damage, Evocation's) or a Weakness; they set only the price.
  it("an unlisted Affinity gains no access through a Strength match when the Effect has a Native Affinity Access table (W2-C31)", () => {
    const manipulationOnly = (c: Record<string, unknown>) => ({ ...c, affinityAccess: [{ affinity: ref("affinity.manipulation"), minimumRank: "EXPERT" }] });
    const p = v2Payload() as { rules: { construction: Record<string, unknown> } };
    const table = world(v2Payload({ rules: { ...p.rules, construction: manipulationOnly(p.rules.construction) } }), ["affinity.evocation", "affinity.manipulation"]);
    for (const rank of ["TRAINED", "EXPERT", "MASTER"]) expect(access(evaluate(table, affinityDraft("affinity.evocation"), spellCostCharacter(4, [ref("affinity.evocation"), rank]))), rank).toBe(false);
    expect(access(evaluate(table, affinityDraft("affinity.manipulation"), spellCostCharacter(4, [ref("affinity.manipulation"), "EXPERT"])))).toBe(true);
    // Arcane Authority is unaffected (no Affinity access step): the Arcana-Trained caster still builds it.
    expect(evaluate(table, draft({ dice: 1, resolution: "ATTACK_ROLL" })).state).toBe("VALID");
  });
  it("a listed Affinity's stated rank is kept even when its Strength matches the Effect (W2-C29)", () => {
    const expert = (c: Record<string, unknown>) => ({ ...c, affinityAccess: [{ affinity: ref("affinity.evocation"), minimumRank: "EXPERT" }] });
    const p = v2Payload() as { rules: { construction: Record<string, unknown> } };
    const strengthRanked = world(v2Payload({ rules: { ...p.rules, construction: expert(p.rules.construction) } }), ["affinity.evocation"]);
    expect(access(evaluate(strengthRanked, affinityDraft("affinity.evocation"), spellCostCharacter(4, [ref("affinity.evocation"), "TRAINED"])))).toBe(false);
    expect(access(evaluate(strengthRanked, affinityDraft("affinity.evocation"), spellCostCharacter(4, [ref("affinity.evocation"), "EXPERT"])))).toBe(true);
  });
});
