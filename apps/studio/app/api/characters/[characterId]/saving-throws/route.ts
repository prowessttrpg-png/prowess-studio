import { getCharacterSavingThrows, recordCharacterSavingThrowChoice } from "@prowess/db";
import { apiSuccess, parseUuidParam, serializeForApi, toErrorResponse } from "../../../../../src/api/index";
import { readStrictBody, strictQuery } from "../../../../../src/api/m2/index";

/**
 * GET /api/characters/:characterId/saving-throws — the Character's Skill-benefit Saving Throw bonuses from its exact
 * Release: fixed bonuses, recorded choices and choices still to make, with the Saves each offers (RULES-WO2, W2-G05).
 * POST — records ONE choice, once: { benefit: { entityId, entityVersionId }, bonusKey, stat }. The server derives every
 * Save's total. A choice that is not the Character's, not offered or already made → 422.
 */
export async function GET(request: Request, { params }: { params: Promise<{ characterId: string }> }): Promise<Response> {
  try {
    const { characterId } = await params;
    strictQuery(new URL(request.url).searchParams, []);
    return apiSuccess(serializeForApi(await getCharacterSavingThrows(parseUuidParam(characterId, "characterId"))));
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ characterId: string }> }): Promise<Response> {
  try {
    const { characterId } = await params;
    const body = await readStrictBody(request, ["benefit", "bonusKey", "stat"]);
    return apiSuccess(serializeForApi(await recordCharacterSavingThrowChoice(parseUuidParam(characterId, "characterId"), { benefit: body.benefit, bonusKey: body.bonusKey, stat: body.stat })));
  } catch (error) {
    return toErrorResponse(error);
  }
}
