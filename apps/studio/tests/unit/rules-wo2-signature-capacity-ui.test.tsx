import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CharacterAttackDto, SignatureCapacityDto } from "../../app/characters/_lib/character-client";
import { SignatureCapacitySummary, candidateSlotWords, hasSkillSlots, signatureFreeWords } from "../../app/characters/_components/SignatureCapacitySummary";
import { Inspector } from "../../app/characters/_components/AttackLibraryPanel";

/**
 * RULES-WO2 (W2-G14) — Signature capacity and the Skill-benefit Power adjustment in plain words. PRESENTATION only: the
 * server allocates and computes; these tests prove the total, each slot's restriction and source, what is free, the
 * candidate's slot, the unchanged one-line display for a Release without Skill-benefit slots, and the Power
 * adjustment's source beside the weapon's own Power.
 */
const ref = (id: string) => ({ entityId: `${id}-e`, entityVersionId: `${id}-v`, canonicalKey: `benefit.${id}`, definitionKind: "SKILL_BENEFIT", systemFamily: "SKILL" });
const typed: SignatureCapacityDto = {
  capacity: 2, used: 3, total: 5, free: 2, overCapacity: false,
  byScope: [{ scope: "SPELL_ONLY", total: 1, free: 0 }, { scope: "MANEUVER_ONLY", total: 1, free: 1 }, { scope: "FLEXIBLE", total: 1, free: 0 }, { scope: "SHARED", total: 2, free: 1 }],
  skillSlots: [
    { benefit: ref("arcana.trained"), slotKey: "signature_spell", scope: "SPELL_ONLY", amount: 1, name: "Arcana — Trained" },
    { benefit: ref("martial.trained"), slotKey: "signature_maneuver", scope: "MANEUVER_ONLY", amount: 1, name: "Martial — Trained" },
    { benefit: ref("lore.trained"), slotKey: "signature_ability", scope: "FLEXIBLE", amount: 1, name: "Lore — Trained" },
  ],
};

describe("RULES-WO2 Signature capacity in plain words (W2-G14)", () => {
  it("total, restrictions with their sources, and what is free now", () => {
    render(<SignatureCapacitySummary signature={typed} />);
    expect(screen.getByTestId("signature-capacity-total").textContent).toBe("Signature slots: 3 of 5 used.");
    expect(screen.getByTestId("signature-capacity-shared").textContent).toBe("2 shared (a Spell or a Maneuver) — this Release's Signature capacity");
    expect(screen.getByTestId("signature-capacity-slot-SPELL_ONLY").textContent).toBe("1 Spell-only — from Arcana — Trained");
    expect(screen.getByTestId("signature-capacity-slot-MANEUVER_ONLY").textContent).toBe("1 Maneuver-only — from Martial — Trained");
    expect(screen.getByTestId("signature-capacity-slot-FLEXIBLE").textContent).toBe("1 Spell-or-Maneuver — from Lore — Trained");
    expect(screen.getByTestId("signature-capacity-free").textContent).toContain("Free now: 1 Maneuver-only, 1 shared.");
    expect(screen.getByTestId("signature-capacity-free").textContent).toContain("placed in slots automatically; drafts use none");
    expect(screen.queryByTestId("signature-capacity-over")).toBeNull();
  });
  it("nothing free and over capacity are stated", () => {
    expect(signatureFreeWords({ ...typed, byScope: typed.byScope!.map((x) => ({ ...x, free: 0 })) })).toBe("No slot is free.");
    render(<SignatureCapacitySummary signature={{ ...typed, overCapacity: true }} />);
    expect(screen.getByTestId("signature-capacity-over").textContent).toMatch(/retire one/);
  });
  it("the candidate's slot comes from the server's construction result", () => {
    expect(candidateSlotWords("SKILL_SLOT", { benefit: ref("arcana.trained"), slotKey: "signature_spell" }, {}, typed)).toBe("Finalizing would use the Spell-only slot from Arcana — Trained.");
    expect(candidateSlotWords("DEFAULT", null, {}, typed)).toBe("Finalizing would use a shared slot.");
  });
  it("a Release without Skill-benefit slots keeps its earlier display (the summary renders nothing)", () => {
    const plain: SignatureCapacityDto = { capacity: 3, used: 1, total: 3, free: 2, overCapacity: false, byScope: [{ scope: "SHARED", total: 3, free: 2 }], skillSlots: [] };
    expect(hasSkillSlots(plain)).toBe(false);
    expect(hasSkillSlots({ capacity: 3, used: 1 })).toBe(false);
    const { container } = render(<SignatureCapacitySummary signature={plain} />);
    expect(container.textContent).toBe("");
    expect(candidateSlotWords("DEFAULT", null, {}, plain)).toBeNull();
  });
});

describe("RULES-WO2 –1 Power Rating in the attack inspector (W2-G14)", () => {
  it("names the Skill benefit and keeps the weapon's own Power visible", () => {
    const attack = {
      weapon: { entityVersionId: "w-v", canonicalKey: "weapon.long_blade" }, attack: { entityVersionId: "a-v", canonicalKey: "attack.slash" },
      damage: [{ profileKey: "p", damageType: "SLASHING", status: "PREVIEWED", reason: null, scaling: "POWER", base: { count: 1, sides: 8, expression: "1d8" }, gripAdjusted: null,
        power: { authored: 6, adjustment: 0, adjusted: 5, minimum: 1, scalingStat: "STR", statScore: 4, skillAdjustments: [{ benefit: ref("martial.expert"), adjustmentKey: "power_rating", amount: -1, minimum: 2, from: 6, to: 5 }] },
        multiplier: 1, final: { count: 1, sides: 8, expression: "1d8" }, steps: [{ step: "SKILL_POWER_ADJUSTMENT", detail: "Power 6 → 5 (Skill benefit -1, minimum 2)" }] }],
    } as unknown as CharacterAttackDto;
    render(<Inspector a={attack} names={{ "martial.expert-v": "Martial — Expert" }} />);
    expect(screen.getByTestId("attack-inspector-power").textContent).toContain("Power 6 → 5");
    expect(screen.getByTestId("attack-inspector-skill-power").textContent).toBe("Power 6 → 5: −1 Power Rating (not below 2) from Martial — Expert; the weapon's own Power stays 6");
  });
});
