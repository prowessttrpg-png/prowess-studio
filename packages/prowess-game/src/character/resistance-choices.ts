import { evaluateModifiers } from "@prowess/rules";
import type { ProwessDefinitionBundle } from "../bundle/bundle.js";
import type { SkillBenefitPayload } from "../definition/rules-authoring-payload.js";
import { definitionRefOf, type ProwessDefinitionRef } from "../definition/envelope.js";
import { deepFreeze } from "../internal/plain-data.js";
import { DAMAGE_TYPES, type DamageType } from "../vocabulary/equipment.js";
import type { CharacterMechanicalProfile } from "./advancement.js";
import { skillBenefitsForCharacter } from "./skill-benefits.js";

/**
 * RULES-WO2 (W2-G06) — Skill-benefit Resistance. A GRANTED version-2 Skill benefit may list Resistances
 * (`resistanceChoices`): one listed Damage Type is fixed; several are a choice the Character records for THAT benefit
 * ("Gain Resistance 1 to one Damage Type of your choice", s408; Expert: "another Damage Type (May stack or diversify)",
 * s415 — each benefit's choice is its own, so two benefits may name the same Damage Type and then stack). This module
 * reads the Character's exact Release, its profile (which benefits are GRANTED) and its recorded choices, and returns
 * every Resistance with its source and the total per Damage Type. A pending choice contributes nothing. Nothing is
 * stored here, and nothing reduces damage: play does not apply Resistance yet (the damage order is B5, s62–s67).
 */
export interface ResistanceChoice {
  readonly benefit: { readonly entityId: string; readonly entityVersionId: string };
  readonly choiceKey: string;
  readonly damageType: DamageType;
}
export type ResistanceStatus = "APPLIED" | "CHOICE_NEEDED";
export interface ResistanceReading {
  readonly benefit: ProwessDefinitionRef;
  readonly benefitKey: string;
  readonly choiceKey: string;
  readonly amount: number;
  /** The Damage Types the benefit names (DAMAGE_TYPES order): one = fixed; several = the Character chooses one. */
  readonly options: readonly DamageType[];
  readonly kind: "FIXED" | "CHOSEN";
  /** The Damage Type it applies to (the fixed one, or the recorded choice); null while a choice is still to make. */
  readonly damageType: DamageType | null;
  readonly status: ResistanceStatus;
}
export interface ResistanceTotal {
  readonly damageType: DamageType;
  readonly total: number;
  readonly sources: readonly { readonly benefit: ProwessDefinitionRef; readonly choiceKey: string; readonly amount: number }[];
}
export interface ResistancesResult {
  readonly resistances: readonly ResistanceReading[];
  /** Applied Resistance per Damage Type (DAMAGE_TYPES order), only for Damage Types with at least one applied source. */
  readonly totals: readonly ResistanceTotal[];
  /** Recorded choices that no longer match a GRANTED benefit's choice of the Release (never applied). */
  readonly unmatched: readonly { readonly choice: ResistanceChoice; readonly reason: string }[];
  /** Play does not reduce damage by Resistance yet. */
  readonly appliedInPlay: false;
}

const benefitsWithResistance = (bundle: ProwessDefinitionBundle) => bundle.definitions.filter((d) => d.definitionKind === "SKILL_BENEFIT" && ((d.payload as unknown as SkillBenefitPayload).resistanceChoices ?? []).length > 0);

/** True when the Release defines at least one Skill-benefit Resistance (otherwise nothing here applies). */
export function releaseHasResistanceChoices(bundle: ProwessDefinitionBundle): boolean {
  return benefitsWithResistance(bundle).length > 0;
}

