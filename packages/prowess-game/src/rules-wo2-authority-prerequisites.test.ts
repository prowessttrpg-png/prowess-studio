import { describe, expect, it } from "vitest";
import { componentConstructionReadOptions, readComponentConstructionRules } from "./definition/ability-construction-payload.js";
import { Problems } from "./internal/problems.js";

/**
 * RULES-WO2 — owner decision W2-C25 options 2a and 3a (checkpoint 18): a SPELL_EFFECT version-2 prerequisite may be
 * scoped to Spell construction Authorities (`authorities`). "Arcana: Expert" on the Healing Effects applies under Arcane
 * Authority only; under Affinity Authority the Effect's ranked Native Affinity Access stands in for it. Medicine stays
 * unscoped (required on both paths). Every other kind and version reads exactly as before. The installed-pack proof
 * builds the Characters of the decision table.
 */
const arcana = { prerequisiteKey: "ARCANA_EXPERT", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.arcana", minimumRank: "EXPERT" };
const medicine = { prerequisiteKey: "MEDICINE_TRAINED", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.medicine", minimumRank: "TRAINED" };
const read = (prerequisites: unknown[], scoped: boolean) => {
  const p = new Problems();
  const out = readComponentConstructionRules({ construction: { prerequisites } } as never, ["rules"], p, scoped ? { rankedAffinityAccess: true, authorityScopedPrerequisites: true } : {});
  return { out, codes: p.list.map((x) => x.code) };
};

describe("RULES-WO2 Authority-scoped construction prerequisites (W2-C25)", () => {
  it("only SPELL_EFFECT version 2 admits them; every other kind and version reads as before", () => {
    expect(componentConstructionReadOptions({ definitionKind: "SPELL_EFFECT", schemaVersion: 2 })).toEqual({ rankedAffinityAccess: true, authorityScopedPrerequisites: true });
    // Checkpoint 23 (W2-G31): MANEUVER_EFFECT version 2 admits requirement alternatives only — never these two fields.
    expect(componentConstructionReadOptions({ definitionKind: "MANEUVER_EFFECT", schemaVersion: 2 })).toEqual({ actionAlternatives: true });
    for (const d of [{ definitionKind: "SPELL_EFFECT", schemaVersion: 1 }, { definitionKind: "SPELL_TRAIT", schemaVersion: 2 }, { definitionKind: "MANEUVER_EFFECT", schemaVersion: 1 }, { definitionKind: "SPELL_TARGETING", schemaVersion: 1 }]) expect(componentConstructionReadOptions(d), JSON.stringify(d)).toEqual({});
  });
  it("a scoped prerequisite is read with its Authorities; an unscoped one carries no field (byte-identical to before)", () => {
    const { out } = read([{ ...arcana, authorities: ["ARCANE_AUTHORITY"] }, medicine], true);
    expect(out!.prerequisites).toEqual([{ ...arcana, authorities: ["ARCANE_AUTHORITY"] }, medicine]);
    expect(Object.keys(out!.prerequisites[1]!)).not.toContain("authorities");
  });
  it("without the option the field is refused (a Definition defect), as every older reading does", () => {
    const { out, codes } = read([{ ...arcana, authorities: ["ARCANE_AUTHORITY"] }], false);
    expect(out).toBeNull();
    expect(codes.length).toBeGreaterThan(0);
  });
  it.each([
    ["an empty list", []],
    ["an unknown Authority", ["MARTIAL"]],
    ["a repeated Authority", ["ARCANE_AUTHORITY", "ARCANE_AUTHORITY"]],
    ["not a list", "ARCANE_AUTHORITY"],
  ])("refuses %s", (_label, authorities) => {
    const { out } = read([{ ...arcana, authorities }], true);
    expect(out).toBeNull();
  });
});
