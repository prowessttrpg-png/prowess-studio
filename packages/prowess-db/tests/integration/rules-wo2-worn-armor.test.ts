/**
 * RULES-WO2 (W2-G10) — worn Armor: database integration. Runs only against prowess_studio_test.
 *
 * A Release with three ARMOR Definitions (Light, Heavy STR 3, and one no test Character can wear) is published through
 * the ordinary M1 / M2 services; the worked Character (STR 3, AGI 4) wears armor through the service. Proves: only the
 * CHOICE is stored (compare-and-set, 409 when stale), unwearable or foreign-Release armor is refused (422) and writes
 * nothing, the ONE profile (sheet, attacks, play workspace) applies Armor / the Dodge cap / the Movement penalty, removing
 * the armor restores the sheet exactly, and the table's integrity constraints hold. Fixture content is `test.rw2armor.*`.
 */
import { CHARACTER_ERROR_CODES, DomainError } from "@prowess/model";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCharacter, finalizeCharacterCoreCreation, getCharacterArmor, getCharacterPlayWorkspace, getCharacterSheet, prisma, saveCharacterCreation, updateCharacterWornArmor } from "../../src/index";
import { assertRunningAgainstTestDatabase } from "../../src/testDatabaseGuard";
import { getTestDatabaseUrl } from "./env";
import { cleanupCharacterWorlds, publishNextRelease, seedCharacterRelease, selOf, workedChoices, type CharacterReleaseWorld } from "../fixtures/m6-wo3-character-release";

const PREFIX = "test.rw2armor";
const TIMEOUT = 300_000;
let world: CharacterReleaseWorld;

async function expectCode(promise: Promise<unknown>, code: string, message?: RegExp) {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error, String(error)).toBeInstanceOf(DomainError);
  expect((error as DomainError).code).toBe(code);
  if (message) expect((error as DomainError).message).toMatch(message);
}
async function completed(name: string, w: CharacterReleaseWorld = world) {
  const c = await createCharacter({ name, rulesetReleaseId: w.release.id });
  const saved = await saveCharacterCreation(c.id, { expectedLockVersion: c.lockVersion, candidate: workedChoices(w.pins) });
  return finalizeCharacterCoreCreation(c.id, { expectedLockVersion: saved.lockVersion });
}
const A = (key: string, w: CharacterReleaseWorld = world) => selOf(w.pins, key);
const combat = async (id: string) => (await getCharacterSheet(id)).mechanics.combat;

