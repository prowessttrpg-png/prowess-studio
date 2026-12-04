import { describe, expect, it } from "vitest";
import { readEffectRules } from "./definition/effect-payload.js";
import { CASTING_CONDITION_CAPACITY_SOURCES } from "./vocabulary/ability-construction.js";
import { PROWESS_DEFINITION_KINDS, validateStoredProwessDefinition } from "./index";
import { Problems } from "./internal/problems.js";

/**
 * RULES-WO2 (checkpoint 19, W2-G25) — SPELL_EFFECT version 2 `durationTier` (the Effect's price tier is the Spell's
 * Duration, s1003–s1046 Buff tables) and the AUTHORITY_RANK value table (Rank Value 1 / 2 / 3 by the caster's current
 * rank on the chosen Authority: "Use the Rank that qualified the spell", s896; s1253). Both are version-2 only; every
 * earlier Effect reads unchanged. W2-C28: Casting Condition capacity may follow the chosen Authority's rank. The
 * installed-pack proof builds the Buffs under both Authorities.
 */
const TIERS = ["ROUNDS", "COMBAT", "SCENE"];
const RANKS = { TRAINED: 1, EXPERT: 2, MASTER: 3 };
const effect = (over: Record<string, unknown> = {}, version = 2) => ({
  effectFamily: "BUFF",
  resolution: { mode: "AUTOMATIC", data: {} },
  outcomes: [{ outcomeKey: "SUCCESS", data: { operations: [{ kind: "MODIFY_VALUE", data: { direction: "INCREASE", target: "ARMOR", amount: 1 } }] } }],
  keywords: ["keyword.buff"],
  parameters: {},
  compatibility: [{ relation: "TARGETING", allow: ["SINGLE_TARGET"] }],
  costContributions: [
    { contributionKey: "tier", currency: "MP", data: { kind: "PER_SELECTION", parameter: "tier", amounts: { ROUNDS: 6, COMBAT: 10, SCENE: 14 } } },
    { contributionKey: "rounds", currency: "MP", data: { kind: "PER_UNIT", parameter: "rounds", amount: 2, includedUnits: 1 } },
  ],
  rules: {
    effect: {
      branch: "SPELL", effectSubfamily: "MODIFICATION", targetCategories: ["CREATURE"], resolutionPolicy: "OWN", attackType: null, saveProfile: null,
      parameters: [
        { parameter: "rounds", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: null },
        { parameter: "tier", kind: "TOKEN", allowed: TIERS, default: null },
        { parameter: "bonus", kind: "COUNT", minimum: 1, maximum: { kind: "AUTHORITY_RANK", values: RANKS }, increment: 1, default: 1 },
      ],
      formulas: [{ formulaKey: "rank", expression: "r", rounding: "NONE", minimum: null, unit: null, variables: [{ variable: "r", source: { kind: "AUTHORITY_RANK", values: RANKS } }] }],
      duration: { allowed: TIERS, default: "ROUNDS", sustainEligible: false, manaLockEligible: false }, targetingConversion: null, restrictions: [],
      durationRounds: { parameter: "rounds" }, durationTier: { parameter: "tier" },
      ...over,
    },
  },
  _v: version,
});
const stored = (payload: Record<string, unknown>) => {
  const { _v, ...p } = payload as Record<string, unknown> & { _v: number };
  const kind = PROWESS_DEFINITION_KINDS.SPELL_EFFECT;
  return validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: _v, systemFamily: kind.family, definitionKind: "SPELL_EFFECT", payload: p } } });
};
const ok = (x: ReturnType<typeof stored>) => (x.ok ? "ok" : x.problems.map((q) => q.message).join("; "));
const read = (version: number) => {
  const e = effect() as unknown as { rules: { effect: unknown }; effectFamily: string; resolution: never };
  const p = new Problems();
  return { out: readEffectRules(e.rules.effect, e.effectFamily, "SPELL", e.resolution, ["rules", "effect"], p, version), messages: p.list.map((x) => x.message).join(" ") };
};

describe("RULES-WO2 SPELL_EFFECT version 2 — durationTier and AUTHORITY_RANK (W2-G25)", () => {
  it("version 2 accepts a duration-priced Effect scaled by the Authority rank", () => {
    expect(ok(stored(effect()))).toBe("ok");
    const { out } = read(2);
    expect(out?.durationTier).toEqual({ parameter: "tier" });
    expect(out?.parameters.find((q) => q.parameter === "bonus")?.maximum).toEqual({ kind: "AUTHORITY_RANK", values: RANKS });
    expect(out?.formulas[0]?.variables[0]?.source).toEqual({ kind: "AUTHORITY_RANK", values: RANKS });
  });
  it("the version-1 reading refuses the Duration tier and the Authority-rank table (an earlier Effect never carries them)", () => {
    const { out, messages } = read(1);
    expect(out).toBeNull();
    expect(messages).toMatch(/unknown field "(durationTier|durationRounds)"|limit kind|source kind/);
  });
  it("an Effect without the new fields reads exactly as before (no durationTier key)", () => {
    const { out } = read(2);
    const plain = effect({ durationTier: undefined }) as unknown as { rules: { effect: Record<string, unknown> } };
    delete plain.rules.effect.durationTier;
    const p = new Problems();
    const r = readEffectRules(plain.rules.effect, "BUFF", "SPELL", { mode: "AUTOMATIC", data: {} } as never, ["rules", "effect"], p, 2);
    expect(out).not.toBeNull();
    expect(r).not.toBeNull();
    expect(Object.keys(r!)).not.toContain("durationTier");
  });
  it.each([
    ["a tier list that differs from the allowed Durations", { parameters: [{ parameter: "rounds", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: null }, { parameter: "tier", kind: "TOKEN", allowed: ["ROUNDS", "COMBAT"], default: null }, { parameter: "bonus", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: 1 }] }],
    ["a tier with a default", { parameters: [{ parameter: "rounds", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: null }, { parameter: "tier", kind: "TOKEN", allowed: TIERS, default: "ROUNDS" }, { parameter: "bonus", kind: "COUNT", minimum: 1, maximum: null, increment: 1, default: 1 }] }],
    ["a tier that is a number parameter", { durationTier: { parameter: "rounds" } }],
    ["a tier naming no parameter", { durationTier: { parameter: "missing" } }],
    ["a rank table missing Master", { formulas: [{ formulaKey: "rank", expression: "r", rounding: "NONE", minimum: null, unit: null, variables: [{ variable: "r", source: { kind: "AUTHORITY_RANK", values: { TRAINED: 1, EXPERT: 2 } } }] }] }],
    ["a negative rank value", { formulas: [{ formulaKey: "rank", expression: "r", rounding: "NONE", minimum: null, unit: null, variables: [{ variable: "r", source: { kind: "AUTHORITY_RANK", values: { TRAINED: -1, EXPERT: 2, MASTER: 3 } } }] }] }],
  ])("refuses %s", (_label, over) => {
    expect(stored(effect(over as Record<string, unknown>)).ok).toBe(false);
  });
});

describe("RULES-WO2 Casting Condition capacity source (W2-C28)", () => {
  it("offers the shipped Arcane-rank rule and the owner's chosen-Authority rule, nothing else", () => {
    expect([...CASTING_CONDITION_CAPACITY_SOURCES]).toEqual(["ARCANE_RANK", "AUTHORITY_RANK"]);
  });
});