export function resistancesFor(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile; readonly choices: readonly ResistanceChoice[] }): ResistancesResult {
  const { bundle, profile, choices } = request;
  const listed = benefitsWithResistance(bundle);
  const granted = new Set(listed.length === 0 ? [] : skillBenefitsForCharacter({ bundle, profile }).filter((s) => s.status === "GRANTED").map((s) => s.benefit.entityVersionId));
  const used = new Set<ResistanceChoice>();
  const resistances: ResistanceReading[] = [];
  for (const d of listed) {
    if (!granted.has(d.entityVersionId)) continue;
    const payload = d.payload as unknown as SkillBenefitPayload;
    for (const r of payload.resistanceChoices ?? []) {
      const options = DAMAGE_TYPES.filter((t) => r.damageTypes.includes(t));
      const base = { benefit: definitionRefOf(d), benefitKey: payload.benefitKey, choiceKey: r.choiceKey, amount: r.amount, options };
      if (options.length === 1) { resistances.push({ ...base, kind: "FIXED", damageType: options[0]!, status: "APPLIED" }); continue; }
      const choice = choices.find((c) => c.benefit.entityId === d.entityId && c.benefit.entityVersionId === d.entityVersionId && c.choiceKey === r.choiceKey && options.includes(c.damageType));
      if (choice) used.add(choice);
      resistances.push({ ...base, kind: "CHOSEN", damageType: choice?.damageType ?? null, status: choice ? "APPLIED" : "CHOICE_NEEDED" });
    }
  }
  const totals: ResistanceTotal[] = [];
  for (const t of DAMAGE_TYPES) {
    const sources = resistances.filter((r) => r.status === "APPLIED" && r.damageType === t).map((r) => ({ benefit: r.benefit, choiceKey: r.choiceKey, amount: r.amount }));
    if (sources.length === 0) continue;
    const total = stackedTotal(t, sources.map((s) => s.amount));
    if (total !== null) totals.push({ damageType: t, total, sources });
  }
  const unmatched = choices.filter((c) => !used.has(c)).map((choice) => ({ choice, reason: "the recorded choice does not match a choice of a Skill benefit this Character has, or names a Damage Type that benefit does not offer" }));
  return deepFreeze({ resistances, totals, unmatched, appliedInPlay: false as const });
}

/**
 * The total of one Damage Type's applied Resistances, by the M4 Modifier engine (each source an ADD that STACKs onto 0;
 * no arithmetic here). Null when M4 refuses it (fail closed: that Damage Type shows no total).
 */
function stackedTotal(damageType: DamageType, amounts: readonly number[]): number | null {
  const targetKey = `resistance.${damageType.toLowerCase()}`;
  const out = evaluateModifiers({
    targets: [{ targetKey, kind: "NUMERIC", value: 0 }],
    modifiers: amounts.map((amount, order) => ({
      modifierKey: `${targetKey}.${order}`,
      targetKey,
      operation: "ADD" as const,
      operand: amount,
      phase: { phaseKey: "skill-benefit-resistance", phaseOrder: 0 },
      priority: 0,
      order,
      condition: null,
      stacking: { policy: "STACK" as const },
      source: { sourceType: "skill.benefit", sourceKey: "resistance", sourceId: null },
      provenance: null,
    })),
  });
  const target = out.success && out.data !== null ? out.data.finalTargets.find((x) => x.targetKey === targetKey) : undefined;
  return target !== undefined && target.kind === "NUMERIC" ? target.value : null;
}

/**
 * Whether `choice` may be recorded now: the benefit is a GRANTED version-2 Skill benefit of the Character's own Release,
 * the Resistance is a CHOICE (several Damage Types) not yet recorded, and the Damage Type is one it offers. Returns the
 * refusal reason, or null. (Whether a recorded choice may later be changed is open: W2-C22.)
 */
export function resistanceChoiceProblem(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile; readonly existing: readonly ResistanceChoice[]; readonly choice: ResistanceChoice }): string | null {
  const { bundle, profile, existing, choice } = request;
  const d = bundle.definitions.find((x) => x.entityId === choice.benefit.entityId && x.entityVersionId === choice.benefit.entityVersionId);
  if (d === undefined || d.definitionKind !== "SKILL_BENEFIT") return "the Skill benefit is not part of this Character's Release";
  const r = ((d.payload as unknown as SkillBenefitPayload).resistanceChoices ?? []).find((x) => x.choiceKey === choice.choiceKey);
  if (r === undefined) return "this Skill benefit has no such Resistance";
  if (r.damageTypes.length < 2) return "this Resistance applies to a fixed Damage Type; there is nothing to choose";
  if (!r.damageTypes.includes(choice.damageType)) return `this Resistance applies to one of ${r.damageTypes.join(", ")}`;
  if (!skillBenefitsForCharacter({ bundle, profile }).some((s) => s.status === "GRANTED" && s.benefit.entityVersionId === d.entityVersionId)) return "the Character does not have this Skill benefit yet";
  if (existing.some((c) => c.benefit.entityVersionId === d.entityVersionId && c.choiceKey === choice.choiceKey)) return "this choice has already been recorded";
  return null;
}
