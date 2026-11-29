import { CHARACTER_ERROR_CODES } from "@prowess/model";
import { DAMAGE_TYPES, resistanceChoiceProblem, resistancesFor, type ResistanceChoice, type ResistancesResult } from "@prowess/game";
import { insertResistanceChoice, selectResistanceChoices } from "./resistance-repository.js";
import { fail, namesOf, releaseSummary, type CharacterReleaseSummary } from "./service.js";
import { loadEquippedCharacter } from "./weapon-service.js";

/**
 * Character Resistance choices (RULES-WO2, W2-G06). GET lists the Character's Skill-benefit Resistances from its exact
 * Release — fixed ones, recorded choices and choices still to make, each with the Damage Types it offers — and the total
 * per Damage Type with its sources. POST records ONE choice (the exact benefit, its choice key and an offered Damage
 * Type), once per benefit choice. Totals are derived; play does not reduce damage by them yet.
 */
export interface CharacterResistancesView {
  readonly character: { readonly id: string; readonly name: string };
  readonly release: CharacterReleaseSummary;
  readonly resistances: ResistancesResult["resistances"];
  readonly totals: ResistancesResult["totals"];
  readonly unmatched: ResistancesResult["unmatched"];
  readonly appliedInPlay: false;
  readonly names: Readonly<Record<string, string>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function getCharacterResistances(id: string): Promise<CharacterResistancesView> {
  const state = await loadEquippedCharacter(id);
  const result = resistancesFor({ bundle: state.bundle, profile: state.profile, choices: await selectResistanceChoices(state.c.id) });
  return {
    character: { id: state.c.id, name: state.c.name },
    release: await releaseSummary(state.c.rulesetReleaseId),
    resistances: result.resistances,
    totals: result.totals,
    unmatched: result.unmatched,
    appliedInPlay: false,
    names: await namesOf(result.resistances.map((r) => r.benefit)),
  };
}

/** POST /api/characters/:id/resistances — { benefit: { entityId, entityVersionId }, choiceKey, damageType }; once; illegal → 422. */
export async function recordCharacterResistanceChoice(id: string, body: unknown): Promise<CharacterResistancesView> {
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "The body is { benefit, choiceKey, damageType }");
  const raw = body as Record<string, unknown>;
  for (const key of Object.keys(raw)) if (!["benefit", "choiceKey", "damageType"].includes(key)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `Unknown field "${key}" — only the chosen Damage Type is recorded; the total is derived by the server`);
  const b = raw.benefit;
  if (b === null || typeof b !== "object" || Array.isArray(b) || Object.keys(b).sort().join(",") !== "entityId,entityVersionId") throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "benefit is an exact { entityId, entityVersionId } pair");
  const { entityId, entityVersionId } = b as Record<string, unknown>;
  if (typeof entityId !== "string" || typeof entityVersionId !== "string" || !UUID.test(entityId) || !UUID.test(entityVersionId)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "benefit is an exact { entityId, entityVersionId } pair");
  if (typeof raw.choiceKey !== "string" || !/^[a-z][a-z0-9_]{0,40}$/.test(raw.choiceKey)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "choiceKey is the benefit's lower_snake choice key");
  if (typeof raw.damageType !== "string" || !(DAMAGE_TYPES as readonly string[]).includes(raw.damageType)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `damageType is one of ${DAMAGE_TYPES.join(", ")}`);
  const choice: ResistanceChoice = { benefit: { entityId, entityVersionId }, choiceKey: raw.choiceKey, damageType: raw.damageType as ResistanceChoice["damageType"] };
  const state = await loadEquippedCharacter(id);
  const problem = resistanceChoiceProblem({ bundle: state.bundle, profile: state.profile, existing: await selectResistanceChoices(state.c.id), choice });
  if (problem !== null) throw fail(CHARACTER_ERROR_CODES.INVALID_RESISTANCE_CHOICE, `This Resistance cannot be chosen: ${problem}`);
  if ((await insertResistanceChoice(state.c.id, choice)) === "exists") throw fail(CHARACTER_ERROR_CODES.INVALID_RESISTANCE_CHOICE, "This Resistance cannot be chosen: this choice has already been recorded");
  return getCharacterResistances(id);
}
