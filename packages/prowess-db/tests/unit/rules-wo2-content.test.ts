import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROWESS_DEFINITION_KINDS, validateStoredProwessDefinition } from "@prowess/game";

/**
 * RULES-WO2 — the curated Core Playtest content and the candidate definition, checked against values read from the
 * designated packet (locators are prowess-docx-structure@1.0.0 section keys). The expected numbers below are written
 * from the source, independently of the content files; a changed source value or a content edit that drifts from the
 * source fails here. Every curated Definition is also validated with the real M5 stored-definition reader.
 */
const ROOT = path.resolve(__dirname, "../../../..");
const read = (f: string) => JSON.parse(readFileSync(path.join(ROOT, f), "utf8")) as Record<string, unknown>;
type Def = { canonicalKey: string; definitionKind: string; schemaVersion: number; displayName: string; payload: Record<string, unknown> };
const B1 = (read("content/core-playtest/b1-characters.json").definitions as Def[]);
const CANDIDATE = read("content/core-playtest/candidate.json") as { sources: Array<{ module?: string; curated?: string }>; exclude: Record<string, string> };
const byKey = (k: string) => B1.find((d) => d.canonicalKey === k)!;
const ATHLETICS = (read("content/core-playtest/b2-skill-athletics.json").definitions as Def[]);
const RUNTIME = (read("packages/prowess-game/src/content/core-playtest-v0.1/runtime-resources.json").definitions as Def[]);
const SURVIVAL = (read("content/core-playtest/b2-skill-survival.json").definitions as Def[]);
const MARTIAL = (read("content/core-playtest/b2-skill-martial.json").definitions as Def[]);
const REMAINING_SKILLS = ["arcana", "animal-handling", "awareness", "burglary", "crafting", "influence", "insight", "lore", "medicine", "pilot"];
const REMAINING = REMAINING_SKILLS.flatMap((k) => read(`content/core-playtest/b2-skill-${k}.json`).definitions as Def[]);
const ALL = [...B1, ...ATHLETICS, ...SURVIVAL, ...MARTIAL, ...REMAINING, ...RUNTIME];

/** Resolves {"$ref": key} to a well-formed exact reference (ids derived from the key) so the M5 reader can check it. */
const fakeId = (key: string, salt: number) => {
  let h = salt;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `00000000-0000-4000-8000-${h.toString(16).padStart(12, "0").slice(-12)}`;
};
const resolve = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(resolve);
  if (v !== null && typeof v === "object") {
    const r = v as Record<string, unknown>;
    if (Object.keys(r).length === 1 && typeof r.$ref === "string") {
      const target = ALL.find((d) => d.canonicalKey === r.$ref)!;
      const kind = PROWESS_DEFINITION_KINDS[target.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      return { entityId: fakeId(r.$ref, 1), entityVersionId: fakeId(r.$ref, 2), canonicalKey: r.$ref, definitionKind: target.definitionKind, systemFamily: kind.family };
    }
    return Object.fromEntries(Object.entries(r).map(([k, x]) => [k, resolve(x)]));
  }
  return v;
};

describe("RULES-WO2 B1 — curated character content", () => {
  it("every curated Definition is accepted by the real M5 reader for its kind", () => {
    for (const d of B1) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolve(d.payload) } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
    }
  });

  it("the 14 listed Skills (s185) plus Stealth (ruling M5-SC-030) — no test or duplicate Skills", () => {
    const skills = B1.filter((d) => d.definitionKind === "SKILL").map((d) => d.displayName).sort();
    expect(skills).toEqual(["Animal Handling", "Arcana", "Athletics", "Awareness", "Burglary", "Crafting", "Engineering", "Influence", "Insight", "Lore", "Martial", "Medicine", "Pilot", "Stealth", "Survival"]);
    for (const d of B1.filter((x) => x.definitionKind === "SKILL")) expect(d.payload.ladderKey).toBe("SKILL");
    // Skill keys are the exact keys the Ability Construction Rule names (skill.arcana, skill.martial).
    expect(byKey("skill.arcana").definitionKind).toBe("SKILL");
    expect(byKey("skill.martial").definitionKind).toBe("SKILL");
  });

  it("Races: Base HP / MP and Stat bonuses as stated (s169, s172, s175)", () => {
    const race = (k: string) => byKey(k).payload as { baseHp: number; baseMp: number; statGrants: Array<Record<string, unknown>> };
    expect([race("ancestry.human").baseHp, race("ancestry.human").baseMp]).toEqual([8, 6]); // s169; s95 example: 8 + CON, 6 + RES
    expect([race("ancestry.elf").baseHp, race("ancestry.elf").baseMp]).toEqual([7, 7]);
    expect([race("ancestry.dwarf").baseHp, race("ancestry.dwarf").baseMp]).toEqual([9, 5]);
    // Human: +1 to three DIFFERENT Ability Scores, any of the six.
    expect(race("ancestry.human").statGrants).toEqual([{ grantKey: "human_versatility", kind: "CHOOSE_DISTINCT", count: 3, amount: 1, allowedStats: ["STR", "AGI", "CON", "PER", "RES", "PRO"] }]);
    const fixed = (k: string) => Object.fromEntries(race(k).statGrants.map((g) => [g.stat, g.amount]));
    expect(fixed("ancestry.elf")).toEqual({ RES: 1, PRO: 1, AGI: 1 });
    expect(fixed("ancestry.dwarf")).toEqual({ CON: 1, RES: 1, STR: 1 });
  });

  it("Stone Build (s176): the Dwarf carries a structured +2 Armor grant (ANCESTRY version 2); Human and Elf grant no Armor", () => {
    expect(byKey("ancestry.dwarf").schemaVersion).toBe(2);
    expect(byKey("ancestry.dwarf").payload.armorGrants).toEqual([{ grantKey: "stone_build", amount: 2 }]);
    for (const k of ["ancestry.human", "ancestry.elf"]) expect(byKey(k).payload.armorGrants ?? []).toEqual([]);
  });

  it("once-per-Mission racial features keep their effect and limit in the text and say they are resolved manually (s167, s170, s173)", () => {
    const text = (k: string) => (B1.find((d) => d.canonicalKey === k) as unknown as { rulesText: string }).rulesText;
    expect(text("ancestry.human")).toMatch(/Lucky Creature — once per Mission: you may reroll a failed roll by spending your Counter Action\. Manual resolution/);
    expect(text("ancestry.elf")).toMatch(/Studious Observer — once per Mission: when you fail an Awareness Check or a Perception Saving Throw, you may spend your Counter Action to reroll the result\. Manual resolution/);
    expect(text("ancestry.dwarf")).toMatch(/Stone Build: gain \+2 Armor\. \(Applied/);
  });

  it("Racial Skills: every Race grants exactly 2 Trained Skills (s96) with the stated options (s170, s173, s176)", () => {
    const grants = (k: string) => (byKey(k).payload.skillGrants as Array<{ selectionKind: string; count: number; rankKey: string; options: Array<{ $ref: string }> }>);
    for (const k of ["ancestry.human", "ancestry.elf", "ancestry.dwarf"]) {
      expect(grants(k).reduce((n, g) => n + g.count, 0), k).toBe(2);
      for (const g of grants(k)) expect(g.rankKey).toBe("TRAINED");
    }
    expect(grants("ancestry.human")).toEqual([expect.objectContaining({ selectionKind: "CHOOSE_ANY", count: 2, options: [] })]);
    const opts = (k: string) => grants(k).map((g) => [g.selectionKind, g.options.map((o) => o.$ref).sort()]);
    expect(opts("ancestry.elf")).toEqual([["FIXED", ["skill.awareness"]], ["CHOOSE_FROM", ["skill.influence", "skill.insight"]]]);
    expect(opts("ancestry.dwarf")).toEqual([["CHOOSE_FROM", ["skill.crafting", "skill.engineering"]], ["FIXED", ["skill.athletics"]]]);
  });

  it("Orcani is held out until its racial Skill count is decided, and nothing test-only ships", () => {
    expect(B1.some((d) => d.canonicalKey.startsWith("ancestry.orcani"))).toBe(false);
    expect(CANDIDATE.exclude["ancestry.orcani"]).toMatch(/W2-C01/);
    expect(CANDIDATE.exclude["maneuver.effect.cone_attack_conversion"]).toBeUndefined(); // owner approval (checkpoint 22): the corrected record is in b3-maneuver.json
    expect(B1.some((d) => /^test\.|carry/i.test(d.canonicalKey))).toBe(false);
    expect(CANDIDATE.sources.every((s) => !(s.module ?? s.curated ?? "").includes("test"))).toBe(true);
  });

  it("Character creation: Level 1, 15 Stat Points, 2 free Trained Skills, one Race and one Primary Affinity (s92, s97, s113, s118)", () => {
    expect(byKey("character.creation_rule").payload).toEqual(expect.objectContaining({ startingLevel: 1, statPointBudget: 15, freeTrainedSkillCount: 2, startingSkillRankKey: "TRAINED", requiredAncestryCount: 1, requiredPrimaryAffinityCount: 1 }));
  });

  it("Levelling (s159): +1 Stat Point at Levels 2–9, +2 at 10; Skill advancement at 3, 5, 6, 8, 9 and 10", () => {
    const levels = byKey("character.advancement_rule").payload.levels as Array<{ level: number; statPoints: number; skillAdvancements: number }>;
    expect(levels.map((l) => l.level)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(levels.map((l) => l.statPoints)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 2]);
    expect(levels.filter((l) => l.skillAdvancements === 1).map((l) => l.level)).toEqual([3, 5, 6, 8, 9, 10]);
    expect(levels.every((l) => l.skillAdvancements <= 1)).toBe(true);
  });
});

describe("RULES-WO2 B1 — shipped foundations verified against the source", () => {
  const core = (read("packages/prowess-game/src/content/core-playtest-v0.1/core-resolution.json").definitions as Def[]);
  type Payload = { minimum: number; maximum: number; formula: { expression: string }; progression: Array<{ levelMinimum: number; levelMaximum: number; dieKey: string }>; entries: Array<{ rankKey: string; bonus: number; attemptAllowed: boolean }> };
  const get = (k: string) => core.find((d) => d.canonicalKey === k)!.payload as unknown as Payload;
  const formula = (k: string) => get(k).formula.expression as string;

  it("six Stats, each from 1 with no score above 10 (s97)", () => {
    for (const s of ["str", "agi", "con", "per", "res", "pro"]) expect([get(`core.stat.${s}`).minimum, get(`core.stat.${s}`).maximum]).toEqual([1, 10]);
  });
  it("Character Die by Level (s159): d4 1–2, d6 3–4, d8 5–6, d10 7–8, d12 9–10", () => {
    expect(get("core.character_die.progression").progression.map((p) => [p.levelMinimum, p.levelMaximum, p.dieKey])).toEqual([[1, 2, "D4"], [3, 4, "D6"], [5, 6, "D8"], [7, 8, "D10"], [9, 10, "D12"]]);
  });
  it("Skill ranks (s178): Untrained —, Trained +2, Expert +4, Master +6; untrained attempts are not free", () => {
    expect(get("core.skill_rank.bonuses").entries.map((e) => [e.rankKey, e.bonus, e.attemptAllowed])).toEqual([["UNTRAINED", 0, false], ["TRAINED", 2, true], ["EXPERT", 4, true], ["MASTER", 6, true]]);
  });
  it("core statistics (s102–s111): HP, MP, Base Range, Mana Efficiency, Signature slots, Armor from STR, AP, Counter Actions", () => {
    expect(formula("core.derived.maximum_hp")).toBe("base_hp + con");
    expect(formula("core.derived.maximum_mp")).toBe("base_mp + res");
    expect(formula("core.derived.base_range")).toBe("15 * per");
    expect(formula("core.derived.base_mana_efficiency")).toBe("pro");
    expect(formula("core.derived.signature_ability_slots")).toBe("pro");
    expect(formula("core.derived.strength_armor")).toBe("floor(str / 3)");
    expect(formula("core.derived.ap_agility_bonus")).toBe("floor(agi / 3)");
    expect(formula("core.derived.base_ap_capacity")).toBe("3 + agility_bonus");
    expect(formula("core.derived.counter_action_capacity")).toBe("1");
  });
});

describe("RULES-WO2 B2 — Athletics (s224–s238): Trained, Expert and Master", () => {
  const def = (k: string) => ATHLETICS.find((d) => d.canonicalKey === k)!;
  const text = (k: string) => (def(k) as unknown as { rulesText: string }).rulesText;
  it("every Athletics Definition is accepted by the real M5 reader", () => {
    for (const d of ATHLETICS) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolve(d.payload) } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
    }
  });
  it("Skill Actions and Counter Actions carry the stated costs: Leap 2 AP, Air Step 2 AP (s229, s234); Athletic Escape and Save Conversion 1 Counter Action (s236, s237)", () => {
    const cost = (k: string) => def(k).payload as { timing: string; actionPointCost: { model: string; amount?: number }; otherCosts: Array<{ costKey: string; amount: number }> };
    expect([cost("action.athletics.leap").timing, cost("action.athletics.leap").actionPointCost]).toEqual(["OWN_TURN", { model: "FIXED", amount: 2 }]);
    expect([cost("action.athletics.air_step").timing, cost("action.athletics.air_step").actionPointCost]).toEqual(["OWN_TURN", { model: "FIXED", amount: 2 }]);
    for (const k of ["action.athletics.athletic_escape", "action.athletics.save_conversion"]) expect([cost(k).timing, cost(k).actionPointCost.model, cost(k).otherCosts], k).toEqual(["OUTSIDE_OWN_TURN", "NONE", [{ costKey: "COUNTER_ACTION", policy: "COUNTER_ACTION_COST", amount: 1 }]]);
  });
  it("Trained grants Sprint and Leap; Expert grants Air Step, Athletic Escape and Save Conversion; Master grants the Air Step sustain (s234) — the only Master rule the source states", () => {
    const benefit = (k: string) => def(k).payload as { minimumRankKey: string; contributions: Array<{ contributionKey: string; valueKey: string; amount: { expression: string; variables: unknown[] } }>; grantedActions: Array<{ $ref: string }>; skill: { $ref: string } };
    expect([benefit("benefit.athletics.trained").minimumRankKey, benefit("benefit.athletics.trained").grantedActions.map((a) => a.$ref)]).toEqual(["TRAINED", ["action.sprint", "action.athletics.leap"]]);
    expect([benefit("benefit.athletics.expert").minimumRankKey, benefit("benefit.athletics.expert").grantedActions.map((a) => a.$ref)]).toEqual(["EXPERT", ["action.athletics.air_step", "action.athletics.athletic_escape", "action.athletics.save_conversion"]]);
    expect([benefit("benefit.athletics.master").minimumRankKey, benefit("benefit.athletics.master").grantedActions.map((a) => a.$ref)]).toEqual(["MASTER", ["action.athletics.air_step_sustain"]]);
    expect((def("action.athletics.air_step_sustain").payload as { actionPointCost: unknown }).actionPointCost).toEqual({ model: "FIXED", amount: 1 });
    for (const k of ["benefit.athletics.trained", "benefit.athletics.expert", "benefit.athletics.master"]) expect(benefit(k).skill.$ref).toBe("skill.athletics");
    expect(ATHLETICS.filter((d) => d.definitionKind === "SKILL_BENEFIT").map((d) => (d.payload as { minimumRankKey: string }).minimumRankKey)).toEqual(["TRAINED", "EXPERT", "MASTER"]);
  });
  it("Throw Distance: the Trained bonus (+5 ft per STR, s226) is structured; the base is not stated (Q-06), so none is invented; the Expert '+5' stays written until W2-C02 is decided", () => {
    const value = def("value.throw_distance").payload as { valueKey: string; unit: string; base: unknown; canonStatus: string; placement: string };
    expect(value).toMatchObject({ valueKey: "THROW_DISTANCE", unit: "ft", base: null, canonStatus: "CANONICAL", placement: "ADDITIONAL_VALUES" });
    const trained = def("benefit.athletics.trained").payload as { contributions: Array<{ contributionKey: string; valueKey: string; amount: { expression: string; variables: unknown[] }; condition: unknown }> };
    expect(trained.contributions).toEqual([{ contributionKey: "PER_STR", valueKey: "THROW_DISTANCE", amount: expect.objectContaining({ expression: "5 * str", variables: [{ variable: "str", source: { kind: "STAT", stat: "STR" } }] }), condition: null }]);
    expect((def("benefit.athletics.expert").payload as { contributions: unknown[] }).contributions).toEqual([]);
    expect((def("benefit.athletics.master").payload as { contributions: unknown[] }).contributions).toEqual([]);
    expect(text("benefit.athletics.expert")).toMatch(/W2-C02/);
  });
  it("the written benefits keep the stated values and say what is resolved manually (s225, s226, s231, s232, s238)", () => {
    expect(text("benefit.athletics.trained")).toContain("choose +1 to Strength, Constitution, or Agility Saves");
    expect(text("benefit.athletics.trained")).toContain("+5 HP; +5 ft to Base Movement; +1 to Initiative; increase Throw Distance by 5 ft per STR");
    expect(text("benefit.athletics.expert")).toContain("+5 ft to Base Movement (total +10 at Expert); +1 to Initiative (total +2); +5 to Base Throw Distance (total +10 at Expert)");
    expect(text("benefit.athletics.expert")).toContain("spend 1 AP and 3 MP per Round");
    expect(text("benefit.athletics.expert")).toContain("Fall Damage is reduced by half");
    // Athletics Trained is fully applied once the chosen Save is recorded (W2-G05); every other record still says what is manual.
    for (const d of ATHLETICS.filter((x) => x.definitionKind !== "CALCULATED_VALUE" && x.canonicalKey !== "benefit.athletics.trained")) expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).toMatch(/Manual resolution:/);
    expect(text("benefit.athletics.trained")).not.toMatch(/Manual resolution:/);
    expect(text("value.throw_distance")).toMatch(/does not state a base Throw Distance/);
  });
});

