/**
 * RULES-WO2 (W2-G14) — typed Signature capacity and the Skill-benefit Power adjustment: database integration. Runs only
 * against prowess_studio_test.
 *
 * The M6-WO8 Spell-and-Maneuver world gains version-2 benefits (fixture `signatureSlots: true`): a Spell-only slot
 * (Arcana Trained), a Maneuver-only slot (Martial Trained), a flexible slot (Athletics Trained) and "–1 Power Rating
 * (min 2)" (Martial Expert). The worked Martial Character has all three slots beside the Release's shared capacity C.
 * Proves, through the real Spell and Maneuver services: the capacity view; all-Spell and all-Maneuver limits (C + 2 each);
 * mixed builds (C + 3) in either creation order; refusals in plain words; release of capacity by retiring; ONE lock for
 * simultaneous Spell and Maneuver finalization; the adjusted Power with its source and the weapon record unchanged; and
 * a Release without such benefits reading exactly as before. Fixture content is `test.rw2sig.*`.
 */
import { CHARACTER_ERROR_CODES as E, DomainError } from "@prowess/model";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCharacterSignatureManeuver, createCharacterSignatureSpell, finalizeCharacterSignatureManeuver, finalizeCharacterSignatureSpell, getCharacterAbilities, getCharacterAttacks, prisma, retireCharacterSignatureManeuver, updateCharacterSignatureManeuverDraft, updateCharacterSignatureSpellDraft } from "../../src/index";
import { assertRunningAgainstTestDatabase } from "../../src/testDatabaseGuard";
import { getTestDatabaseUrl } from "./env";
import { cleanupCharacterWorlds, seedCharacterRelease, type CharacterReleaseWorld } from "../fixtures/m6-wo3-character-release";
import { martialCharacter, maneuverDraft, spellDraft } from "../fixtures/m6-wo8-maneuvers";

const PREFIX = "test.rw2sig";
const PLAIN = "test.rw2sigplain";
const TIMEOUT = 600_000;
let world: CharacterReleaseWorld;
let plain: CharacterReleaseWorld;
type Attack = Awaited<ReturnType<typeof martialCharacter>>["attack"];

async function refused(promise: Promise<unknown>) {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error, String(error)).toBeInstanceOf(DomainError);
  expect((error as DomainError).code).toBe(E.SIGNATURE_CAPACITY_EXCEEDED);
  return (error as DomainError).message;
}
async function readyManeuver(w: CharacterReleaseWorld, id: string, attack: Attack, name: string) {
  const row = await createCharacterSignatureManeuver(id, { name });
  return updateCharacterSignatureManeuverDraft(id, row.maneuver.id, { expectedVersion: row.maneuver.lockVersion, draft: maneuverDraft(w, attack, name) });
}
async function readySpell(w: CharacterReleaseWorld, id: string, name: string) {
  const row = await createCharacterSignatureSpell(id, { name });
  return updateCharacterSignatureSpellDraft(id, row.spell.id, { expectedVersion: row.spell.lockVersion, draft: spellDraft(w, name) });
}
const maneuver = async (w: CharacterReleaseWorld, id: string, attack: Attack, name: string) => { const r = await readyManeuver(w, id, attack, name); return finalizeCharacterSignatureManeuver(id, r.maneuver.id, { expectedVersion: r.maneuver.lockVersion }); };
const spell = async (w: CharacterReleaseWorld, id: string, name: string) => { const r = await readySpell(w, id, name); return finalizeCharacterSignatureSpell(id, r.spell.id, { expectedVersion: r.spell.lockVersion }); };
const scopes = async (id: string) => Object.fromEntries((await getCharacterAbilities(id)).signature.byScope.map((s) => [s.scope, `${s.free}/${s.total}`]));

