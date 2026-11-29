import type { ProwessDefinitionBundle } from "../bundle/bundle.js";
import type { SkillBenefitPayload } from "../definition/rules-authoring-payload.js";
import { definitionRefOf } from "../definition/envelope.js";
import { deepFreeze } from "../internal/plain-data.js";
import type { SkillPowerAdjustment } from "../equipment/damage.js";
import type { CharacterMechanicalProfile } from "./advancement.js";
import { skillBenefitsForCharacter } from "./skill-benefits.js";

/**
 * RULES-WO2 (W2-G14): the Power adjustments of the Character's GRANTED version-2 Skill benefits (`powerAdjustments`,
 * Martial Expert "–1 Power Rating (min 2)"), each with its source. The damage preview applies them; the Weapon record is
 * never changed. Empty for a Release without them (no Skill-benefit evaluation is even run then).
 */
export function skillPowerAdjustmentsFor(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile }): readonly SkillPowerAdjustment[] {
  const { bundle, profile } = request;
  const listed = bundle.definitions.filter((d) => d.definitionKind === "SKILL_BENEFIT" && ((d.payload as unknown as SkillBenefitPayload).powerAdjustments ?? []).length > 0);
  if (listed.length === 0) return deepFreeze([]);
  const granted = new Set(skillBenefitsForCharacter({ bundle, profile }).filter((s) => s.status === "GRANTED").map((s) => s.benefit.entityVersionId));
  return deepFreeze(listed.filter((d) => granted.has(d.entityVersionId)).flatMap((d) => ((d.payload as unknown as SkillBenefitPayload).powerAdjustments ?? []).map((a) => ({ benefit: definitionRefOf(d), adjustmentKey: a.adjustmentKey, amount: a.amount, minimum: a.minimum }))));
}
