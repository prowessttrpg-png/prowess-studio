import { CHARACTER_ERROR_CODES } from "@prowess/model";
import { PROWESS_STATS, savingThrowBonusesFor, savingThrowChoiceProblem, type SavingThrowBonusesResult, type SavingThrowChoice } from "@prowess/game";
import { insertSavingThrowChoice, selectSavingThrowChoices } from "./saving-throw-repository.js";
import { fail, namesOf, releaseSummary, type CharacterReleaseSummary } from "./service.js";
import { loadEquippedCharacter } from "./weapon-service.js";

/**
 * Character Saving Throw choices (RULES-WO2, W2-G05). GET lists the Character's Skill-benefit Saving Throw bonuses from
 * its exact Release — fixed ones, recorded choices and choices still to make, each with the Saves it offers. POST records
 * ONE choice (the exact benefit, its bonus key and a Save it offers), once. Each Save's total is derived on the sheet.
 */
export interface CharacterSavingThrowsView {
  readonly character: { readonly id: string; readonly name: string };
  readonly release: CharacterReleaseSummary;
  readonly bonuses: SavingThrowBonusesResult["bonuses"];
  readonly unmatched: SavingThrowBonusesResult["unmatched"];
  readonly names: Readonly<Record<string, string>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function getCharacterSavingThrows(id: string): Promise<CharacterSavingThrowsView> {
  const state = await loadEquippedCharacter(id);
  const result = savingThrowBonusesFor({ bundle: state.bundle, profile: state.profile, choices: await selectSavingThrowChoices(state.c.id) });
  return {
    character: { id: state.c.id, name: state.c.name },
    release: await releaseSummary(state.c.rulesetReleaseId),
    bonuses: result.bonuses,
    unmatched: result.unmatched,
    names: await namesOf(result.bonuses.map((b) => b.benefit)),
  };
}

/** POST /api/characters/:id/saving-throws — { benefit: { entityId, entityVersionId }, bonusKey, stat }; once; illegal → 422. */
export async function recordCharacterSavingThrowChoice(id: string, body: unknown): Promise<CharacterSavingThrowsView> {
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "The body is { benefit, bonusKey, stat }");
  const raw = body as Record<string, unknown>;
  for (const key of Object.keys(raw)) if (!["benefit", "bonusKey", "stat"].includes(key)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `Unknown field "${key}" — only the chosen Save is recorded; its total is derived by the server`);
  const b = raw.benefit;
  if (b === null || typeof b !== "object" || Array.isArray(b) || Object.keys(b).sort().join(",") !== "entityId,entityVersionId") throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "benefit is an exact { entityId, entityVersionId } pair");
  const { entityId, entityVersionId } = b as Record<string, unknown>;
  if (typeof entityId !== "string" || typeof entityVersionId !== "string" || !UUID.test(entityId) || !UUID.test(entityVersionId)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "benefit is an exact { entityId, entityVersionId } pair");
  if (typeof raw.bonusKey !== "string" || !/^[a-z][a-z0-9_]{0,40}$/.test(raw.bonusKey)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "bonusKey is the benefit's lower_snake bonus key");
  if (typeof raw.stat !== "string" || !(PROWESS_STATS as readonly string[]).includes(raw.stat)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `stat is one of ${PROWESS_STATS.join(", ")}`);
  const choice: SavingThrowChoice = { benefit: { entityId, entityVersionId }, bonusKey: raw.bonusKey, stat: raw.stat as SavingThrowChoice["stat"] };
  const state = await loadEquippedCharacter(id);
  const problem = savingThrowChoiceProblem({ bundle: state.bundle, profile: state.profile, existing: await selectSavingThrowChoices(state.c.id), choice });
  if (problem !== null) throw fail(CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, `This Save cannot be chosen: ${problem}`);
  if ((await insertSavingThrowChoice(state.c.id, choice)) === "exists") throw fail(CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, "This Save cannot be chosen: this choice has already been recorded");
  return getCharacterSavingThrows(id);
}
