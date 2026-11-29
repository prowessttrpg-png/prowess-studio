import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ReleaseSummaryDto, SpellEvaluationDto } from "../../app/characters/_lib/character-client";
import { CostInspector } from "../../app/characters/_components/spells/SpellReview";

/**
 * RULES-WO2 (B3 Healing, W2-G17) — Medicine's reduction is its own row in the Spell's cost breakdown, shown as a
 * subtraction and named by its Skill benefit. PRESENTATION only: every value is the server's.
 */
const ref = (key: string, kind: string) => ({ entityId: `${key}-e`, entityVersionId: `${key}-v`, canonicalKey: key, definitionKind: kind, systemFamily: kind === "SKILL_BENEFIT" ? "SKILL" : "SPELL" });
const evaluation = {
  state: "VALID",
  cost: {
    contributions: [
      { source: "TARGETING", componentKey: "targeting", contributionKey: "targeting.base", operation: "ADD_MP", rule: "BASE", value: 3, definition: ref("spell.targeting.single_target", "SPELL_TARGETING") },
      { source: "EFFECT", componentKey: "effect1", contributionKey: "effect.direct_healing.dice", operation: "ADD_MP", rule: "PER_UNIT", value: 12, definition: ref("spell.effect.direct_healing", "SPELL_EFFECT") },
      { source: "SKILL_BENEFIT", componentKey: "effect1", contributionKey: "effect1.skill.healing_base_mp", operation: "SUBTRACT_MP", rule: "SKILL_BENEFIT_REDUCTION", value: 1, definition: ref("benefit.medicine.trained", "SKILL_BENEFIT") },
    ],
    baseMp: 14, percentages: [], castingConditions: { listedPercent: 0, effectivePercent: 0, maximumPercent: 30 }, netPercent: 100, unroundedMp: 14, finalMpCost: 14, pro: 4, baseAp: 3, apModifiers: [], finalApCost: 3,
  },
} as unknown as SpellEvaluationDto;
const release = { id: "r", rulesetId: "s", versionLabel: "R1", rulesetName: "Core" } as unknown as ReleaseSummaryDto;

describe("RULES-WO2 Medicine's Healing cost reduction in the cost breakdown (W2-G17)", () => {
  it("is a subtraction row named by the Skill benefit; the base MP is the server's", () => {
    render(<CostInspector evaluation={evaluation} release={release} names={{ "benefit.medicine.trained-v": "Medicine — Trained", "spell.effect.direct_healing-v": "Direct Healing" }} />);
    const rows = within(screen.getByTestId("spell-cost-inspector")).getAllByTestId("spell-cost-row");
    expect(rows).toHaveLength(3);
    expect(rows[2]!.textContent).toContain("Skill Benefit");
    expect(rows[2]!.textContent).toContain("Medicine — Trained");
    expect(within(rows[2]!).getByTestId("spell-cost-row-value").textContent).toBe("−1 MP");
    expect(within(rows[1]!).getByTestId("spell-cost-row-value").textContent).toBe("12 MP");
    expect(screen.getByTestId("spell-base-mp").textContent).toBe("14 MP");
  });
});
