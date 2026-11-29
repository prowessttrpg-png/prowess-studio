import type { ProwessDefinitionBundle } from "../bundle/bundle.js";
import type { SkillBenefitPayload } from "../definition/rules-authoring-payload.js";
import { definitionRefOf, type ProwessDefinitionRef } from "../definition/envelope.js";
import { deepFreeze } from "../internal/plain-data.js";
import type { CharacterMechanicalProfile } from "./advancement.js";
import { skillBenefitsForCharacter } from "./skill-benefits.js";

/**
 * RULES-WO2 (W2-G17): the spell-cost reductions of the Character's GRANTED version-2 Skill benefits
 * (`spellCostReductions`, Medicine "−1 to Base MP Cost … of Healing Spell Effects"), matched to the Spell's Effect uses
 * of the named Effect family (HEALING). Each match is one reduction of that Effect use's base MP, which the M5-WO10 cost stage
 * subtracts (M4 does the arithmetic). Empty for a Release without such benefits.
 */
export interface SkillSpellCostReduction {
  readonly componentKey: string;
  readonly benefit: ProwessDefinitionRef;
  readonly reductionKey: string;
  readonly effectFamily: string;
  readonly amount: number;
}

const listedIn = (bundle: ProwessDefinitionBundle) => bundle.definitions.filter((d) => d.definitionKind === "SKILL_BENEFIT" && ((d.payload as unknown as SkillBenefitPayload).spellCostReductions ?? []).length > 0);

/** True when the Release defines at least one Skill-benefit spell-cost reduction. */
export function releaseHasSkillSpellCostReductions(bundle: ProwessDefinitionBundle): boolean {
  return listedIn(bundle).length > 0;
}

/** The reductions that apply to `effects` (each an exact Effect use of the Spell) for this Character. */
export function skillSpellCostReductionsFor(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile; readonly effects: readonly { readonly componentKey: string; readonly definition: { readonly entityId: string; readonly entityVersionId: string } }[] }): readonly SkillSpellCostReduction[] {
  const { bundle, profile, effects } = request;
  const listed = listedIn(bundle);
  if (listed.length === 0 || effects.length === 0) return deepFreeze([]);
  const granted = new Set(skillBenefitsForCharacter({ bundle, profile }).filter((s) => s.status === "GRANTED").map((s) => s.benefit.entityVersionId));
  const out: SkillSpellCostReduction[] = [];
  for (const e of effects) {
    const d = bundle.definitions.find((x) => x.entityId === e.definition.entityId && x.entityVersionId === e.definition.entityVersionId && x.definitionKind === "SPELL_EFFECT");
    const family = d === undefined ? null : (d.payload as { effectFamily?: unknown }).effectFamily;
    for (const b of listed) {
      if (!granted.has(b.entityVersionId)) continue;
      for (const r of (b.payload as unknown as SkillBenefitPayload).spellCostReductions ?? []) {
        if (family === r.effectFamily) out.push({ componentKey: e.componentKey, benefit: definitionRefOf(b), reductionKey: r.reductionKey, effectFamily: r.effectFamily, amount: r.amount });
      }
    }
  }
  return deepFreeze(out);
}
