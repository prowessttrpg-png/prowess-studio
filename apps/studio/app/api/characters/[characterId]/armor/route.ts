import { getCharacterArmor, updateCharacterWornArmor } from "@prowess/db";
import { apiSuccess, parseUuidParam, serializeForApi, toErrorResponse } from "../../../../../src/api/index";
import { readStrictBody, strictQuery } from "../../../../../src/api/m2/index";

/**
 * GET /api/characters/:characterId/armor — the Character's worn armor and every ARMOR Definition its exact Release offers,
 * with the Strength Requirement check (RULES-WO2, W2-G10). Read-only.
 * PUT — the worn-armor CHOICE only: { expectedVersion, armor: { entityId, entityVersionId } | null }. The server derives
 * Armor, the Dodge cap, the Movement penalty and the Stealth signal. Stale → 409; unwearable or foreign armor → 422.
 */
export async function GET(request: Request, { params }: { params: Promise<{ characterId: string }> }): Promise<Response> {
  try {
    const { characterId } = await params;
    strictQuery(new URL(request.url).searchParams, []);
    return apiSuccess(serializeForApi(await getCharacterArmor(parseUuidParam(characterId, "characterId"))));
  } catch (error) {
    return toErrorResponse(error);
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ characterId: string }> }): Promise<Response> {
  try {
    const { characterId } = await params;
    const body = await readStrictBody(request, ["expectedVersion", "armor"]);
    return apiSuccess(serializeForApi(await updateCharacterWornArmor(parseUuidParam(characterId, "characterId"), { expectedVersion: body.expectedVersion, armor: body.armor ?? null })));
  } catch (error) {
    return toErrorResponse(error);
  }
}
