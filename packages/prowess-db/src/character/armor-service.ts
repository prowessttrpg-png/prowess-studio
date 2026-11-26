import { CHARACTER_ERROR_CODES } from "@prowess/model";
import { resolveWornArmor, wornArmorOptions, type ResolvedWornArmor, type WornArmorOption } from "@prowess/game";
import { writeWornArmor } from "./armor-repository.js";
import { fail, namesOf, releaseSummary, type CharacterReleaseSummary } from "./service.js";
import { loadEquippedCharacter } from "./weapon-service.js";

/**
 * Character worn armor (RULES-WO2, W2-G10). GET lists every ARMOR Definition of the Character's exact Release with whether
 * the Character meets its Strength Requirement, and the current choice; PUT stores the CHOICE only (an exact ARMOR pair or
 * null). Armor, the Dodge cap, the Movement penalty and the Stealth signal are derived by the ONE profile on every read.
 */
export interface CharacterArmorView {
  readonly character: { readonly id: string; readonly name: string };
  readonly release: CharacterReleaseSummary;
  readonly version: number;
  readonly status: ResolvedWornArmor["status"];
  readonly issues: ResolvedWornArmor["issues"];
  readonly worn: WornArmorOption | null;
  readonly options: readonly WornArmorOption[];
  readonly names: Readonly<Record<string, string>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function getCharacterArmor(id: string): Promise<CharacterArmorView> {
  const state = await loadEquippedCharacter(id);
  const options = wornArmorOptions({ bundle: state.bundle, profile: state.base });
  const worn = state.wornArmor.armor === null ? null : (options.find((o) => o.definition.entityVersionId === state.wornArmor.armor!.definition.entityVersionId) ?? null);
  return {
    character: { id: state.c.id, name: state.c.name },
    release: await releaseSummary(state.c.rulesetReleaseId),
    version: state.armorVersion,
    status: state.wornArmor.status,
    issues: state.wornArmor.issues,
    worn,
    options,
    names: await namesOf(options.map((o) => o.definition)),
  };
}

/** PUT /api/characters/:id/armor — { expectedVersion, armor: { entityId, entityVersionId } | null }; stale → 409; illegal → 422. */
export async function updateCharacterWornArmor(id: string, body: unknown): Promise<CharacterArmorView> {
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "The body is { expectedVersion, armor }");
  const raw = body as Record<string, unknown>;
  for (const key of Object.keys(raw)) if (key !== "expectedVersion" && key !== "armor") throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `Unknown field "${key}" — only the worn armor is chosen; Armor, Dodge and Movement are derived by the server`);
  const expected = raw.expectedVersion;
  if (typeof expected !== "number" || !Number.isSafeInteger(expected) || expected < 0) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "expectedVersion is a non-negative whole number (0 when nothing has been saved yet)");
  const a = raw.armor ?? null;
  let armor: { entityId: string; entityVersionId: string } | null = null;
  if (a !== null) {
    if (typeof a !== "object" || Array.isArray(a) || Object.keys(a).sort().join(",") !== "entityId,entityVersionId") throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "armor is null or an exact { entityId, entityVersionId } pair");
    const { entityId, entityVersionId } = a as Record<string, unknown>;
    if (typeof entityId !== "string" || typeof entityVersionId !== "string" || !UUID.test(entityId) || !UUID.test(entityVersionId)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "armor is null or an exact { entityId, entityVersionId } pair");
    armor = { entityId, entityVersionId };
  }
  const state = await loadEquippedCharacter(id);
  const resolved = resolveWornArmor({ bundle: state.bundle, profile: state.base, armor });
  if (resolved.status === "INVALID") throw fail(CHARACTER_ERROR_CODES.INVALID_LOADOUT, `This armor cannot be worn by the Character: ${resolved.issues.map((i) => i.message).join("; ")}`);
  const out = await writeWornArmor(state.c.id, expected, armor);
  if (out.outcome === "stale") throw fail(CHARACTER_ERROR_CODES.STALE_WRITE, `This Character's worn armor changed since it was loaded (now at version ${out.current}). Reload and try again.`);
  return getCharacterArmor(id);
}
