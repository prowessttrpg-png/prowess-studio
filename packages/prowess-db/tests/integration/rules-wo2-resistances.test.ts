/**
 * RULES-WO2 (W2-G06) — chosen Resistance: database integration. Runs only against prowess_studio_test.
 *
 * A Release with three version-2 Athletics benefits ("Resistance 1 to one Damage Type of your choice": two Trained, one
 * Expert the worked Character does not reach) is published through the ordinary services. Proves: each benefit's choice is
 * stored on its own, once; the same Damage Type chosen twice stacks (2, two sources) and another diversifies; a pending
 * choice contributes nothing; a Damage Type that is not offered, a benefit the Character lacks, another Release's benefit,
 * a duplicate and extra fields are refused and write nothing; the sheet carries the totals beside the mechanics (display
 * only: `appliedInPlay` false), its mechanics unchanged; a Character of a Release without Resistance reads exactly as
 * before; the table refuses updates and invalid values. Fixture content is `test.rw2resist.*`.
 */
import { CHARACTER_ERROR_CODES, DomainError } from "@prowess/model";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCharacter, finalizeCharacterCoreCreation, getCharacterResistances, getCharacterSheet, prisma, recordCharacterResistanceChoice, saveCharacterCreation } from "../../src/index";
import { assertRunningAgainstTestDatabase } from "../../src/testDatabaseGuard";
import { getTestDatabaseUrl } from "./env";
import { cleanupCharacterWorlds, seedCharacterRelease, selOf, workedChoices, type CharacterReleaseWorld } from "../fixtures/m6-wo3-character-release";

const PREFIX = "test.rw2resist";
const PLAIN = "test.rw2resistplain";
const TIMEOUT = 300_000;
let world: CharacterReleaseWorld;
let plain: CharacterReleaseWorld;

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
const B = (key: string, w: CharacterReleaseWorld = world) => selOf(w.pins, key);
const totals = async (id: string) => (await getCharacterResistances(id)).totals.map((t) => [t.damageType, t.total, t.sources.length]);

describe("RULES-WO2 chosen Resistance (prowess_studio_test only)", () => {
  beforeAll(async () => {
    assertRunningAgainstTestDatabase(getTestDatabaseUrl());
    await cleanupCharacterWorlds(PREFIX);
    await cleanupCharacterWorlds(PLAIN);
    world = await seedCharacterRelease(PREFIX, "R1", { advancement: true, resistances: true });
    plain = await seedCharacterRelease(PLAIN, "R1", { advancement: true });
  }, 600_000);
  afterAll(async () => {
    await cleanupCharacterWorlds(PREFIX);
    await cleanupCharacterWorlds(PLAIN);
  }, TIMEOUT);

  it("a Release without Resistance: nothing to choose, nothing stored, the sheet carries no resistances", async () => {
    const c = await completed("Plain", plain);
    expect(await getCharacterResistances(c.id)).toMatchObject({ resistances: [], totals: [], unmatched: [], appliedInPlay: false });
    expect("resistances" in (await getCharacterSheet(c.id))).toBe(false);
    await expectCode(recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "resistance", damageType: "FIRE" }), CHARACTER_ERROR_CODES.INVALID_RESISTANCE_CHOICE, /not part of this Character's Release/);
    expect(await prisma.characterResistanceChoice.count({ where: { characterId: c.id } })).toBe(0);
  }, TIMEOUT);

  it("pending choices contribute nothing; each benefit's choice is its own: the same Damage Type stacks, the sheet shows totals with sources", async () => {
    const c = await completed("Stacker");
    const view = await getCharacterResistances(c.id);
    expect(view.resistances.map((r) => [view.names[r.benefit.entityVersionId], r.kind, r.options.length, r.damageType, r.status]).sort()).toEqual([
      ["Test Resistance One", "CHOSEN", 7, null, "CHOICE_NEEDED"],
      ["Test Resistance Two", "CHOSEN", 7, null, "CHOICE_NEEDED"],
    ]);
    expect(view.totals).toEqual([]);
    const mechanicsBefore = JSON.stringify((await getCharacterSheet(c.id)).mechanics);
    await recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "resistance", damageType: "FIRE" });
    expect(await totals(c.id)).toEqual([["FIRE", 1, 1]]);
    await recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_two"), choiceKey: "resistance", damageType: "FIRE" });
    expect(await totals(c.id)).toEqual([["FIRE", 2, 2]]);
    const sheet = await getCharacterSheet(c.id);
    expect(sheet.resistances?.totals.map((t) => [t.damageType, t.total])).toEqual([["FIRE", 2]]);
    expect(sheet.resistances?.appliedInPlay).toBe(false);
    expect(JSON.stringify(sheet.mechanics)).toBe(mechanicsBefore); // display only: no mechanical value changes
  }, TIMEOUT);

  it("another Damage Type diversifies; duplicate, not-offered, not-reached and malformed submissions are refused and write nothing", async () => {
    const c = await completed("Diverse");
    await recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "resistance", damageType: "FIRE" });
    await recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_two"), choiceKey: "resistance", damageType: "SHOCK" });
    expect(await totals(c.id)).toEqual([["FIRE", 1, 1], ["SHOCK", 1, 1]]);
    const rows = async () => prisma.characterResistanceChoice.findMany({ where: { characterId: c.id }, select: { choiceKey: true, damageType: true, benefitEntityVersionId: true }, orderBy: { damageType: "asc" } });
    const before = await rows();
    await expectCode(recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "resistance", damageType: "SHOCK" }), CHARACTER_ERROR_CODES.INVALID_RESISTANCE_CHOICE, /already been recorded/);
    await expectCode(recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_expert"), choiceKey: "resistance", damageType: "FIRE" }), CHARACTER_ERROR_CODES.INVALID_RESISTANCE_CHOICE, /does not have this Skill benefit/);
    await expectCode(recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "other", damageType: "FIRE" }), CHARACTER_ERROR_CODES.INVALID_RESISTANCE_CHOICE, /no such Resistance/);
    await expectCode(recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "resistance", damageType: "PSYCHIC" }), CHARACTER_ERROR_CODES.INVALID_INPUT, /damageType is one of/);
    await expectCode(recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "resistance", damageType: "FIRE", total: 2 } as never), CHARACTER_ERROR_CODES.INVALID_INPUT, /Unknown field/);
    expect(await rows()).toEqual(before);
  }, TIMEOUT);

  it("integrity: a recorded choice cannot be updated; the choice key and Damage Type are checked by the database", async () => {
    const c = await completed("Guarded");
    await recordCharacterResistanceChoice(c.id, { benefit: B("benefit.test_resist_one"), choiceKey: "resistance", damageType: "ENERGY" });
    await expect(prisma.characterResistanceChoice.updateMany({ where: { characterId: c.id }, data: { damageType: "FIRE" } })).rejects.toThrow(/IMMUTABLE/);
    const b = B("benefit.test_resist_two");
    await expect(prisma.characterResistanceChoice.create({ data: { characterId: c.id, benefitEntityId: b.entityId, benefitEntityVersionId: b.entityVersionId, choiceKey: "Bad Key", damageType: "FIRE" } })).rejects.toThrow();
    await expect(prisma.characterResistanceChoice.create({ data: { characterId: c.id, benefitEntityId: b.entityId, benefitEntityVersionId: b.entityVersionId, choiceKey: "resistance", damageType: "PSYCHIC" } })).rejects.toThrow();
    expect(await prisma.characterResistanceChoice.count({ where: { characterId: c.id } })).toBe(1);
  }, TIMEOUT);
});