describe("RULES-WO2 worn Armor (prowess_studio_test only)", () => {
  beforeAll(async () => {
    assertRunningAgainstTestDatabase(getTestDatabaseUrl());
    await cleanupCharacterWorlds(PREFIX);
    world = await seedCharacterRelease(PREFIX, "R1", { advancement: true, weapons: true, armor: true });
  }, 600_000);
  afterAll(async () => {
    await cleanupCharacterWorlds(PREFIX);
  }, TIMEOUT);

  it("no armor worn: version 0, the Release's ARMOR options with the Strength check, nothing stored, no wornArmor on the sheet", async () => {
    const c = await completed("Unarmored");
    const view = await getCharacterArmor(c.id);
    const str = (await getCharacterSheet(c.id)).mechanics.stats.find((s) => s.stat === "STR")!.total;
    expect(str).toBeGreaterThanOrEqual(3); // the Heavy test armor's requirement is met
    expect(view).toMatchObject({ version: 0, status: "NONE", issues: [], worn: null });
    expect(view.options.map((o) => [view.names[o.definition.entityVersionId], o.wearable, o.reasons])).toEqual([
      ["Test Coat", true, []],
      ["Test Plate", true, []],
      ["Test Titan Plate", false, [`requires STR 99 (has ${str})`]],
    ]);
    expect(await prisma.characterWornArmor.count({ where: { characterId: c.id } })).toBe(0);
    expect("wornArmor" in (await combat(c.id))).toBe(false);
  }, TIMEOUT);

  it("wearing Light then Heavy armor: Armor, the Dodge cap and the Movement penalty come from the one profile; only the choice is stored", async () => {
    const c = await completed("Plated");
    const before = await combat(c.id);
    const coat = await updateCharacterWornArmor(c.id, { expectedVersion: 0, armor: A("armor.test_coat") });
    expect(coat).toMatchObject({ version: 1, status: "VALID", worn: { armorValue: 2, category: "LIGHT" } });
    const light = await combat(c.id);
    expect(light.armor.value).toBe((before.armor.value as number) + 2);
    expect([light.dodge.value, light.movement.value]).toEqual([before.dodge.value, before.movement.value]);
    expect(light.wornArmor).toMatchObject({ definition: { entityVersionId: A("armor.test_coat").entityVersionId }, effects: ["Armor +2"] });
    expect((await getCharacterSheet(c.id)).names[A("armor.test_coat").entityVersionId]).toBe("Test Coat");

    const plate = await updateCharacterWornArmor(c.id, { expectedVersion: 1, armor: A("armor.test_plate") });
    expect(plate.version).toBe(2);
    const heavy = await combat(c.id);
    const agi = (await getCharacterSheet(c.id)).mechanics.stats.find((s) => s.stat === "AGI")!.total;
    expect(agi).toBeGreaterThan(1);
    expect(heavy.armor.value).toBe((before.armor.value as number) + 6);
    expect(heavy.dodge.value).toBe((before.dodge.value as number) - (agi - 1)); // s554: only 1 AGI counts toward Dodge
    expect(heavy.movement.value).toBe((before.movement.value as number) - 5); // s556
    expect(heavy.wornArmor).toMatchObject({ category: "HEAVY", agiCountedForDodge: 1, movementPenaltyFeet: 5, stealthDisadvantage: true, effects: ["Armor +6", "Dodge counts Agility up to 1", "Movement −5 ft", "Disadvantage on Stealth checks"] });
    // The play workspace reads the same profile.
    const header = (await getCharacterPlayWorkspace(c.id)).workspace.header;
    expect([header.armor, header.dodge, header.movement]).toEqual([heavy.armor, heavy.dodge, heavy.movement]);

    const row = await prisma.characterWornArmor.findUniqueOrThrow({ where: { characterId: c.id } });
    expect(row).toMatchObject({ armorEntityId: A("armor.test_plate").entityId, armorEntityVersionId: A("armor.test_plate").entityVersionId, lockVersion: 2 });
    const columns = await prisma.$queryRawUnsafe<{ column_name: string }[]>(`select column_name from information_schema.columns where table_name = 'character_worn_armor' order by column_name`);
    expect(columns.map((x) => x.column_name)).toEqual(["armor_entity_id", "armor_entity_version_id", "character_id", "lock_version", "updated_at"]);

    // Taking the armor off restores the sheet exactly.
    await updateCharacterWornArmor(c.id, { expectedVersion: 2, armor: null });
    expect(await combat(c.id)).toEqual(before);
  }, TIMEOUT);

  it("stale (409), unwearable or foreign-Release armor (422) and malformed bodies are refused and write nothing", async () => {
    const c = await completed("Refused");
    await updateCharacterWornArmor(c.id, { expectedVersion: 0, armor: A("armor.test_coat") });
    await expectCode(updateCharacterWornArmor(c.id, { expectedVersion: 0, armor: A("armor.test_plate") }), CHARACTER_ERROR_CODES.STALE_WRITE, /now at version 1/);
    await expectCode(updateCharacterWornArmor(c.id, { expectedVersion: 1, armor: A("armor.test_titan") }), CHARACTER_ERROR_CODES.INVALID_LOADOUT, /requires STR 99/);
    // Strength (STR) is checked from the profile; the titan armor needs 99.
    // A newer Release's revision of the same armor is not pinned by this Character's Release.
    const r2 = await publishNextRelease(world, ["armor.test_coat"], "R2");
    expect(A("armor.test_coat", r2).entityVersionId).not.toBe(A("armor.test_coat").entityVersionId);
    await expectCode(updateCharacterWornArmor(c.id, { expectedVersion: 1, armor: A("armor.test_coat", r2) }), CHARACTER_ERROR_CODES.INVALID_LOADOUT, /not an ARMOR revision this Character's Release pins/);
    // A non-ARMOR Definition of the Release is not armor.
    await expectCode(updateCharacterWornArmor(c.id, { expectedVersion: 1, armor: A("weapon.long_blade") }), CHARACTER_ERROR_CODES.INVALID_LOADOUT);
    await expectCode(updateCharacterWornArmor(c.id, { expectedVersion: 1, armor: A("armor.test_plate"), armorValue: 9 }), CHARACTER_ERROR_CODES.INVALID_INPUT, /Unknown field "armorValue"/);
    await expectCode(updateCharacterWornArmor(c.id, { expectedVersion: 1, armor: { entityId: A("armor.test_plate").entityId } }), CHARACTER_ERROR_CODES.INVALID_INPUT);
    await expectCode(updateCharacterWornArmor(c.id, { expectedVersion: -1, armor: null }), CHARACTER_ERROR_CODES.INVALID_INPUT);
    expect(await prisma.characterWornArmor.findUniqueOrThrow({ where: { characterId: c.id } })).toMatchObject({ armorEntityVersionId: A("armor.test_coat").entityVersionId, lockVersion: 1 });
    // A Character of the newer Release can wear the newer revision.
    const later = await completed("Later", r2);
    expect((await updateCharacterWornArmor(later.id, { expectedVersion: 0, armor: A("armor.test_coat", r2) })).status).toBe("VALID");
  }, TIMEOUT);

  it("integrity: an exact pair or none, RESTRICT foreign keys, lock version ≥ 1", async () => {
    const c = await completed("Integrity");
    const plate = A("armor.test_plate");
    await expect(prisma.$executeRawUnsafe(`INSERT INTO "character_worn_armor" ("character_id", "armor_entity_id") VALUES ('${c.id}', '${plate.entityId}')`)).rejects.toThrow(/pair_check/);
    await expect(prisma.$executeRawUnsafe(`INSERT INTO "character_worn_armor" ("character_id", "lock_version") VALUES ('${c.id}', 0)`)).rejects.toThrow(/lock_version_check/);
    await expect(prisma.$executeRawUnsafe(`INSERT INTO "character_worn_armor" ("character_id", "armor_entity_id", "armor_entity_version_id") VALUES ('${c.id}', '${plate.entityId}', '${A("armor.test_coat").entityVersionId}')`)).rejects.toThrow(/armor_fkey/);
    await updateCharacterWornArmor(c.id, { expectedVersion: 0, armor: plate });
    await expect(prisma.$executeRawUnsafe(`DELETE FROM "entity_versions" WHERE "id" = '${plate.entityVersionId}'`)).rejects.toThrow(/character_worn_armor_armor_fkey|violates foreign key/);
  }, TIMEOUT);
});