describe("RULES-WO2 typed Signature capacity (prowess_studio_test only)", () => {
  beforeAll(async () => {
    assertRunningAgainstTestDatabase(getTestDatabaseUrl());
    await cleanupCharacterWorlds(PREFIX);
    await cleanupCharacterWorlds(PLAIN);
    world = await seedCharacterRelease(PREFIX, "R1", { advancement: true, weapons: true, spells: true, maneuvers: true, signatureSlots: true });
    plain = await seedCharacterRelease(PLAIN, "R1", { advancement: true, weapons: true, spells: true, maneuvers: true });
  }, 1_200_000);
  afterAll(async () => {
    await cleanupCharacterWorlds(PREFIX);
    await cleanupCharacterWorlds(PLAIN);
  }, TIMEOUT);

  it("the capacity view: the Release's shared capacity plus each GRANTED benefit's slot, with its source", { timeout: TIMEOUT }, async () => {
    const { character: c } = await martialCharacter(world, "Viewer");
    const s = (await getCharacterAbilities(c.id)).signature;
    const C = s.capacity!;
    expect(C).toBeGreaterThan(0);
    expect([s.total, s.free, s.used, s.overCapacity]).toEqual([C + 3, C + 3, 0, false]);
    expect(s.skillSlots.map((x) => [x.benefit.canonicalKey.replace(/_\d+_\d+$/, ""), x.scope, x.amount]).sort()).toEqual([
      ["test.rw2sig.benefit_test_sig_flexible", "FLEXIBLE", 1],
      ["test.rw2sig.benefit_test_sig_maneuver", "MANEUVER_ONLY", 1],
      ["test.rw2sig.benefit_test_sig_spell", "SPELL_ONLY", 1],
    ]);
  });

  it("all-Spell limit: C + 2 (Spell-only, flexible, shared); the next Spell is refused in plain words and nothing is written", { timeout: TIMEOUT }, async () => {
    const { character: c } = await martialCharacter(world, "Spellcaster");
    const C = (await getCharacterAbilities(c.id)).signature.capacity!;
    for (let i = 0; i < C + 2; i++) await spell(world, c.id, `Spell ${i}`);
    expect(await scopes(c.id)).toEqual({ SPELL_ONLY: "0/1", MANEUVER_ONLY: "1/1", FLEXIBLE: "0/1", SHARED: `0/${C}` });
    const extra = await readySpell(world, c.id, "One too many");
    const message = await refused(finalizeCharacterSignatureSpell(c.id, extra.spell.id, { expectedVersion: extra.spell.lockVersion }));
    expect(message).toMatch(/No Signature slot is available for a Spell \(Spell-only 1 of 1 used; Maneuver-only 0 of 1 used; Spell-or-Maneuver 1 of 1 used; shared \d+ of \d+ used\)/);
    expect((await getCharacterAbilities(c.id)).signature.used).toBe(C + 2);
  });

  it("all-Maneuver limit: C + 2; the free Spell-only slot is never given to a Maneuver", { timeout: TIMEOUT }, async () => {
    const { character: c, attack } = await martialCharacter(world, "Duelist");
    const C = (await getCharacterAbilities(c.id)).signature.capacity!;
    for (let i = 0; i < C + 2; i++) await maneuver(world, c.id, attack, `Maneuver ${i}`);
    const extra = await readyManeuver(world, c.id, attack, "One too many");
    expect(await refused(finalizeCharacterSignatureManeuver(c.id, extra.maneuver.id, { expectedVersion: extra.maneuver.lockVersion }))).toMatch(/for a Maneuver/);
    expect(await scopes(c.id)).toEqual({ SPELL_ONLY: "1/1", MANEUVER_ONLY: "0/1", FLEXIBLE: "0/1", SHARED: `0/${C}` });
    // …and a Spell still fits there.
    await spell(world, c.id, "Late Spell");
    expect((await getCharacterAbilities(c.id)).signature).toMatchObject({ used: C + 3, free: 0, overCapacity: false });
  });

  it("mixed builds in either creation order reach C + 3: a Spell first never takes the shared slot a later Maneuver needs", { timeout: TIMEOUT }, async () => {
    const first = await martialCharacter(world, "Spell first");
    const C = (await getCharacterAbilities(first.character.id)).signature.capacity!;
    await spell(world, first.character.id, "Opening Spell");
    for (let i = 0; i < C + 2; i++) await maneuver(world, first.character.id, first.attack, `Maneuver ${i}`);
    const second = await martialCharacter(world, "Maneuvers first");
    for (let i = 0; i < C + 2; i++) await maneuver(world, second.character.id, second.attack, `Maneuver ${i}`);
    await spell(world, second.character.id, "Closing Spell");
    for (const c of [first.character, second.character]) {
      const s = (await getCharacterAbilities(c.id)).signature;
      expect([s.used, s.free, s.overCapacity], c.name).toEqual([C + 3, 0, false]);
      expect(s.placements.every((x) => x.placement.kind !== "NONE")).toBe(true);
    }
  });

  it("releasing capacity through retirement: the slot is free again and the allocation is recalculated", { timeout: TIMEOUT }, async () => {
    const { character: c, attack } = await martialCharacter(world, "Retirer");
    const C = (await getCharacterAbilities(c.id)).signature.capacity!;
    const rows = [];
    for (let i = 0; i < C + 2; i++) rows.push(await maneuver(world, c.id, attack, `Maneuver ${i}`));
    const blocked = await readyManeuver(world, c.id, attack, "Waiting");
    await refused(finalizeCharacterSignatureManeuver(c.id, blocked.maneuver.id, { expectedVersion: blocked.maneuver.lockVersion }));
    const last = rows.at(-1)!;
    await retireCharacterSignatureManeuver(c.id, last.maneuver.id, { expectedVersion: last.maneuver.lockVersion });
    expect((await getCharacterAbilities(c.id)).signature.free).toBe(2); // the Spell-only slot and the one released
    await finalizeCharacterSignatureManeuver(c.id, blocked.maneuver.id, { expectedVersion: blocked.maneuver.lockVersion });
    expect((await getCharacterAbilities(c.id)).signature).toMatchObject({ used: C + 2, free: 1 });
  });

  it("concurrent finalization: ONE lock — the last shared slot goes to exactly one; when both fit, both succeed", { timeout: TIMEOUT }, async () => {
    const { character: c, attack } = await martialCharacter(world, "Racer");
    const C = (await getCharacterAbilities(c.id)).signature.capacity!;
    // Fill everything but one flexible-or-shared slot and the Spell-only slot: a Spell, then C Maneuvers (Maneuver-only, flexible, shared…).
    await spell(world, c.id, "Seated Spell"); // the Spell-only slot
    for (let i = 0; i < C + 1; i++) await maneuver(world, c.id, attack, `Filler ${i}`);
    expect((await getCharacterAbilities(c.id)).signature.free).toBe(1);
    const m = await readyManeuver(world, c.id, attack, "Maneuver contender");
    const s = await readySpell(world, c.id, "Spell contender");
    const results = await Promise.allSettled([finalizeCharacterSignatureManeuver(c.id, m.maneuver.id, { expectedVersion: m.maneuver.lockVersion }), finalizeCharacterSignatureSpell(c.id, s.spell.id, { expectedVersion: s.spell.lockVersion })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(((results.find((r) => r.status === "rejected") as PromiseRejectedResult).reason as DomainError).code).toBe(E.SIGNATURE_CAPACITY_EXCEEDED);
    expect((await getCharacterAbilities(c.id)).signature).toMatchObject({ used: C + 3, free: 0, overCapacity: false });

    const both = await martialCharacter(world, "Both fit");
    const m2 = await readyManeuver(world, both.character.id, both.attack, "Maneuver");
    const s2 = await readySpell(world, both.character.id, "Spell");
    const pair = await Promise.allSettled([finalizeCharacterSignatureManeuver(both.character.id, m2.maneuver.id, { expectedVersion: m2.maneuver.lockVersion }), finalizeCharacterSignatureSpell(both.character.id, s2.spell.id, { expectedVersion: s2.spell.lockVersion })]);
    expect(pair.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    expect(await scopes(both.character.id)).toEqual({ SPELL_ONLY: "0/1", MANEUVER_ONLY: "0/1", FLEXIBLE: "1/1", SHARED: `${C}/${C}` });
  });

  it("–1 Power Rating (min 2) at Martial Expert: the preview's Power is adjusted with its source; the weapon record is unchanged", { timeout: TIMEOUT }, async () => {
    const trained = await martialCharacter(world, "Trained striker");
    const expert = await martialCharacter(world, "Expert striker", true);
    const power = async (id: string) => (await getCharacterAttacks(id)).library.mainHand!.attacks.flatMap((a) => a.damage.map((d) => d.power)).find((p) => p !== null)!;
    const t = await power(trained.character.id), x = await power(expert.character.id);
    expect(t.adjusted).toBe(t.authored);
    expect(t.skillAdjustments).toBeUndefined();
    expect(x.authored).toBe(t.authored);
    expect(x.adjusted).toBe(t.authored - 1);
    expect(x.skillAdjustments?.map((s) => [s.benefit.canonicalKey.replace(/_\d+_\d+$/, ""), s.amount, s.minimum, s.from, s.to])).toEqual([["test.rw2sig.benefit_test_power_rating", -1, 2, t.authored, t.authored - 1]]);
    const steps = (await getCharacterAttacks(expert.character.id)).library.mainHand!.attacks[0]!.damage[0]!.steps.map((s) => s.step);
    expect(steps).toContain("SKILL_POWER_ADJUSTMENT");
    // The weapon's own record still states its authored Power.
    const weapon = await prisma.entityVersion.findUniqueOrThrow({ where: { id: expert.attack.weapon.entityVersionId } });
    expect(JSON.stringify(weapon.structuredData)).toContain(`"power":${t.authored}`);
  });

  it("a Release without such benefits reads exactly as before: shared capacity only, the same refusal text, no Power adjustment", { timeout: TIMEOUT }, async () => {
    const { character: c, attack } = await martialCharacter(plain, "Plain");
    const s = (await getCharacterAbilities(c.id)).signature;
    expect([s.total, s.skillSlots, s.byScope.filter((x) => x.total > 0).map((x) => x.scope)]).toEqual([s.capacity, [], ["SHARED"]]);
    for (let i = 0; i < s.capacity!; i++) await maneuver(plain, c.id, attack, `Maneuver ${i}`);
    const extra = await readyManeuver(plain, c.id, attack, "Extra");
    expect(await refused(finalizeCharacterSignatureManeuver(c.id, extra.maneuver.id, { expectedVersion: extra.maneuver.lockVersion }))).toBe("No shared Signature Ability slot is available");
    const sp = await readySpell(plain, c.id, "Extra Spell");
    expect(await refused(finalizeCharacterSignatureSpell(c.id, sp.spell.id, { expectedVersion: sp.spell.lockVersion }))).toMatch(/^No Signature slot is available \(\d+ of \d+ used\)$/);
    const expert = await martialCharacter(plain, "Plain expert", true);
    expect((await getCharacterAttacks(expert.character.id)).library.mainHand!.attacks.every((a) => a.damage.every((d) => d.power === null || (d.power.skillAdjustments === undefined && d.power.adjusted === d.power.authored)))).toBe(true);
  });
});