describe("RULES-WO2 W2-G04 — the stated HP, Movement and Initiative bonuses are structured (Skill benefit version 2)", () => {
  const bonuses = (defs: Def[], k: string) => { const d = defs.find((x) => x.canonicalKey === k)!; return [d.schemaVersion, (d.payload as { bonuses?: unknown }).bonuses]; };
  it("Athletics Trained and Expert: +5 HP, +5 ft Movement, +1 Initiative each (s226, s232); Survival Trained and Expert: +5 HP each (s408, s415); Master: none", () => {
    const athletic = [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }, { bonusKey: "movement", appliesTo: "MOVEMENT", amount: 5 }, { bonusKey: "initiative", appliesTo: "INITIATIVE", amount: 1 }];
    expect(bonuses(ATHLETICS, "benefit.athletics.trained")).toEqual([2, athletic]);
    expect(bonuses(ATHLETICS, "benefit.athletics.expert")).toEqual([2, athletic]);
    expect(bonuses(SURVIVAL, "benefit.survival.trained")).toEqual([2, [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }]]);
    expect(bonuses(SURVIVAL, "benefit.survival.expert")).toEqual([2, [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }]]);
    for (const [defs, k] of [[ATHLETICS, "benefit.athletics.master"], [SURVIVAL, "benefit.survival.master"]] as const) expect(bonuses(defs, k)).toEqual([1, undefined]);
  });
  it("the candidate revises Maximum HP to Base HP + CON + bonuses, and nothing else of the shipped Definition", () => {
    const shipped = (read("packages/prowess-game/src/content/core-playtest-v0.1/core-resolution.json").definitions as Def[]).find((d) => d.canonicalKey === "core.derived.maximum_hp")!.payload as { formula: { expression: string; variables: unknown[] }; bonusTarget: unknown; statistic: string };
    const revised = (read("content/core-playtest/b2-core-revisions.json").definitions as Def[]).find((d) => d.canonicalKey === "core.derived.maximum_hp")!.payload as typeof shipped;
    expect([shipped.formula.expression, revised.formula.expression]).toEqual(["base_hp + con", "base_hp + con + bonuses"]);
    expect(revised.formula.variables).toEqual([...shipped.formula.variables, { variable: "bonuses", source: { kind: "EXPLICIT_BONUSES" } }]);
    expect([revised.statistic, revised.bonusTarget]).toEqual(["MAXIMUM_HP", "MAXIMUM_HP"]);
    expect((CANDIDATE as unknown as { overrides: Record<string, string> }).overrides).toEqual({ "core.derived.maximum_hp": expect.stringMatching(/W2-G04/), "core.derived.maximum_mp": expect.stringMatching(/W2-G15/), "core.derived.base_mana_efficiency": expect.stringMatching(/W2-G15/), "spell.targeting.projectile": expect.stringMatching(/M5-SC-039/), "spell.targeting.line": expect.stringMatching(/M5-SC-040/), "construction.ability_rules": expect.stringMatching(/W2-G19/), ...Object.fromEntries(["self", "touch", "single_target", "multi_target", "cone", "radius", "zone", "aura"].map((k) => [`spell.targeting.${k}`, expect.stringMatching(/W2-G23 option 1a/)])) });
    // W2-G15: Maximum MP and Base Mana Efficiency gain only a bonuses term (Base MP + RES and PRO unchanged).
    const revisions = read("content/core-playtest/b2-core-revisions.json").definitions as Array<{ canonicalKey: string; payload: { statistic: string; bonusTarget: string; formula: { expression: string } } }>;
    expect(revisions.filter((d) => d.canonicalKey !== "core.derived.maximum_hp").map((d) => [d.payload.statistic, d.payload.formula.expression, d.payload.bonusTarget])).toEqual([["MAXIMUM_MP", "base_mp + res + bonuses", "MAXIMUM_MP"], ["BASE_MANA_EFFICIENCY", "pro + bonuses", "MANA_EFFICIENCY"]]);
  });
});

describe("RULES-WO2 B2 — Survival (s406–s420): Trained, Expert and Master", () => {
  const def = (k: string) => SURVIVAL.find((d) => d.canonicalKey === k)!;
  const text = (k: string) => (def(k) as unknown as { rulesText: string }).rulesText;
  it("every Survival Definition is accepted by the real M5 reader", () => {
    for (const d of SURVIVAL) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolve(d.payload) } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
    }
  });
  it("Adaptive Save and Brace for Impact cost 1 Counter Action (s410, s411); Reduce Lethal Harm and Second Wind are triggered with no cost stated (s412, s420)", () => {
    const p = (k: string) => def(k).payload as { timing: string; actionPointCost: { model: string }; otherCosts: unknown[]; requiresTrigger: boolean };
    for (const k of ["action.survival.adaptive_save", "action.survival.brace_for_impact"]) expect([p(k).timing, p(k).otherCosts, p(k).requiresTrigger], k).toEqual(["OUTSIDE_OWN_TURN", [{ costKey: "COUNTER_ACTION", policy: "COUNTER_ACTION_COST", amount: 1 }], true]);
    for (const k of ["action.survival.reduce_lethal_harm", "action.survival.second_wind"]) expect([p(k).actionPointCost, p(k).otherCosts, p(k).requiresTrigger], k).toEqual([{ model: "NONE" }, [], true]);
    expect(text("action.survival.reduce_lethal_harm")).toContain("Trained: roll 1 die; Expert: roll 2 dice; Master: roll 3 dice");
    expect(text("action.survival.second_wind")).toContain("remain at 1 HP, and gain Resistance 2 to all damage until the start of your next turn");
  });
  it("Trained, Expert and Master benefits; no numeric contribution and no save-bonus size is invented (W2-C03)", () => {
    const b = (k: string) => def(k).payload as { minimumRankKey: string; contributions: unknown[]; grantedActions: Array<{ $ref: string }> };
    expect(SURVIVAL.filter((d) => d.definitionKind === "SKILL_BENEFIT").map((d) => b(d.canonicalKey).minimumRankKey)).toEqual(["TRAINED", "EXPERT", "MASTER"]);
    expect(b("benefit.survival.trained").grantedActions.map((a) => a.$ref)).toEqual(["action.survival.adaptive_save", "action.survival.brace_for_impact", "action.survival.reduce_lethal_harm"]);
    expect(b("benefit.survival.expert").grantedActions.map((a) => a.$ref)).toEqual(["action.survival.second_wind"]);
    for (const d of SURVIVAL.filter((x) => x.definitionKind === "SKILL_BENEFIT")) expect(b(d.canonicalKey).contributions, d.canonicalKey).toEqual([]);
    expect(text("benefit.survival.trained")).toMatch(/choose ANY ONE Saving Throw\. \(The size of the bonus is not stated — decision register W2-C03\.\)/);
    expect(text("benefit.survival.trained")).toContain("gain +5 HP; gain Resistance 1 to one Damage Type of your choice");
    expect(text("benefit.survival.expert")).toContain("gain +5 HP (total +10)");
    for (const d of SURVIVAL) expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).toMatch(/Manual resolution:/);
  });
  it("W2-G06: Trained and Expert each carry their own Resistance 1 choice over every governed Damage Type (s408 b2, s415 b2); play does not apply it", () => {
    const all = ["SLASHING", "PIERCING", "BLUDGEONING", "FIRE", "ENERGY", "SHOCK", "ELEMENTAL"];
    const r = (k: string) => (def(k).payload as { resistanceChoices?: unknown[] }).resistanceChoices;
    for (const k of ["benefit.survival.trained", "benefit.survival.expert"]) {
      expect(def(k).schemaVersion, k).toBe(2);
      expect(r(k), k).toEqual([{ choiceKey: "resistance", amount: 1, damageTypes: all }]);
      expect(text(k), k).toContain("play does not yet reduce damage by Resistance");
    }
    expect(text("benefit.survival.expert")).toContain("recorded separately (the same Damage Type as Trained stacks to 2; another diversifies)");
    expect(r("benefit.survival.master")).toBeUndefined();
    // No other curated benefit gains a Resistance choice.
    for (const f of readdirSync(path.join(ROOT, "content/core-playtest")).filter((x) => x.endsWith(".json") && x !== "b2-skill-survival.json")) expect(readFileSync(path.join(ROOT, "content/core-playtest", f), "utf8"), f).not.toContain('"resistanceChoices"');
  });
});

describe("RULES-WO2 B2 — Martial (s353–s373): Trained and Expert", () => {
  const def = (k: string) => MARTIAL.find((d) => d.canonicalKey === k)!;
  const text = (k: string) => (def(k) as unknown as { rulesText: string }).rulesText;
  const p = (k: string) => def(k).payload as { timing: string; actionPointCost: { model: string; amount?: number }; otherCosts: unknown[]; requiresTrigger: boolean; minimumRankKey: string; bonuses?: unknown[]; grantedActions: Array<{ $ref: string }> };
  it("every Martial Definition is accepted by the real M5 reader, and the candidate includes them", () => {
    for (const d of MARTIAL) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolve(d.payload) } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
    }
    expect(CANDIDATE.sources.map((s) => s.curated)).toContain("b2-skill-martial.json");
  });
  it("Trained: +5 HP and +1 To-Hit applied; Expert: +1 To-Hit applied, its +10 HP held (W2-C08); no Master section exists", () => {
    expect([p("benefit.martial.trained").minimumRankKey, p("benefit.martial.trained").bonuses]).toEqual(["TRAINED", [{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }, { bonusKey: "to_hit", appliesTo: "ATTACK_ROLL", amount: 1 }]]);
    expect([p("benefit.martial.expert").minimumRankKey, p("benefit.martial.expert").bonuses]).toEqual(["EXPERT", [{ bonusKey: "to_hit", appliesTo: "ATTACK_ROLL", amount: 1 }]]);
    expect(text("benefit.martial.expert")).toMatch(/Held: whether \+10 HP is in addition to Trained's \+5[\s\S]*W2-C08/);
    expect(text("benefit.martial.expert")).toMatch(/Applied provisionally \(decision register P-02, not owner-approved\)/);
    expect(MARTIAL.filter((d) => d.definitionKind === "SKILL_BENEFIT").map((d) => d.canonicalKey)).toEqual(["benefit.martial.trained", "benefit.martial.expert"]);
    // The Martial chapter's Unarmed and Duel-Wield tables are not chosen over the Weapons chapter's (W2-C06, W2-C07).
    for (const k of ["benefit.martial.trained", "benefit.martial.expert"]) expect(text(k), k).toMatch(/W2-C06, W2-C07/);
  });
  it("granted Actions cost what the rules say (Counter Action, 1 AP, 2 AP); their effects are manual (W2-G08)", () => {
    expect(p("benefit.martial.trained").grantedActions.map((a) => a.$ref)).toEqual(["action.martial.intercept", "action.martial.opportunity_attack"]);
    expect(p("benefit.martial.expert").grantedActions.map((a) => a.$ref)).toEqual(["action.martial.block_counter", "action.martial.parry", "action.martial.parry_counter", "action.martial.feint", "action.martial.clash"]);
    const counter = [{ costKey: "COUNTER_ACTION", policy: "COUNTER_ACTION_COST", amount: 1 }];
    for (const k of ["action.martial.intercept", "action.martial.opportunity_attack", "action.martial.block_counter", "action.martial.parry_counter", "action.martial.clash"]) expect([p(k).timing, p(k).actionPointCost, p(k).otherCosts], k).toEqual(["OUTSIDE_OWN_TURN", { model: "NONE" }, counter]);
    expect([p("action.martial.parry").timing, p("action.martial.parry").actionPointCost]).toEqual(["OWN_TURN", { model: "FIXED", amount: 2 }]);
    expect([p("action.martial.feint").timing, p("action.martial.feint").actionPointCost]).toEqual(["OWN_TURN", { model: "FIXED", amount: 1 }]);
    for (const d of MARTIAL.filter((x) => x.definitionKind === "ACTION")) expect(text(d.canonicalKey), d.canonicalKey).toMatch(/Manual resolution: [\s\S]*\(decision register W2-G08\)\./);
  });
});

describe("RULES-WO2 B2 — the ten remaining Skills (checkpoint 6)", () => {
  const def = (k: string) => REMAINING.find((d) => d.canonicalKey === k)!;
  const text = (k: string) => (def(k) as unknown as { rulesText: string }).rulesText;
  it("every record is accepted by the real M5 reader and is in the candidate", () => {
    for (const d of REMAINING) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolve(d.payload) } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
    }
    for (const k of REMAINING_SKILLS) expect(CANDIDATE.sources.map((s) => s.curated)).toContain(`b2-skill-${k}.json`);
    // Every Skill of the packet now has rank benefits.
    const benefits = new Set([...ATHLETICS, ...SURVIVAL, ...MARTIAL, ...REMAINING].filter((d) => d.definitionKind === "SKILL_BENEFIT").map((d) => (d.payload as { skill: { $ref: string } }).skill.$ref));
    expect([...benefits].sort()).toEqual(B1.filter((d) => d.definitionKind === "SKILL" && !["skill.engineering", "skill.stealth"].includes(d.canonicalKey)).map((d) => d.canonicalKey).sort());
  });
  it("only bonuses the packet states with a supported target are applied; Expert totals are applied only where the section states them", () => {
    const bonuses = (k: string) => (def(k).payload as { bonuses?: unknown[] }).bonuses ?? null;
    expect(bonuses("benefit.animal_handling.trained")).toEqual([{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }, { bonusKey: "initiative", appliesTo: "INITIATIVE", amount: 1 }]);
    expect(bonuses("benefit.animal_handling.expert")).toEqual([{ bonusKey: "hp", appliesTo: "MAXIMUM_HP", amount: 5 }, { bonusKey: "initiative", appliesTo: "INITIATIVE", amount: 1 }]); // "(total +2)", "(Total +10 HP)"
    for (const k of ["benefit.awareness.trained", "benefit.awareness.expert", "benefit.burglary.trained", "benefit.burglary.expert", "benefit.burglary.master"]) expect(bonuses(k), k).toEqual([{ bonusKey: "initiative", appliesTo: "INITIATIVE", amount: 1 }]);
    // Version 2 since W2-G05 (they carry Saving Throw bonuses); still no stated stat bonus with a supported target.
    for (const k of ["crafting", "influence", "insight", "lore", "medicine", "pilot"]) for (const r of ["trained", "expert"]) expect(bonuses(`benefit.${k}.${r}`), `${k}.${r}`).toEqual([]);
    // W2-G15: Arcana Trained's +5 MP and +1 Mana Efficiency apply; Expert's MP and Mana Efficiency are held (W2-C09).
    expect(bonuses("benefit.arcana.trained")).toEqual([{ bonusKey: "mp", appliesTo: "MAXIMUM_MP", amount: 5 }, { bonusKey: "mana_efficiency", appliesTo: "MANA_EFFICIENCY", amount: 1 }]);
    expect(bonuses("benefit.arcana.expert")).toEqual([]);
    expect(text("benefit.arcana.expert")).toMatch(/Held: whether \+10 MP is in addition to Trained's \+5, and whether Expert's \+1 Mana Efficiency adds to Trained's, are not stated \(W2-C09\)/);
  });
  it("every Action charges its stated cost and says its effect is resolved at the table (W2-G08)", () => {
    const counter = [{ costKey: "COUNTER_ACTION", policy: "COUNTER_ACTION_COST", amount: 1 }];
    for (const d of REMAINING.filter((x) => x.definitionKind === "ACTION")) {
      const p = d.payload as { timing: string; actionPointCost: { model: string; amount?: number }; otherCosts: unknown[]; requiresTrigger: boolean };
      if (p.timing === "OUTSIDE_OWN_TURN") expect([p.actionPointCost, p.otherCosts, p.requiresTrigger], d.canonicalKey).toEqual([{ model: "NONE" }, counter, true]);
      else expect(p.otherCosts, d.canonicalKey).toEqual([]);
      expect(text(d.canonicalKey), d.canonicalKey).toMatch(/Manual resolution: the app .*\(decision register W2-G08\)\./);
    }
    const ap = (k: string) => (def(k).payload as { actionPointCost: { amount?: number } }).actionPointCost.amount;
    expect([ap("action.burglary.bypass_security"), ap("action.burglary.bypass_security_expert"), ap("action.burglary.false_mark"), ap("action.burglary.false_mark_expert")]).toEqual([2, 1, 3, 2]);
    expect([ap("action.medicine.first_aid"), ap("action.insight.expose_weakness"), ap("action.influence.sway_disposition")]).toEqual([2, 3, 3]);
  });
});

