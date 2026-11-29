import type { ProwessDefinitionBundle } from "../bundle/bundle.js";
import type { SkillBenefitPayload } from "../definition/rules-authoring-payload.js";
import { definitionRefOf, type ProwessDefinitionRef } from "../definition/envelope.js";
import { deepFreeze } from "../internal/plain-data.js";
import type { AbilityKind } from "../vocabulary/families.js";
import type { CharacterMechanicalProfile } from "./advancement.js";
import { skillBenefitsForCharacter } from "./skill-benefits.js";

/**
 * RULES-WO2 (W2-G14) — typed Signature capacity. The Release's shared Signature capacity (its SIGNATURE_ABILITY_SLOTS
 * statistic, editable through its own rule — `profile.signatureCapacity`) is used by Spells and Maneuvers alike. A GRANTED
 * version-2 Skill benefit may add slots (`signatureSlots`): Spell-only ("+1 Signature Spell", Arcana), Maneuver-only ("+1
 * Signature Maneuver Ability", Martial) or flexible ("+1 Signature Spell or Maneuver", Lore). These are IN ADDITION to the
 * shared capacity (owner decision, checkpoint 13).
 *
 * Allocation is automatic and never stored: every finalized Ability is placed, in three passes, into a slot restricted to
 * its kind, then a flexible slot, then a shared slot. Restricted-first is the best placement (a flexible slot and a shared
 * slot accept the same Abilities), so whether a set of Abilities fits never depends on the order they were created or
 * finalized; the placement is recalculated whenever the finalized list changes. Counting only — no arithmetic here.
 */
export type SignatureSlotScope = "SPELL_ONLY" | "MANEUVER_ONLY" | "FLEXIBLE" | "SHARED";

export interface SkillSignatureSlot {
  readonly benefit: ProwessDefinitionRef;
  readonly slotKey: string;
  readonly abilityKinds: readonly AbilityKind[];
  /** How many slots the benefit grants with this key. */
  readonly amount: number;
}
export interface SignatureCapacitySources {
  /** The Release's shared capacity (null when the Release defines none: then no shared slot exists). */
  readonly shared: number | null;
  readonly skillSlots: readonly SkillSignatureSlot[];
}
export interface SignatureAbilityRef {
  readonly id: string;
  readonly kind: AbilityKind;
}
export type SignaturePlacement =
  | { readonly kind: "SKILL_SLOT"; readonly scope: Exclude<SignatureSlotScope, "SHARED">; readonly benefit: ProwessDefinitionRef; readonly slotKey: string }
  | { readonly kind: "SHARED" }
  | { readonly kind: "NONE" };
export interface SignatureAllocation {
  readonly placements: readonly { readonly ability: SignatureAbilityRef; readonly placement: SignaturePlacement }[];
  /** Every slot, in display order (Spell-only, Maneuver-only, flexible, shared), with the Ability placed in it. */
  readonly slots: readonly { readonly scope: SignatureSlotScope; readonly benefit: ProwessDefinitionRef | null; readonly slotKey: string | null; readonly abilityId: string | null }[];
  /** Counts of slots per scope: `total` and `free`. */
  readonly byScope: readonly { readonly scope: SignatureSlotScope; readonly total: number; readonly free: number }[];
  readonly total: number;
  readonly used: number;
  readonly free: number;
  /** True when some Ability has no slot (more finalized Abilities than capacity). */
  readonly overCapacity: boolean;
}

const scopeOf = (kinds: readonly AbilityKind[]): Exclude<SignatureSlotScope, "SHARED"> => (kinds.includes("SPELL") && kinds.includes("MANEUVER") ? "FLEXIBLE" : kinds.includes("SPELL") ? "SPELL_ONLY" : "MANEUVER_ONLY");
const SCOPES: readonly SignatureSlotScope[] = ["SPELL_ONLY", "MANEUVER_ONLY", "FLEXIBLE", "SHARED"];
const restrictedTo = (kind: AbilityKind): SignatureSlotScope => (kind === "SPELL" ? "SPELL_ONLY" : "MANEUVER_ONLY");

/** The shared capacity and every Skill-benefit Signature slot of the Character's GRANTED version-2 benefits. */
export function signatureCapacitySources(request: { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile }): SignatureCapacitySources {
  const { bundle, profile } = request;
  const listed = bundle.definitions.filter((d) => d.definitionKind === "SKILL_BENEFIT" && ((d.payload as unknown as SkillBenefitPayload).signatureSlots ?? []).length > 0);
  const granted = new Set(listed.length === 0 ? [] : skillBenefitsForCharacter({ bundle, profile }).filter((s) => s.status === "GRANTED").map((s) => s.benefit.entityVersionId));
  const skillSlots: SkillSignatureSlot[] = [];
  for (const d of listed) {
    if (!granted.has(d.entityVersionId)) continue;
    for (const s of (d.payload as unknown as SkillBenefitPayload).signatureSlots ?? []) skillSlots.push({ benefit: definitionRefOf(d), slotKey: s.slotKey, abilityKinds: s.abilityKinds, amount: s.amount });
  }
  return deepFreeze({ shared: profile.signatureCapacity, skillSlots });
}

