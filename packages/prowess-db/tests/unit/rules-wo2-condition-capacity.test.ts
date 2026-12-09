import { describe, expect, it } from "vitest";
import { CONSTRUCTION_RULE_PAYLOAD, constructionFixture, spellOf } from "../../../prowess-game/src/testing/construction-fixtures.js";
import { failing, runConstruction } from "../../../prowess-game/src/testing/construction-run.js";

/**
 * RULES-WO2 W2-C28 (owner decision, checkpoint 19) — the replacement requirement for M5-I157 under an AUTHORITY_RANK
 * construction rule: Casting Condition capacity follows the CHOSEN Authority's rank — Arcane Rank under Arcane Authority,
 * the governing Affinity's rank under Affinity Authority (Trained 1, Expert 2, Master 3); the two ranks are never
 * combined, and the rank of the other Authority is never used. Under the shipped ARCANE_RANK rule M5-I157 is unchanged
 * (construction-legality-golden.test.ts §74–§76).
 *
 * It lives in the db unit tests, beside the existing importers of the game's test fixtures, so the frozen M5 source set
 * (packages/prowess-game/src, pinned by the M6 gates) is unchanged.
 *
 * Added by DEV-WO1 verification maintenance: before this file the AUTHORITY_RANK legality branch was proven only by the
 * RULES-WO2 pack proof, so no negative control could guard it. M5-WO5 controls §152c / §152d mutate that branch.
 */
const payload = JSON.parse(JSON.stringify(CONSTRUCTION_RULE_PAYLOAD)) as { spell: { castingConditions: { capacitySource: string } } };
payload.spell.castingConditions.capacitySource = "AUTHORITY_RANK";
const F = constructionFixture({ revise: { "construction.ability_rules": payload as unknown as Record<string, unknown> } });
const evocation = (rank: string) => [["affinity.evocation", rank] as const];
const run = (composition: Record<string, unknown>, character: Parameters<typeof runConstruction>[1]) => runConstruction(composition, character, {}, F);
const affinitySpell = (spec: Parameters<typeof spellOf>[1] = {}) => spellOf(F, { authority: "AFFINITY_AUTHORITY", affinity: "affinity.evocation", ...spec });

describe("W2-C28 Casting Condition capacity follows the chosen Authority's rank (AUTHORITY_RANK rule)", () => {
  it("Affinity Authority reads the governing Affinity's rank: Arcana UNTRAINED, Evocation TRAINED → capacity 1; 1 Condition VALID, 2 INVALID", () => {
    const one = run(affinitySpell({ conditions: ["verbal"] }), { arcana: "UNTRAINED", affinities: evocation("TRAINED") });
    expect([one.result.status, one.result.capacity.conditions]).toEqual(["VALID", { capacity: 1, source: { track: "AFFINITY", rank: "TRAINED" } }]);
    expect(failing(run(affinitySpell({ conditions: ["verbal", "somatic"] }), { arcana: "UNTRAINED", affinities: evocation("TRAINED") }))).toEqual(["capacity.conditions"]);
  });

  it("the ranks are never combined and the other Authority's rank is never used: Arcana EXPERT + Evocation TRAINED → 1 under Affinity Authority, 2 under Arcane Authority", () => {
    expect(run(affinitySpell(), { arcana: "EXPERT", affinities: evocation("TRAINED") }).result.capacity.conditions).toEqual({ capacity: 1, source: { track: "AFFINITY", rank: "TRAINED" } });
    expect(run(spellOf(F), { arcana: "EXPERT", affinities: evocation("TRAINED") }).result.capacity.conditions).toEqual({ capacity: 2, source: { track: "ARCANE", rank: "EXPERT" } });
  });

  it("TRAINED 1 · EXPERT 2 · MASTER 3 by the governing Affinity's rank, whatever the Arcane Rank", () => {
    for (const [rank, n] of [["TRAINED", 1], ["EXPERT", 2], ["MASTER", 3]] as const) {
      for (const arcana of ["UNTRAINED", "MASTER"]) {
        expect(run(affinitySpell(), { arcana, affinities: evocation(rank) }).result.capacity.conditions.capacity, `${rank} / Arcana ${arcana}`).toBe(n);
      }
    }
  });
});
