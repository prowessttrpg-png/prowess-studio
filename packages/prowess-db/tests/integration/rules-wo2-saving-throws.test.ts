/**
 * RULES-WO2 (W2-G05) — chosen Saving Throw bonuses: database integration. Runs only against prowess_studio_test.
 *
 * A Release with three version-2 Athletics benefits (Trained: choose +1 to STR / CON / AGI; Trained: +1 to PER; Expert:
 * choose again) is published through the ordinary services; the worked Character (Athletics Trained) records its choice
 * through the service. Proves: only the CHOICE is stored, once; a Save the benefit does not offer, a benefit the
 * Character lacks, a fixed bonus or another Release's benefit is refused (422) and writes nothing; the sheet adds each
 * applied bonus to its own Save; a Character of a Release without such bonuses reads exactly
 * as before; the table's integrity constraints hold (no update). Fixture content is `test.rw2saves.*`.
 */
import { CHARACTER_ERROR_CODES, DomainError } from "@prowess/model";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCharacter, finalizeCharacterCoreCreation, getCharacterSavingThrows, getCharacterSheet, prisma, recordCharacterSavingThrowChoice, saveCharacterCreation } from "../../src/index";
import { assertRunningAgainstTestDatabase } from "../../src/testDatabaseGuard";
import { getTestDatabaseUrl } from "./env";
import { cleanupCharacterWorlds, seedCharacterRelease, selOf, workedChoices, type CharacterReleaseWorld } from "../fixtures/m6-wo3-character-release";

const PREFIX = "test.rw2saves";
const PLAIN = "test.rw2savesplain";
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
const saves = async (id: string) => Object.fromEntries((await getCharacterSheet(id)).mechanics.stats.map((s) => [s.stat, s.savingThrow.value]));
const B = (key: string, w: CharacterReleaseWorld = world) => selOf(w.pins, key);

describe("RULES-WO2 chosen Saving Throw bonuses (prowess_studio_test only)", () => {
  beforeAll(async () => {
    assertRunningAgainstTestDatabase(getTestDatabaseUrl());
    await cleanupCharacterWorlds(PREFIX);
    await cleanupCharacterWorlds(PLAIN);
    world = await seedCharacterRelease(PREFIX, "R1", { advancement: true, savingThrows: true });
    plain = await seedCharacterRelease(PLAIN, "R1", { advancement: true });
  }, 600_000);
  afterAll(async () => {
    await cleanupCharacterWorlds(PREFIX);
    await cleanupCharacterWorlds(PLAIN);
  }, TIMEOUT);

  it("a Release without Saving Throw bonuses: nothing to choose, nothing stored, the sheet carries no savingThrowBonuses", async () => {
    const c = await completed("Plain", plain);
    expect(await getCharacterSavingThrows(c.id)).toMatchObject({ bonuses: [], unmatched: [] });
    expect("savingThrowBonuses" in (await getCharacterSheet(c.id)).mechanics).toBe(false);
    await expectCode(recordCharacterSavingThrowChoice(c.id, { benefit: B("benefit.test_athletics_save"), bonusKey: "save", stat: "AGI" }), CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, /not part of this Character's Release/);
    expect(await prisma.characterSavingThrowChoice.count({ where: { characterId: c.id } })).toBe(0);
  }, TIMEOUT);

  it("the fixed +1 Perception Save applies at once; the choice is listed and applies nothing until it is recorded", async () => {
    const c = await completed("Chooser");
    const plainSaves = await saves((await completed("Plain twin", plain)).id);
    const view = await getCharacterSavingThrows(c.id);
    expect(view.bonuses.map((b) => [view.names[b.benefit.entityVersionId], b.kind, b.options, b.stat, b.status]).sort((a, b) => (String(a[0]) < String(b[0]) ? 1 : -1))).toEqual([
      ["Test Athletic Save", "CHOSEN", ["STR", "AGI", "CON"], null, "CHOICE_NEEDED"],
      ["Test Alert Save", "FIXED", ["PER"], "PER", "APPLIED"],
    ]);
    expect(await saves(c.id)).toEqual({ ...plainSaves, PER: (plainSaves.PER as number) + 1 });
  }, TIMEOUT);

  it("recording AGI: +1 to the Agility Save only; stored once; a second choice for the same bonus and illegal choices are refused and write nothing", async () => {
    const c = await completed("Agile");
    const before = await saves(c.id);
    const recorded = await recordCharacterSavingThrowChoice(c.id, { benefit: B("benefit.test_athletics_save"), bonusKey: "save", stat: "AGI" });
    expect(recorded.bonuses.find((b) => b.kind === "CHOSEN")).toMatchObject({ stat: "AGI", status: "APPLIED" });
    expect(await saves(c.id)).toEqual({ ...before, AGI: (before.AGI as number) + 1 });
    expect(await prisma.characterSavingThrowChoice.findMany({ where: { characterId: c.id }, select: { bonusKey: true, stat: true, benefitEntityVersionId: true } })).toEqual([{ bonusKey: "save", stat: "AGI", benefitEntityVersionId: B("benefit.test_athletics_save").entityVersionId }]);
    // Already recorded / not offered / fixed / not reached: refused, nothing written.
    await expectCode(recordCharacterSavingThrowChoice(c.id, { benefit: B("benefit.test_athletics_save"), bonusKey: "save", stat: "STR" }), CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, /already been recorded/);
    const other = await completed("Other");
    await expectCode(recordCharacterSavingThrowChoice(other.id, { benefit: B("benefit.test_athletics_save"), bonusKey: "save", stat: "PER" }), CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, /one of STR, CON, AGI/);
    await expectCode(recordCharacterSavingThrowChoice(other.id, { benefit: B("benefit.test_alert_save"), bonusKey: "perception_save", stat: "PER" }), CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, /fixed Save/);
    await expectCode(recordCharacterSavingThrowChoice(other.id, { benefit: B("benefit.test_expert_save"), bonusKey: "save", stat: "STR" }), CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, /does not have this Skill benefit/);
    await expectCode(recordCharacterSavingThrowChoice(other.id, { benefit: B("benefit.test_athletics_save"), bonusKey: "save", stat: "AGI", extra: 1 } as never), CHARACTER_ERROR_CODES.INVALID_INPUT, /Unknown field/);
    expect(await prisma.characterSavingThrowChoice.count({ where: { characterId: other.id } })).toBe(0);
  }, TIMEOUT);

  it("integrity: a recorded choice cannot be updated; a bonus key and Stat are checked by the database", async () => {
    const c = await completed("Guarded");
    await recordCharacterSavingThrowChoice(c.id, { benefit: B("benefit.test_athletics_save"), bonusKey: "save", stat: "CON" });
    await expect(prisma.characterSavingThrowChoice.updateMany({ where: { characterId: c.id }, data: { stat: "STR" } })).rejects.toThrow(/IMMUTABLE/);
    const b = B("benefit.test_alert_save");
    await expect(prisma.characterSavingThrowChoice.create({ data: { characterId: c.id, benefitEntityId: b.entityId, benefitEntityVersionId: b.entityVersionId, bonusKey: "Bad Key", stat: "STR" } })).rejects.toThrow();
    await expect(prisma.characterSavingThrowChoice.create({ data: { characterId: c.id, benefitEntityId: b.entityId, benefitEntityVersionId: b.entityVersionId, bonusKey: "perception_save", stat: "LUCK" } })).rejects.toThrow();
    expect(await prisma.characterSavingThrowChoice.count({ where: { characterId: c.id } })).toBe(1);
  }, TIMEOUT);
});
