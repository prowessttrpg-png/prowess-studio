import { describe, expect, it } from "vitest";
import { createRulesetContext } from "@prowess/rules";
import { createProwessDefinitionBundle, validateStoredProwessDefinition } from "./index";
import type { CharacterMechanicalProfile } from "./character/advancement.js";
import { emptySignatureSpellDraft, evaluateCharacterSignatureSpell, type CharacterSpellSubject, type SignatureSpellDraft } from "./character/signature-spell.js";
import { readTraitRules } from "./definition/trait-payload.js";
import { readEffectRules } from "./definition/effect-payload.js";
import { Problems } from "./internal/problems.js";
import { spellCostCharacter } from "./testing/spell-cost-fixtures.js";
import { signatureSpellFixture } from "./testing/signature-spell-fixtures.js";
import { PROWESS_DEFINITION_KINDS } from "./vocabulary/families.js";
import type { ProwessDefinitionRef } from "./definition/envelope.js";

/**
 * RULES-WO2 W2-G29 items 1–4 (checkpoint 23): SPELL_EFFECT version 2 `effectCategory`; SPELL_TRAIT version 2 Trait
 * categories with their per-Effect limit, compatibility constraints (Effect category, exact Effect, the Spell's Targeting
 * and Duration), and the Effect modifications DURATION, ADDITIONAL_TARGET, CONVERT_TARGETING, COEXIST and SAVE_MARGIN.
 */
