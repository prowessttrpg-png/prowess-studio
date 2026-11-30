import { describe, expect, it } from "vitest";
import { readEffectRules } from "./definition/effect-payload.js";
import { PROWESS_DEFINITION_KINDS, validateStoredProwessDefinition } from "./index";
import { Problems } from "./internal/problems.js";

/**
 * RULES-WO2 (checkpoint 18) — SPELL_EFFECT version 2 `saveChoice` (the Save chosen when the Spell is built, s979 / s1080)
 * and `durationRounds` (the Effect's round count is the Spell's Rounds Duration count, s981 / s987). Both are optional
 * version-2 fields; every earlier Effect reads unchanged. The installed-pack proof builds the Debuff and Control Effects.
 */
const SAVES = ["STR", "CON", "PRO"];
const effect = (over: Record<string, unknown> = {}, version = 2, payloadOver: Record<string, unknown> = {}) => ({
  effectFamily: "DEBUFF",
  resolution: { mode: "SAVING_THROW", data: {} },
  outcomes: [
    { outcomeKey: "SUCCESS", data: { operations: [{ kind: "MODIFY_VALUE", data: { direction: "INCREASE", target: "MOVEMENT_ACTION_AP_COST", amount: 1 } }] } },
    { outcomeKey: "FAILURE", data: { operations: [{ kind: "NO_EFFECT", data: {} }] } },
  ],
  keywords: ["keyword.debuff"],
  parameters: {},
  compatibility: [{ relation: "TARGETING", allow: ["SINGLE_TARGET"] }],
  costContributions: [
    { contributionKey: "base", currency: "MP", data: { kind: "FIXED", amount: 10 } },
    { contributionKey: "rounds", currency: "MP", data: { kind: "PER_UNIT", parameter: "rounds", amount: 4, includedUnits: 1 } },
  ],
  rules: {
    effect: {
      branch: "SPELL", effectSubfamily: "MODIFICATION", targetCategories: ["CREATURE"], resolutionPolicy: "OWN", attackType: null, saveProfile: null,
      parameters: [{ parameter: "rounds", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: null }, { parameter: "save", kind: "TOKEN", allowed: SAVES, default: null }],
      formulas: [], duration: { allowed: ["ROUNDS"], default: "ROUNDS", sustainEligible: false, manaLockEligible: false }, targetingConversion: null, restrictions: [],
      saveChoice: { parameter: "save", validSaves: SAVES }, durationRounds: { parameter: "rounds" },
      ...over,
    },
  },
  ...payloadOver,
  _v: version,
});
const stored = (payload: Record<string, unknown>) => {
  const { _v, ...p } = payload as Record<string, unknown> & { _v: number };
  const kind = PROWESS_DEFINITION_KINDS.SPELL_EFFECT;
  return validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: _v, systemFamily: kind.family, definitionKind: "SPELL_EFFECT", payload: p } } });
};
const ok = (x: ReturnType<typeof stored>) => (x.ok ? "ok" : x.problems.map((q) => q.message).join("; "));

describe("RULES-WO2 SPELL_EFFECT version 2 — saveChoice and durationRounds (stored contract)", () => {
  it("version 2 accepts a Saving Throw Effect whose Save is chosen at construction and whose rounds are the Duration's", () => {
    expect(ok(stored(effect()))).toBe("ok");
  });
  it("the version-1 executable reading refuses both fields (an earlier Effect never carries them)", () => {
    const e = effect() as unknown as { rules: { effect: unknown }; effectFamily: string; resolution: { mode: "SAVING_THROW"; data: Record<string, never> } };
    const p1 = new Problems();
    expect(readEffectRules(e.rules.effect, e.effectFamily, "SPELL", e.resolution as never, ["rules", "effect"], p1, 1)).toBeNull();
    expect(p1.list.map((x) => x.message).join(" ")).toMatch(/unknown field "(saveChoice|durationRounds)"/);
    const p2 = new Problems();
    expect(readEffectRules(e.rules.effect, e.effectFamily, "SPELL", e.resolution as never, ["rules", "effect"], p2, 2)).not.toBeNull();
  });
  it.each([
    ["a Save list that differs from the parameter's", { saveChoice: { parameter: "save", validSaves: ["STR", "CON"] } }],
    ["a Save parameter with a default", { parameters: [{ parameter: "rounds", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: null }, { parameter: "save", kind: "TOKEN", allowed: SAVES, default: "STR" }] }],
    ["a Save choice beside the Effect's own Save Profile", { saveProfile: { validSaves: SAVES, selectionPolicy: "FIXED" } }],
    ["a Save choice beside a chosen resolution", { resolutionChoice: { parameter: "save", attack: { attackType: "ABILITY_ATTACK" }, save: { validSaves: SAVES, parameter: "save" } } }],
    ["a round count with a default", { parameters: [{ parameter: "rounds", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: 1 }, { parameter: "save", kind: "TOKEN", allowed: SAVES, default: null }] }],
    ["a round count on an Effect that does not allow the Rounds Duration", { duration: { allowed: ["INSTANT"], default: "INSTANT", sustainEligible: false, manaLockEligible: false } }],
    ["a round count that is not a number parameter", { durationRounds: { parameter: "save" } }],
  ])("refuses %s", (_label, over) => {
    expect(stored(effect(over as Record<string, unknown>)).ok).toBe(false);
  });
  it("a Save choice needs a Saving Throw resolution", () => {
    expect(stored(effect({}, 2, { resolution: { mode: "AUTOMATIC", data: {} } })).ok).toBe(false);
  });
});
