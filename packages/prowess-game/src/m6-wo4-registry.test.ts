import { describe, expect, it } from "vitest";
import { PROWESS_DEFINITION_KINDS } from "./index.js";
import { ADVANCEMENT_PAYLOAD_KINDS } from "./definition/advancement-payload.js";
import certified from "./testing/m6-wo4-registry-baseline.json";

/** Kinds added by the LATER RULES-WO1 Work Order, characterized by rules-wo1-authoring.test.ts. */
const RULES_WO1_KINDS: readonly string[] = ["CALCULATED_VALUE", "SKILL_BENEFIT", "CONCENTRATION_RULE", "METAMAGIC", "JOB_TEMPLATE", "REFERENCE_RULE", "AMMUNITION", "WEAPON_MODIFICATION"];
/** Reserved kinds a LATER Work Order (RULES-WO1 Phase C) activated: ONLY their schemaVersions change (rules-wo1-reference.test.ts). */
const RULES_WO1_ACTIVATED: readonly string[] = ["ARMOR", "STATUS_CONDITION", "SUMMON_TYPE", "SUMMON_TRAIT", "MISSION_RULE"];
/** Kinds a LATER Work Order (RULES-WO2) gave an additional schema version: ONLY their schemaVersions change (rules-wo2-ancestry.test.ts). */
const RULES_WO2_VERSIONED: readonly string[] = ["ANCESTRY", "SPELL_EFFECT", "MANEUVER_EFFECT", "SPELL_TRAIT"]; // RULES-WO2 adds version 2 beside version 1 (MANEUVER_EFFECT and SPELL_TRAIT at checkpoint 23: W2-G31, W2-G29)

/**
 * PAS-10 M6-WO4 — registry change guard. Every Prowess Definition kind specification that existed at the M6-WO4 base
 * commit (after M6-WO3) is byte-for-byte equal to its certified form (src/testing/m6-wo4-registry-baseline.json); the
 * ONLY change is the new CHARACTER_ADVANCEMENT_RULE (CHARACTER family, v1). The Character Die and Affinity progression
 * kinds are untouched — WO4 never duplicates them. Invariants: M6-I033, M6-I038.
 */
const baseline = certified as unknown as {
  baseCommit: string;
  kinds: Record<string, { family: string; branch: string | null; contract: string | null; entityTypes: string[]; schemaVersions: number[] }>;
};
const current = JSON.parse(JSON.stringify(PROWESS_DEFINITION_KINDS)) as typeof baseline.kinds;

describe("M6-WO4 registry characterization", () => {
  it("is pinned to the M6-WO4 base commit and the 41 certified pre-WO4 kinds", () => {
    expect(baseline.baseCommit).toBe("77f9430f68caf60babfb0c54496090d5ace11f86");
    expect(Object.keys(baseline.kinds)).toHaveLength(41);
  });

  it("every pre-WO4 kind is byte-for-byte unchanged (CHARACTER_DIE_PROGRESSION and AFFINITY_PROGRESSION included)", () => {
    // WEAPON / EQUIPMENT_TRAIT are activated by the LATER M6-WO6 and characterized by m6-wo6-registry.test.ts.
    const later = ["WEAPON", "EQUIPMENT_TRAIT", "MAGE_ART"]; // MAGE_ART: activated by PRE-M7-WO1 (pre-m7-wo1-mage-art.test.ts).
    for (const [kind, spec] of Object.entries(baseline.kinds)) if (!later.includes(kind) && !RULES_WO1_ACTIVATED.includes(kind) && !RULES_WO2_VERSIONED.includes(kind)) expect(JSON.stringify(current[kind]), kind).toBe(JSON.stringify(spec));
    for (const kind of [...RULES_WO1_ACTIVATED, ...RULES_WO2_VERSIONED]) expect({ ...current[kind], schemaVersions: baseline.kinds[kind]!.schemaVersions }, kind).toEqual(baseline.kinds[kind]);
    expect(Object.keys(baseline.kinds).filter((k) => !(k in current))).toEqual([]);
  });

  it("the only new kind is CHARACTER_ADVANCEMENT_RULE: CHARACTER family, no shared contract, v1", () => {
    expect(Object.keys(current).filter((k) => !(k in baseline.kinds) && k !== "ATTACK" && k !== "ACTION_IMPROVEMENT" && !RULES_WO1_KINDS.includes(k))).toEqual(["CHARACTER_ADVANCEMENT_RULE"]);
    expect(current.CHARACTER_ADVANCEMENT_RULE).toEqual({ family: "CHARACTER", branch: null, contract: null, entityTypes: ["GENERIC_RULE"], schemaVersions: [1] });
    expect([...ADVANCEMENT_PAYLOAD_KINDS]).toEqual(["CHARACTER_ADVANCEMENT_RULE"]);
  });
});