describe("RULES-WO2 B2 — weapons, shields and armor", () => {
  const ARMOR = (read("content/core-playtest/b2-armor.json").definitions as Def[]);
  const REFS = (read("content/core-playtest/b1-reference.json").definitions as Def[]);
  const accept = (d: Def) => {
    const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
    return validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: d.payload } } });
  };
  it("the nine packet armors (s545, s548, s552) with their category rules (s540): value, STR requirement, Dodge AGI cap, Movement penalty, Stealth", () => {
    for (const d of [...ARMOR, ...REFS]) expect(accept(d).ok, d.canonicalKey).toBe(true);
    const row = (k: string) => { const p = ARMOR.find((d) => d.canonicalKey === k)!.payload as Record<string, unknown>; return [p.category, p.armorValue, p.strengthRequirement, p.maxAgiForDodge, p.movementPenaltyFeet, p.stealth]; };
    expect(row("armor.reinforced_coat")).toEqual(["LIGHT", 1, null, null, 0, "NORMAL"]);
    expect(row("armor.tactical_mesh")).toEqual(["LIGHT", 2, null, null, 0, "NORMAL"]);
    expect(row("armor.mana_weave_jacket")).toEqual(["LIGHT", 2, null, null, 0, "NORMAL"]);
    expect(row("armor.tactical_plating")).toEqual(["MEDIUM", 3, 3, 7, 0, "NORMAL"]);
    expect(row("armor.reinforced_breastplate")).toEqual(["MEDIUM", 4, 3, 7, 0, "NORMAL"]);
    expect(row("armor.armored_pac_uniform")).toEqual(["MEDIUM", 4, 3, 7, 0, "NORMAL"]);
    expect(row("armor.heavy_tactical_plate")).toEqual(["HEAVY", 5, 5, 5, 5, "DISADVANTAGE"]);
    expect(row("armor.radiant_plate")).toEqual(["HEAVY", 6, 5, 5, 5, "DISADVANTAGE"]);
    expect(row("armor.dwarven_stoneplate")).toEqual(["HEAVY", 6, 5, 5, 5, "DISADVANTAGE"]);
    // W2-G10: worn armor is applied (Armor, Dodge cap, Movement); every record says so, and Heavy armor says its Stealth
    // Disadvantage is shown but not enforced (the remainder of W2-G10).
    for (const d of ARMOR) expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).toMatch(/Applied when worn \(Equipment & Gear → Armor\)/);
    for (const d of ARMOR) expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).not.toMatch(/Not yet applied/);
    for (const d of ARMOR.filter((x) => (x.payload as { strengthRequirement: number | null }).strengthRequirement !== null)) expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).toMatch(/Provisional \(decision register P-01, not owner-approved\)/);
    for (const d of ARMOR.filter((x) => (x.payload as { category: string }).category === "HEAVY")) expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).toMatch(/Stealth Disadvantage is shown with the worn armor; Skill-check rolls are not enforced by the application \(W2-G10\)/);
  });
  it("the DC guideline table (s15) is a written reference rule: Simple 3, Standard 6, Difficult 10, Severe 14, Extreme 18+", () => {
    expect((REFS[0]!.payload as { points: string[] }).points.slice(0, 5)).toEqual(["Simple — DC 3", "Standard — DC 6", "Difficult — DC 10", "Severe — DC 14", "Extreme — DC 18+"]);
  });
  it("the shipped weapons, shields and unarmed profiles reconcile with every packet family table; the generic Shield Slam is held (W2-C04)", () => {
    const rec = read("docs/content/rules-wo2/b2-weapon-reconciliation.json") as { summary: { families: number; byStatus: Record<string, number>; moves: Record<string, number>; shieldMoves: string[][]; shippedWithoutPacketSection: number }; shippedWithoutPacketSection: Array<{ authority: string[] }> };
    expect(rec.summary.families).toBe(33);
    expect(rec.summary.byStatus).toEqual({ MATCH: 33 });
    expect(rec.summary.moves).toEqual({ MATCH: 86 });
    expect(rec.summary.shieldMoves).toEqual([["SHIELD_BASH", "MATCH"], ["SHIELD_SLAM", "NO_SHIPPED_MATCH"]]);
    // The 14 families without a packet section are the owner's approved M6-WO6 catalog.
    expect(rec.summary.shippedWithoutPacketSection).toBe(14);
    for (const w of rec.shippedWithoutPacketSection) expect(w.authority.join(" ")).toMatch(/^M6-WO6 §\d+/);
    expect(CANDIDATE.sources.map((s) => s.module ?? s.curated)).toEqual(expect.arrayContaining(["weapons.json", "ability-construction.json", "b2-armor.json", "b1-reference.json"]));
  });
});

describe("RULES-WO2 B3 — Spell and Maneuver Targeting (s628–s632, s750–s778) and the construction policies (W2-G19)", () => {
  const MODULE = "packages/prowess-game/src/content/core-playtest-v0.1";
  const TARGETING = read(`${MODULE}/targeting.json`).definitions as Def[];
  const AMENDED = read("content/core-playtest/b3-targeting-amendments.json").definitions as Def[];
  const WO5 = (read(`${MODULE}/ability-construction.json`).definitions as Def[])[0]!;
  const REVISED = (read("content/core-playtest/b3-construction-revision.json").definitions as Def[])[0]!;
  const current = (k: string) => AMENDED.find((d) => d.canonicalKey === k) ?? TARGETING.find((d) => d.canonicalKey === k)!;
  const valid = (d: Def) => {
    const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
    return validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion ?? 1, systemFamily: kind.family, definitionKind: d.definitionKind, payload: d.payload } } });
  };
  type Cost = { contributionKey: string; data: { kind: string; amount?: number; parameter?: string; step?: { size: number } } };
  const costs = (k: string) => (current(k).payload.costContributions as Cost[]);
  const base = (k: string) => costs(k).find((c) => c.contributionKey === "targeting.base")!.data.amount;

  it("the candidate includes the shipped Targeting catalog and the two current-canon amendments; every record passes the real M5 reader", () => {
    expect(CANDIDATE.sources).toEqual(expect.arrayContaining([{ module: "targeting.json" }, { curated: "b3-targeting-amendments.json" }, { curated: "b3-construction-revision.json" }]));
    expect(TARGETING.filter((d) => d.definitionKind === "SPELL_TARGETING")).toHaveLength(10);
    expect(TARGETING.filter((d) => d.definitionKind === "MANEUVER_TARGETING")).toHaveLength(9);
    for (const d of [...TARGETING, ...AMENDED, REVISED]) { const o = valid(d); expect(o.ok, `${d.canonicalKey}: ${JSON.stringify(o.ok ? null : o.problems)}`).toBe(true); }
    expect(AMENDED.map((d) => d.canonicalKey)).toEqual(["spell.targeting.projectile", "spell.targeting.line"]);
  });
  it("Base MP per Targeting Type (s628): Self 0, Touch 1, Single 3, Multi 5, Line 5, Cone 5, Radius 6, Zone 8, Aura 6; Projectile 3 by ruling M5-SC-039", () => {
    const keys = ["self", "touch", "single_target", "multi_target", "line", "cone", "radius", "zone", "aura", "projectile"];
    expect(keys.map((k) => base(`spell.targeting.${k}`))).toEqual([0, 1, 3, 5, 5, 5, 6, 8, 6, 3]);
    expect(TARGETING.find((d) => d.canonicalKey === "spell.targeting.projectile")!.payload.costContributions).toEqual(expect.arrayContaining([expect.objectContaining({ data: { kind: "BASE_DEFERRED", conflictKey: "M5-SC-039" } })])); // the WO6 module is unchanged
  });
  it("scaling (s631): +2 MP per 15 ft range; Line +3 / 10 ft length and +4 / 5 ft width; Cone +3 / 10 ft; +3 MP per extra target; Mobile Zone +5; Aura from a summon, object or anchor +4; no Trigger / Glyph cost (W2-C14) and no radius expansion (M5-SC-024)", () => {
    const step = (k: string, c: string) => { const x = costs(k).find((y) => y.contributionKey === c)!.data; return [x.amount, x.step?.size ?? null]; };
    for (const k of ["single_target", "multi_target", "projectile", "radius", "zone"]) expect(step(`spell.targeting.${k}`, "targeting.range_extension"), k).toEqual([2, 15]);
    expect([step("spell.targeting.line", "targeting.line_length_extension"), step("spell.targeting.line", "targeting.line_width_extension"), step("spell.targeting.cone", "targeting.cone_length_extension")]).toEqual([[3, 10], [4, 5], [3, 10]]);
    expect([step("spell.targeting.multi_target", "targeting.additional_target")[0], step("spell.targeting.zone", "targeting.mobile_zone")[0], step("spell.targeting.aura", "targeting.aura_source")[0]]).toEqual([3, 5, 4]);
    const all = [...TARGETING, ...AMENDED].flatMap((d) => (d.payload.costContributions as Cost[]).map((c) => c.contributionKey));
    expect(all.filter((c) => /trigger|glyph|anchor_placement|radius_extension|zone_extension|aura_extension/.test(c))).toEqual([]);
  });
  it("areas (s630) and range (s629, s772): Spell Range 15 ft x PER plus steps; Cone 10 ft x PRO; Radius, Zone and Aura 5 ft x PRO; Line 10 ft x PRO long and 5 ft x ceil(PRO / 2) wide (M5-SC-040)", () => {
    type T = { range: { formula?: { expression: string } }; measures: Array<{ measure: string; formula?: { expression: string } }> };
    const t = (k: string) => (current(k).payload.rules as { targeting: T }).targeting;
    expect(t("spell.targeting.single_target").range.formula!.expression).toBe("base_range + range_extension * 15");
    const m = (k: string) => t(k).measures.map((x) => [x.measure, x.formula?.expression ?? null]);
    expect(m("spell.targeting.cone")).toEqual([["LENGTH", "10 * pro + length_extension * 10"]]);
    for (const k of ["radius", "zone", "aura"]) expect(m(`spell.targeting.${k}`), k).toEqual([["RADIUS", "5 * pro"]]);
    expect(m("spell.targeting.line")).toEqual([["LENGTH", "10 * pro + length_extension * 10"], ["WIDTH", "5 * ceil(pro / 2) + width_extension * 5"]]);
  });
  it("W2-G19: the construction rule revision adds the shipped M5-WO9 / WO11 / WO12 policies and changes no WO5 field; no active-magic policy (OV-01–OV-03); the approved M6-WO8-A extension (W2-C15) without a Performance Condition", () => {
    const p = REVISED.payload as Record<string, unknown>;
    expect([REVISED.canonicalKey, REVISED.definitionKind]).toEqual([WO5.canonicalKey, WO5.definitionKind]);
    // W2-C28 (owner, checkpoint 19): the one WO5 field changed — Casting Condition capacity follows the chosen Authority's rank.
    const spell = (v: unknown) => v as { castingConditions: { capacitySource: string } };
    for (const [k, v] of Object.entries(WO5.payload)) {
      if (k !== "spell") expect(p[k], k).toEqual(v);
      else {
        expect([spell(v).castingConditions.capacitySource, spell(p[k]).castingConditions.capacitySource]).toEqual(["ARCANE_RANK", "AUTHORITY_RANK"]);
        expect({ ...spell(p[k]), castingConditions: { ...spell(p[k]).castingConditions, capacitySource: "ARCANE_RANK" } }).toEqual(v);
      }
    }
    expect(Object.keys(p).filter((k) => !(k in WO5.payload)).sort()).toEqual(["conditionPolicy", "effectExecutionPolicy", "maneuverCostPolicy"]);
    expect(p.activeMagicPolicy).toBeUndefined();
    expect((p.maneuverCostPolicy as { extension?: unknown }).extension).toEqual({ version: "M6-WO8-A", floor: "COMMITTED_ACTION_AP" }); // W2-C15 (owner, checkpoint 22)
    for (const s of CANDIDATE.sources) if (s.curated) for (const d of (read(`content/core-playtest/${s.curated}`).definitions as Def[])) expect(d.canonicalKey, "no Performance Skill or Condition (W2-C15)").not.toMatch(/performance/);
    expect((p.effectExecutionPolicy as { defaultChainBehavior: string }).defaultChainBehavior).toBe("SUCCESS_ONLY"); // M5-SC-014
  });
});

