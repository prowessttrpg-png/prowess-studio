import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { preparedFor, type SheetRequest } from "../../src/character/sheet-request";

/**
 * RULES-WO2 (W2-G27) — one Character Sheet read prepares the Character, its exact Release bundle, its profiles and the
 * Keyword references once and shares them with the sheet, its Spells and its Maneuvers. The prepared data belongs to that
 * one read: it is never kept between reads (no module state) and never used for another Character.
 */
const ROOT = path.resolve(import.meta.dirname, "../../../..");
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");
const request = (id: string) => ({ equipped: { c: { id } }, keywords: async () => [] }) as unknown as SheetRequest;

describe("RULES-WO2 prepared sheet request (W2-G27)", () => {
  it("is used only for its own Character", () => {
    const id = "6f1d9a3e-2b7c-4c8e-9a10-111111111111";
    expect(preparedFor(request(id), id)).toBeDefined();
    expect(preparedFor(request(id), ` ${id.toUpperCase()} `)).toBeDefined();
    expect(preparedFor(undefined, id)).toBeUndefined();
    expect(() => preparedFor(request(id), "6f1d9a3e-2b7c-4c8e-9a10-222222222222")).toThrow(/another Character/);
  });
  it("is prepared afresh for every sheet read and kept nowhere between reads", () => {
    const src = read("packages/prowess-db/src/character/sheet-request.ts");
    expect(src).not.toMatch(/^(let|var) |^const \w+ = new (Map|Set|WeakMap|WeakSet)\b/m);
    const sheet = read("packages/prowess-db/src/character/sheet-service.ts");
    expect(sheet).toMatch(/export async function getCharacterSheet\(id: string\): Promise<CharacterSheetView> \{\n\s+const request = await prepareSheetRequest\(id\);/);
    // Write paths load their own state: only the read passes a prepared request.
    expect(sheet.match(/prepareSheetRequest\(/g)?.length).toBe(1);
  });
});