/** True when the Release defines at least one Skill-benefit Signature slot. */
export function releaseHasSkillSignatureSlots(bundle: ProwessDefinitionBundle): boolean {
  return bundle.definitions.some((d) => d.definitionKind === "SKILL_BENEFIT" && ((d.payload as unknown as SkillBenefitPayload).signatureSlots ?? []).length > 0);
}

/** Places `abilities` (finalized, slot-using) into the slots of `sources` — restricted, then flexible, then shared. */
export function allocateSignatureSlots(request: { readonly sources: SignatureCapacitySources; readonly abilities: readonly SignatureAbilityRef[] }): SignatureAllocation {
  type Slot = { scope: SignatureSlotScope; benefit: ProwessDefinitionRef | null; slotKey: string | null; abilityId: string | null };
  const slots: Slot[] = [];
  for (const scope of SCOPES) {
    if (scope === "SHARED") {
      for (const _ of Array.from({ length: request.sources.shared ?? 0 })) { void _; slots.push({ scope, benefit: null, slotKey: null, abilityId: null }); }
      continue;
    }
    for (const s of request.sources.skillSlots.filter((x) => scopeOf(x.abilityKinds) === scope)) {
      for (const _ of Array.from({ length: s.amount })) { void _; slots.push({ scope, benefit: s.benefit, slotKey: s.slotKey, abilityId: null }); }
    }
  }
  // A stable order (by id) so the same list always yields the same placement.
  const abilities = [...request.abilities].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const placedIn = new Map<string, Slot>();
  const pass = (accepts: (slot: Slot, a: SignatureAbilityRef) => boolean) => {
    for (const a of abilities) {
      if (placedIn.has(a.id)) continue;
      const free = slots.find((s) => s.abilityId === null && accepts(s, a));
      if (free !== undefined) { free.abilityId = a.id; placedIn.set(a.id, free); }
    }
  };
  pass((s, a) => s.scope === restrictedTo(a.kind));
  pass((s) => s.scope === "FLEXIBLE");
  pass((s) => s.scope === "SHARED");
  const placements = abilities.map((ability) => {
    const slot = placedIn.get(ability.id);
    const placement: SignaturePlacement = slot === undefined ? { kind: "NONE" } : slot.scope === "SHARED" ? { kind: "SHARED" } : { kind: "SKILL_SLOT", scope: slot.scope, benefit: slot.benefit!, slotKey: slot.slotKey! };
    return { ability, placement };
  });
  const byScope = SCOPES.map((scope) => ({ scope, total: slots.filter((s) => s.scope === scope).length, free: slots.filter((s) => s.scope === scope && s.abilityId === null).length }));
  return deepFreeze({
    placements,
    slots: slots.map((s) => ({ ...s })),
    byScope,
    total: slots.length,
    used: slots.filter((s) => s.abilityId !== null).length,
    free: slots.filter((s) => s.abilityId === null).length,
    overCapacity: placements.some((x) => x.placement.kind === "NONE"),
  });
}

/**
 * How a candidate Ability of `kind` uses Signature capacity beside the OTHER finalized Abilities: the construction
 * request's `usedSlots` (shared slots the others use once all are placed) and its candidate (a Skill-benefit slot, or a
 * shared slot). When nothing is free, the candidate is a DEFAULT shared-slot use and the construction rule refuses it.
 */
export function signatureUseFor(request: { readonly sources: SignatureCapacitySources; readonly others: readonly SignatureAbilityRef[]; readonly candidate: SignatureAbilityRef }): {
  readonly usedSlots: number;
  readonly candidate: { readonly slotUse: "DEFAULT" } | { readonly slotUse: "SKILL_SLOT"; readonly benefit: { readonly entityId: string; readonly entityVersionId: string }; readonly slotKey: string };
  readonly allocation: SignatureAllocation;
} {
  const others = request.others.filter((o) => o.id !== request.candidate.id);
  const allocation = allocateSignatureSlots({ sources: request.sources, abilities: [...others, request.candidate] });
  const mine = allocation.placements.find((x) => x.ability.id === request.candidate.id)!.placement;
  // The whole set must fit. If anything is left without a slot, the candidate asks for a shared slot with every shared
  // slot counted as used, so the construction rule reports the capacity problem.
  if (allocation.overCapacity) return deepFreeze({ usedSlots: allocation.byScope.find((x) => x.scope === "SHARED")!.total, candidate: { slotUse: "DEFAULT" as const }, allocation });
  const usedSlots = allocation.placements.filter((x) => x.ability.id !== request.candidate.id && x.placement.kind === "SHARED").length;
  if (mine.kind === "SKILL_SLOT") return deepFreeze({ usedSlots, candidate: { slotUse: "SKILL_SLOT" as const, benefit: { entityId: mine.benefit.entityId, entityVersionId: mine.benefit.entityVersionId }, slotKey: mine.slotKey }, allocation });
  return deepFreeze({ usedSlots, candidate: { slotUse: "DEFAULT" as const }, allocation });
}
