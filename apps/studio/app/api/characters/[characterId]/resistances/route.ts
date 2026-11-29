import { getCharacterResistances, recordCharacterResistanceChoice } from "@prowess/db";
import { apiSuccess, parseUuidParam, serializeForApi, toErrorResponse } from "../../../../../src/api/index";
import { readStrictBody, strictQuery } from "../../../../../src/api/m2/index";

/**
 * GET /api/characters/:characterId/resistances — the Character's Skill-benefit Resistances from its exact Release: fixed
 * ones, recorded choices and choices still to make, with the Damage Types each offers, and the total per Damage Type with
 * its sources (RULES-WO2, W2-G06). Display only: play does not reduce damage by Resistance yet.
 * POST — records ONE choice, once per benefit choice: { benefit: { entityId, entityVersionId }, choiceKey, damageType }.
 * A choice that is not the Character's, not offered or already made → 422.
 */
export async function GET(request: Request, { params }: { params: Promise<{ characterId: string }> }): Promise<Response> {
  try {
    const { characterId } = await params;
    strictQuery(new URL(request.url).searchParams, []);
    return apiSuccess(serializeForApi(await getCharacterResistances(parseUuidParam(characterId, "characterId"))));
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ characterId: string }> }): Promise<Response> {
  try {
    const { characterId } = await params;
    const body = await readStrictBody(request, ["benefit", "choiceKey", "damageType"]);
    return apiSuccess(serializeForApi(await recordCharacterResistanceChoice(parseUuidParam(characterId, "characterId"), { benefit: body.benefit, choiceKey: body.choiceKey, damageType: body.damageType })));
  } catch (error) {
    return toErrorResponse(error);
  }
}
