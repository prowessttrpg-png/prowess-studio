import { keywordCatalogFor, type SignatureContext } from "./signature-context.js";
import { loadEquippedCharacter } from "./weapon-service.js";

/**
 * RULES-WO2 (W2-G27): the prepared, immutable inputs of ONE Character Sheet read. The Character row, its exact Release
 * bundle (materialized and validated once), the unequipped and equipped profiles and the Release's Keyword references are
 * loaded once and shared by the sheet, its Signature Spells and its Signature Maneuvers, instead of each re-reading the
 * Character and the Release and rebuilding the same profile. Nothing outlives the request: every read prepares afresh, so
 * a later read always sees the Character's current state (a recorded Saving Throw choice, a new loadout, a finalized
 * Ability). Only reads use it; every write path loads its own state as before.
 */
export interface SheetRequest {
  readonly equipped: Awaited<ReturnType<typeof loadEquippedCharacter>>;
  /** The Keyword references of the Release's Definitions, read once per request on first use. */
  keywords(): Promise<SignatureContext["keywords"]>;
}

export async function prepareSheetRequest(characterId: string): Promise<SheetRequest> {
  const equipped = await loadEquippedCharacter(characterId);
  let keywords: Promise<SignatureContext["keywords"]> | null = null;
  return { equipped, keywords: () => (keywords ??= keywordCatalogFor(equipped.bundle)) };
}

/** A prepared request belongs to exactly one Character; anything else is a programming error, never silently reused. */
export function preparedFor(request: SheetRequest | undefined, characterId: string): SheetRequest | undefined {
  if (request !== undefined && request.equipped.c.id !== characterId.trim().toLowerCase()) throw new Error("a prepared sheet request was used for another Character");
  return request;
}