describe("RULES-WO2 B3 — Direct Damage (s842) and the Instant Duration: the first complete Spell construction journey", () => {
  const FILE = read("content/core-playtest/b3-spell-direct-damage.json") as { definitions: Def[]; keywords: Array<{ canonicalKey: string; category?: string }>; keywordCategory: { canonicalKey: string } };
  const DIRECT = FILE.definitions.find((d) => d.canonicalKey === "spell.effect.direct_damage")!;
  const INSTANT = FILE.definitions.find((d) => d.canonicalKey === "spell.duration.instant")!;
  const AFFINITIES = read("packages/prowess-game/src/content/core-playtest-v0.1/affinity.json").definitions as Def[];
  type Effect = { parameters: Array<{ parameter: string; kind: string; allowed?: string[]; default: unknown; maximum?: unknown; minimum?: number }>; resolutionChoice: { parameter: string; attack: { attackType: string }; save: { validSaves: string[]; parameter: string } }; damage: { diceParameter: string; damageType: { default: string; keyword: string; conversion: string }; outcomes: Record<string, { SUCCESS: string; FAILURE: string }> }; duration: { allowed: string[]; sustainEligible: boolean } };
  const effect = (DIRECT.payload.rules as { effect: Effect }).effect;
  const refs = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(refs);
    if (v !== null && typeof v === "object") {
      const r = v as Record<string, unknown>;
      if (Object.keys(r).length === 1 && typeof r.$ref === "string") return { entityId: fakeId(r.$ref, 1), entityVersionId: fakeId(r.$ref, 2), canonicalKey: r.$ref, definitionKind: AFFINITIES.find((a) => a.canonicalKey === r.$ref)!.definitionKind, systemFamily: "AFFINITY" };
      return Object.fromEntries(Object.entries(r).map(([k, x]) => [k, refs(x)]));
    }
    return v;
  };

  it("Direct Damage (s842) is a SPELL_EFFECT version 2 accepted by the real M5 reader; it and the Instant Duration are in the candidate", () => {
    expect([DIRECT.schemaVersion, DIRECT.definitionKind]).toEqual([2, "SPELL_EFFECT"]);
    for (const d of [DIRECT, INSTANT]) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const o = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: refs(d.payload) } } });
      expect(o.ok, `${d.canonicalKey}: ${JSON.stringify(o.ok ? null : o.problems)}`).toBe(true);
    }
    expect(CANDIDATE.sources).toContainEqual({ curated: "b3-spell-direct-damage.json" });
  });
  it("Direct Damage (s842): 4 MP per Character Die, dice up to the caster's Prowess (s834), Arcana Trained, Single Target / Touch / Projectile, Instant only, no Sustain", () => {
    expect(DIRECT.payload.costContributions).toEqual([{ contributionKey: "effect.direct_damage.dice", currency: "MP", data: { kind: "PER_UNIT", parameter: "dice", amount: 4, includedUnits: 0 } }]);
    expect(effect.parameters.find((q) => q.parameter === "dice")).toMatchObject({ kind: "COUNT", minimum: 1, maximum: { kind: "STAT", stat: "PRO" } });
    expect((DIRECT.payload.rules as { construction: { prerequisites: unknown[] } }).construction.prerequisites).toEqual([{ prerequisiteKey: "ARCANA_TRAINED", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: "TRAINED", authorities: ["ARCANE_AUTHORITY"] }]); // W2-C29
    expect(DIRECT.payload.compatibility).toEqual([{ relation: "TARGETING", allow: ["PROJECTILE", "SINGLE_TARGET", "TOUCH"] }]);
    expect([effect.duration.allowed, effect.duration.sustainEligible]).toEqual([["INSTANT"], false]);
  });
  it("Direct Damage (s842): Attack Roll or a Saving Throw chosen when the Spell is built (s838) — no default; hit full / miss none (s839); failed Save full / successful Save half (s840)", () => {
    expect(effect.resolutionChoice).toEqual({ parameter: "resolution", attack: { attackType: "ABILITY_ATTACK" }, save: { validSaves: ["STR", "AGI", "CON", "PRO", "PER", "RES"], parameter: "save" } });
    for (const k of ["resolution", "save"]) expect(effect.parameters.find((q) => q.parameter === k)!.default, k).toBeNull();
    expect(effect.damage.outcomes).toEqual({ ATTACK_ROLL: { SUCCESS: "FULL", FAILURE: "NO_DAMAGE" }, SAVING_THROW: { SUCCESS: "FULL", FAILURE: "HALF" } });
    expect(DIRECT.payload.outcomes).toEqual([]); // derived from the damage rule, never authored twice
    expect(DIRECT.payload.resolution).toBeNull();
  });
  it("Direct Damage (s842): Bludgeoning by default with exactly one Damage Type Keyword (s835–s836), converted only by a Damage Type Trait", () => {
    expect(effect.damage.damageType).toEqual({ default: "BLUDGEONING", keyword: "keyword.bludgeoning", conversion: "DAMAGE_TYPE_TRAIT" });
    const damageTypeKeywords = FILE.keywords.filter((k) => k.category === FILE.keywordCategory.canonicalKey).map((k) => k.canonicalKey);
    expect(damageTypeKeywords).toEqual(["keyword.bludgeoning"]);
    expect((DIRECT.payload.keywords as string[]).filter((k) => damageTypeKeywords.includes(k))).toEqual(["keyword.bludgeoning"]);
  });
  it("Direct Damage (s842): native Affinity access by rank — Emission (Evocation) and Transmutation from Trained, Manipulation and Conjuration from Expert", () => {
    const access = (DIRECT.payload.rules as { construction: { affinityAccess: Array<{ affinity: { $ref: string }; minimumRank: string }> } }).construction.affinityAccess;
    expect(access.map((a) => [a.affinity.$ref, a.minimumRank])).toEqual([["affinity.evocation", "TRAINED"], ["affinity.transmutation", "TRAINED"], ["affinity.manipulation", "EXPERT"], ["affinity.conjuration", "EXPERT"]]);
  });
  it("held, not populated: Area, Line, Cone and Chain Damage (F5 / F6 rulings); no Spell Chain Targeting is invented", () => {
    const keys = new Set<string>();
    for (const s of CANDIDATE.sources) { const file = s.module ? `packages/prowess-game/src/content/core-playtest-v0.1/${s.module}` : `content/core-playtest/${s.curated}`; for (const d of read(file).definitions as Def[]) keys.add(d.canonicalKey); }
    for (const k of ["spell.effect.area_damage", "spell.effect.line_damage", "spell.effect.cone_damage", "spell.effect.chain_damage", "spell.targeting.chain"]) expect(keys.has(k), k).toBe(false);
  });
  it("checkpoint 21: Ongoing Damage (s847) — 6 MP for 1 die and 1 round, +6 per die, +3 per round, dice up to Prowess, one initial Save from all six, no damage on a successful Save", () => {
    const dd = read("content/core-playtest/b3-spell-direct-damage.json") as { definitions: Def[] };
    const o = dd.definitions.find((d) => d.canonicalKey === "spell.effect.ongoing_damage")!.payload as unknown as { keywords: string[]; compatibility: Array<{ allow: string[] }>; costContributions: Array<{ data: unknown }>; rules: { construction: { prerequisites: Array<{ minimumRank: string; authorities: string[] }>; affinityAccess: Array<{ affinity: { $ref: string }; minimumRank: string }> }; effect: { saveChoice: unknown; durationRounds: unknown; duration: { allowed: string[] }; damage: { outcomes: unknown; damageType: { default: string } }; parameters: Array<{ parameter: string; maximum: unknown }> } } };
    expect(o.costContributions.map((c) => c.data)).toEqual([{ kind: "FIXED", amount: 6 }, { kind: "PER_UNIT", parameter: "dice", amount: 6, includedUnits: 1 }, { kind: "PER_UNIT", parameter: "rounds", amount: 3, includedUnits: 1 }]);
    expect(o.rules.effect.parameters.find((q) => q.parameter === "dice")!.maximum).toEqual({ kind: "STAT", stat: "PRO" });
    expect([o.rules.effect.saveChoice, o.rules.effect.durationRounds, o.rules.effect.duration.allowed]).toEqual([{ parameter: "save", validSaves: ["STR", "AGI", "CON", "PRO", "PER", "RES"] }, { parameter: "rounds" }, ["ROUNDS"]]);
    expect([o.rules.effect.damage.outcomes, o.rules.effect.damage.damageType.default]).toEqual([{ SAVING_THROW: { SUCCESS: "FULL", FAILURE: "NO_DAMAGE" } }, "BLUDGEONING"]);
    expect(o.rules.construction.prerequisites[0]).toMatchObject({ minimumRank: "EXPERT", authorities: ["ARCANE_AUTHORITY"] });
    expect(o.rules.construction.affinityAccess.map((a) => `${a.affinity.$ref} ${a.minimumRank}`)).toEqual(["affinity.evocation TRAINED", "affinity.transmutation TRAINED", "affinity.manipulation EXPERT", "affinity.conjuration EXPERT"]); // "Same as Direct Damage"
    expect([o.keywords, o.compatibility[0]!.allow]).toEqual([["keyword.bludgeoning", "keyword.damage", "keyword.duration", "keyword.ongoing", "keyword.scaling"], ["SINGLE_TARGET", "TOUCH"]]);
  });
  it("the Instant Duration is the shipped M5-WO9 Duration unchanged (s657–s658)", () => {
    expect(INSTANT.payload).toMatchObject({ durationConcept: "INSTANT", costContributions: [], rules: { duration: { branch: "SPELL", availability: "EXECUTABLE", costStatus: "UNLISTED", futureRuntime: { sustain: false, manaLock: false, concentration: "NONE", persists: false } } } });
  });
});

describe("RULES-WO2 entry ledger — section coverage is kept apart from individual-rule completion", () => {
  const DOCS = "docs/content/rules-wo2";
  /** RFC 4180 rows (the generated CSVs quote cells holding commas, quotes or newlines). */
  const csvRows = (f: string) => {
    const text = readFileSync(path.join(ROOT, DOCS, f), "utf8");
    const rows: string[][] = [];
    let row: string[] = []; let cell = ""; let quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i]!;
      if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
      else if (c === '"') quoted = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c;
    }
    const [head, ...body] = rows;
    return body.map((r) => Object.fromEntries(head!.map((h, k) => [h, r[k]!])));
  };
  const entries = csvRows("entry-ledger.csv");
  const summary = read(`${DOCS}/entry-summary.json`) as { entries: number; byBatch: Record<string, { entries: number; entryStatus: Record<string, number> }> };
  const candidateKeys = new Set<string>();
  for (const s of CANDIDATE.sources) {
    const file = s.module ? `packages/prowess-game/src/content/core-playtest-v0.1/${s.module}` : `content/core-playtest/${s.curated}`;
    for (const d of read(file).definitions as Def[]) if (!CANDIDATE.exclude[d.canonicalKey]) candidateKeys.add(d.canonicalKey);
  }

  it("every source entry has one row (16,129 = 10,974 blocks + 5,155 table rows), with a text hash and no rule text", () => {
    expect(entries.length).toBe(16129);
    expect(summary.entries).toBe(16129);
    expect(Object.keys(entries[0]!)).toEqual(["entryId", "section", "batch", "type", "textSha256", "chars", "status", "records", "ref", "review"]);
    expect(new Set(entries.map((e) => e.entryId)).size).toBe(entries.length);
    for (const e of entries) expect(e.textSha256, e.entryId).toMatch(/^[0-9a-f]{16}$/);
  });

  it("each batch reconciles: its eight entry categories add up to its entries (= blocks + table rows), its section categories to its sections", () => {
    const sections = csvRows("section-status.csv");
    const s = summary as unknown as { byBatch: Record<string, { entries: number; ledgerBlocksPlusTableRows: number; entryStatus: Record<string, number>; sections: number; sectionStatus: Record<string, number> }> };
    let all = 0;
    for (const [batch, b] of Object.entries(s.byBatch)) {
      expect(Object.keys(b.entryStatus), batch).toEqual(["POPULATED", "RULED", "TABLE_JUDGMENT", "REFERENCE_ONLY", "DUPLICATE", "APPLICATION_GAP", "UNRESOLVED_CANON", "UNIMPLEMENTED", "UNIMPLEMENTED_LATER_BATCH", "PROVISIONAL_REFERENCE_ONLY", "PROVISIONAL_DUPLICATE"]);
      expect(Object.values(b.entryStatus).reduce((a, x) => a + x, 0), batch).toBe(b.entries);
      expect(b.entries, batch).toBe(b.ledgerBlocksPlusTableRows);
      expect(entries.filter((e) => e.batch === batch).length, batch).toBe(b.entries);
      expect(Object.values(b.sectionStatus).reduce((a, x) => a + x, 0), batch).toBe(b.sections);
      expect(sections.filter((r) => r.batch === batch).length, batch).toBe(b.sections);
      all += b.entries;
    }
    expect(all).toBe(16129);
  });

  it("every record a review names is in the candidate Release (or held out by name)", () => {
    for (const e of entries.filter((x) => x.records)) for (const k of e.records!.split(" ")) expect(candidateKeys.has(k), `${e.entryId} → ${k}`).toBe(true);
  });

  it("B1 is not marked complete: deferred, held and pending entries are counted, never folded into a section's coverage", () => {
    const b1 = summary.byBatch.B1!.entryStatus;
    expect(b1.UNRESOLVED_CANON).toBeGreaterThan(0); // Orcani (W2-C01)
    expect(b1.UNIMPLEMENTED).toBe(0); // every B1 rule now has a record (the DC table is a written reference rule)
    expect(b1.APPLICATION_GAP).toBeGreaterThan(0); // the once-per-Mission racial rerolls (W2-G07)
    expect(b1.UNIMPLEMENTED_LATER_BATCH).toBeGreaterThan(0);
    const status = Object.fromEntries(csvRows("section-status.csv").map((r) => [r.key, r.status]));
    expect([status.s166, status.s167]).toEqual(["UNRESOLVED_CANON", "UNRESOLVED_CANON"]);
    expect(status.s176).toBe("COMPLETE"); // Stone Build is applied, not prose-only
    expect(entries.find((e) => e.entryId === "s176.b2")).toMatchObject({ status: "POPULATED", records: "ancestry.dwarf" });
    // Once-per-Mission rerolls are established mechanics the app does not apply: application gaps, not complete.
    expect(entries.find((e) => e.entryId === "s170.b2")).toMatchObject({ status: "APPLICATION_GAP", ref: "W2-G07" }); // Lucky Creature
    expect(entries.find((e) => e.entryId === "s173.b2")).toMatchObject({ status: "APPLICATION_GAP", ref: "W2-G07" }); // Studious Observer
    expect([status.s170, status.s173]).toEqual(["PARTIAL", "PARTIAL"]);
  });

  it("table judgment and application gaps are kept apart; the HP, Movement and Initiative bonuses are populated now that W2-G04 applies them", () => {
    const byId = (id: string) => entries.find((e) => e.entryId === id)!;
    for (const id of ["s226.b1", "s226.b2", "s226.b3", "s232.b1", "s232.b2", "s232.b3", "s408.b1", "s415.b1"]) expect(byId(id).status, id).toBe("POPULATED");
    for (const id of ["s225.b1", "s231.b1"]) expect(byId(id), id).toMatchObject({ status: "POPULATED", ref: "" }); // chosen save bonus, applied once recorded (W2-G05)
    // Fixed benefits keep their mechanical meaning: missing tracking is an application gap, never GM discretion.
    for (const id of ["s408.b3", "s408.b4", "s415.b3"]) expect(byId(id), id).toMatchObject({ status: "APPLICATION_GAP", ref: "W2-G12" });
    expect(byId("s415.b4")).toMatchObject({ status: "UNRESOLVED_CANON", ref: "W2-C05" }); // Mana cost not stated
    // TABLE_JUDGMENT only where the rule's own text gives the decision to the GM.
    const tj = entries.filter((e) => e.status === "TABLE_JUDGMENT").map((e) => e.section);
    // s517 b3: "If a move uses multiple dice, the GM determines whether the damage can increase cleanly" (the preview fails
    // closed rather than decide).
    // Checkpoint 6 adds the Skill lines whose text hands the outcome to the GM ("the GM provides one meaningful fact", "the GM
    // must answer", "the GM approves", "unless the GM rules", "GM-defined").
    // Checkpoint 23 adds s2008 b8 ("GM-approved physical justification" for an Emitted Radius) and s2095 t1r6 ("The GM may
    // reduce or deny a discount").
    expect([...new Set(tj)].sort((a, b) => Number((a ?? "").slice(1)) - Number((b ?? "").slice(1)))).toEqual(["s15", "s276", "s293", "s311", "s327", "s343", "s344", "s350", "s385", "s517", "s541", "s573", "s840", "s993", "s994", "s998", "s999", "s1000", "s1082", "s1088", "s1092", "s1096", "s1098", "s1099", "s1103", "s1104", "s2008", "s2095"]); // checkpoint 21: Skill off-lane access at GM approval (s993, s1088, s1098, s1099, s1103, s1104), the Projectile attack roll (s1082), a lethal-hazard build (s1096); s1000 b16 (Skill off-lane access at GM approval); s994 b16 / s1092 b18 (checkpoint 18) and s999 b18 (checkpoint 19): off-lane Skill access "at GM approval"; s840 b3 (B3): which listed Save fits the spell
    // Every application gap names a gap the decision register describes, with the contract change it needs.
    const register = readFileSync(path.join(ROOT, "docs/content/rules-wo2/decision-register.md"), "utf8");
    for (const gap of new Set(entries.filter((e) => e.status === "APPLICATION_GAP").map((e) => e.ref))) expect(register, gap).toMatch(new RegExp(`\\| ${gap} \\|[^\\n]*\\|[^\\n]*\\|[^\\n]*\\|`));
  });

  it("worn Armor (W2-G10) is populated except Heavy armor's Stealth Disadvantage; the general weapon rules are reviewed", () => {
    const byId = (id: string) => entries.find((e) => e.entryId === id)!;
    const status = Object.fromEntries(csvRows("section-status.csv").map((r) => [r.key, r.status]));
    for (const s of ["s540", "s542", "s553", "s554", "s556", "s557"]) expect(status[s], s).toBe("COMPLETE");
    // s541 b2: refusing armor below its Strength Requirement is PROVISIONAL (P-01) — never counted as resolved; b3 stays
    // the GM's ruling.
    expect(status.s541).toBe("PARTIAL");
    expect(byId("s541.b2")).toMatchObject({ status: "UNRESOLVED_CANON", ref: "P-01" });
    expect(byId("s541.b3").status).toBe("TABLE_JUDGMENT");
    for (const id of ["s549.b7", "s555.b1", "s555.t1r3"]) expect(byId(id), id).toMatchObject({ status: "APPLICATION_GAP", ref: "W2-G10" });
    for (const id of ["s549.b4", "s549.b5", "s549.b6"]) expect(byId(id).status, id).toBe("POPULATED");
    expect(entries.filter((e) => e.ref === "W2-G10").every((e) => ["s549", "s555"].includes(e.section ?? ""))).toBe(true);
    // General weapon rules (s512–s538): every section reviewed; what play cannot execute is a named gap.
    for (let n = 512; n <= 538; n++) expect(csvRows("section-status.csv").find((r) => r.key === `s${n}`)!.reviewed, `s${n}`).toBe("yes");
    for (const s of ["s513", "s514", "s515", "s516", "s517", "s519", "s521", "s523", "s524", "s526", "s531", "s532"]) expect(status[s], s).toBe("COMPLETE");
    for (const id of ["s533.b2", "s534.b3", "s534.b4", "s535.b2", "s535.b3", "s536.b2"]) expect(byId(id), id).toMatchObject({ status: "APPLICATION_GAP", ref: "W2-G13" });
    for (const id of ["s527.b1", "s528.b1", "s529.b1", "s530.b1"]) expect(byId(id), id).toMatchObject({ status: "APPLICATION_GAP", ref: "W2-G11" });
    expect(byId("s522.b5")).toMatchObject({ status: "UNIMPLEMENTED_LATER_BATCH", ref: "B5" });
  });

  it("Martial: the entry review keeps conflicts (W2-C06–C08), gaps and applied bonuses apart", () => {
    const byId = (id: string) => entries.find((e) => e.entryId === id)!;
    for (const id of ["s356.b1", "s356.b2", "s357.b1", "s357.b3", "s367.b1", "s367.b2"]) expect(byId(id).status, id).toBe("POPULATED");
    // Expert +1 To-Hit stacking is applied PROVISIONALLY (P-02) and not counted as resolved.
    expect(byId("s366.b2")).toMatchObject({ status: "UNRESOLVED_CANON", ref: "P-02" });
    expect(byId("s366.b1")).toMatchObject({ status: "UNRESOLVED_CANON", ref: "W2-C08" });
    for (const id of ["s362.t1r3", "s373.t1r3"]) expect(byId(id), id).toMatchObject({ status: "UNRESOLVED_CANON", ref: "W2-C06" });
    for (const id of ["s363.b1", "s367.b3"]) expect(byId(id), id).toMatchObject({ status: "UNRESOLVED_CANON", ref: "W2-C07" });
    // W2-G14 (checkpoint 14): the Maneuver-only Signature slot and –1 Power Rating are applied.
    for (const id of ["s357.b2", "s366.b3"]) expect(byId(id), id).toMatchObject({ status: "POPULATED" });
    for (const id of ["s355.b1", "s365.b1"]) expect(byId(id), id).toMatchObject({ status: "POPULATED", ref: "" }); // chosen save (W2-G05)
  });

  it("an unreviewed section is never complete: heading-based reference / duplicate roles stay provisional", () => {
    const sections = csvRows("section-status.csv");
    for (const r of sections.filter((x) => x.reviewed === "no")) expect(r.status, r.key).not.toBe("COMPLETE");
    for (const e of entries.filter((x) => x.review === "HEADING_ROLE")) expect(e.status, e.entryId).toMatch(/^PROVISIONAL_/);
    expect(sections.find((r) => r.key === "s1766")!.status).toBe("PROVISIONAL"); // "WHAT IS FUSION?" (B4) — a heading role, not a review
  });

  it("Skill headers are partially populated: identity from the SKILL record, rank benefits still pending", () => {
    const skills = csvRows("skill-coverage.csv");
    expect(skills.map((s) => s.record).sort()).toEqual(B1.filter((d) => d.definitionKind === "SKILL").map((d) => d.canonicalKey).sort());
    // Athletics is reviewed in full: one entry waits on a decision (W2-C02); the mechanics the app does not apply yet are
    // application gaps, so the Skill is PARTIAL — never complete on written text alone.
    const athletics = skills.find((s) => s.record === "skill.athletics")!;
    expect(athletics.status).toBe("PARTIAL");
    expect(Number(athletics.applicationGaps)).toBeGreaterThan(0);
    expect(entries.find((e) => e.entryId === "s232.b4")).toMatchObject({ status: "UNRESOLVED_CANON", ref: "W2-C02" });
    expect(entries.find((e) => e.entryId === "s226.b4")).toMatchObject({ status: "POPULATED" }); // Throw Distance +5 ft per STR
    expect(entries.find((e) => e.entryId === "s234.b6")).toMatchObject({ status: "APPLICATION_GAP", ref: "W2-G08", records: "action.athletics.air_step_sustain benefit.athletics.master" });
    for (const s of skills.filter((x) => x.record !== "skill.athletics")) expect(["PARTIAL", "IDENTITY_ONLY"], s.record).toContain(s.status);
    const status = Object.fromEntries(csvRows("section-status.csv").map((r) => [r.key, r.status]));
    expect(status.s223).toBe("PARTIAL");
    for (const header of ["s201", "s239", "s263", "s299", "s320", "s336", "s353", "s374", "s387", "s403"]) expect(status[header], header).toBe("PARTIAL");
    expect(status.s176).toBe("COMPLETE"); // Stone Build is applied by the app
  });
});

