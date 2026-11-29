import { allocateSignatureSlots, releaseHasSkillSignatureSlots, signatureCapacitySources, signatureUseFor, type ProwessDefinitionBundle, type SignatureAllocation, type SignatureCandidate, type SignatureSlotScope, type CharacterMechanicalProfile, type ProwessDefinitionRef } from "@prowess/game";
import type { StoredSignatureAbility } from "./signature-spell-repository.js";
import { namesOf } from "./service.js";

/**
 * Shared Signature capacity for BOTH builders (RULES-WO2, W2-G14). The Release's shared capacity (its own
 * SIGNATURE_ABILITY_SLOTS rule, `profile.signatureCapacity`) plus the Character's GRANTED Skill-benefit slots (Spell-only,
 * Maneuver-only, flexible). Every finalized Ability is allocated automatically (restricted, then flexible, then shared) —
 * nothing is stored and nothing is assigned by the player; the allocation is recalculated from the finalized list each
 * time. A Release without Skill-benefit slots reads exactly as before (the shared count of the other active Abilities).
 */
type Ctx = { readonly bundle: ProwessDefinitionBundle; readonly profile: CharacterMechanicalProfile };
const active = (all: readonly Pick<StoredSignatureAbility, "id" | "abilityKind" | "status">[]) => all.filter((a) => a.status === "ACTIVE").map((a) => ({ id: a.id, kind: a.abilityKind }));

/** How the Ability `id` of `kind` uses capacity beside the other ACTIVE Abilities: the construction request's input. */
export function signatureUseOf(ctx: Ctx, all: readonly Pick<StoredSignatureAbility, "id" | "abilityKind" | "status">[], id: string, kind: "SPELL" | "MANEUVER"): { readonly usedSlots: number; readonly signatureCandidate: SignatureCandidate } {
  const others = active(all).filter((a) => a.id !== id);
  if (!releaseHasSkillSignatureSlots(ctx.bundle)) return { usedSlots: others.length, signatureCandidate: { slotUse: "DEFAULT" } };
  const use = signatureUseFor({ sources: signatureCapacitySources(ctx), others, candidate: { id, kind } });
  return { usedSlots: use.usedSlots, signatureCandidate: use.candidate };
}

export interface SignatureCapacityView {
  /** The Release's shared Signature capacity (its own rule); null when the Release defines none. */
  readonly capacity: number | null;
  /** Finalized (active) Signature Abilities. */
  readonly used: number;
  /** Shared capacity plus every Skill-benefit slot; null when the shared capacity is unresolved. */
  readonly total: number | null;
  /** Slots left after the automatic allocation; null when the shared capacity is unresolved. */
  readonly free: number | null;
  readonly overCapacity: boolean;
  /** Per scope: SPELL_ONLY, MANEUVER_ONLY, FLEXIBLE, SHARED — how many slots and how many are free. */
  readonly byScope: readonly { readonly scope: SignatureSlotScope; readonly total: number; readonly free: number }[];
  /** Each Skill-benefit slot grant with its source. */
  readonly skillSlots: readonly { readonly benefit: ProwessDefinitionRef; readonly slotKey: string; readonly scope: Exclude<SignatureSlotScope, "SHARED">; readonly amount: number; readonly name?: string }[];
  /** Where each finalized Ability is placed right now (recalculated; not stored). */
  readonly placements: SignatureAllocation["placements"];
}

export function signatureCapacityView(ctx: Ctx, all: readonly Pick<StoredSignatureAbility, "id" | "abilityKind" | "status">[]): SignatureCapacityView {
  const abilities = active(all);
  const sources = releaseHasSkillSignatureSlots(ctx.bundle) ? signatureCapacitySources(ctx) : { shared: ctx.profile.signatureCapacity, skillSlots: [] };
  const allocation = allocateSignatureSlots({ sources, abilities });
  const resolved = ctx.profile.signatureCapacity !== null;
  const scopeOf = (kinds: readonly string[]): Exclude<SignatureSlotScope, "SHARED"> => (kinds.includes("SPELL") && kinds.includes("MANEUVER") ? "FLEXIBLE" : kinds.includes("SPELL") ? "SPELL_ONLY" : "MANEUVER_ONLY");
  return {
    capacity: ctx.profile.signatureCapacity,
    used: abilities.length,
    total: resolved ? allocation.total : null,
    free: resolved ? allocation.free : null,
    overCapacity: allocation.overCapacity,
    byScope: allocation.byScope,
    skillSlots: sources.skillSlots.map((s) => ({ benefit: s.benefit, slotKey: s.slotKey, scope: scopeOf(s.abilityKinds), amount: s.amount })),
    placements: allocation.placements,
  };
}

const SCOPE_WORDS: Readonly<Record<SignatureSlotScope, string>> = { SPELL_ONLY: "Spell-only", MANEUVER_ONLY: "Maneuver-only", FLEXIBLE: "Spell-or-Maneuver", SHARED: "shared" };
/** The plain refusal when no slot is left for a candidate (the same text as before for a Release without Skill-benefit slots). */
export function noSlotMessage(ctx: Ctx, activeOthers: readonly Pick<StoredSignatureAbility, "id" | "abilityKind" | "status">[], kind: "SPELL" | "MANEUVER", usedSlots: number, capacity: number | null): string {
  if (!releaseHasSkillSignatureSlots(ctx.bundle)) return kind === "SPELL" ? `No Signature slot is available (${String(usedSlots)} of ${String(capacity ?? "?")} used)` : "No shared Signature Ability slot is available";
  const view = signatureCapacityView(ctx, activeOthers);
  const parts = view.byScope.filter((s) => s.total > 0).map((s) => `${SCOPE_WORDS[s.scope]} ${String(s.total - s.free)} of ${String(s.total)} used`);
  return `No Signature slot is available for a ${kind === "SPELL" ? "Spell" : "Maneuver"} (${parts.join("; ")})`;
}

/** The capacity view with each Skill-benefit slot's source named (its approved display name). */
export async function signatureCapacityViewNamed(ctx: Ctx, all: readonly Pick<StoredSignatureAbility, "id" | "abilityKind" | "status">[]): Promise<SignatureCapacityView> {
  const view = signatureCapacityView(ctx, all);
  if (view.skillSlots.length === 0) return view;
  const names = await namesOf(view.skillSlots.map((s) => s.benefit));
  return { ...view, skillSlots: view.skillSlots.map((s) => ({ ...s, name: names[s.benefit.entityVersionId] ?? s.benefit.canonicalKey })) };
}
