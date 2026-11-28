import type { ProwessDefinitionBundle } from "../bundle/bundle.js";
import type { SkillBenefitPayload } from "../definition/rules-authoring-payload.js";
import { definitionRefOf, type ProwessDefinitionRef } from "../definition/envelope.js";
import { deepFreeze } from "../internal/plain-data.js";
import { PROWESS_STATS, type ProwessStat } from "../vocabulary/core.js";
import type { ExplicitBonus } from "../core/character.js";
import { skillBenefitBonusKey, type CharacterMechanicalProfile } from "./advancement.js";
import { skillBenefitsForCharacter } from "./skill-benefits.js";

/**
 * RULES-WO2 (W2-G05) — Skill-benefit Saving Throw bonuses. A GRANTED version-2 Skill benefit may list Saving Throw bonuses
 * (`savingThrowBonuses`): one listed Save is a FIXED bonus to that Save; several are a CHOICE the Character records once.
 * This module reads the Character's exact Release, its profile (which benefits are GRANTED) and its recorded choices, and
 * says which bonus applies to which Save — the sheet adds them to that Save's total through the Release's own SAVING_THROW
 * procedure (M4). Nothing is stored here. A Release without Saving Throw bonuses yields nothing (the sheet is unchanged).
 */

/** A recorded choice: the exact Skill benefit (of the Character's own Release), its bonus and the chosen Save. */
export interface SavingThrowChoice {
  readonly benefit: { readonly entityId: string; readonly entityVersionId: string };
  readonly bonusKey: string;
  readonly stat: ProwessStat;
}
export type SavingThrowBonusStatus = "APPLIED" | "CHOICE_NEEDED";
export interface SavingThrowBonusReading {
  readonly benefit: ProwessDefinitionRef;
  readonly benefitKey: string;
  readonly bonusKey: string;
  readonly amount: number;
  /** The Saves the benefit names: one = fixed; several = the Character chooses one. */
  readonly options: readonly ProwessStat[];
  readonly kind: "FIXED" | "CHOSEN";
  /** The Save it applies to (the fixed Save, or the recorded choice); null while a choice is still to be made. */
  readonly stat: ProwessStat | null;
  readonly status: SavingThrowBonusStatus;
}
export interface SavingThrowBonusesResult {
  readonly bonuses: readonly SavingThrowBonusReading[];
  /** Recorded choices that no longer match a GRANTED benefit's choice of the Release (never applied). */
  readonly unmatched: readonly { readonly choice: SavingThrowChoice; readonly reason: string }[];
}

const benefitsWithSaves = (bundle: ProwessDefinitionBundle) => bundle.definitions.filter((d) => d.definitionKind === "SKILL_BENEFIT" && ((d.payload as unknown as SkillBenefitPayload).savingThrowBonuses ?? []).length > 0);

/** True when the Release defines at least one Skill-benefit Saving Throw bonus (otherwise nothing here applies). */
export function releaseHasSavingThrowBonuses(bundle: ProwessDefinitionBundle): boolean {
  return benefitsWithSaves(bundle).length > 0;
}

export function savingThrowBonusesFor(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile; readonly choices: readonly SavingThrowChoice[] }): SavingThrowBonusesResult {
  const { bundle, profile, choices } = request;
  const versioned = benefitsWithSaves(bundle);
  if (versioned.length === 0) return deepFreeze({ bonuses: [], unmatched: choices.map((choice) => ({ choice, reason: "this Release defines no Saving Throw choice" })) });
  const granted = new Set(skillBenefitsForCharacter({ bundle, profile }).filter((s) => s.status === "GRANTED").map((s) => s.benefit.entityVersionId));
  const used = new Set<SavingThrowChoice>();
  const bonuses: SavingThrowBonusReading[] = [];
  for (const d of versioned) {
    if (!granted.has(d.entityVersionId)) continue;
    const payload = d.payload as unknown as SkillBenefitPayload;
    for (const b of payload.savingThrowBonuses ?? []) {
      const options = PROWESS_STATS.filter((s) => b.stats.includes(s));
      const base = { benefit: definitionRefOf(d), benefitKey: payload.benefitKey, bonusKey: b.bonusKey, amount: b.amount, options };
      if (options.length === 1) { bonuses.push({ ...base, kind: "FIXED", stat: options[0]!, status: "APPLIED" }); continue; }
      const choice = choices.find((c) => c.benefit.entityId === d.entityId && c.benefit.entityVersionId === d.entityVersionId && c.bonusKey === b.bonusKey && options.includes(c.stat));
      if (choice) used.add(choice);
      bonuses.push({ ...base, kind: "CHOSEN", stat: choice?.stat ?? null, status: choice ? "APPLIED" : "CHOICE_NEEDED" });
    }
  }
  const unmatched = choices.filter((c) => !used.has(c)).map((choice) => ({ choice, reason: "the recorded choice does not match a choice of a Skill benefit this Character has, or names a Save that benefit does not offer" }));
  return deepFreeze({ bonuses, unmatched });
}

/** The applied bonuses for one Save, as explicit SAVING_THROW bonuses (stable, unique keys) for that Save's M4 total. */
export function savingThrowExplicitBonuses(result: SavingThrowBonusesResult, stat: ProwessStat): ExplicitBonus[] {
  return result.bonuses
    .filter((b) => b.status === "APPLIED" && b.stat === stat)
    .map((b) => ({ bonusKey: skillBenefitBonusKey(b.benefit.canonicalKey, b.benefitKey, `save_${b.bonusKey}`), appliesTo: "SAVING_THROW" as const, value: b.amount, category: "SKILL_BENEFIT", sourceKey: b.benefit.canonicalKey }));
}

/**
 * Whether `choice` may be recorded now: the benefit is a GRANTED version-2 Skill benefit of the Character's own Release,
 * the bonus is a CHOICE (several Saves) not yet made, and the Save is one it offers. Returns the refusal reason, or null.
 */
export function savingThrowChoiceProblem(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile; readonly existing: readonly SavingThrowChoice[]; readonly choice: SavingThrowChoice }): string | null {
  const { bundle, profile, existing, choice } = request;
  const d = bundle.definitions.find((x) => x.entityId === choice.benefit.entityId && x.entityVersionId === choice.benefit.entityVersionId);
  if (d === undefined || d.definitionKind !== "SKILL_BENEFIT") return "the Skill benefit is not part of this Character's Release";
  const b = ((d.payload as unknown as SkillBenefitPayload).savingThrowBonuses ?? []).find((x) => x.bonusKey === choice.bonusKey);
  if (b === undefined) return "this Skill benefit has no such Saving Throw bonus";
  if (b.stats.length < 2) return "this Saving Throw bonus applies to a fixed Save; there is nothing to choose";
  if (!b.stats.includes(choice.stat)) return `this bonus applies to one of ${b.stats.join(", ")}`;
  if (!skillBenefitsForCharacter({ bundle, profile }).some((s) => s.status === "GRANTED" && s.benefit.entityVersionId === d.entityVersionId)) return "the Character does not have this Skill benefit yet";
  if (existing.some((c) => c.benefit.entityVersionId === d.entityVersionId && c.bonusKey === choice.bonusKey)) return "this choice has already been recorded";
  return null;
}
