import type { ProwessDefinitionBundle } from "../bundle/bundle.js";
import type { CharacterMechanicalProfile } from "../character/advancement.js";
import { numericCompare } from "../character/requirements.js";
import { definitionRefOf, type ProwessDefinitionRef } from "../definition/envelope.js";
import { deepFreeze } from "../internal/plain-data.js";
import { isExactUuid } from "../internal/problems.js";
import type { ProwessStat } from "../vocabulary/core.js";
import type { CharacterEquipmentContext } from "./loadout.js";

/**
 * RULES-WO2 (W2-G10) — worn Armor. The Character wears at most one exact ARMOR Definition of its own Release (the CHOICE
 * is the only thing stored). While worn, the ONE Character profile applies the packet's armor rules (s540, s553–s557):
 *   - Armor: the armor's value joins the Armor total (with Strength Armor, shields and Ancestry grants — one M4 total);
 *   - Dodge: Agility counts at most the armor's Max AGI contribution (Dodge = ½ Character Die + min(AGI, cap) + …);
 *   - Movement: the armor's Movement penalty is subtracted after Movement from Agility;
 *   - Stealth: a Disadvantage signal is shown with the worn armor (Stealth checks are rolled at the table).
 * The Strength Requirement is checked against the Character's Strength. PROVISIONAL (decision register P-01, not
 * owner-approved): an unmet requirement refuses the armor. s541 b2 says the requirement must be met "to wear the armor
 * effectively"; s541 b3 leaves the consequence to the GM (cannot be worn effectively, or penalties). No worn armor ⇒
 * nothing changes.
 */
export const WORN_ARMOR_ERROR_CODES = deepFreeze({
  INVALID_INPUT: "PROWESS_ARMOR.INVALID_INPUT",
  NOT_PINNED: "PROWESS_ARMOR.ARMOR_NOT_IN_RELEASE",
  REQUIREMENT: "PROWESS_ARMOR.STRENGTH_REQUIREMENT_NOT_MET",
} as const);
const A = WORN_ARMOR_ERROR_CODES;

export interface WornArmorChoice {
  readonly entityId: string;
  readonly entityVersionId: string;
}

/** The armor values the profile applies (read from the exact pinned ARMOR Definition). */
export interface WornArmorContext {
  readonly definition: ProwessDefinitionRef;
  readonly category: string;
  readonly armorValue: number;
  readonly strengthRequirement: number | null;
  readonly maxAgiForDodge: number | null;
  readonly movementPenaltyFeet: number;
  readonly stealth: string;
}

export interface WornArmorOption extends WornArmorContext {
  readonly wearable: boolean;
  readonly reasons: readonly string[];
}

export interface ResolvedWornArmor {
  readonly status: "NONE" | "VALID" | "INVALID";
  readonly armor: WornArmorContext | null;
  readonly issues: readonly { readonly code: string; readonly message: string }[];
}

interface ArmorRecord {
  readonly category: string;
  readonly armorValue: number;
  readonly strengthRequirement: number | null;
  readonly maxAgiForDodge: number | null;
  readonly movementPenaltyFeet: number;
  readonly stealth: string;
}

/** The Stat the ARMOR contract's `strengthRequirement` names (s541 "Strength Requirement") — the contract, not a branch. */
const ARMOR_REQUIREMENT_STAT: ProwessStat = "STR";
const strengthOf = (profile: CharacterMechanicalProfile) => profile.stats.find((s) => s.stat === ARMOR_REQUIREMENT_STAT)?.final ?? null;
/** Through the M4 Requirement engine, like the Weapon requirements; null when the Strength score is unknown. */
const meetsRequirement = (str: number | null, required: number | null): boolean | null =>
  required === null ? true : str === null ? null : numericCompare(`stat.${ARMOR_REQUIREMENT_STAT}`, str, ">=", required);

function contextOf(envelope: ProwessDefinitionBundle["definitions"][number]): WornArmorContext {
  const p = envelope.payload as unknown as ArmorRecord;
  return { definition: definitionRefOf(envelope), category: p.category, armorValue: p.armorValue, strengthRequirement: p.strengthRequirement, maxAgiForDodge: p.maxAgiForDodge, movementPenaltyFeet: p.movementPenaltyFeet, stealth: p.stealth };
}

/** Every ARMOR Definition the Release pins, with whether this Character can wear it. */
export function wornArmorOptions(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile }): readonly WornArmorOption[] {
  const str = strengthOf(request.profile);
  return deepFreeze(
    request.bundle.definitions
      .filter((d) => d.definitionKind === "ARMOR")
      .map((d) => {
        const c = contextOf(d);
        const reasons = meetsRequirement(str, c.strengthRequirement) === true ? [] : [`requires STR ${c.strengthRequirement} (has ${str ?? "unknown"})`];
        return { ...c, wearable: reasons.length === 0, reasons };
      })
      .sort((a, b) => (a.definition.canonicalKey < b.definition.canonicalKey ? -1 : a.definition.canonicalKey > b.definition.canonicalKey ? 1 : 0)),
  );
}

/** Validates the stored choice against the Character's exact Release and Strength. */
export function resolveWornArmor(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile; readonly armor: WornArmorChoice | null }): ResolvedWornArmor {
  const { bundle, profile, armor } = request;
  if (armor === null) return deepFreeze({ status: "NONE" as const, armor: null, issues: [] });
  if (!isExactUuid(armor.entityId) || !isExactUuid(armor.entityVersionId)) return deepFreeze({ status: "INVALID" as const, armor: null, issues: [{ code: A.INVALID_INPUT, message: "the worn armor is an exact { entityId, entityVersionId } pair" }] });
  const envelope = bundle.definitions.find((d) => d.entityId === armor.entityId && d.entityVersionId === armor.entityVersionId && d.definitionKind === "ARMOR");
  if (envelope === undefined) return deepFreeze({ status: "INVALID" as const, armor: null, issues: [{ code: A.NOT_PINNED, message: "the worn armor is not an ARMOR revision this Character's Release pins" }] });
  const c = contextOf(envelope);
  const str = strengthOf(profile);
  if (meetsRequirement(str, c.strengthRequirement) !== true) {
    return deepFreeze({ status: "INVALID" as const, armor: c, issues: [{ code: A.REQUIREMENT, message: `${c.definition.canonicalKey} requires STR ${c.strengthRequirement} (has ${str ?? "unknown"}) — provisional rule P-01: s541 lets the GM rule otherwise at the table` }] });
  }
  return deepFreeze({ status: "VALID" as const, armor: c, issues: [] });
}

/** The equipment context with the worn armor added (an INVALID or absent choice adds nothing). */
export function withWornArmor(context: CharacterEquipmentContext | null, worn: ResolvedWornArmor): CharacterEquipmentContext | null {
  if (worn.status !== "VALID" || worn.armor === null) return context;
  return deepFreeze({ equipped: context?.equipped ?? [], wornArmor: worn.armor });
}