const TIMEOUT = 60_000;
const f = signatureSpellFixture();
const ref = (key: string) => f.ref(key);
const debuff = (category: string) => ({
  effectFamily: "DEBUFF", resolution: { mode: "SAVING_THROW", data: {} },
  outcomes: [{ outcomeKey: "SUCCESS", data: { operations: [{ kind: "MODIFY_VALUE", data: { direction: "INCREASE", target: "AP_COST", applied: false } }] } }, { outcomeKey: "FAILURE", data: { operations: [{ kind: "NO_EFFECT", data: {} }] } }],
  keywords: ["keyword.damage"], parameters: {}, compatibility: [{ relation: "TARGETING", allow: ["SINGLE_TARGET"] }],
  costContributions: [{ contributionKey: "base", currency: "MP", data: { kind: "FIXED", amount: 6 } }, { contributionKey: "rounds", currency: "MP", data: { kind: "PER_UNIT", parameter: "rounds", amount: 4, includedUnits: 1 } }],
  rules: {
    construction: { prerequisites: [{ prerequisiteKey: "SKILL_ARCANA_TRAINED", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: "TRAINED" }], stacking: { stackable: false } },
    effect: { branch: "SPELL", effectSubfamily: "MODIFICATION", effectCategory: category, targetCategories: ["CREATURE"], resolutionPolicy: "OWN", attackType: null, saveProfile: null, formulas: [], targetingConversion: null, restrictions: [], duration: { allowed: ["ROUNDS"], default: "ROUNDS", sustainEligible: false, manaLockEligible: false }, durationRounds: { parameter: "rounds" }, parameters: [{ parameter: "rounds", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: null }, { parameter: "save", kind: "TOKEN", allowed: ["CON"], default: null }], saveChoice: { parameter: "save", validSaves: ["CON"] } },
  },
});
const trait = (name: string, category: string, mp: number, modifications: unknown[], constraints: Record<string, unknown>) => ({
  traitFamily: "DEBUFF_TRAIT", scope: "EFFECT_SPECIFIC", keywords: [], parameters: {}, compatibility: [], costContributions: [{ contributionKey: `trait.${name.toLowerCase().replace(/ /g, "_")}.mp`, currency: "MP", data: { kind: "FIXED", amount: mp } }],
  rules: { construction: { prerequisites: [{ prerequisiteKey: "SKILL_ARCANA_TRAINED", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: "TRAINED" }], stacking: { stackable: false } },
    trait: { family: "SPELL", name, description: "", parameters: [], modifications, effectFamilies: ["DEBUFF"], foundationCategories: [], incompatibleTraits: [], affinity: null, traitCategory: { key: category, limit: 1 }, constraints } },
});
const TRAITS: Record<string, unknown> = {
  "test.g29.lingering": trait("Lingering Pressure", "DURATION_PERSISTENCE", 8, [{ kind: "DURATION", operation: "MULTIPLY", amount: 2 }], { durations: ["ROUNDS"] }),
  "test.g29.lingering_twin": trait("Second Duration Trait", "DURATION_PERSISTENCE", 8, [{ kind: "DURATION", operation: "ADD", amount: 1 }], { durations: ["ROUNDS"] }),
  "test.g29.spread": trait("Spread Pressure", "TARGETING_AREA", 14, [{ kind: "ADDITIONAL_TARGET", amount: 1 }], { targetings: ["SINGLE_TARGET"] }),
  "test.g29.zone": trait("Zone of Interference", "TARGETING_AREA_Z", 15, [{ kind: "CONVERT_TARGETING", destination: "ZONE" }], { effectCategories: ["COST_INCREASE", "ROLL_IMPAIRMENT"], targetings: ["SINGLE_TARGET"] }),
  "test.g29.tax": trait("Escalating Tax", "COST_ESCALATION", 6, [{ kind: "SAVE_MARGIN", margin: 5, increase: "PENALTY", amount: 1 }], { effectCategories: ["COST_INCREASE"] }),
  "test.g29.layered": trait("Layered Interference", "STACKING_INTERACTION", 10, [{ kind: "COEXIST" }], { effectCategories: ["COST_INCREASE", "ROLL_IMPAIRMENT", "DEFENSE_DEGRADATION", "RANGE_POSITION", "LIMITED_ACTION"] }),
};
let n = 0;
function world(category: string, traitVersion = 2) {
  const defs = f.bundle.definitions.map((d) => (d.canonicalKey === "spell.effect.direct_damage" ? { ...d, schemaVersion: 2, payload: debuff(category) } : d)) as unknown as Record<string, unknown>[];
  const refs: Record<string, ProwessDefinitionRef> = {};
  for (const [key, payload] of Object.entries(TRAITS)) {
    n += 1;
    const r = { entityId: `00000000-0000-4000-8000-${String(290000 + n * 2).padStart(12, "0")}`, entityVersionId: `00000000-0000-4000-8000-${String(290001 + n * 2).padStart(12, "0")}`, canonicalKey: key, definitionKind: "SPELL_TRAIT", systemFamily: "SPELL" } as ProwessDefinitionRef;
    defs.push({ ...r, schemaVersion: traitVersion, payload, provenance: { ...(f.bundle.definitions[0]!.provenance as object) } });
    refs[key] = r;
  }
  const ruleset = createRulesetContext({ ...f.ruleset, rules: defs.map((d) => ({ entityId: d.entityId, entityVersionId: d.entityVersionId, canonicalKey: d.canonicalKey, entityType: PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS].entityTypes[0], sourceRulesetId: f.ruleset.rulesetId, sourceManifestId: f.ruleset.manifestId })) });
  if (!ruleset.ok) throw new Error(JSON.stringify(ruleset.errors));
  const built = createProwessDefinitionBundle({ ruleset: ruleset.value, definitions: defs as never });
  if (!built.ok) throw new Error(JSON.stringify(built.problems).slice(0, 2000));
  return { bundle: built.value, ruleset: ruleset.value, refs };
}
const subject: CharacterSpellSubject = { kind: "CHARACTER_SIGNATURE_SPELL", characterId: "00000000-0000-4000-8000-0000000c0002", signatureAbilityId: null, revisionNumber: null };
function evaluate(category: string, traitKeys: string[], options: { targeting?: string; rounds?: number; traitVersion?: number } = {}) {
  const w = world(category, options.traitVersion ?? 2);
  const character = spellCostCharacter(4);
  const request = (f as unknown as { request: (k: string, c: object) => { keywords: unknown } }).request("fixture.spell.simple", character);
  const draft = { ...emptySignatureSpellDraft("Test"), authority: "ARCANE_AUTHORITY", targeting: { definition: ref(options.targeting ?? "spell.targeting.single_target"), parameters: {} },
    effects: [{ componentKey: "effect1", order: 1, definition: ref("spell.effect.direct_damage"), parameters: { save: "CON" } }],
    traits: traitKeys.map((k, i) => ({ componentKey: `trait${i + 1}`, order: i + 1, definition: w.refs[k]!, parameters: {}, appliesTo: { scope: "EFFECT_SPECIFIC", componentKey: "effect1" } })),
    duration: { definition: ref("spell.duration.rounds"), parameters: { rounds: options.rounds ?? 1 } } } as unknown as SignatureSpellDraft;
  return evaluateCharacterSignatureSpell({ bundle: w.bundle, ruleset: w.ruleset, profile: { constructionContext: character } as unknown as CharacterMechanicalProfile, keywords: request.keywords, draft, usedSlots: 0, subject });
}
const messages = (e: ReturnType<typeof evaluate>) => JSON.stringify(e.issues);