describe("RULES-WO2 B2 — Skill-benefit Saving Throw bonuses (W2-G05)", () => {
  // Each list is the Save list the section names (s188 … s397); one Save is a fixed bonus, several a recorded choice.
  const EXPECTED: Record<string, string[]> = {
    "benefit.arcana.trained": ["PRO", "RES", "PER"], "benefit.arcana.expert": ["PRO", "RES", "PER"],
    "benefit.animal_handling.trained": ["RES", "CON", "PER"],
    "benefit.athletics.trained": ["STR", "CON", "AGI"], "benefit.athletics.expert": ["STR", "CON", "AGI"],
    "benefit.awareness.trained": ["PER"], "benefit.awareness.expert": ["PER"],
    "benefit.burglary.trained": ["AGI", "PER"], "benefit.burglary.expert": ["AGI", "PER"], "benefit.burglary.master": ["AGI", "PER"],
    "benefit.crafting.trained": ["RES", "PER"], "benefit.crafting.expert": ["RES", "PER"],
    "benefit.influence.trained": ["RES", "PER"], "benefit.influence.expert": ["RES", "PER"],
    "benefit.insight.trained": ["PER", "RES"], "benefit.insight.expert": ["PER", "RES"],
    "benefit.lore.trained": ["RES", "PER"], "benefit.lore.expert": ["RES", "PER"],
    "benefit.martial.trained": ["STR", "AGI", "CON"], "benefit.martial.expert": ["STR", "AGI", "CON"],
    "benefit.medicine.trained": ["CON", "RES"], "benefit.medicine.expert": ["CON", "RES"],
    "benefit.pilot.trained": ["AGI", "PER"], "benefit.pilot.expert": ["AGI", "PER"],
  };
  const benefits = [...ATHLETICS, ...SURVIVAL, ...MARTIAL, ...REMAINING].filter((d) => d.definitionKind === "SKILL_BENEFIT");

  it("every benefit whose section states a Save bonus carries exactly that +1 list (version 2), accepted by the M5 reader", () => {
    for (const [key, saves] of Object.entries(EXPECTED)) {
      const d = benefits.find((x) => x.canonicalKey === key)!;
      expect(d.schemaVersion, key).toBe(2);
      expect(d.payload.savingThrowBonuses, key).toEqual([{ bonusKey: saves.length === 1 ? "perception_save" : "save", amount: 1, stats: saves }]);
      const kind = PROWESS_DEFINITION_KINDS.SKILL_BENEFIT;
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolve(d.payload) } } });
      expect(outcome.ok, `${key}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
    }
  });

  it("held lists carry no Save bonus: Animal Handling Expert (names Influence, W2-C10) and Survival (W2-C03); no other benefit invents one", () => {
    const withSaves = benefits.filter((d) => d.payload.savingThrowBonuses !== undefined).map((d) => d.canonicalKey).sort();
    expect(withSaves).toEqual(Object.keys(EXPECTED).sort());
    for (const key of ["benefit.animal_handling.expert", "benefit.survival.trained", "benefit.survival.expert"]) expect(benefits.find((x) => x.canonicalKey === key)?.payload.savingThrowBonuses, key).toBeUndefined();
  });

  it("the rules text no longer says the chosen save bonus is unapplied, except where the list is held", () => {
    for (const d of benefits.filter((x) => x.payload.savingThrowBonuses !== undefined)) {
      const text = String((d as unknown as { rulesText?: string }).rulesText ?? "");
      expect(text, d.canonicalKey).toMatch(/Applied: .*Save.*\(W2-G05\)/);
      expect(text, d.canonicalKey).not.toMatch(/Not applied yet:[^\n]*W2-G05/);
    }
  });
});

describe("RULES-WO2 B2 — typed Signature slots and the Power adjustment (W2-G14, owner decision)", () => {
  const all = ["arcana", "martial", "lore"].flatMap((k) => read(`content/core-playtest/b2-skill-${k}.json`).definitions as Def[]);
  const p = (k: string) => all.find((d) => d.canonicalKey === k)!.payload as { signatureSlots?: unknown[]; powerAdjustments?: unknown[] };
  const text = (k: string) => (all.find((d) => d.canonicalKey === k) as unknown as { rulesText: string }).rulesText;
  it("Arcana: one Spell-only slot; Martial: one Maneuver-only slot; Lore Trained and Expert: one flexible slot each", () => {
    expect(p("benefit.arcana.trained").signatureSlots).toEqual([{ slotKey: "signature_spell", amount: 1, abilityKinds: ["SPELL"] }]);
    expect(p("benefit.martial.trained").signatureSlots).toEqual([{ slotKey: "signature_maneuver", amount: 1, abilityKinds: ["MANEUVER"] }]);
    for (const k of ["benefit.lore.trained", "benefit.lore.expert"]) expect(p(k).signatureSlots, k).toEqual([{ slotKey: "signature_ability", amount: 1, abilityKinds: ["SPELL", "MANEUVER"] }]);
    for (const k of ["benefit.arcana.expert", "benefit.martial.expert", "benefit.lore.master", "benefit.arcana.master"]) expect(all.find((d) => d.canonicalKey === k)?.payload.signatureSlots, k).toBeUndefined();
    for (const k of ["benefit.arcana.trained", "benefit.martial.trained", "benefit.lore.trained"]) expect(text(k), k).toMatch(/in addition to the shared Signature capacity/);
  });
  it("Martial Expert: –1 Power Rating (min 2), applied with its source; no other benefit adjusts Power", () => {
    expect(p("benefit.martial.expert").powerAdjustments).toEqual([{ adjustmentKey: "power_rating", amount: -1, minimum: 2 }]);
    expect(text("benefit.martial.expert")).toContain("the weapon's own Power is unchanged and the damage preview names this benefit as the source (W2-G14)");
    expect(all.filter((d) => d.payload.powerAdjustments !== undefined).map((d) => d.canonicalKey)).toEqual(["benefit.martial.expert"]);
  });
});

describe("RULES-WO2 B3 — Healing Spell Branch (s914–s928) and Medicine's reduction (s377, s383, W2-G17)", () => {
  const healing = read("content/core-playtest/b3-spell-healing.json").definitions as Def[];
  const p = (k: string) => healing.find((d) => d.canonicalKey === k)!.payload as { effectFamily: string; keywords: string[]; costContributions: Array<{ data: Record<string, unknown> }>; compatibility: Array<{ allow: string[] }>; rules: { construction: { prerequisites: Array<{ skillKey: string; minimumRank: string }>; affinityAccess: Array<{ affinity: { $ref: string }; minimumRank: string }> }; effect: { parameters: Array<{ parameter: string; maximum: unknown }>; duration: { allowed: string[]; sustainEligible: boolean } } } };
  const HEAL = [{ reductionKey: "healing_base_mp", effectFamily: "HEALING", amount: 1 }];
  it("Direct Healing 6 / CD, Self Healing 4 / CD, Stabilization 10 flat; Targeting as listed; dice capped at Prowess (s638)", () => {
    expect(healing.map((d) => d.canonicalKey).sort()).toEqual(["spell.effect.direct_healing", "spell.effect.ongoing_healing", "spell.effect.self_healing", "spell.effect.stabilization"]); // Ongoing Healing: checkpoint 22
    expect(p("spell.effect.direct_healing").costContributions[0]!.data).toEqual({ kind: "PER_UNIT", parameter: "dice", amount: 6, includedUnits: 0 });
    expect(p("spell.effect.self_healing").costContributions[0]!.data).toEqual({ kind: "PER_UNIT", parameter: "dice", amount: 4, includedUnits: 0 });
    expect(p("spell.effect.stabilization").costContributions[0]!.data).toEqual({ kind: "FIXED", amount: 10 });
    expect([p("spell.effect.direct_healing").compatibility[0]!.allow, p("spell.effect.self_healing").compatibility[0]!.allow, p("spell.effect.stabilization").compatibility[0]!.allow]).toEqual([["PROJECTILE", "SINGLE_TARGET", "TOUCH"], ["SELF"], ["TOUCH"]]);
    for (const k of ["spell.effect.direct_healing", "spell.effect.self_healing"]) expect(p(k).rules.effect.parameters.find((x) => x.parameter === "dice")!.maximum, k).toEqual({ kind: "STAT", stat: "PRO" });
  });
  it("each is a HEALING Effect, Instant, not Sustainable, needs Arcana Expert and Medicine Trained (P-04), and carries the Healing Keyword (W2-C26)", () => {
    for (const d of healing.filter((h) => h.canonicalKey !== "spell.effect.ongoing_healing")) {
      const x = p(d.canonicalKey);
      expect(x.effectFamily, d.canonicalKey).toBe("HEALING");
      expect(x.keywords, d.canonicalKey).toContain("keyword.healing");
      expect([x.rules.effect.duration.allowed, x.rules.effect.duration.sustainEligible]).toEqual([["INSTANT"], false]);
      expect(x.rules.construction.prerequisites.map((q) => [q.skillKey, q.minimumRank])).toEqual([["skill.arcana", "EXPERT"], ["skill.medicine", "TRAINED"]]);
      expect(x.rules.construction.affinityAccess.map((a) => [a.affinity.$ref, a.minimumRank])).toEqual([["affinity.enhancement", "TRAINED"], ["affinity.divination", "TRAINED"], ["affinity.manipulation", "EXPERT"], ["affinity.transmutation", "EXPERT"]]);
      expect((d as unknown as { rulesText: string }).rulesText).toContain("play does not change HP");
    }
    // Area Healing and Revival are held (W2-C16; revival operation). Ongoing Healing is populated at checkpoint 22 (W2-G28(e)).
    expect(healing.some((d) => /area_healing|revival/.test(d.canonicalKey))).toBe(false);
    const og = p("spell.effect.ongoing_healing") as unknown as { costContributions: Array<{ data: unknown }>; rules: { construction: { prerequisites: Array<{ skillKey: string; minimumRank: string }> }; effect: { durationTier: unknown; duration: { allowed: string[] } } } };
    expect(og.costContributions.map((c) => c.data)).toEqual([{ kind: "FIXED", amount: 10 }, { kind: "PER_UNIT", parameter: "dice", amount: 10, includedUnits: 1 }, { kind: "PER_UNIT", parameter: "rounds", amount: 5, includedUnits: 1 }, { kind: "PER_SELECTION", parameter: "durationTier", amounts: { ROUNDS: 0, COMBAT: 25, SCENE: 30, MISSION: 50 } }]);
    expect(og.rules.effect.durationTier).toEqual({ parameter: "durationTier", requirements: { COMBAT: { stat: "PRO", minimum: 4 }, SCENE: { stat: "PRO", minimum: 5 }, MISSION: { stat: "PRO", minimum: 7 } } });
    expect(og.rules.construction.prerequisites.map((q) => [q.skillKey, q.minimumRank])).toEqual([["skill.arcana", "MASTER"], ["skill.medicine", "EXPERT"]]);
  });
  it("Medicine Trained and Expert each reduce Healing Effects' base MP by 1 (−2 in total at Expert); Master adds none", () => {
    const m = read("content/core-playtest/b2-skill-medicine.json").definitions as Def[];
    for (const k of ["benefit.medicine.trained", "benefit.medicine.expert"]) expect(m.find((d) => d.canonicalKey === k)!.payload.spellCostReductions, k).toEqual(HEAL);
    expect(m.find((d) => d.canonicalKey === "benefit.medicine.master")?.payload.spellCostReductions).toBeUndefined();
    expect((read("content/core-playtest/candidate.json").sources as Array<{ curated?: string }>).some((x) => x.curated === "b3-spell-healing.json")).toBe(true);
  });
});

describe("RULES-WO2 B3 — Spell Durations and Casting Conditions (s656–s676; M5-SC-021, M5-SC-028)", () => {
  const dc = read("content/core-playtest/b3-durations-casting-conditions.json").definitions as Def[];
  const q = (k: string) => dc.find((d) => d.canonicalKey === k)!.payload as { durationConcept?: string; costContributions: Array<{ contributionKey: string; currency: string; data: Record<string, unknown> }>; rules: { duration?: { availability: string; costStatus: string; futureRuntime: { sustain: boolean; manaLock: boolean; persists: boolean } }; condition?: { availability: string } } };
  it("populates the Timed Durations Rounds, Combat, Scene, Mission (s657, s659): executable, no listed cost, no Sustain", () => {
    const durations = dc.filter((d) => d.definitionKind === "SPELL_DURATION");
    expect(durations.map((d) => [d.canonicalKey, (d.payload as { durationConcept: string }).durationConcept])).toEqual([["spell.duration.rounds", "ROUNDS"], ["spell.duration.combat", "COMBAT"], ["spell.duration.scene", "SCENE"], ["spell.duration.mission", "MISSION"]]);
    for (const d of durations) {
      const r = q(d.canonicalKey).rules.duration!;
      expect([r.availability, r.costStatus, r.futureRuntime.sustain, r.futureRuntime.manaLock, q(d.canonicalKey).costContributions], d.canonicalKey).toEqual(["EXECUTABLE", "UNLISTED", false, false, []]);
    }
  });
  it("populates the executable Casting Conditions with the source's benefits (s670, s672–s675)", () => {
    const amounts = (k: string) => q(k).costContributions.map((c) => [c.currency, c.data.modifier, c.data.amount ?? c.data.amounts]);
    expect(amounts("spell.casting_condition.verbal")).toEqual([["MP", "MP_PERCENT_REDUCTION", 10]]);
    expect(amounts("spell.casting_condition.somatic")).toEqual([["AP", "AP_REDUCTION", 1]]);
    expect(amounts("spell.casting_condition.immobile")).toEqual([["MP", "MP_PERCENT_REDUCTION", 10]]);
    expect(amounts("spell.casting_condition.anchored")).toEqual([["MP", "MP_PERCENT_REDUCTION", 15]]);
    expect(amounts("spell.casting_condition.charge")).toEqual([["MP", "MP_PERCENT_REDUCTION", 10], ["AP", "AP_COMMITMENT", 1]]);
    expect(amounts("spell.casting_condition.limited_use")).toEqual([["MP", "MP_PERCENT_REDUCTION", { SCENE: 10, COMBAT: 20, MISSION: 30 }]]);
    for (const d of dc.filter((x) => x.definitionKind === "SPELL_CASTING_CONDITION")) expect(q(d.canonicalKey).rules.condition!.availability, d.canonicalKey).toBe("EXECUTABLE");
  });
  it("holds Sustained, Mana Lock, Permanent, Material, Delayed, Environmental, Risk and Focus; keeps the flat 30% cap", () => {
    const held = ["sustained", "mana_lock", "permanent_by_special_rule"].map((k) => `spell.duration.${k}`).concat(["material", "delayed", "environmental", "risk", "focus"].map((k) => `spell.casting_condition.${k}`));
    for (const k of held) expect(dc.some((d) => d.canonicalKey === k), k).toBe(false);
    const policy = (read("content/core-playtest/b3-construction-revision.json").definitions as Def[])[0]!.payload.conditionPolicy as { spellMpPercentMaximum: number };
    expect(policy.spellMpPercentMaximum).toBe(30);
    expect(CANDIDATE.sources.some((x) => x.curated === "b3-durations-casting-conditions.json")).toBe(true);
  });
  it("every record is accepted by the real M5 reader and names its source sections", () => {
    for (const d of dc) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: d.payload } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
      expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).toMatch(/\(s6[5-7]\d/);
    }
  });
});

describe("RULES-WO2 B3 — exact authored Environmental instances (s675; RULES-WO1 exact instances; checkpoint 18)", () => {
  const dc = read("content/core-playtest/b3-durations-casting-conditions.json").definitions as Def[];
  const q = (k: string) => dc.find((d) => d.canonicalKey === k)!.payload as { costContributions: Array<{ data: Record<string, unknown> }>; restriction: { restrictionKey: string }; rules: { condition: { availability: string; runtimeRequirements: Array<{ requirement: { factKey: string } }>; incompatibleRestrictions: string[] } } };
  it("Darkness and Light: −15% MP each (s675), executable, each names its environment and excludes the other", () => {
    for (const [k, rk, fact, other] of [["spell.casting_condition.environmental_darkness", "ENVIRONMENTAL_DARKNESS", "runtime.inDarkness", "ENVIRONMENTAL_LIGHT"], ["spell.casting_condition.environmental_light", "ENVIRONMENTAL_LIGHT", "runtime.inLight", "ENVIRONMENTAL_DARKNESS"]]) {
      const x = q(k!);
      expect([x.restriction.restrictionKey, x.costContributions.map((c) => [c.data.modifier, c.data.amount]), x.rules.condition.availability, x.rules.condition.runtimeRequirements.map((r) => r.requirement.factKey), x.rules.condition.incompatibleRestrictions], k).toEqual([rk, [["MP_PERCENT_REDUCTION", 15]], "EXECUTABLE", [fact], [other]]);
    }
  });
  it("no generic Environmental or Delayed template, and no terrain, weather or material instance without its named subject", () => {
    const keys = dc.map((d) => d.canonicalKey);
    expect(keys.filter((k) => /environmental|delayed/.test(k)).sort()).toEqual(["spell.casting_condition.environmental_darkness", "spell.casting_condition.environmental_light"]);
  });
  it("every general Targeting, Duration and Casting Condition record lists all six Affinities (W2-G23 option 1a)", () => {
    const all = ["b3-affinity-general-access.json", "b3-targeting-amendments.json", "b3-durations-casting-conditions.json", "b3-spell-direct-damage.json"].flatMap((f) => read(`content/core-playtest/${f}`).definitions as Def[]).filter((d) => ["SPELL_TARGETING", "SPELL_DURATION", "SPELL_CASTING_CONDITION"].includes(d.definitionKind));
    expect(all.length).toBe(10 + 5 + 8);
    for (const d of all) expect(((d.payload.rules as { construction: { affinityAccess: Array<{ $ref: string }> } }).construction.affinityAccess.map((a) => a.$ref)), d.canonicalKey).toEqual(["affinity.evocation", "affinity.conjuration", "affinity.transmutation", "affinity.divination", "affinity.enhancement", "affinity.manipulation"]);
  });
  it("the Healing Effects keep their ranked Native Affinity access and scope Arcana to Arcane Authority (W2-C25 2a + 3a)", () => {
    for (const d of (read("content/core-playtest/b3-spell-healing.json").definitions as Def[]).filter((h) => h.canonicalKey !== "spell.effect.ongoing_healing")) {
      const c = (d.payload.rules as { construction: { prerequisites: Array<{ skillKey: string; minimumRank: string; authorities?: string[] }>; affinityAccess: unknown[] } }).construction;
      expect(c.prerequisites.map((x) => [x.skillKey, x.minimumRank, x.authorities ?? null]), d.canonicalKey).toEqual([["skill.arcana", "EXPERT", ["ARCANE_AUTHORITY"]], ["skill.medicine", "TRAINED", null]]);
      expect(c.affinityAccess).toHaveLength(4);
    }
  });
});

describe("RULES-WO2 B3 — Debuff (s987–s994) and Control (s1086–s1092) Effects, checked against the source", () => {
  const dc = read("content/core-playtest/b3-spell-debuff-control.json") as { definitions: Def[]; keywords: Array<{ canonicalKey: string }> };
  type P = { effectFamily: string; keywords: string[]; compatibility: Array<{ allow: string[] }>; costContributions: Array<{ data: Record<string, unknown> }>; resolution: { mode: string }; rules: { construction: { prerequisites: Array<{ skillKey: string; minimumRank: string; authorities?: string[] }>; affinityAccess: Array<{ affinity: { $ref: string }; minimumRank: string }> }; effect: { saveChoice: { validSaves: string[] }; durationRounds: { parameter: string }; duration: { allowed: string[] } } } };
  const p = (k: string) => dc.definitions.find((d) => d.canonicalKey === `spell.effect.${k}`)!.payload as unknown as P;
  const resolveAffinityRefs = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(resolveAffinityRefs);
    if (v !== null && typeof v === "object") {
      const r = v as Record<string, unknown>;
      if (Object.keys(r).length === 1 && typeof r.$ref === "string") return { entityId: fakeId(r.$ref, 1), entityVersionId: fakeId(r.$ref, 2), canonicalKey: r.$ref, definitionKind: "AFFINITY", systemFamily: PROWESS_DEFINITION_KINDS.AFFINITY.family };
      return Object.fromEntries(Object.entries(r).map(([k, x]) => [k, resolveAffinityRefs(x)]));
    }
    return v;
  };
  // [key, family, base MP (or per-selection), per extra round, Saves, Arcana rank, Native access, Targeting, source Keywords]
  const SOURCE: Array<[string, string, unknown, number, string[], string, string[], string[], string[]]> = [
    ["encumbering_pressure", "DEBUFF", 10, 4, ["STR", "CON", "PRO"], "EXPERT", ["manipulation TRAINED", "transmutation EXPERT", "enhancement EXPERT"], ["AURA", "PROJECTILE", "SINGLE_TARGET", "ZONE"], ["action", "conditional", "debuff", "duration", "movement"]],
    ["weapon_tax", "DEBUFF", 12, 4, ["STR", "AGI", "PRO"], "EXPERT", ["manipulation EXPERT", "transmutation EXPERT", "enhancement MASTER"], ["PROJECTILE", "SINGLE_TARGET", "TOUCH"], ["action", "conditional", "debuff", "duration", "weapon"]],
    ["mana_disruption", "DEBUFF", 14, 5, ["RES", "PRO", "PER"], "MASTER", ["manipulation EXPERT", "divination EXPERT", "evocation MASTER"], ["AURA", "PROJECTILE", "SINGLE_TARGET", "ZONE"], ["action", "conditional", "debuff", "duration", "mana", "spell"]],
    ["combat_interference", "DEBUFF", { ATTACK_ROLLS: 8, DAMAGE_ROLLS: 10 }, 4, ["RES", "PER", "PRO"], "TRAINED", ["manipulation TRAINED", "divination TRAINED", "enhancement EXPERT"], ["AURA", "PROJECTILE", "SINGLE_TARGET"], ["conditional", "debuff", "duration", "roll"]],
    ["weaken", "DEBUFF", 8, 3, ["CON", "STR", "RES"], "EXPERT", ["enhancement EXPERT", "manipulation EXPERT", "transmutation EXPERT"], ["PROJECTILE", "SINGLE_TARGET", "TOUCH"], ["debuff", "duration", "roll", "strength"]],
    ["stun", "CONTROL", 18, 6, ["RES", "CON", "PRO"], "EXPERT", ["manipulation EXPERT", "divination EXPERT", "enhancement MASTER"], ["PROJECTILE", "SINGLE_TARGET"], ["condition", "control", "duration", "stunned"]],
    ["paralyze", "CONTROL", 16, 5, ["CON", "STR", "RES"], "EXPERT", ["manipulation EXPERT", "transmutation EXPERT", "enhancement MASTER"], ["PROJECTILE", "SINGLE_TARGET", "TOUCH"], ["condition", "control", "duration", "paralyzed"]],
    ["root", "CONTROL", 12, 4, ["STR", "CON", "PRO"], "TRAINED", ["transmutation TRAINED", "manipulation TRAINED", "evocation EXPERT"], ["SINGLE_TARGET", "TOUCH", "ZONE"], ["anchored", "condition", "control", "duration"]],
    ["grasping_bind", "CONTROL", 14, 4, ["STR", "AGI", "PRO"], "EXPERT", ["conjuration TRAINED", "manipulation TRAINED", "transmutation EXPERT"], ["SINGLE_TARGET", "TOUCH", "ZONE"], ["condition", "control", "duration", "restrained"]],
    ["freeze", "CONTROL", 10, 3, ["STR", "CON", "AGI"], "EXPERT", ["transmutation TRAINED", "evocation EXPERT", "conjuration EXPERT"], ["PROJECTILE", "SINGLE_TARGET", "TOUCH", "ZONE"], ["condition", "control", "duration", "frozen"]],
    // checkpoint 19 (W2-G25): the Rank-Value Debuffs
    ["armor_shear", "DEBUFF", 8, 3, ["CON", "STR", "PRO"], "TRAINED", ["transmutation TRAINED", "manipulation EXPERT", "enhancement EXPERT"], ["PROJECTILE", "SINGLE_TARGET", "TOUCH"], ["armor", "debuff", "defense", "duration", "scaling"]],
    ["expose", "DEBUFF", 8, 3, ["PER", "AGI", "PRO"], "EXPERT", ["transmutation EXPERT", "evocation EXPERT", "manipulation EXPERT", "divination EXPERT"], ["AURA", "PROJECTILE", "SINGLE_TARGET"], ["cover", "debuff", "defense", "duration"]],
    // checkpoint 20 (W2-C30): the source's Evasion is Dodge (M5-SC-005), keyed keyword.dodge
    ["evasion_suppression", "DEBUFF", 6, 3, ["AGI", "PER", "PRO"], "EXPERT", ["manipulation TRAINED", "divination TRAINED", "transmutation EXPERT"], ["AURA", "PROJECTILE", "SINGLE_TARGET"], ["debuff", "defense", "dodge", "duration", "scaling"]],
    // checkpoint 20: the Range, Targeting and Action Debuffs (Keywords Range, Position, Targeting defined as the source names them)
    ["range_compression", "DEBUFF", 10, 4, ["RES", "PER", "PRO"], "EXPERT", ["manipulation TRAINED", "divination TRAINED", "transmutation EXPERT"], ["AURA", "PROJECTILE", "SINGLE_TARGET"], ["conditional", "debuff", "duration", "position", "range"]],
    ["targeting_distortion", "DEBUFF", 8, 4, ["PER", "RES", "PRO"], "EXPERT", ["divination TRAINED", "manipulation EXPERT"], ["AURA", "PROJECTILE", "SINGLE_TARGET"], ["conditional", "debuff", "duration", "range", "targeting"]],
    ["action_drain", "DEBUFF", 14, 5, ["RES", "PRO", "CON"], "EXPERT", ["manipulation EXPERT", "divination MASTER"], ["PROJECTILE", "SINGLE_TARGET"], ["action", "debuff", "duration"]],
    // checkpoint 21: the remaining Rounds-priced Debuff and Control Effects
    ["poisoned_state", "DEBUFF", 8, 3, ["CON", "RES"], "EXPERT", ["transmutation TRAINED", "conjuration EXPERT", "divination EXPERT", "manipulation EXPERT"], ["PROJECTILE", "SINGLE_TARGET", "TOUCH"], ["condition", "debuff", "duration", "poison"]],
    ["suppress", "CONTROL", 12, 4, ["RES", "PRO", "CON"], "EXPERT", ["manipulation TRAINED", "enhancement EXPERT", "divination EXPERT"], ["AURA", "PROJECTILE", "SINGLE_TARGET"], ["control", "duration", "suppressive"]],
    ["spell_lock", "CONTROL", 16, 5, ["RES", "PRO", "PER"], "MASTER", ["manipulation EXPERT", "divination EXPERT"], ["PROJECTILE", "SINGLE_TARGET"], ["control", "duration", "spell_lock", "suppressive"]],
    ["seal", "CONTROL", 25, 8, ["RES", "PRO", "CON"], "MASTER", ["manipulation MASTER", "divination MASTER"], ["PROJECTILE", "SINGLE_TARGET", "TOUCH"], ["control", "duration", "seal", "suppressive"]],
    ["jam", "CONTROL", 12, 4, ["RES", "PRO", "PER"], "EXPERT", ["manipulation EXPERT", "conjuration EXPERT", "divination EXPERT"], ["PROJECTILE", "SINGLE_TARGET", "ZONE"], ["control", "duration", "suppressive", "system"]],
  ];
  it.each(SOURCE)("%s: family, price, per-round price, Saves, access, Targeting and Keywords as the source lists them", (key, family, base, perRound, saves, arcana, access, targeting, keywords) => {
    const x = p(key);
    expect(x.effectFamily).toBe(family);
    const [b, r] = x.costContributions.map((c) => c.data);
    expect(typeof base === "number" ? b : b!.amounts).toEqual(typeof base === "number" ? { kind: "FIXED", amount: base } : base);
    expect(r).toEqual({ kind: "PER_UNIT", parameter: "rounds", amount: perRound, includedUnits: 1 });
    expect([x.resolution.mode, x.rules.effect.saveChoice.validSaves, x.rules.effect.durationRounds, x.rules.effect.duration.allowed]).toEqual(["SAVING_THROW", saves, { parameter: "rounds" }, ["ROUNDS"]]);
    expect(x.rules.construction.prerequisites).toEqual([{ prerequisiteKey: `ARCANA_${arcana}`, kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: arcana, authorities: ["ARCANE_AUTHORITY"] }]); // W2-C29
    expect(x.rules.construction.affinityAccess.map((a) => `${a.affinity.$ref.slice(9)} ${a.minimumRank}`)).toEqual(access);
    expect(x.compatibility[0]!.allow).toEqual(targeting);
    expect(x.keywords).toEqual(keywords.map((k) => `keyword.${k}`));
  });
  it("Evasion Suppression lowers the existing Dodge value by the caster's Rank Value, never below 0; the source word Evasion is kept (W2-C30)", () => {
    const d = dc.definitions.find((x) => x.canonicalKey === "spell.effect.evasion_suppression")! as unknown as { payload: { rules: { effect: { formulas: Array<{ variables: Array<{ source: unknown }> }> } }; outcomes: Array<{ data: { operations: Array<{ data: Record<string, unknown> }> } }> }; rulesText: string };
    expect(d.payload.outcomes[0]!.data.operations[0]!.data).toMatchObject({ direction: "DECREASE", target: "DODGE", amountFormula: "dodgeReduction", floor: 0 });
    expect(d.payload.rules.effect.formulas[0]!.variables[0]!.source).toEqual({ kind: "AUTHORITY_RANK", values: { TRAINED: 1, EXPERT: 2, MASTER: 3 } });
    expect(d.rulesText).toContain("'Debuff, Defense, Evasion, Scaling, Duration'");
    expect(d.rulesText).toContain("W2-C30");
  });
  it("Vulnerable (s1000): 6 MP for +1 Character Die, +6 MP per additional die, total dice capped by the caster's Rank Value; exactly 1 round; Arcana Trained", () => {
    const x = p("vulnerable") as unknown as P & { rules: { effect: { parameters: Array<{ parameter: string; maximum: unknown }> } }; outcomes: Array<{ data: { operations: Array<{ data: Record<string, unknown> }> } }> };
    expect(x.costContributions.map((c) => c.data)).toEqual([{ kind: "FIXED", amount: 6 }, { kind: "PER_UNIT", parameter: "bonusDice", amount: 6, includedUnits: 1 }]);
    expect(x.rules.effect.parameters.find((q) => q.parameter === "bonusDice")!.maximum).toEqual({ kind: "AUTHORITY_RANK", values: { TRAINED: 1, EXPERT: 2, MASTER: 3 } });
    expect(x.rules.effect.parameters.find((q) => q.parameter === "rounds")!.maximum).toEqual({ kind: "FIXED", value: 1 });
    expect([x.rules.effect.saveChoice.validSaves, x.rules.construction.prerequisites[0]!.minimumRank]).toEqual([["RES", "CON", "PER"], "TRAINED"]);
    expect(x.rules.construction.affinityAccess.map((a) => `${a.affinity.$ref.slice(9)} ${a.minimumRank}`)).toEqual(["enhancement TRAINED", "manipulation TRAINED", "divination EXPERT"]);
    expect(x.compatibility[0]!.allow).toEqual(["PROJECTILE", "SINGLE_TARGET", "TOUCH"]);
    expect(x.keywords).toEqual(["keyword.conditional", "keyword.damage_window", "keyword.debuff", "keyword.duration"]);
    expect(x.outcomes[0]!.data.operations[0]!.data).toMatchObject({ direction: "INCREASE", target: "NEXT_DAMAGE_DICE", amountParameter: "bonusDice", applied: false });
  });
  it("Range Compression halves range (rounded down), Targeting Distortion imposes Disadvantage beyond half range, Action Drain removes 1 AP (never below 1); none is applied in play", () => {
    const op = (k: string) => (p(k) as unknown as { outcomes: Array<{ data: { operations: Array<{ data: Record<string, unknown> }> } }> }).outcomes[0]!.data.operations[0]!.data;
    expect(op("range_compression")).toMatchObject({ direction: "DECREASE", target: "RANGE", divisor: 2, rounding: "FLOOR", applied: false });
    expect(op("targeting_distortion")).toMatchObject({ direction: "IMPOSE", target: "DISADVANTAGE", when: "BEYOND_HALF_CURRENT_RANGE", applied: false });
    expect(op("action_drain")).toMatchObject({ direction: "DECREASE", target: "AP_AT_TURN_START", amount: 1, limitPerRound: 1, floor: 1, applied: false });
  });
  it("checkpoint 21: Sleep (Scene), Shock (exactly 1 round), Seal (at most 2 rounds) and the Instant forced movements (5 ft × Prowess; half distance on a successful Save)", () => {
    type X = P & { rules: { effect: { parameters: Array<{ parameter: string; maximum: unknown; allowed?: string[] }>; formulas: unknown[]; duration: { allowed: string[] }; durationRounds?: unknown } }; outcomes: Array<{ outcomeKey: string; data: { operations: Array<{ kind: string; data: Record<string, unknown> }> } }> };
    const x = (k: string) => p(k) as unknown as X;
    expect([x("sleep").rules.effect.duration.allowed, x("sleep").rules.effect.durationRounds, x("sleep").costContributions.map((c) => c.data)]).toEqual([["SCENE"], undefined, [{ kind: "FIXED", amount: 12 }]]);
    expect(x("sleep").outcomes[0]!.data.operations[0]!.data).toMatchObject({ control: "ASLEEP", applied: false });
    expect(x("shock").rules.effect.parameters.find((q) => q.parameter === "rounds")!.maximum).toEqual({ kind: "FIXED", value: 1 });
    expect(x("shock").compatibility[0]!.allow).toEqual(["LINE", "PROJECTILE", "SINGLE_TARGET"]); // Chain waits on W2-C17
    expect(x("seal").rules.effect.parameters.find((q) => q.parameter === "rounds")!.maximum).toEqual({ kind: "FIXED", value: 2 });
    expect(x("spell_lock").rules.effect.parameters.find((q) => q.parameter === "lockedAffinity")!.allowed).toEqual(["CONJURATION", "DIVINATION", "ENHANCEMENT", "EVOCATION", "MANIPULATION", "TRANSMUTATION"]);
    for (const [k, base, saves, arcana, targeting] of [["force_push", 10, ["STR", "AGI", "PRO"], "EXPERT", ["CONE", "LINE", "PROJECTILE", "SINGLE_TARGET"]], ["force_pull", 10, ["STR", "AGI", "PRO"], "EXPERT", ["LINE", "PROJECTILE", "SINGLE_TARGET"]], ["reposition", 14, ["AGI", "STR", "RES"], "MASTER", ["PROJECTILE", "SINGLE_TARGET", "TOUCH"]]] as const) {
      const e = x(k);
      expect([e.rules.effect.duration.allowed, e.costContributions.map((c) => c.data), e.rules.effect.saveChoice.validSaves, e.rules.construction.prerequisites[0]!.minimumRank, e.compatibility[0]!.allow], k).toEqual([["INSTANT"], [{ kind: "FIXED", amount: base }], saves, arcana, targeting]);
      expect(e.rules.effect.formulas, k).toEqual([{ formulaKey: "distance", expression: "5 * pro", rounding: "NONE", minimum: null, unit: "ft", variables: [{ variable: "pro", source: { kind: "STAT", stat: "PRO" } }] }]);
      expect(e.keywords, k).toEqual(["keyword.control", "keyword.forced_movement", "keyword.instant_effect"]);
    }
    expect(x("force_push").outcomes[1]!.data.operations[0]!.data).toMatchObject({ movement: "PUSH", distanceMultiplier: "HALF", proneOnCollision: false });
    expect(x("reposition").outcomes[1]!.data.operations[0]!.kind).toBe("NO_EFFECT");
  });
  it("held with a named dependency: Silence (W2-C32, and a price keyed by the Targeting, W2-G28(d))", () => {
    expect(dc.definitions.some((d) => d.canonicalKey === "spell.effect.silence")).toBe(false);
    expect((dc as unknown as { $comment: string }).$comment).toMatch(/W2-C32/);
  });
  it("checkpoint 22 (W2-G28): Saving Throw Distortion's two Saves, Corrode's 3-round base Duration and Control Zone's Saves by mode are authored as the source states", () => {
    type E = { rules: { effect: { saveChoice: Record<string, unknown>; parameters: Array<{ parameter: string; minimum: number | null; allowed?: string[] }>; duration: { allowed: string[]; sustainEligible: boolean } } }; costContributions: Array<{ data: Record<string, unknown> }> };
    const x = (k: string) => p(k) as unknown as E;
    expect(x("saving_throw_distortion").rules.effect.saveChoice).toEqual({ parameter: "save", validSaves: ["RES", "PRO", "PER"], distinctFrom: "affectedSave" });
    expect(x("saving_throw_distortion").rules.effect.parameters.find((q) => q.parameter === "affectedSave")!.allowed).toEqual(["STR", "AGI", "CON", "PRO", "PER", "RES"]);
    expect([x("corrode").rules.effect.parameters.find((q) => q.parameter === "rounds")!.minimum, x("corrode").costContributions.map((c) => c.data)]).toEqual([3, [{ kind: "FIXED", amount: 8 }, { kind: "PER_UNIT", parameter: "rounds", amount: 3, includedUnits: 3 }]]);
    expect(x("control_zone").rules.effect.saveChoice.byParameter).toEqual({ parameter: "mode", saves: { DIFFICULT_MOVEMENT: ["STR", "AGI", "PRO"], FORCED_PUSH: ["STR", "AGI", "PRO"], COUNTER_LOCK: ["RES", "PER", "PRO"], CASTING_INTERFERENCE: ["RES", "CON", "PRO"], ANCHOR_FIELD: ["STR", "CON", "PRO"] } });
    expect([x("control_zone").rules.effect.duration.allowed, x("control_zone").rules.effect.duration.sustainEligible]).toEqual([["ROUNDS"], false]); // the Sustained Zone waits on B4
  });
  it("Armor Shear and Expose reduce Armor by the caster's Rank Value on the chosen Authority (s982, W2-G25), never below 0", () => {
    for (const k of ["armor_shear", "expose"]) {
      const e = (p(k) as unknown as { rules: { effect: { formulas: unknown[] } }; outcomes: Array<{ data: { operations: Array<{ data: Record<string, unknown> }> } }> });
      expect(e.rules.effect.formulas, k).toEqual([{ formulaKey: "armorReduction", expression: "rankValue", rounding: "NONE", minimum: null, unit: null, variables: [{ variable: "rankValue", source: { kind: "AUTHORITY_RANK", values: { TRAINED: 1, EXPERT: 2, MASTER: 3 } } }] }]);
      expect(e.outcomes[0]!.data.operations[0]!.data, k).toMatchObject({ direction: "DECREASE", target: "ARMOR", amountFormula: "armorReduction", floor: 0 });
    }
  });
  it("carries the governed Affinity Alignment Keywords keyword.debuff / keyword.control (P-05), and defines only new Keywords", () => {
    expect(dc.definitions.every((d) => (d.payload as unknown as P).keywords.includes(d.payload.effectFamily === "DEBUFF" ? "keyword.debuff" : "keyword.control"))).toBe(true);
    const affinity = (read("packages/prowess-game/src/content/core-playtest-v0.1/affinity.json") as { keywords: Array<{ canonicalKey: string }> }).keywords.map((k) => k.canonicalKey);
    for (const k of dc.keywords) expect(affinity, k.canonicalKey).not.toContain(k.canonicalKey);
    expect(CANDIDATE.sources.some((x) => x.curated === "b3-spell-debuff-control.json")).toBe(true);
  });
  it("every Effect is accepted by the real M5 reader and says play does not apply it", () => {
    for (const d of dc.definitions) {
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolveAffinityRefs(d.payload) } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
      expect((d as unknown as { rulesText: string }).rulesText, d.canonicalKey).toContain("play does not apply it yet");
    }
  });
});

describe("RULES-WO2 B3 — Buff Effects (s1029–s1053) with Duration-tier prices and Rank Value (W2-G25, checkpoint 19)", () => {
  const bf = read("content/core-playtest/b3-spell-buff.json") as { definitions: Def[]; keywords: Array<{ canonicalKey: string }>; $comment: string };
  type Cost = { contributionKey: string; data: Record<string, unknown> };
  type P = { effectFamily: string; keywords: string[]; compatibility: Array<{ allow: string[] }>; costContributions: Cost[]; resolution: { mode: string }; rules: { construction: { prerequisites: Array<Record<string, unknown>>; affinityAccess: Array<{ affinity: { $ref: string }; minimumRank: string }> }; effect: { durationTier: { parameter: string }; durationRounds?: { parameter: string }; duration: { allowed: string[]; default: string; sustainEligible: boolean }; parameters: Array<{ parameter: string; maximum?: unknown; allowed?: string[] }> } } };
  const p = (k: string) => bf.definitions.find((d) => d.canonicalKey === `spell.effect.${k}`)!.payload as unknown as P;
  const RV = { TRAINED: 1, EXPERT: 2, MASTER: 3 };
  const resolveRefs = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(resolveRefs);
    if (v !== null && typeof v === "object") {
      const r = v as Record<string, unknown>;
      if (Object.keys(r).length === 1 && typeof r.$ref === "string") return { entityId: fakeId(r.$ref, 1), entityVersionId: fakeId(r.$ref, 2), canonicalKey: r.$ref, definitionKind: "AFFINITY", systemFamily: PROWESS_DEFINITION_KINDS.AFFINITY.family };
      return Object.fromEntries(Object.entries(r).map(([k, x]) => [k, resolveRefs(x)]));
    }
    return v;
  };
  // [key, per extra round (null: no Rounds), Duration prices, Arcana, Native access, source Keywords]
  const SOURCE: Array<[string, number | null, Record<string, number>, string, string[], string[]]> = [
    ["stat_enhancement", 4, { ROUNDS: 0, COMBAT: 15, SCENE: 20, MISSION: 35 }, "EXPERT", ["enhancement TRAINED", "transmutation EXPERT", "manipulation EXPERT"], ["buff", "duration", "scaling", "stat"]],
    ["tactical_advantage", 3, { ROUNDS: 0, COMBAT: 12, SCENE: 18, MISSION: 25 }, "TRAINED", ["divination TRAINED", "enhancement TRAINED", "manipulation EXPERT"], ["buff", "conditional", "duration", "roll"]],
    ["perfect_execution", 4, { ROUNDS: 0, COMBAT: 12, SCENE: 18, MISSION: 25 }, "MASTER", ["divination EXPERT", "enhancement EXPERT"], ["buff", "duration", "roll"]],
    ["armor_reinforcement", 3, { ROUNDS: 0, COMBAT: 10, SCENE: 10, MISSION: 18 }, "TRAINED", ["enhancement TRAINED", "transmutation TRAINED", "conjuration EXPERT"], ["armor", "buff", "defense", "duration", "scaling"]],
    ["elemental_resistance", null, { COMBAT: 0, SCENE: 10, MISSION: 20 }, "EXPERT", ["enhancement TRAINED", "transmutation TRAINED", "conjuration EXPERT"], ["buff", "defense", "duration", "resistance", "scaling"]],
    ["evasive_surge", 3, { ROUNDS: 0, COMBAT: 10, SCENE: 10, MISSION: 18 }, "EXPERT", ["enhancement TRAINED", "manipulation EXPERT", "divination EXPERT"], ["buff", "defense", "dodge", "duration", "scaling"]],
    ["haste_protocol", 5, { ROUNDS: 0, COMBAT: 20, SCENE: 30 }, "MASTER", ["enhancement EXPERT", "manipulation EXPERT"], ["action", "ap", "buff", "duration"]],
  ];
  it.each(SOURCE)("%s: Duration prices, per-round price, access, Targeting and Keywords as the source lists them", (key, perRound, tiers, arcana, access, keywords) => {
    const x = p(key);
    expect([x.effectFamily, x.resolution.mode]).toEqual(["BUFF", "AUTOMATIC"]);
    const cost = (suffix: string) => x.costContributions.find((c) => c.contributionKey === `effect.${key}.${suffix}`)?.data;
    expect(cost("duration")).toEqual({ kind: "PER_SELECTION", parameter: "durationTier", amounts: tiers });
    expect(x.rules.effect.duration).toEqual({ allowed: Object.keys(tiers), default: Object.keys(tiers)[0], sustainEligible: false, manaLockEligible: false });
    expect(x.rules.effect.durationTier).toEqual({ parameter: "durationTier" });
    expect(x.rules.effect.parameters.find((q) => q.parameter === "durationTier")).toEqual({ parameter: "durationTier", kind: "TOKEN", allowed: Object.keys(tiers), default: null });
    if (perRound === null) expect([cost("rounds"), x.rules.effect.durationRounds]).toEqual([undefined, undefined]);
    else expect([cost("rounds"), x.rules.effect.durationRounds]).toEqual([{ kind: "PER_UNIT", parameter: "rounds", amount: perRound, includedUnits: 1 }, { parameter: "rounds" }]);
    expect(x.rules.construction.prerequisites).toEqual([{ prerequisiteKey: `ARCANA_${arcana}`, kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: arcana, authorities: ["ARCANE_AUTHORITY"] }]);
    expect(x.rules.construction.affinityAccess.map((a) => `${a.affinity.$ref.slice(9)} ${a.minimumRank}`)).toEqual(access);
    expect(x.compatibility[0]!.allow).toEqual(["SELF", "SINGLE_TARGET", "TOUCH"]);
    expect(x.keywords).toEqual(keywords.map((k) => `keyword.${k}`));
  });
  it("base prices: Stat 8 per +1 up to the Rank Value; roll categories 8 / 6 / 4 and 14 / 10 / 8; Armor 6; Resistance 10 per step; Haste 15", () => {
    const amounts = (k: string, s: string) => p(k).costContributions.find((c) => c.contributionKey === `effect.${k}.${s}`)!.data;
    expect(amounts("stat_enhancement", "stat")).toEqual({ kind: "PER_SELECTION", parameter: "stat", amounts: { STR: 8, AGI: 8, CON: 8, PRO: 8, PER: 8, RES: 8 } });
    expect(amounts("stat_enhancement", "bonus")).toEqual({ kind: "PER_UNIT", parameter: "bonus", amount: 8, includedUnits: 1 });
    expect(p("stat_enhancement").rules.effect.parameters.find((q) => q.parameter === "bonus")!.maximum).toEqual({ kind: "AUTHORITY_RANK", values: RV });
    expect((amounts("tactical_advantage", "category") as { amounts: unknown }).amounts).toEqual({ ATTACK_ROLL: 8, SAVING_THROW: 6, SKILL_CHECK: 4 });
    expect((amounts("perfect_execution", "category") as { amounts: unknown }).amounts).toEqual({ ATTACK_ROLL: 14, SAVING_THROW: 10, SKILL_CHECK: 8 });
    expect(amounts("armor_reinforcement", "base")).toEqual({ kind: "FIXED", amount: 6 });
    expect(amounts("elemental_resistance", "steps")).toEqual({ kind: "PER_UNIT", parameter: "steps", amount: 10, includedUnits: 1 });
    expect(amounts("haste_protocol", "base")).toEqual({ kind: "FIXED", amount: 15 });
  });
  it("W2-C30: Evasive Surge raises the existing Dodge value (Rank cap Trained 0 / Expert 2 / Master 3), keyed keyword.dodge, shown as Dodge, the source word Evasion kept", () => {
    const d = bf.definitions.find((x) => x.canonicalKey === "spell.effect.evasive_surge")! as unknown as { payload: { outcomes: Array<{ data: { operations: Array<{ data: Record<string, unknown> }> } }> }; rulesText: string };
    expect(d.payload.outcomes[0]!.data.operations[0]!.data).toMatchObject({ direction: "INCREASE", target: "DODGE", amountParameter: "bonus" });
    expect(p("evasive_surge").rules.effect.parameters.find((q) => q.parameter === "bonus")!.maximum).toEqual({ kind: "AUTHORITY_RANK", values: { TRAINED: 0, EXPERT: 2, MASTER: 3 } });
    expect(bf.keywords).toContainEqual({ canonicalKey: "keyword.dodge", name: "Dodge" });
    expect(d.rulesText).toContain("'Buff, Defense, Evasion, Scaling, Duration'");
  });
  it("held: Tactical Uplink (Aura Keyword mapping) and the Sustained Duration", () => {
    expect(bf.definitions.map((d) => d.canonicalKey)).not.toContain("spell.effect.tactical_uplink");
    expect(bf.definitions.every((d) => !(d.payload as unknown as P).rules.effect.duration.allowed.includes("SUSTAINED"))).toBe(true);
  });
  it("every Buff carries keyword.buff, defines only new Keywords, is accepted by the real M5 reader and is in the candidate", () => {
    const affinity = (read("packages/prowess-game/src/content/core-playtest-v0.1/affinity.json") as { keywords: Array<{ canonicalKey: string }> }).keywords.map((k) => k.canonicalKey);
    for (const k of bf.keywords) expect(affinity, k.canonicalKey).not.toContain(k.canonicalKey);
    for (const d of bf.definitions) {
      expect((d.payload as unknown as P).keywords).toContain("keyword.buff");
      const kind = PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
      const outcome = validateStoredProwessDefinition({ entityType: kind.entityTypes[0] as never, structuredData: { prowessDefinition: { schemaVersion: d.schemaVersion, systemFamily: kind.family, definitionKind: d.definitionKind, payload: resolveRefs(d.payload) } } });
      expect(outcome.ok, `${d.canonicalKey}: ${JSON.stringify(outcome.ok ? null : outcome.problems)}`).toBe(true);
    }
    expect(CANDIDATE.sources.some((x) => x.curated === "b3-spell-buff.json")).toBe(true);
  });
});

describe("RULES-WO2 B3 — the Maneuver chapter (s1978–s2110; checkpoints 22–23)", () => {
  const mv = read("content/core-playtest/b3-maneuver.json") as { definitions: Def[] };
  const by = (k: string) => mv.definitions.find((d) => d.canonicalKey === k)!;
  const kinds = (k: string) => mv.definitions.filter((d) => d.definitionKind === k).length;
  it("is in the candidate: four Action Foundations, three Durations, seven executable Conditions and 84 Maneuver Effects (checkpoint 23: 14 more with W2-G31 requirements)", () => {
    expect(CANDIDATE.sources.some((s) => s.curated === "b3-maneuver.json")).toBe(true);
    expect([kinds("MANEUVER_FOUNDATION"), kinds("MANEUVER_DURATION"), kinds("MANEUVER_CONDITION"), kinds("MANEUVER_EFFECT")]).toEqual([4, 3, 7, 84]);
    expect(mv.definitions.filter((d) => d.definitionKind === "MANEUVER_FOUNDATION").map((d) => [d.canonicalKey, (d.payload as unknown as { costContributions: Array<{ data: { amount: number } }> }).costContributions[0]!.data.amount])).toEqual([["maneuver.foundation.move", 1], ["maneuver.foundation.run", 2], ["maneuver.foundation.sprint", 3], ["maneuver.foundation.block", 2]]); // s1983
  });
  it("the Cone Attack Conversion carries the owner-approved correction: 5 × martialRankValue, Martial Expert, +2 AP (formula, prerequisites and price otherwise unchanged)", () => {
    const p = by("maneuver.effect.cone_attack_conversion").payload as unknown as { costContributions: Array<{ data: unknown }>; rules: { construction: { prerequisites: Array<{ minimumRank: string }> }; effect: { formulas: unknown[] } } };
    expect(p.rules.effect.formulas).toEqual([{ formulaKey: "length", expression: "5 * martialRankValue", rounding: "NONE", minimum: 5, unit: "ft", variables: [{ variable: "martialRankValue", source: { kind: "MARTIAL_RANK_VALUE" } }] }]);
    expect([p.rules.construction.prerequisites[0]!.minimumRank, p.costContributions.map((c) => c.data)]).toEqual(["EXPERT", [{ kind: "FIXED", amount: 2 }]]);
  });
  it("catalogue Effects follow their source rows: AP / MP alternatives, Martial Rank and the defender-chooses Save policy", () => {
    const e = (k: string) => by(`maneuver.effect.${k}`).payload as unknown as { costContributions: Array<{ currency: string; data: Record<string, unknown> }>; rules: { construction: { prerequisites: Array<{ skillKey: string; minimumRank: string }> }; effect: { saveProfile: unknown } } };
    expect(e("impact_driver").costContributions.map((c) => [c.currency, c.data])).toEqual([["AP", { kind: "FIXED", amount: 1 }]]);
    expect(e("reliable_damage").costContributions.map((c) => [c.currency, c.data.amounts])).toEqual([["AP", { OPTION_A: 1, OPTION_B: 0 }], ["MP", { OPTION_A: 0, OPTION_B: 4 }]]); // "+1 AP or 4 MP"
    expect(e("sunder_frame").costContributions.map((c) => [c.currency, c.data.amount])).toEqual([["AP", 3], ["MP", 10]]);
    expect(e("sunder_frame").rules.construction.prerequisites[0]).toMatchObject({ skillKey: "skill.martial", minimumRank: "MASTER" });
    expect(e("trip").rules.effect.saveProfile).toEqual({ validSaves: ["STR", "AGI", "PRO"], selectionPolicy: "MARTIAL_CONTROL" }); // s1989–s1991
  });
  it("held, with named dependencies: Force Thrust (W2-C35), Chain Lash (W2-C36), Ghost Reach (W2-C37), Elemental Damage Conversion (M5-SC-048), Hybrid Split (W2-C33), ammunition costs (A-01), the Affinity Maneuver Effects (W2-C34)", () => {
    for (const k of ["force_thrust", "chain_lash", "ghost_reach", "elemental_damage_conversion", "hybrid_split", "armor_piercing_load", "suppressive_pattern", "reinforced_strike", "projected_edge"]) expect(mv.definitions.some((d) => d.canonicalKey === `maneuver.effect.${k}`), k).toBe(false);
  });
  type Alt = { kind: string; match?: Record<string, unknown>; skillKey?: string; minimumRank?: string; affinity?: { $ref: string }; stat?: string; minimum?: number };
  const alts = (k: string) => { const d = by(`maneuver.effect.${k}`); return [d.schemaVersion, (d.payload as unknown as { rules: { construction: { alternatives?: Array<{ groupKey: string; anyOf: Alt[] }> } } }).rules.construction.alternatives]; };
  it("checkpoint 23 (W2-G31): every weapon-property requirement is a version-2 group of alternatives, as written in the source", () => {
    const W = (match: Record<string, unknown>) => ({ kind: "WEAPON", match });
    const group = (...anyOf: unknown[]) => [2, [{ groupKey: "REQUIREMENT", anyOf }]];
    expect(alts("line_attack_conversion")).toEqual(group(W({ weaponTraits: ["REACH"] }), W({ damageTypes: ["PIERCING"] }), W({ categories: ["HEAVY"] }), { kind: "AFFINITY_RANK_AT_LEAST", affinity: { $ref: "affinity.evocation" }, minimumRank: "TRAINED" }, { kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.athletics", minimumRank: "EXPERT" })); // s2028
    expect(alts("radius_attack_conversion")).toEqual(group(W({ weaponTraits: ["THROWN"] }), W({ range: "RANGED" }), W({ categories: ["HEAVY"] }), W({ damageTypes: ["BLUDGEONING"] }), { kind: "AFFINITY_RANK_AT_LEAST", affinity: { $ref: "affinity.evocation" }, minimumRank: "TRAINED" }, { kind: "AFFINITY_RANK_AT_LEAST", affinity: { $ref: "affinity.transmutation" }, minimumRank: "TRAINED" })); // s2030
    expect(alts("thrown_form")).toEqual(group(W({ categories: ["LIGHT", "BALANCED"], range: "MELEE" }))); // s2032 "Light or Balanced melee weapon"
    expect(alts("bleeding_cut")).toEqual(group(W({ damageTypes: ["SLASHING"] }), W({ damageTypes: ["PIERCING"] }))); // s2043
    expect(alts("dazing_strike")).toEqual(group(W({ damageTypes: ["BLUDGEONING"] }), W({ profileKinds: ["UNARMED"] }), W({ equipmentRoles: ["SHIELD"] }), { kind: "STAT_AT_LEAST", stat: "PRO", minimum: 5 })); // s2051 "or Prowess 5"
    expect(alts("armor_crack")).toEqual(group(W({ categories: ["HEAVY"] }), W({ damageTypes: ["BLUDGEONING"] }), W({ damageTypes: ["PIERCING"] }), { kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.engineering", minimumRank: "TRAINED" })); // s2048
    expect(alts("crippling_strike")).toEqual(group(W({ damageTypes: ["SLASHING"] }), W({ damageTypes: ["PIERCING"] }), W({ weaponTraits: ["PRECISION"] }))); // s2046
    for (const k of ["stunning_blow", "hamstring", "deep_wound", "guard_break", "nerve_strike", "execution_wound", "returning_strike"]) expect(alts(k)[0], k).toBe(2);
    // Earlier Effects keep version 1 and no alternatives.
    expect(alts("impact_driver")).toEqual([1, undefined]);
    expect(alts("cone_attack_conversion")).toEqual([1, undefined]);
  });
  it("checkpoint 23: the Radius is Martial Rank Base × STR (ruling M5-SC-018 — the s2030 Strength table is superseded); both Line lengths (s2028) are formulas; Thrown Form's range scales with Martial Rank (s2032)", () => {
    const f = (k: string) => (by(`maneuver.effect.${k}`).payload as unknown as { rules: { effect: { formulas: Array<{ formulaKey: string; expression: string }> } } }).rules.effect.formulas.map((x) => [x.formulaKey, x.expression]);
    expect(f("radius_attack_conversion")).toEqual([["radius", "5 * martialRankValue * str"]]);
    expect(f("line_attack_conversion")).toEqual([["length", "5 * str"], ["emissionLength", "5 * pro"]]);
    expect(f("thrown_form")).toEqual([["throwRange", "5 * martialRankValue * str"]]);
  });
});

describe("RULES-WO2 B3 — W2-G29 items 1–4: Effect categories and the Spell Traits they unlock (checkpoint 23)", () => {
  const files = ["b3-spell-debuff-control.json", "b3-spell-buff.json"].map((f) => read(`content/core-playtest/${f}`) as { definitions: Def[] });
  const effects = files.flatMap((f) => f.definitions).filter((d) => d.definitionKind === "SPELL_EFFECT");
  const category = (k: string) => ((effects.find((d) => d.canonicalKey === `spell.effect.${k}`)!.payload as { rules: { effect: { effectCategory?: string } } }).rules.effect.effectCategory);
  const tr = read("content/core-playtest/b3-spell-traits.json") as { definitions: Def[] };
  type TraitRules = { traitCategory: { key: string; limit: number }; constraints?: Record<string, string[]>; modifications: Array<Record<string, unknown>>; effectFamilies: string[] };
  const trait = (k: string) => { const d = tr.definitions.find((x) => x.canonicalKey === `spell.trait.${k}`)!; const p = d.payload as unknown as { costContributions: Array<{ data: { amount: number } }>; rules: { construction: { prerequisites: Array<{ minimumRank: string }> }; trait: TraitRules } }; return { v: d.schemaVersion, mp: p.costContributions[0]!.data.amount, rank: p.rules.construction.prerequisites[0]!.minimumRank, ...p.rules.trait }; };
  it("item 1: every populated Debuff, Buff and Control Effect names its source category (s985, s1037, s1083)", () => {
    expect(effects.filter((d) => ["DEBUFF", "BUFF", "CONTROL"].includes(String((d.payload as { effectFamily: string }).effectFamily))).every((d) => typeof (d.payload as { rules: { effect: { effectCategory?: string } } }).rules.effect.effectCategory === "string")).toBe(true);
    expect([category("encumbering_pressure"), category("poisoned_state"), category("corrode"), category("action_drain"), category("haste_protocol"), category("evasive_surge"), category("sleep"), category("freeze"), category("jam"), category("control_zone")]).toEqual(["COST_INCREASE", "ROLL_IMPAIRMENT", "DEFENSE_DEGRADATION", "LIMITED_ACTION", "ACTION", "DEFENSIVE", "HARD_LOCK", "MOVEMENT_LOCK", "CASTING_INTERFERENCE", "ZONE"]);
  });
  it("items 2–4: eleven version-2 Traits, each with its category limit, compatibility, modification, price and Arcana rank as written", () => {
    expect(tr.definitions.map((d) => d.canonicalKey.split(".").pop()).sort()).toEqual(["aura_conversion", "escalating_tax", "extended_effect", "layered_buff", "layered_interference", "lingering_pressure", "overwhelming_presence", "shared_buff", "spread_pressure", "zone_lock", "zone_of_interference"]);
    expect(tr.definitions.every((d) => d.schemaVersion === 2)).toBe(true);
    const t = (k: string) => { const x = trait(k); return [x.traitCategory.key, x.traitCategory.limit, x.constraints ?? null, x.modifications, x.mp, x.rank]; };
    expect(t("lingering_pressure")).toEqual(["DURATION_PERSISTENCE", 1, { durations: ["ROUNDS"] }, [{ kind: "DURATION", operation: "MULTIPLY", amount: 2 }], 8, "TRAINED"]); // s1012
    expect(t("spread_pressure")).toEqual(["TARGETING_AREA", 1, { targetings: ["SINGLE_TARGET"] }, [{ kind: "ADDITIONAL_TARGET", amount: 1 }], 14, "EXPERT"]); // s1015
    expect(t("zone_of_interference")).toEqual(["TARGETING_AREA", 1, { effectCategories: ["COST_INCREASE", "ROLL_IMPAIRMENT"], targetings: ["SINGLE_TARGET"] }, [{ kind: "CONVERT_TARGETING", destination: "ZONE" }], 15, "MASTER"]); // s1016
    expect(t("escalating_tax")).toEqual(["COST_ESCALATION", 1, { effectCategories: ["COST_INCREASE"] }, [{ kind: "SAVE_MARGIN", margin: 5, increase: "PENALTY", amount: 1 }], 6, "EXPERT"]); // s1018
    expect(t("layered_interference")).toEqual(["STACKING_INTERACTION", 1, null, [{ kind: "COEXIST" }], 10, "MASTER"]); // s1027
    expect(t("extended_effect")).toEqual(["DURATION_MODIFICATION", 1, { durations: ["ROUNDS"] }, [{ kind: "DURATION", operation: "MULTIPLY", amount: 2 }], 6, "TRAINED"]); // s1058
    expect(t("shared_buff")).toEqual(["TARGETING_DISTRIBUTION", 1, { targetings: ["SINGLE_TARGET"] }, [{ kind: "ADDITIONAL_TARGET", amount: 1 }], 10, "EXPERT"]); // s1062
    expect(t("aura_conversion")).toEqual(["TARGETING_DISTRIBUTION", 1, { effectCategories: ["STAT", "ROLL", "DEFENSIVE"], targetings: ["SINGLE_TARGET"] }, [{ kind: "CONVERT_TARGETING", destination: "AURA" }], 15, "MASTER"]); // s1063
    expect(t("layered_buff")).toEqual(["STACKING_INTERACTION", 1, { effectCategories: ["STAT", "DEFENSIVE", "ROLL"] }, [{ kind: "COEXIST" }], 10, "MASTER"]); // s1071
    expect(t("zone_lock")).toEqual(["POSITIONAL_ZONE", 1, { effectCategories: ["MOVEMENT_LOCK", "CASTING_INTERFERENCE"], targetings: ["SINGLE_TARGET"] }, [{ kind: "CONVERT_TARGETING", destination: "ZONE" }], 12, "MASTER"]); // s1142
    expect(t("overwhelming_presence")).toEqual(["RISK_COMMITMENT", 1, null, [{ kind: "SAVE_MARGIN", margin: 5, increase: "DURATION_ROUNDS", amount: 1 }], 10, "MASTER"]); // s1144
    expect(trait("aura_conversion").effectFamilies).toEqual(["BUFF"]);
  });
  it("held: Sustain, trigger, Save-conversion, Damage Conversion and the Traits needing further modification kinds", () => {
    for (const k of ["sustained_disruption", "sustained_enhancement", "sustained_regeneration", "punishing_trigger", "reactive_hex", "triggered_buff", "reactive_buff", "delayed_hold", "illusory_control", "charm_control", "persistent_drain", "overpressurize", "overcommitted_enhancement", "focused_weakness", "focused_lock", "tethered_control", "focused_application", "amplified_restoration", "explosive", "fire", "limited_save"]) expect(tr.definitions.some((d) => d.canonicalKey === `spell.trait.${k}`), k).toBe(false);
  });
});
