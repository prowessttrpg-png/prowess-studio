import { describe, expect, it } from "vitest";
import { PROWESS_DEFINITION_KINDS } from "./index.js";
import { SKILL_RANK_LADDER_KEY } from "./index.js";
import { CHARACTER_PAYLOAD_KINDS } from "./definition/character-payload.js";
import certified from "./testing/m6-wo3-registry-baseline.json";

/** Kinds added by the LATER RULES-WO1 Work Order, characterized by rules-wo1-authoring.test.ts. */
const RULES_WO1_KINDS: readonly string[] = ["CALCULATED_VALUE", "SKILL_BENEFIT", "CONCENTRATION_RULE", "METAMAGIC", "JOB_TEMPLATE", "REFERENCE_RULE", "AMMUNITION", "WEAPON_MODIFICATION"];
/** Reserved kinds a LATER Work Order (RULES-WO1 Phase C) activated: ONLY their schemaVersions change (rules-wo1-reference.test.ts). */
const RULES_WO1_ACTIVATED: readonly string[] = ["ARMOR", "STATUS_CONDITION", "SUMMON_TYPE", "SUMMON_TRAIT", "MISSION_RULE"];

/**
 * PAS-10 M6-WO3 §84 — registry change guard. Every Prowess Definition kind specification that existed at the M6-WO3
 * base commit is byte-for-byte equal to its certified form (src/testing/m6-wo3-registry-baseline.json) EXCEPT the
 * three approved changes: ANCESTRY reserved → v1, SKILL reserved → v1, and the new CHARACTER_CREATION_RULE (CHARACTER
 * family, v1). Any other registry change fails here. Invariant: M6-I029.
 */
const baseline = certified as unknown as {
  baseCommit: string;
  kinds: Record<string, { family: string; branch: string | null; contract: string | null; entityTypes: string[]; schemaVersions: number[] }>;
};
const current = JSON.parse(JSON.stringify(PROWESS_DEFINITION_KINDS)) as typeof baseline.kinds;

describe("M6-WO3 registry characterization (§10, §84)", () => {
  it("is pinned to the M6-WO3 base commit and the certified 40 pre-WO3 kinds", () => {
    expect(baseline.baseCommit).toBe("89b0834020dcdc6f8ffc9a1483eeb871b5625077");
    expect(Object.keys(baseline.kinds)).toHaveLength(40);
  });

  it("every pre-WO3 kind except ANCESTRY and SKILL is byte-for-byte unchanged", () => {
    for (const [kind, spec] of Object.entries(baseline.kinds)) {
      if (kind === "ANCESTRY" || kind === "SKILL") continue;
      // Activated by a LATER Work Order and characterized by its own registry test (M6-WO6: m6-wo6-registry.test.ts).
      if (kind === "WEAPON" || kind === "EQUIPMENT_TRAIT") continue;
      if (kind === "MAGE_ART") continue; // Activated by a LATER Work Order (PRE-M7-WO1: pre-m7-wo1-mage-art.test.ts).
      // RULES-WO2 (a LATER Work Order) adds SPELL_EFFECT version 2 beside version 1 (rules-wo2-spell-effect-v2.test.ts), and
      // at checkpoint 23 MANEUVER_EFFECT (W2-G31, rules-wo2-g31.test.ts) and SPELL_TRAIT (W2-G29, rules-wo2-g29.test.ts).
      if (RULES_WO1_ACTIVATED.includes(kind) || kind === "SPELL_EFFECT" || kind === "MANEUVER_EFFECT" || kind === "SPELL_TRAIT") {
        expect({ ...current[kind], schemaVersions: spec.schemaVersions }, kind).toEqual(spec);
        continue;
      }
      expect(JSON.stringify(current[kind]), kind).toBe(JSON.stringify(spec));
    }
  });

  it("ANCESTRY and SKILL change ONLY from reserved ([]) to schema version 1", () => {
    for (const kind of ["ANCESTRY", "SKILL"]) {
      const before = baseline.kinds[kind]!;
      expect(before.schemaVersions, kind).toEqual([]);
      // RULES-WO2 (a LATER Work Order) adds ANCESTRY version 2 beside version 1 (rules-wo2-ancestry.test.ts).
      expect(current[kind], kind).toEqual({ ...before, schemaVersions: kind === "ANCESTRY" ? [1, 2] : [1] });
    }
  });

  it("the only new kind is CHARACTER_CREATION_RULE: CHARACTER family, no shared contract, v1", () => {
    // Kinds added by LATER Work Orders are characterized by their own registry tests (M6-WO4: m6-wo4-registry.test.ts).
    const later = ["CHARACTER_ADVANCEMENT_RULE", "ATTACK", "ACTION_IMPROVEMENT", ...RULES_WO1_KINDS]; // RULES-WO1: rules-wo1-authoring.test.ts
    const added = Object.keys(current).filter((k) => !(k in baseline.kinds) && !later.includes(k));
    expect(added).toEqual(["CHARACTER_CREATION_RULE"]);
    expect(current.CHARACTER_CREATION_RULE).toEqual({ family: "CHARACTER", branch: null, contract: null, entityTypes: ["GENERIC_RULE"], schemaVersions: [1] });
    expect(Object.keys(baseline.kinds).filter((k) => !(k in current))).toEqual([]);
  });

  it("the character payload readers cover exactly the three activated kinds; Skill ranks reuse the certified ladder", () => {
    expect([...CHARACTER_PAYLOAD_KINDS].sort()).toEqual(["ANCESTRY", "CHARACTER_CREATION_RULE", "SKILL"]);
    expect(SKILL_RANK_LADDER_KEY).toBe("SKILL");
  });
});
