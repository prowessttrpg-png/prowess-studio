import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * RULES-WO2 — the Core rules candidate pack after upgrading from the RELEASED application.
 *
 * The same stage file runs against two builds' code. PROWESS_CODE_ROOT names the checkout whose packages are imported
 * (the released build 46ec828 / app 0.1.3, or this candidate), and the process is started with that checkout's own
 * TypeScript loader, so each stage runs exactly that build's services.
 *
 *   previous  (released build, fresh workspace): an older Release with a completed Character, saved play state and an
 *             encounter — recorded. The candidate pack is previewed: the released build REFUSES it (its ANCESTRY reader
 *             knows version 1 only; the Dwarf's Stone Build is version 2) and writes nothing.
 *   candidate (this build, the SAME database — the upgrade; RULES-WO2 adds two migrations, the empty
 *             character_worn_armor and character_saving_throw_choices tables): everything recorded reads identically and the older Character wears nothing;
 *             the pack previews Ready, installs, and an unchanged replay writes nothing; a Dwarf Character's sheet Armor
 *             is Strength Armor + 2, and + 4 more when it wears a Reinforced Breastplate; its recorded Athletics Save choice
 *             adds +1 to that Save only (W2-G05); the older Release, Character,
 *             play state and encounter are still identical after the install.
 *   resume    (this build, a new process): the older state and the installed Release read identically; nothing is written.
 */
const [role, runId, directory, packFile] = process.argv.slice(2);
assert(role && runId && directory && packFile, "Usage: rules-wo2-upgrade.ts previous|candidate|resume <run-id> <directory> <pack>");
const codeRoot = path.resolve(process.env.PROWESS_CODE_ROOT ?? "");
assert(process.env.PROWESS_CODE_ROOT, "Set PROWESS_CODE_ROOT to the checkout whose code runs this stage");
const load = async <T>(file: string) => (await import(pathToFileURL(path.join(codeRoot, file)).href)) as T;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each build's own module shapes; checked by use below
type Any = any;
const db: Any = await load("packages/prowess-db/src/index.ts");
const packs: Any = await load("packages/prowess-db/src/content-pack/index.ts");
const { workedChoices }: Any = await load("packages/prowess-db/tests/fixtures/m6-wo3-character-release.ts");
const { preparePlaytestRelease }: Any = await load("packages/prowess-db/tests/fixtures/m6-wo12-playtest.ts");
const { prisma } = db;
db.assertRunningAgainstTestDatabase(process.env.DATABASE_URL!);
const STATE = path.join(directory, "rules-wo2-upgrade-state.json");
const version = JSON.parse(await readFile(path.join(codeRoot, "apps/studio/package.json"), "utf8")).version as string;

const counts = async () => ({
  entityVersions: await prisma.entityVersion.count(), releases: await prisma.rulesetRelease.count(), keywords: await prisma.keywordDefinition.count(),
  characters: await prisma.character.count(), encounterEvents: await prisma.encounterEvent.count(), playEvents: await prisma.characterPlayEvent.count(),
});
const plain = (v: unknown) => JSON.parse(JSON.stringify(v)) as unknown;
async function characterRows(id: string) {
  const [character, playState, resources, runtime, events] = await Promise.all([
    prisma.character.findUnique({ where: { id } }),
    prisma.characterPlayState.findUnique({ where: { characterId: id } }),
    prisma.characterResourceState.findMany({ where: { characterId: id }, orderBy: { resourceKey: "asc" } }),
    prisma.characterPlayRuntime.findUnique({ where: { characterId: id } }),
    prisma.characterPlayEvent.findMany({ where: { characterId: id }, orderBy: { sequence: "asc" } }),
  ]);
  return plain({ character, playState, resources, runtime, events });
}
const sheetMechanics = async (id: string) => plain((await db.getCharacterSheet(id)).mechanics);
async function releaseRows(id: string) {
  const release = await prisma.rulesetRelease.findUniqueOrThrow({ where: { id } });
  return plain({ release, entries: await prisma.rulesetManifestEntry.findMany({ where: { manifestId: release.manifestId }, orderBy: { id: "asc" } }) });
}

async function previous() {
  assert.equal(await prisma.rulesetRelease.count(), 0, "Use a fresh disposable database");
  // EQUIVALENT-KEYWORD workspace (constructed with the released build's own services; NOT the released Demo workspace): the
  // shared Keywords exist as the Core module defines them (Affinity Alignment), so the candidate's Keywords are reused as
  // equivalent. The released Demo workspace itself is proven by verify-rules-wo2-demo-upgrade.mjs (the released 0.1.3
  // package's unchanged Demo pack; P-03, provisional). The WO12 test world's own uncategorized Keywords still conflict.
  const category = await db.createKeywordCategory({ canonicalKey: "keyword_category.affinity_alignment", name: "Affinity Alignment" });
  for (const [canonicalKey, name] of (JSON.parse(await readFile(path.join(import.meta.dirname, "../../packages/prowess-game/src/content/core-playtest-v0.1/affinity.json"), "utf8")) as { keywords: Array<{ canonicalKey: string; name: string }> }).keywords.map((k) => [k.canonicalKey, k.name] as const)) await db.createKeywordDefinition({ canonicalKey, name, categoryId: category.id });
  const { world } = await preparePlaytestRelease(runId!);
  const old = await db.createCharacter({ name: "RULES-WO2 released-build Character", rulesetReleaseId: world.release.id });
  const saved = await db.saveCharacterCreation(old.id, { expectedLockVersion: old.lockVersion, candidate: workedChoices(world.pins) });
  const oldId = (await db.finalizeCharacterCoreCreation(old.id, { expectedLockVersion: saved.lockVersion })).id as string;
  const v = (await db.getCharacterPlayWorkspace(oldId)).versions;
  await db.commitCharacterPlayOperation(oldId, { operation: { kind: "TIMING", event: "BEGIN_COMBAT" }, idempotencyKey: randomUUID(), expectedRuntimeVersion: v.runtimeVersion, expectedPlayStateVersion: v.playStateVersion });
  const enc = (await db.createEncounter({ name: "RULES-WO2: released-build encounter", rulesetReleaseId: world.release.id, idempotencyKey: randomUUID() })).encounter;
  await db.commandEncounter(enc.id, { command: { kind: "ADD_PARTICIPANT", characterId: oldId, sideId: null }, expectedVersion: (await db.getEncounter(enc.id)).version, idempotencyKey: randomUUID() });

  // The released build refuses the candidate pack and writes nothing.
  const before = await counts();
  let refusal: string;
  try {
    const preview = await packs.previewContentPack(await readFile(packFile!));
    assert.notEqual(preview.state, "Ready", "the released build must not offer to install a pack it cannot read");
    refusal = `${preview.state}: ${JSON.stringify(preview.conflicts ?? preview.problems ?? null).slice(0, 300)}`;
  } catch (error) {
    refusal = String((error as Error).message).slice(0, 300);
  }
  assert.deepEqual(await counts(), before, "the refused pack wrote nothing");
  const state = {
    previousVersion: version, refusal,
    ids: { release: world.release.id, character: oldId, encounter: enc.id },
    recorded: { release: await releaseRows(world.release.id), character: await characterRows(oldId), sheet: await sheetMechanics(oldId), encounter: plain(await db.getEncounter(enc.id)) },
  };
  await writeFile(STATE, JSON.stringify(state, null, 2), { flag: "wx" });
  console.log(JSON.stringify({ stage: "previous", appVersion: version, refused: true, refusal }));
}

async function assertOlderUnchanged(state: Any, where: string) {
  assert.deepEqual(await releaseRows(state.ids.release), state.recorded.release, `${where}: the older Release is unchanged`);
  assert.deepEqual(await characterRows(state.ids.character), state.recorded.character, `${where}: the older Character and its play state are unchanged`);
  assert.deepEqual(await sheetMechanics(state.ids.character), state.recorded.sheet, `${where}: the older Character's sheet is computed identically`);
  assert.deepEqual(plain(await db.getEncounter(state.ids.encounter)), state.recorded.encounter, `${where}: the encounter is unchanged`);
}

async function candidate() {
  const state = JSON.parse(await readFile(STATE, "utf8"));
  assert.notEqual(version, state.previousVersion, "the candidate carries a newer application version than the released build");
  await assertOlderUnchanged(state, "after the upgrade");
  assert.equal(await prisma.characterWornArmor.count(), 0, "the upgrade adds an empty worn-armor table");
  assert.deepEqual([(await db.getCharacterArmor(state.ids.character)).status, (await db.getCharacterArmor(state.ids.character)).version], ["NONE", 0], "the older Character wears nothing");
  // W2-G05: the upgrade adds the empty Saving Throw choice table; the older Release defines no Saving Throw bonuses.
  assert.equal(await prisma.characterSavingThrowChoice.count(), 0, "the upgrade adds an empty Saving Throw choice table");
  assert.deepEqual((await db.getCharacterSavingThrows(state.ids.character)).bonuses, [], "the older Character has no Saving Throw bonus");
  // W2-G06: the upgrade adds the empty Resistance choice table; the older Release defines no Resistance.
  assert.equal(await prisma.characterResistanceChoice.count(), 0, "the upgrade adds an empty Resistance choice table");
  assert.deepEqual((await db.getCharacterResistances(state.ids.character)).resistances, [], "the older Character has no Resistance");
  assert.equal("resistances" in (await db.getCharacterSheet(state.ids.character)), false, "the older Character's sheet carries no Resistances");

  const bytes = await readFile(packFile!);
  const before = await counts();
  const preview = await packs.previewContentPack(bytes);
  assert.equal(preview.state, "Ready", JSON.stringify(preview.conflicts));
  assert.deepEqual(await counts(), before, "a preview writes nothing");
  assert.equal((await packs.installContentPack(bytes, preview.previewFingerprint)).state, "Installed");
  const installed = await counts();
  const again = await packs.previewContentPack(bytes);
  assert.equal(again.state, "Already installed");
  assert.equal((await packs.installContentPack(bytes, again.previewFingerprint)).state, "Already installed");
  assert.deepEqual(await counts(), installed, "an unchanged replay writes nothing");

  const coreId = packs.readContentPack(bytes).manifest.release.releaseId as string;
  const c = await db.createCharacter({ name: "RULES-WO2 Dwarf after upgrade", rulesetReleaseId: coreId });
  const ctx = await db.getCharacterCreationContext(c.id);
  const sel = (list: Any[], key: string) => { const o = list.find((x) => x.ref.canonicalKey === key); assert(o, `${key} is offered`); return { entityId: o.ref.entityId, entityVersionId: o.ref.entityVersionId }; };
  const saved = await db.saveCharacterCreation(c.id, { expectedLockVersion: c.lockVersion, candidate: {
    ancestry: sel(ctx.ancestries, "ancestry.dwarf"), ancestryStatChoices: [], statAllocations: { STR: 3, AGI: 3, CON: 4, PER: 2, RES: 2, PRO: 1 },
    skills: [
      { skill: sel(ctx.skills, "skill.crafting"), sourceKind: "ANCESTRY", sourceGrantKey: "dwarf_master_artisans_choice" },
      { skill: sel(ctx.skills, "skill.athletics"), sourceKind: "ANCESTRY", sourceGrantKey: "dwarf_master_artisans" },
      { skill: sel(ctx.skills, "skill.martial"), sourceKind: "FREE", sourceGrantKey: null },
      { skill: sel(ctx.skills, "skill.survival"), sourceKind: "FREE", sourceGrantKey: null },
    ],
    primaryAffinity: sel(ctx.affinities, "affinity.enhancement"),
  } });
  const dwarfId = (await db.finalizeCharacterCoreCreation(c.id, { expectedLockVersion: saved.lockVersion })).id as string;
  const sheet = (await db.getCharacterSheet(dwarfId)).mechanics;
  const str = sheet.stats.find((s: Any) => s.stat === "STR").total as number;
  assert.equal(sheet.combat.armor.value, Math.floor(str / 3) + 2, "the Dwarf's sheet Armor is Strength Armor + 2 (Stone Build)");
  // W2-G10: the Dwarf wears a Reinforced Breastplate (Medium, STR 3, +4 Armor).
  const plate = (await db.getCharacterArmor(dwarfId)).options.find((o: Any) => o.definition.canonicalKey === "armor.reinforced_breastplate");
  assert(plate?.wearable, "the Reinforced Breastplate is offered and wearable");
  await db.updateCharacterWornArmor(dwarfId, { expectedVersion: 0, armor: { entityId: plate.definition.entityId, entityVersionId: plate.definition.entityVersionId } });
  const armored = (await db.getCharacterSheet(dwarfId)).mechanics;
  assert.equal(armored.combat.armor.value, Math.floor(str / 3) + 2 + 4, "the worn Reinforced Breastplate adds 4 Armor");
  // W2-G05: the Dwarf (Athletics and Crafting Trained) records its Athletics choice (CON); only that Save gains +1.
  const saveOf = (m: Any) => Object.fromEntries(m.stats.map((x: Any) => [x.stat, x.savingThrow.value]));
  const athletics = (await db.getCharacterSavingThrows(dwarfId)).bonuses.find((b: Any) => b.benefit.canonicalKey === "benefit.athletics.trained");
  assert.equal(athletics?.status, "CHOICE_NEEDED");
  await db.recordCharacterSavingThrowChoice(dwarfId, { benefit: { entityId: athletics.benefit.entityId, entityVersionId: athletics.benefit.entityVersionId }, bonusKey: athletics.bonusKey, stat: "CON" });
  const chosen = (await db.getCharacterSheet(dwarfId)).mechanics;
  assert.deepEqual(saveOf(chosen), { ...saveOf(armored), CON: saveOf(armored).CON + 1 }, "the recorded choice adds +1 to the CON Save only");
  // W2-G06: the Dwarf (Survival Trained) records its Resistance choice (Fire); the sheet shows Resistance 1 to Fire, display only.
  const survival = (await db.getCharacterResistances(dwarfId)).resistances.find((r: Any) => r.benefit.canonicalKey === "benefit.survival.trained");
  assert.equal(survival?.status, "CHOICE_NEEDED");
  await db.recordCharacterResistanceChoice(dwarfId, { benefit: { entityId: survival.benefit.entityId, entityVersionId: survival.benefit.entityVersionId }, choiceKey: survival.choiceKey, damageType: "FIRE" });
  const resisted = await db.getCharacterSheet(dwarfId);
  assert.deepEqual(resisted.resistances.totals.map((t: Any) => [t.damageType, t.total]), [["FIRE", 1]], "Resistance 1 to Fire");
  assert.equal(JSON.stringify(resisted.mechanics), JSON.stringify(chosen), "Resistance changes no mechanical value");
  await assertOlderUnchanged(state, "after the pack install");
  state.candidate = { appVersion: version, coreRelease: coreId, dwarf: dwarfId, dwarfSheet: plain(chosen), dwarfResistances: plain(resisted.resistances), installedRelease: await releaseRows(coreId) };
  await writeFile(STATE, JSON.stringify(state, null, 2));
  console.log(JSON.stringify({ stage: "candidate", workspace: "equivalent-Keyword (constructed; not the released Demo workspace)", appVersion: version, previousVersion: state.previousVersion, installed: true, replayUnchanged: true, dwarf: { str, armor: sheet.combat.armor.value, stoneBuild: sheet.combat.armor.value - Math.floor(str / 3), wornArmor: armored.combat.armor.value - sheet.combat.armor.value, conSaveBefore: saveOf(armored).CON, conSaveChosen: saveOf(chosen).CON }, olderUnchanged: true }));
}

async function resume() {
  const state = JSON.parse(await readFile(STATE, "utf8"));
  const before = await counts();
  await assertOlderUnchanged(state, "after a restart");
  assert.deepEqual(await releaseRows(state.candidate.coreRelease), state.candidate.installedRelease, "the installed Release reads identically");
  assert.deepEqual(await sheetMechanics(state.candidate.dwarf), state.candidate.dwarfSheet, "the Dwarf's sheet reads identically");
  assert.deepEqual(plain((await db.getCharacterSheet(state.candidate.dwarf)).resistances), state.candidate.dwarfResistances, "the Dwarf's Resistances read identically");
  assert.deepEqual(await counts(), before, "reading writes nothing");
  console.log(JSON.stringify({ stage: "resume", unchanged: true }));
}

try {
  if (role === "previous") await previous();
  else if (role === "candidate") await candidate();
  else if (role === "resume") await resume();
  else throw new Error(`unknown role ${role}`);
} finally {
  await prisma.$disconnect();
}
