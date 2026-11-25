import { readFileSync } from "node:fs";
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
      const target = B1.find((d) => d.canonicalKey === r.$ref)!;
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
    expect(CANDIDATE.exclude["maneuver.effect.cone_attack_conversion"]).toMatch(/approval/);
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
  const get = (k: string) => core.find((d) => d.canonicalKey === k)!.payload as Record<string, any>;
  const formula = (k: string) => get(k).formula.expression as string;

  it("six Stats, each from 1 with no score above 10 (s97)", () => {
    for (const s of ["str", "agi", "con", "per", "res", "pro"]) expect([get(`core.stat.${s}`).minimum, get(`core.stat.${s}`).maximum]).toEqual([1, 10]);
  });
  it("Character Die by Level (s159): d4 1–2, d6 3–4, d8 5–6, d10 7–8, d12 9–10", () => {
    expect(get("core.character_die.progression").progression.map((p: any) => [p.levelMinimum, p.levelMaximum, p.dieKey])).toEqual([[1, 2, "D4"], [3, 4, "D6"], [5, 6, "D8"], [7, 8, "D10"], [9, 10, "D12"]]);
  });
  it("Skill ranks (s178): Untrained —, Trained +2, Expert +4, Master +6; untrained attempts are not free", () => {
    expect(get("core.skill_rank.bonuses").entries.map((e: any) => [e.rankKey, e.bonus, e.attemptAllowed])).toEqual([["UNTRAINED", 0, false], ["TRAINED", 2, true], ["EXPERT", 4, true], ["MASTER", 6, true]]);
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
