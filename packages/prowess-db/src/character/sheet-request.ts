import { prepareReleaseView, type ReleaseView } from "@prowess/game";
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
  /**
   * W2-G27 option A (bounded prototype): the Release validated once into an immutable view, on first use, for the game
   * evaluations of this request. Created from this request's own materialized Release; never kept after the request.
   */
  release(): ReleaseView;
}

export async function prepareSheetRequest(characterId: string): Promise<SheetRequest> {
  const equipped = await loadEquippedCharacter(characterId);
  let keywords: Promise<SignatureContext["keywords"]> | null = null;
  let release: ReleaseView | null = null;
  const view = (): ReleaseView => {
    const out = prepareReleaseView({ ruleset: equipped.ruleset, definitions: equipped.bundle.definitions });
    if (!out.ok) throw new Error(`the Character's Release did not validate: ${out.problems.map((p) => p.code).join(", ")}`);
    return out.value;
  };
  return { equipped, keywords: () => (keywords ??= keywordCatalogFor(equipped.bundle)), release: () => (release ??= view()) };
}

/** A prepared request belongs to exactly one Character; anything else is a programming error, never silently reused. */
export function preparedFor(request: SheetRequest | undefined, characterId: string): SheetRequest | undefined {
  if (request !== undefined && request.equipped.c.id !== characterId.trim().toLowerCase()) throw new Error("a prepared sheet request was used for another Character");
  return request;
}