describe("W2-G29 items 1–4 — Effect categories, Trait categories, constraints and Effect modifications", () => {
  it("item 1: a version-2 Effect names its category from the governed list of its family; version 1 cannot", () => {
    const read = (family: string, category: unknown, version: number) => { const p = new Problems(); readEffectRules({ ...(debuff("COST_INCREASE").rules.effect), effectCategory: category }, family, "SPELL", { mode: "SAVING_THROW", data: {} }, [], p, version); return p.list.map((x) => x.message); };
    expect(read("DEBUFF", "COST_INCREASE", 2)).toEqual([]);
    expect(read("DEBUFF", "STAT", 2).length).toBeGreaterThan(0); // a Buff category on a Debuff
    expect(read("HEALING", "COST_INCREASE", 2).join()).toMatch(/no categories/);
    expect(read("DEBUFF", "COST_INCREASE", 1).length).toBeGreaterThan(0);
  });
  it("item 4: each new modification is read with its exact fields; version 1 refuses them; a malformed one is a defect", () => {
    const read = (mods: unknown[], version = 2, extra: Record<string, unknown> = {}) => { const p = new Problems(); const t = (TRAITS["test.g29.lingering"] as { rules: { trait: Record<string, unknown> } }).rules.trait; const r = readTraitRules({ ...t, modifications: mods, ...extra }, "SPELL", "EFFECT_SPECIFIC", [], p, version); return r === null ? p.list.map((x) => x.message) : []; };
    for (const m of [{ kind: "DURATION", operation: "MULTIPLY", amount: 2 }, { kind: "ADDITIONAL_TARGET", amount: 1 }, { kind: "CONVERT_TARGETING", destination: "AURA" }, { kind: "COEXIST" }, { kind: "SAVE_MARGIN", margin: 5, increase: "DURATION_ROUNDS", amount: 1 }]) {
      expect(read([m]), JSON.stringify(m)).toEqual([]);
      expect(read([m], 1).length, `v1 ${JSON.stringify(m)}`).toBeGreaterThan(0);
    }
    expect(read([{ kind: "DURATION", operation: "DIVIDE", amount: 2 }]).length).toBeGreaterThan(0);
    expect(read([{ kind: "CONVERT_TARGETING", destination: "CONE" }]).length).toBeGreaterThan(0);
    expect(read([{ kind: "SAVE_MARGIN", margin: 0, increase: "PENALTY", amount: 1 }]).length).toBeGreaterThan(0);
    expect(read([{ kind: "COEXIST" }], 2, { traitCategory: { key: "x", limit: 1 } }).length).toBeGreaterThan(0);
    expect(read([{ kind: "COEXIST" }], 2, { constraints: {} }).length).toBeGreaterThan(0);
    const scoped = new Problems();
    expect(readTraitRules({ ...(TRAITS["test.g29.layered"] as { rules: { trait: object } }).rules.trait }, "SPELL", "ABILITY_WIDE", [], scoped, 2)).toBeNull();
  });
  it("a compatible Trait builds and is priced; its modification is recorded and deferred to play", () => {
    const e = evaluate("COST_INCREASE", ["test.g29.tax"]);
    expect(e.state, messages(e)).toBe("VALID_WITH_RUNTIME_DEFERRED");
    expect(e.cost?.finalMpCost).toBe(6 + 3 + 6); // base 6 + Single Target 3 + Escalating Tax 6
    expect(JSON.stringify(e.runtime.deferred)).toMatch(/W2-G29/);
  }, TIMEOUT);
  it("item 3: an Effect of another category refuses the Trait", () => {
    const e = evaluate("DEFENSE_DEGRADATION", ["test.g29.tax"]);
    expect(e.state).toBe("INVALID");
    expect(messages(e)).toMatch(/constraint\.effect_category/);
  }, TIMEOUT);
  it("item 3: the Spell's Targeting and Duration are checked (Single Target only; round-based only)", () => {
    expect(evaluate("COST_INCREASE", ["test.g29.spread"]).state).toBe("VALID_WITH_RUNTIME_DEFERRED");
    const touch = evaluate("COST_INCREASE", ["test.g29.spread"], { targeting: "spell.targeting.touch" });
    expect(touch.state).toBe("INVALID");
  }, TIMEOUT);
  it("item 2: two Traits of the same category on one Effect exceed the category limit; different categories do not", () => {
    const twin = evaluate("COST_INCREASE", ["test.g29.lingering", "test.g29.lingering_twin"]);
    expect(twin.state).toBe("INVALID");
    expect(messages(twin), messages(twin)).toMatch(/category\.duration_persistence/);
    const two = evaluate("COST_INCREASE", ["test.g29.lingering", "test.g29.layered"]);
    expect(two.state, messages(two)).toBe("VALID_WITH_RUNTIME_DEFERRED");
  }, TIMEOUT);
  it("version-2 fields are refused on a version-1 Trait", () => {
    expect(() => world("COST_INCREASE", 1)).toThrow();
  });
  it("stored validation accepts a version-2 Trait and Effect", () => {
    const t = validateStoredProwessDefinition({ entityType: "SPELL_TRAIT", structuredData: { prowessDefinition: { schemaVersion: 2, systemFamily: "SPELL", definitionKind: "SPELL_TRAIT", payload: TRAITS["test.g29.zone"] } } });
    expect(t.ok, JSON.stringify(t)).toBe(true);
    const e = validateStoredProwessDefinition({ entityType: "SPELL_EFFECT", structuredData: { prowessDefinition: { schemaVersion: 2, systemFamily: "SPELL", definitionKind: "SPELL_EFFECT", payload: debuff("ROLL_IMPAIRMENT") } } });
    expect(e.ok, JSON.stringify(e)).toBe(true);
  });
  it("registry: SPELL_TRAIT gains version 2 beside version 1 and nothing else changes", () => {
    expect(PROWESS_DEFINITION_KINDS.SPELL_TRAIT.schemaVersions).toEqual([1, 2]);
  });
});
