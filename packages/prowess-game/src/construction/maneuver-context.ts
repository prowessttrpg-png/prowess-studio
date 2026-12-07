import { findBundleDefinition, type ProwessDefinitionBundle } from "../bundle/bundle.js";
import { isSameExactDefinition, type ProwessDefinitionRef } from "../definition/envelope.js";
import type { FoundationDefinitionPayload } from "../definition/payload.js";

/** Internal, trusted WO6 adapter input. Never read from an HTTP or compilation request, never a Definition envelope.
 * The exact Attack stays an Attack in the unmodified Release bundle; only its M5 Foundation projection is supplied. */
export interface ManeuverCompilationContext {
  readonly foundations: readonly { readonly actionKey: string; readonly reference: ProwessDefinitionRef; readonly payload: FoundationDefinitionPayload; readonly provenance: readonly ProwessDefinitionRef[] }[];
  readonly actionKeys: readonly string[];
  readonly enforceActionBlockCapacity?: boolean;
  /**
   * RULES-WO2 W2-G31: the governed properties of the weapon each bound Weapon Attack Action uses, keyed by that Action.
   * A requirement naming a weapon is checked against exactly the Action its Effect is attached to; an Action absent here
   * (a Movement or Defense Foundation) has no weapon.
   */
  /** RULES-WO2 W2-G31: the authored Effect-to-Action attachments of the Maneuver being compiled. */
  readonly effectAttachments?: readonly { readonly effectKey: string; readonly actionKeys: readonly string[] }[];
  readonly actionWeapons?: readonly { readonly actionKey: string; readonly weapon: ActionWeaponFacts; readonly provenance: readonly ProwessDefinitionRef[] }[];
}
/** RULES-WO2 W2-G31: one Action's weapon, as governed data (never prose). */
export interface ActionWeaponFacts {
  readonly category: string | null;
  readonly damageType: string;
  readonly range: "MELEE" | "RANGED";
  readonly weaponTraits: readonly string[];
  readonly equipmentRole: string;
  readonly profileKind: string;
  readonly family: string;
}
/** The set members a weapon contributes to its Action's weapon fact. */
export function weaponFactMembers(w: ActionWeaponFacts): string[] {
  return [...(w.category === null ? [] : [`CATEGORY:${w.category}`]), `DAMAGE_TYPE:${w.damageType}`, `RANGE:${w.range}`, ...w.weaponTraits.map((t) => `TRAIT:${t}`), `ROLE:${w.equipmentRole}`, `PROFILE:${w.profileKind}`, `FAMILY:${w.family}`];
}
export function projectedFoundation(bundle: ProwessDefinitionBundle, ref: ProwessDefinitionRef, context?: ManeuverCompilationContext, actionKey?: string) {
  if (ref.definitionKind !== "ATTACK" || !findBundleDefinition(bundle, ref)) return null;
  return context?.foundations.find(x => isSameExactDefinition(x.reference, ref) && (actionKey === undefined || x.actionKey === actionKey)) ?? null;
}
export function componentPayload(bundle: ProwessDefinitionBundle, ref: ProwessDefinitionRef, context?: ManeuverCompilationContext, actionKey?: string) {
  return projectedFoundation(bundle, ref, context, actionKey)?.payload ?? findBundleDefinition(bundle, ref)?.payload ?? null;
}
