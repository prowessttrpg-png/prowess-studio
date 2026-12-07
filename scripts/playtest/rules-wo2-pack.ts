import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  assertRunningAgainstTestDatabase, getSignatureSpellBuilder, commandEncounter, commitCharacterPlayOperation, createCharacter, createEncounter, finalizeCharacterCoreCreation,
  getCharacterArmor, getCharacterCreationContext, getCharacterPlayWorkspace, getCharacterWeapons, updateCharacterWeaponLoadout, updateCharacterWornArmor, getCharacterSheet, getEncounter, getRulesetRelease, materializeProwessDefinitionsFromRelease, prisma,
  advanceCharacter, saveCharacterCreation, createKeywordCategory, createKeywordDefinition, getCharacterSavingThrows, recordCharacterSavingThrowChoice, getCharacterResistances, recordCharacterResistanceChoice, getCharacterAttacks, createCharacterSignatureSpell, createCharacterSignatureManeuver, updateCharacterSignatureManeuverDraft, finalizeCharacterSignatureManeuver, validateCharacterSignatureManeuver, getCharacterSignatureManeuver, updateCharacterSignatureSpellDraft, finalizeCharacterSignatureSpell, getCharacterAbilities, getCharacterSignatureSpell,
} from "../../packages/prowess-db/src/index";
import { exportContentPack, installContentPack, previewContentPack, readContentPack } from "../../packages/prowess-db/src/content-pack/index";
import { workedChoices } from "../../packages/prowess-db/tests/fixtures/m6-wo3-character-release";
import { preparePlaytestRelease } from "../../packages/prowess-db/tests/fixtures/m6-wo12-playtest";

/**
 * RULES-WO2 — the Core Playtest candidate Release crosses into an independent workspace as a .prowesspack.
 *
 *   export   (source DB, prepared twice by scripts/content/prepare-core-playtest.ts): exports the candidate Release.
 *   receiver (an independent fresh DB): first holds an OLDER Release (the WO12 test Ruleset) with a Character, saved play
 *            state and an encounter — recorded. Then the Core Playtest pack: preview writes nothing; a tampered copy is
 *            refused; install; an unchanged replay is "Already installed" and writes nothing. Characters are created on
 *            the installed Release (a Human, and a Dwarf whose sheet Armor is Strength Armor + 2 from Stone Build), and
 *            the older Release, its Character, play state and encounter read exactly as recorded. The Dwarf equips a Long
 *            Blade and Light Shield and wears Heavy Tactical Plate. Both record their chosen Saving Throw bonuses (W2-G05).
 *   conflict (another fresh DB holding the WO12 world, whose shared Keywords are uncategorized): the same pack is a
 *            Conflict; install is refused and writes nothing.
 *   resume   (a NEW process — restart — or a database restored from the receiver's backup): every Release, Character,
 *            sheet, play state and encounter reads identically and nothing is written.
 */
const [role, runId, directory, releaseArg] = process.argv.slice(2);
assert(role && runId && directory, "Usage: rules-wo2-pack.ts export|receiver|resume|conflict|fresh|e2e-install <run-id> <directory> [releaseId]");
assertRunningAgainstTestDatabase(process.env.DATABASE_URL!);
const PACK = path.join(directory, "prowess-core-candidate.prowesspack");
const STATE = path.join(directory, "rules-wo2-state.json");
const counts = async () => ({
  entityVersions: await prisma.entityVersion.count(), releases: await prisma.rulesetRelease.count(), keywords: await prisma.keywordDefinition.count(),
  characters: await prisma.character.count(), encounterEvents: await prisma.encounterEvent.count(), playEvents: await prisma.characterPlayEvent.count(),
});

async function exportPack() {
  assert(releaseArg, "export needs the prepared Release id");
  const bytes = await exportContentPack(releaseArg, { producerId: randomUUID(), label: "Prowess Core Playtest (RULES-WO2 candidate)", provenance: { claimedCreator: "Prowess Core Playtest (RULES-WO2 candidate)", category: "official" } });
  await writeFile(PACK, bytes, { flag: "wx" });
  const { manifest, archiveSha256 } = readContentPack(bytes);
  console.log(JSON.stringify({ stage: "export", bytes: bytes.length, archiveSha256, releaseId: manifest.release.releaseId }));
}

async function snapshot(id: string) {
  const sheet = await getCharacterSheet(id);
  const [character, playState, resources, runtime, events, wornArmor, savingThrowChoices] = await Promise.all([
    prisma.character.findUnique({ where: { id } }),
    prisma.characterPlayState.findUnique({ where: { characterId: id } }),
    prisma.characterResourceState.findMany({ where: { characterId: id }, orderBy: { resourceKey: "asc" } }),
    prisma.characterPlayRuntime.findUnique({ where: { characterId: id } }),
    prisma.characterPlayEvent.findMany({ where: { characterId: id }, orderBy: { sequence: "asc" } }),
    prisma.characterWornArmor.findUnique({ where: { characterId: id } }),
    prisma.characterSavingThrowChoice.findMany({ where: { characterId: id }, orderBy: [{ benefitEntityVersionId: "asc" }, { bonusKey: "asc" }] }),
  ]);
  const resistanceChoices = await prisma.characterResistanceChoice.findMany({ where: { characterId: id }, orderBy: [{ benefitEntityVersionId: "asc" }, { choiceKey: "asc" }] }); // RULES-WO2 (W2-G06)
  const abilities = await getCharacterAbilities(id);
  return JSON.parse(JSON.stringify({ sheet, character, playState, resources, runtime, events, wornArmor, savingThrowChoices, resistanceChoices, abilities })) as Record<string, unknown>;
}
const releaseSnapshot = async (id: string) => JSON.parse(JSON.stringify({ release: await getRulesetRelease(id), bundle: (await materializeProwessDefinitionsFromRelease(id)).bundle })) as unknown;

async function coreCharacter(releaseId: string, ancestryKey: "ancestry.human" | "ancestry.dwarf", caster: boolean | "healer" = false, finalize = true, casterAffinity = "affinity.evocation", freeSkills: readonly [string, string] | null = null) {
  const c = await createCharacter({ name: `RULES-WO2 ${ancestryKey}${caster === "healer" ? " healer" : caster ? " caster" : ""}`, rulesetReleaseId: releaseId });
  const ctx = await getCharacterCreationContext(c.id);
  const sel = (list: ReadonlyArray<{ ref: { canonicalKey: string; entityId: string; entityVersionId: string } }>, key: string) => {
    const o = list.find((x) => x.ref.canonicalKey === key);
    assert(o, `${key} is offered by the installed Release`);
    return { entityId: o.ref.entityId, entityVersionId: o.ref.entityVersionId };
  };
  const statAllocations = caster ? { STR: 2, AGI: 2, CON: 3, PER: 3, RES: 1, PRO: 4 } : { STR: 3, AGI: 3, CON: 4, PER: 2, RES: 2, PRO: 1 };
  const candidate = caster
    ? {
      ancestry: sel(ctx.ancestries, "ancestry.human"),
      ancestryStatChoices: [{ grantKey: "human_versatility", stat: "STR" }, { grantKey: "human_versatility", stat: "CON" }, { grantKey: "human_versatility", stat: "PRO" }],
      statAllocations,
      skills: [
        { skill: sel(ctx.skills, "skill.martial"), sourceKind: "ANCESTRY", sourceGrantKey: "human_adaptive_training" },
        { skill: sel(ctx.skills, "skill.athletics"), sourceKind: "ANCESTRY", sourceGrantKey: "human_adaptive_training" },
        // B3 Healing (W2-G17): the healer takes Medicine instead of Awareness. W2-C25 (checkpoint 18): the decision-table
        // Characters choose their own two free Skills.
        ...(freeSkills ?? ["skill.arcana", caster === "healer" ? "skill.medicine" : "skill.awareness"]).map((k) => ({ skill: sel(ctx.skills, k), sourceKind: "FREE", sourceGrantKey: null })),
      ],
      primaryAffinity: sel(ctx.affinities, casterAffinity),
    }
    : ancestryKey === "ancestry.human"
    ? {
      ancestry: sel(ctx.ancestries, "ancestry.human"),
      ancestryStatChoices: [{ grantKey: "human_versatility", stat: "STR" }, { grantKey: "human_versatility", stat: "CON" }, { grantKey: "human_versatility", stat: "PRO" }],
      statAllocations,
      skills: [
        { skill: sel(ctx.skills, "skill.martial"), sourceKind: "ANCESTRY", sourceGrantKey: "human_adaptive_training" },
        { skill: sel(ctx.skills, "skill.athletics"), sourceKind: "ANCESTRY", sourceGrantKey: "human_adaptive_training" },
        { skill: sel(ctx.skills, "skill.awareness"), sourceKind: "FREE", sourceGrantKey: null },
        { skill: sel(ctx.skills, "skill.survival"), sourceKind: "FREE", sourceGrantKey: null },
      ],
      primaryAffinity: sel(ctx.affinities, "affinity.enhancement"),
    }
    : {
      ancestry: sel(ctx.ancestries, "ancestry.dwarf"),
      ancestryStatChoices: [],
      statAllocations,
      skills: [
        { skill: sel(ctx.skills, "skill.crafting"), sourceKind: "ANCESTRY", sourceGrantKey: "dwarf_master_artisans_choice" },
        { skill: sel(ctx.skills, "skill.athletics"), sourceKind: "ANCESTRY", sourceGrantKey: "dwarf_master_artisans" },
        { skill: sel(ctx.skills, "skill.martial"), sourceKind: "FREE", sourceGrantKey: null },
        { skill: sel(ctx.skills, "skill.survival"), sourceKind: "FREE", sourceGrantKey: null },
      ],
      primaryAffinity: sel(ctx.affinities, "affinity.enhancement"),
    };
  const saved = await saveCharacterCreation(c.id, { expectedLockVersion: c.lockVersion, candidate: candidate as never });
  if (!finalize) return { id: c.id, status: saved.status } as never;
  const done = await finalizeCharacterCoreCreation(c.id, { expectedLockVersion: saved.lockVersion });
  const sheet = await getCharacterSheet(done.id);
  const str = sheet.mechanics.stats.find((s) => s.stat === "STR")!.total;
  const armor = (sheet.mechanics as unknown as { combat: { armor: { value: number } } }).combat.armor.value;
  const skillBenefits = ((sheet.mechanics as unknown as { skillBenefits?: Array<{ benefitKey: string; status: string }> }).skillBenefits ?? []).map((x) => [x.benefitKey, x.status]);
  const values = (sheet.mechanics as unknown as { calculatedValues?: Array<{ valueKey: string; baseStated: boolean; base: number | null; total: number | null }> }).calculatedValues ?? [];
  const throwDistance = values.find((v) => v.valueKey === "THROW_DISTANCE") ?? null;
  const awarenessRange = values.find((v) => v.valueKey === "AWARENESS_RANGE") ?? null;
  const stat = (k: string) => sheet.mechanics.stats.find((s) => s.stat === k)!.total;
  const mech = sheet.mechanics as unknown as { resources: Array<{ resourceKey: string; maximum: number | null }>; combat: { movement: { value: number }; initiative: { value: number | null } } };
  const maximumHp = mech.resources.find((r) => r.resourceKey === "HP")?.maximum ?? null;
  const movementValue = mech.combat.movement.value;
  return { id: done.id, status: done.status, str, armor, strengthArmor: Math.floor(str / 3), skillBenefits, throwDistance, awarenessRange, per: stat("PER"), con: stat("CON"), agi: stat("AGI"), maximumHp, movement: movementValue, initiative: mech.combat.initiative };
}

/**
 * An EQUIVALENT-KEYWORD workspace (constructed here, not the released Demo workspace): the shared Keywords defined as the
 * Core Playtest module defines them (affinity.json, Affinity Alignment), so the candidate's Keywords are reused as
 * equivalent. Compatibility with the released Demo workspace is a separate proof (verify-rules-wo2-demo-upgrade.mjs).
 */
async function equivalentSharedKeywords() {
  const category = await createKeywordCategory({ canonicalKey: "keyword_category.affinity_alignment", name: "Affinity Alignment" });
  // checkpoint 19: every Affinity Alignment Keyword the module defines — the pack now carries each Affinity's Strength and
  // Weakness Keywords (a fresh workspace must be able to evaluate a Spell naming the Affinity).
  for (const [canonicalKey, name] of (JSON.parse(await readFile(path.join(import.meta.dirname, "../../packages/prowess-game/src/content/core-playtest-v0.1/affinity.json"), "utf8")) as { keywords: Array<{ canonicalKey: string; name: string }> }).keywords.map((k) => [k.canonicalKey, k.name] as const)) await createKeywordDefinition({ canonicalKey, name, categoryId: category.id });
}

async function receiver() {
  assert.equal(await prisma.rulesetRelease.count(), 0, "Use a fresh disposable receiver database");
  // EQUIVALENT-KEYWORD workspace (constructed; NOT the released Demo workspace): the shared Keywords exist as the Core
  // module defines them, so the pack's equivalent Keywords are reused, never rewritten. A workspace whose keyword.damage is
  // uncategorized WITHOUT the released Demo provenance (the WO12 test world) is a conflict: the `conflict` role proves it.
  await equivalentSharedKeywords();
  // An OLDER Release already in this workspace, with a Character, saved play state and an encounter.
  const { world } = await preparePlaytestRelease(runId!);
  const old = await createCharacter({ name: "RULES-WO2 older Release", rulesetReleaseId: world.release.id });
  const saved = await saveCharacterCreation(old.id, { expectedLockVersion: old.lockVersion, candidate: workedChoices(world.pins) as never });
  const oldId = (await finalizeCharacterCoreCreation(old.id, { expectedLockVersion: saved.lockVersion })).id;
  const v = (await getCharacterPlayWorkspace(oldId)).versions;
  await commitCharacterPlayOperation(oldId, { operation: { kind: "TIMING", event: "BEGIN_COMBAT" }, idempotencyKey: randomUUID(), expectedRuntimeVersion: v.runtimeVersion, expectedPlayStateVersion: v.playStateVersion });
  const enc = (await createEncounter({ name: "RULES-WO2: Yard", rulesetReleaseId: world.release.id, idempotencyKey: randomUUID() })).encounter;
  await commandEncounter(enc.id, { command: { kind: "ADD_PARTICIPANT", characterId: oldId, sideId: null }, expectedVersion: (await getEncounter(enc.id)).version, idempotencyKey: randomUUID() });
  const olderBefore = { release: await releaseSnapshot(world.release.id), character: await snapshot(oldId), encounter: JSON.parse(JSON.stringify(await getEncounter(enc.id))) as unknown };

  const bytes = await readFile(PACK);
  // The older workspace already defines the shared Keyword keyword.damage (its WO12 world); Direct Damage carries it too.
  const sharedBefore = await prisma.keywordDefinition.findUnique({ where: { canonicalKey: "keyword.damage" } });
  assert(sharedBefore, "the older workspace defines keyword.damage");
  // Preview writes nothing.
  const beforePreview = await counts();
  const preview = await previewContentPack(bytes);
  assert.equal(preview.state, "Ready", JSON.stringify(preview.conflicts));
  assert.deepEqual(await counts(), beforePreview, "a preview writes nothing");
  // A tampered copy (one payload byte changed) is refused and writes nothing.
  const tampered = Buffer.from(bytes);
  tampered[tampered.length - 2] = tampered[tampered.length - 2]! ^ 0xff;
  let refused = false;
  try {
    const p = await previewContentPack(tampered);
    refused = p.state !== "Ready";
  } catch {
    refused = true;
  }
  assert(refused, "a tampered pack is refused");
  assert.deepEqual(await counts(), beforePreview, "a refused pack writes nothing");
  // Install, then an unchanged replay.
  assert.equal((await installContentPack(bytes, preview.previewFingerprint)).state, "Installed");
  const afterInstall = await counts();
  const again = await previewContentPack(bytes);
  assert.equal(again.state, "Already installed");
  assert.equal((await installContentPack(bytes, again.previewFingerprint)).state, "Already installed");
  assert.deepEqual(await counts(), afterInstall, "an unchanged replay writes nothing");

  // RULES-WO2: a Keyword is its canonical key (M1). The workspace's keyword.damage is kept exactly; the pack's assignment
  // of it to Direct Damage is attached to that same Keyword (no second keyword.damage, no conflict).
  assert.deepEqual(await prisma.keywordDefinition.findUnique({ where: { canonicalKey: "keyword.damage" } }), sharedBefore, "the shared Keyword is unchanged");
  const coreId = readContentPack(bytes).manifest.release.releaseId;
  const core = await getRulesetRelease(coreId);
  const bundle = (await materializeProwessDefinitionsFromRelease(coreId)).bundle;
  const kinds = bundle.definitions.reduce<Record<string, number>>((m, d) => ((m[d.definitionKind] = (m[d.definitionKind] ?? 0) + 1), m), {});
  const keys = new Set(bundle.definitions.map((d) => d.canonicalKey));
  assert(!keys.has("ancestry.orcani"), "Orcani is held out");
  assert(keys.has("maneuver.effect.cone_attack_conversion"), "the corrected Cone Attack Conversion is in the candidate (owner, checkpoint 22)");
  assert.equal(kinds.SKILL, 15);
  assert.equal(kinds.ANCESTRY, 3);
  assert.equal(kinds.SKILL_BENEFIT, 30); // every packet Skill's rank benefits (checkpoint 6: all thirteen Skills with sections)
  assert.equal(kinds.CALCULATED_VALUE, 3); // Throw Distance (no base), Awareness Range (15 ft × PER), Presence Bonus (no base)
  // B3 (checkpoint 8): the Spell and Maneuver Targeting catalog, with the M5-WO7 current-canon amendments, and the
  // construction rule revision W2-G19 (M5-WO9 / WO11 / WO12 policies; no active-magic policy; W2-C15: the M6-WO8-A extension, no Performance Condition).
  assert.equal(kinds.SPELL_TARGETING, 10);
  assert.equal(kinds.MANEUVER_TARGETING, 9);
  // Checkpoint 22: the Maneuver chapter (b3-maneuver.json) — four Action Foundations, the shipped Maneuver Durations and
  // executable Conditions, five Targeting Conversions (Cone corrected) and 65 catalogue Effects.
  assert.deepEqual([kinds.MANEUVER_FOUNDATION, kinds.MANEUVER_DURATION, kinds.MANEUVER_CONDITION, kinds.MANEUVER_EFFECT], [4, 3, 7, 84]); // checkpoint 23: 14 W2-G31 Effects
  assert.equal(kinds.SPELL_EFFECT, 43); // checkpoint 9: Direct Damage; checkpoint 15: Direct Healing, Stabilization, Self Healing; checkpoint 18: five Debuffs and five Control Effects; checkpoint 19: Armor Shear, Expose and six Buffs; checkpoint 20: Evasive Surge and Evasion Suppression (W2-C30), Vulnerable, Range Compression, Targeting Distortion, Action Drain; checkpoint 22 (W2-G28): Saving Throw Distortion, Corrode, Control Zone, Ongoing Healing; checkpoint 21: Ongoing Damage, Poisoned State, Sleep, Force Push, Force Pull, Reposition, Shock, Suppress, Spell Lock, Seal, Jam (held: see b3-spell-debuff-control.json, b3-spell-buff.json)
  // Checkpoint 23 (W2-G29): the Spell Traits items 1–4 unlock, all SPELL_TRAIT version 2.
  for (const k of ["lingering_pressure", "spread_pressure", "zone_of_interference", "escalating_tax", "layered_interference", "extended_effect", "shared_buff", "aura_conversion", "layered_buff", "zone_lock", "overwhelming_presence"]) assert.equal(bundle.definitions.find((d) => d.canonicalKey === `spell.trait.${k}`)?.schemaVersion, 2, k);
  assert.equal(kinds.SPELL_DURATION, 5); // Instant; checkpoint 17: Rounds, Combat, Scene, Mission (Sustained, Mana Lock, Permanent held)
  assert.equal(kinds.SPELL_CASTING_CONDITION, 8); // checkpoint 17: Verbal, Somatic, Immobile, Anchored, Charge, Limited Use; checkpoint 18: Environmental — Darkness / Light (Material, Delayed, generic Environmental, Risk, Focus held)
  const def = (k: string) => bundle.definitions.find((d) => d.canonicalKey === k)!.payload as Record<string, unknown>;
  const projectileBase = (def("spell.targeting.projectile").costContributions as Array<{ contributionKey: string; data: { kind: string; amount?: number } }>).find((c) => c.contributionKey === "targeting.base")!.data;
  assert.deepEqual(projectileBase, { kind: "BASE", amount: 3 }, "Projectile Base MP 3 (M5-SC-039)");
  const lineWidth = ((def("spell.targeting.line").rules as { targeting: { measures: Array<{ measure: string; formula?: { expression: string } }> } }).targeting.measures.find((m) => m.measure === "WIDTH")!.formula!.expression);
  assert.equal(lineWidth, "5 * ceil(pro / 2) + width_extension * 5", "Line width (M5-SC-040)");
  const construction = def("construction.ability_rules");
  assert.deepEqual(["conditionPolicy", "maneuverCostPolicy", "effectExecutionPolicy", "activeMagicPolicy"].map((k) => k in construction), [true, true, true, false], "W2-G19 construction policies");

  const human = { ...(await coreCharacter(coreId, "ancestry.human")), baseHp: 8 };
  const dwarf = { ...(await coreCharacter(coreId, "ancestry.dwarf")), baseHp: 9 };
  assert.equal(human.armor, human.strengthArmor, "a Human's sheet Armor is Strength Armor");
  assert.equal(dwarf.armor, dwarf.strengthArmor + 2, "a Dwarf's sheet Armor is Strength Armor + 2 (Stone Build)");
  // B2 weapons and shields: the Dwarf (Martial Trained) equips a Long Blade one-handed and a Light Shield (s566: +1 Armor,
  // +1 Evasion = Dodge, Martial Trained); the sheet's Armor adds the shield to Strength Armor + Stone Build.
  const weaponsView = await getCharacterWeapons(dwarf.id);
  const pick = (key: string) => { const o = weaponsView.options.find((w) => w.weapon.canonicalKey === key); assert(o, `${key} is offered`); assert(o.equippable, `${key} is equippable: ${o.reasons.join("; ")}`); return { entityId: o.weapon.entityId, entityVersionId: o.weapon.entityVersionId }; };
  const dodgeBefore = ((await getCharacterSheet(dwarf.id)).mechanics as unknown as { combat: { dodge: { value: number } } }).combat.dodge.value;
  await updateCharacterWeaponLoadout(dwarf.id, { expectedVersion: weaponsView.loadout.version, mainHand: pick("weapon.long_blade"), mainHandGrip: "ONE_HANDED", offHand: pick("weapon.light_shield") });
  const equipped = (await getCharacterSheet(dwarf.id)).mechanics as unknown as { combat: { armor: { value: number }; dodge: { value: number } } };
  assert.deepEqual([equipped.combat.armor.value, equipped.combat.dodge.value], [dwarf.strengthArmor + 2 + 1, dodgeBefore + 1], "Light Shield: +1 Armor and +1 Dodge on top of Strength Armor and Stone Build");
  const shielded = { armor: equipped.combat.armor.value, dodge: equipped.combat.dodge.value, dodgeBefore };
  // W2-G10 worn Armor (s540–s556): the Dwarf (STR 5) wears Heavy Tactical Plate: +5 Armor, Dodge counts AGI up to 5, –5 ft
  // Movement, a Stealth Disadvantage signal. The Human wears nothing (its sheet is unchanged). Refusal below the Strength
  // Requirement is proven by the game and database suites (rules-wo2-worn-armor.test.ts).
  const option = async (id: string, key: string) => { const o = (await getCharacterArmor(id)).options.find((a) => a.definition.canonicalKey === key); assert(o, `${key} is offered`); return o; };
  assert.equal((await getCharacterArmor(dwarf.id)).options.length, 9, "the nine packet armors are offered");
  assert.deepEqual(((await getCharacterArmor(dwarf.id)).options.filter((o) => !o.wearable)).map((o) => o.definition.canonicalKey), dwarf.str >= 5 ? [] : ["armor.dwarven_stoneplate", "armor.heavy_tactical_plate", "armor.radiant_plate"], "only armor above the Character's Strength is unwearable");
  assert.equal((await getCharacterArmor(human.id)).status, "NONE");
  const unarmored = ((await getCharacterSheet(dwarf.id)).mechanics as unknown as { combat: { movement: { value: number } } }).combat.movement.value;
  const plate = await option(dwarf.id, "armor.heavy_tactical_plate");
  assert(plate.wearable, plate.reasons.join("; "));
  await updateCharacterWornArmor(dwarf.id, { expectedVersion: 0, armor: { entityId: plate.definition.entityId, entityVersionId: plate.definition.entityVersionId } });
  const armored = (await getCharacterSheet(dwarf.id)).mechanics as unknown as { stats: Array<{ stat: string; total: number }>; combat: { armor: { value: number }; dodge: { value: number }; movement: { value: number }; wornArmor?: { category: string; stealthDisadvantage: boolean } } };
  const agi = armored.stats.find((x) => x.stat === "AGI")!.total;
  assert.deepEqual([armored.combat.armor.value, armored.combat.dodge.value, armored.combat.movement.value], [shielded.armor + 5, shielded.dodge - Math.max(0, agi - 5), unarmored - 5], "Heavy Tactical Plate: +5 Armor; Dodge counts AGI up to 5; –5 ft Movement");
  assert.deepEqual(armored.combat.wornArmor && [armored.combat.wornArmor.category, armored.combat.wornArmor.stealthDisadvantage], ["HEAVY", true]);
  const wornArmor = { armor: armored.combat.armor.value, dodge: armored.combat.dodge.value, movement: armored.combat.movement.value, movementUnarmored: unarmored, agi };

  // Both are Trained in Athletics: the Trained benefit is granted, the Expert benefit is not.
  for (const c of [human, dwarf]) {
    assert.deepEqual(c.skillBenefits.filter(([k]) => k!.startsWith("ATHLETICS_")).sort(), [["ATHLETICS_EXPERT", "RANK_NOT_REACHED"], ["ATHLETICS_MASTER", "RANK_NOT_REACHED"], ["ATHLETICS_TRAINED", "GRANTED"]], JSON.stringify(c.skillBenefits));
    // Both are Trained in Survival (a free Skill): the Trained benefit is granted, Expert and Master are not.
    assert.deepEqual(c.skillBenefits.filter(([k]) => k!.startsWith("SURVIVAL_")).sort(), [["SURVIVAL_EXPERT", "RANK_NOT_REACHED"], ["SURVIVAL_MASTER", "RANK_NOT_REACHED"], ["SURVIVAL_TRAINED", "GRANTED"]], JSON.stringify(c.skillBenefits));
    // Both are Trained in Martial: Trained granted, Expert not (the packet has no Master Martial section).
    assert.deepEqual(c.skillBenefits.filter(([k]) => k!.startsWith("MARTIAL_")).sort(), [["MARTIAL_EXPERT", "RANK_NOT_REACHED"], ["MARTIAL_TRAINED", "GRANTED"]], JSON.stringify(c.skillBenefits));
    // W2-G04: Athletics Trained (+5 HP, +5 ft), Survival Trained (+5 HP) and Martial Trained (+5 HP) are applied:
    // Maximum HP = Base HP + CON + 15, Movement = 5 ft × AGI + 5 (Medium).
    assert.deepEqual([c.maximumHp, c.movement], [c.baseHp + c.con + 15, 5 * c.agi + 5], `HP / Movement with Skill benefit bonuses: ${JSON.stringify(c)}`);
    // Throw Distance: the stated Trained bonus only (+5 ft per STR); the base is not stated, so none is shown or assumed.
    assert.deepEqual(c.throwDistance && { baseStated: c.throwDistance.baseStated, base: c.throwDistance.base, total: c.throwDistance.total }, { baseStated: false, base: null, total: 5 * c.str });
  }
  // W2-G05 chosen Saving Throw bonuses on the INSTALLED pack. The Human is Trained in Athletics (s225: choose +1 STR, CON
  // or AGI), Martial (s355: STR, AGI or CON) and Awareness (s243: a fixed +1 Perception Save); the Dwarf in Athletics,
  // Crafting (s301: RES or PER) and Martial. Survival's list is held (W2-C03) and adds nothing. A fixed bonus applies at
  // once; a choice applies nothing until it is recorded, then exactly +1 to the chosen Save; it is recorded once.
  const savesOf = async (id: string) => Object.fromEntries((await getCharacterSheet(id)).mechanics.stats.map((x) => [x.stat, x.savingThrow.value as number]));
  const bonusesOf = async (id: string) => (await getCharacterSavingThrows(id)).bonuses.map((b) => [b.benefit.canonicalKey, b.kind, b.stat ?? "-", b.status, b.options.join("/")].join(" ")).sort();
  const choose = async (id: string, key: string, stat: string) => {
    const b = (await getCharacterSavingThrows(id)).bonuses.find((x) => x.benefit.canonicalKey === key)!;
    return recordCharacterSavingThrowChoice(id, { benefit: { entityId: b.benefit.entityId, entityVersionId: b.benefit.entityVersionId }, bonusKey: b.bonusKey, stat });
  };
  const refusal = async (f: () => Promise<unknown>) => { try { await f(); return false; } catch (e) { return (e as { code?: string }).code ?? String(e); } };
  assert.deepEqual(await bonusesOf(human.id), ["benefit.athletics.trained CHOSEN - CHOICE_NEEDED STR/AGI/CON", "benefit.awareness.trained FIXED PER APPLIED PER", "benefit.martial.trained CHOSEN - CHOICE_NEEDED STR/AGI/CON"]);
  assert.deepEqual(await bonusesOf(dwarf.id), ["benefit.athletics.trained CHOSEN - CHOICE_NEEDED STR/AGI/CON", "benefit.crafting.trained CHOSEN - CHOICE_NEEDED PER/RES", "benefit.martial.trained CHOSEN - CHOICE_NEEDED STR/AGI/CON"]);
  const humanPending = await savesOf(human.id), dwarfPending = await savesOf(dwarf.id);
  const rowsBefore = await prisma.characterSavingThrowChoice.count();
  for (const [why, f] of [
    ["a Save the benefit does not offer", () => choose(human.id, "benefit.athletics.trained", "PRO")],
    ["a fixed bonus", () => choose(human.id, "benefit.awareness.trained", "PER")],
    ["a benefit the Character lacks", () => choose(human.id, "benefit.crafting.trained", "RES")],
    ["a total instead of a choice", () => recordCharacterSavingThrowChoice(human.id, { benefit: { entityId: randomUUID(), entityVersionId: randomUUID() }, bonusKey: "save", stat: "AGI", total: 9 })],
  ] as const) assert.notEqual(await refusal(f), false, `refused: ${why}`);
  assert.equal(await prisma.characterSavingThrowChoice.count(), rowsBefore, "refused choices write nothing");
  await choose(human.id, "benefit.athletics.trained", "AGI");
  await choose(human.id, "benefit.martial.trained", "STR");
  await choose(dwarf.id, "benefit.athletics.trained", "CON");
  await choose(dwarf.id, "benefit.crafting.trained", "PER");
  assert.notEqual(await refusal(() => choose(dwarf.id, "benefit.athletics.trained", "STR")), false, "a recorded choice is not changed (W2-C20 open)");
  assert.deepEqual(await savesOf(human.id), { ...humanPending, AGI: humanPending.AGI! + 1, STR: humanPending.STR! + 1 }, "Human: +1 AGI (Athletics), +1 STR (Martial)");
  assert.deepEqual(await savesOf(dwarf.id), { ...dwarfPending, CON: dwarfPending.CON! + 1, PER: dwarfPending.PER! + 1 }, "Dwarf: +1 CON (Athletics), +1 PER (Crafting)");
  assert.equal(await bonusesOf(dwarf.id).then((x) => x.filter((l) => l.includes("CHOICE_NEEDED")).length), 1, "the Dwarf's Martial choice is still pending");
  // Release isolation: the older Release defines no Saving Throw bonuses — its Character has none and its sheet is unchanged.
  assert.deepEqual((await getCharacterSavingThrows(oldId)).bonuses, []);
  const savingThrows = { human: { pending: humanPending, recorded: await savesOf(human.id) }, dwarf: { pending: dwarfPending, recorded: await savesOf(dwarf.id) } };

  // W2-G06 chosen Resistance on the INSTALLED pack. Survival Trained (s408: "Resistance 1 to one Damage Type of your
  // choice") and Expert (s415: "another Damage Type (May stack or diversify)") each carry their own choice over the seven
  // governed Damage Types. A pending choice contributes nothing; each benefit's choice is recorded once; the same Damage
  // Type from Trained and Expert stacks to 2, another diversifies; play reduces no damage (appliedInPlay false).
  const resistOf = async (id: string) => (await getCharacterResistances(id)).totals.map((t) => `${t.damageType} ${t.total} ${t.sources.map((x) => x.benefit.canonicalKey).sort().join("+")}`);
  const resist = async (id: string, key: string, damageType: string) => {
    const r = (await getCharacterResistances(id)).resistances.find((x) => x.benefit.canonicalKey === key);
    assert(r, `${key} offers a Resistance to this Character`);
    return recordCharacterResistanceChoice(id, { benefit: { entityId: r.benefit.entityId, entityVersionId: r.benefit.entityVersionId }, choiceKey: r.choiceKey, damageType });
  };
  const survivalSkill = bundle.definitions.find((d) => d.canonicalKey === "skill.survival")!;
  const toExpertSurvival = async (id: string) => {
    // Level 2 grants no Skill advancement; Level 3 grants one (the Release's Levelling table).
    const one = await prisma.character.findUniqueOrThrow({ where: { id } });
    await advanceCharacter(id, { expectedLockVersion: one.lockVersion, choices: { statAllocations: { PER: 1 }, skillAdvancements: [], affinityChoice: null } });
    const two = await prisma.character.findUniqueOrThrow({ where: { id } });
    await advanceCharacter(id, { expectedLockVersion: two.lockVersion, choices: { statAllocations: { CON: 1 }, skillAdvancements: [{ action: "UPGRADE", skill: { entityId: survivalSkill.entityId, entityVersionId: survivalSkill.entityVersionId } }], affinityChoice: null } });
  };
  const humanResistPending = await getCharacterResistances(human.id);
  assert.deepEqual(humanResistPending.resistances.map((r) => [r.benefit.canonicalKey, r.kind, r.status, r.options.length]), [["benefit.survival.trained", "CHOSEN", "CHOICE_NEEDED", 7]]);
  assert.deepEqual([humanResistPending.totals, humanResistPending.appliedInPlay, (await getCharacterSheet(human.id)).resistances?.totals], [[], false, []], "a pending choice contributes nothing");
  const resistRowsBefore = await prisma.characterResistanceChoice.count();
  for (const [why, f] of [
    ["a Damage Type that is not governed", () => resist(human.id, "benefit.survival.trained", "PSYCHIC")],
    ["a benefit the Character lacks", () => recordCharacterResistanceChoice(human.id, { benefit: { entityId: bundle.definitions.find((d) => d.canonicalKey === "benefit.survival.expert")!.entityId, entityVersionId: bundle.definitions.find((d) => d.canonicalKey === "benefit.survival.expert")!.entityVersionId }, choiceKey: "resistance", damageType: "FIRE" })],
    ["a total instead of a choice", () => recordCharacterResistanceChoice(human.id, { benefit: { entityId: randomUUID(), entityVersionId: randomUUID() }, choiceKey: "resistance", damageType: "FIRE", total: 2 })],
  ] as const) assert.notEqual(await refusal(f), false, `refused: ${why}`);
  assert.equal(await prisma.characterResistanceChoice.count(), resistRowsBefore, "refused Resistance choices write nothing");
  const humanSheetBefore = JSON.stringify((await getCharacterSheet(human.id)).mechanics);
  await resist(human.id, "benefit.survival.trained", "FIRE");
  await resist(dwarf.id, "benefit.survival.trained", "SHOCK");
  assert.notEqual(await refusal(() => resist(human.id, "benefit.survival.trained", "SHOCK")), false, "a recorded Resistance choice is not changed (W2-C22 open)");
  assert.deepEqual([await resistOf(human.id), await resistOf(dwarf.id)], [["FIRE 1 benefit.survival.trained"], ["SHOCK 1 benefit.survival.trained"]]);
  assert.equal(JSON.stringify((await getCharacterSheet(human.id)).mechanics), humanSheetBefore, "Resistance is display only: no mechanical value changes");
  // Expert Survival through a real advancement: the same Damage Type stacks; another diversifies.
  const stacker = await coreCharacter(coreId, "ancestry.human");
  const diversifier = await coreCharacter(coreId, "ancestry.human");
  for (const c of [stacker, diversifier]) await resist(c.id, "benefit.survival.trained", "FIRE");
  for (const c of [stacker, diversifier]) await toExpertSurvival(c.id);
  assert.deepEqual((await getCharacterResistances(stacker.id)).resistances.map((r) => [r.benefit.canonicalKey, r.status]).sort(), [["benefit.survival.expert", "CHOICE_NEEDED"], ["benefit.survival.trained", "APPLIED"]], "Expert's choice is its own, and pending");
  assert.deepEqual(await resistOf(stacker.id), ["FIRE 1 benefit.survival.trained"], "the pending Expert choice adds nothing");
  await resist(stacker.id, "benefit.survival.expert", "FIRE");
  await resist(diversifier.id, "benefit.survival.expert", "ELEMENTAL");
  assert.deepEqual(await resistOf(stacker.id), ["FIRE 2 benefit.survival.expert+benefit.survival.trained"], "stacking");
  assert.deepEqual(await resistOf(diversifier.id), ["FIRE 1 benefit.survival.trained", "ELEMENTAL 1 benefit.survival.expert"], "diversifying");
  assert.deepEqual((await getCharacterResistances(oldId)).resistances, [], "Release isolation: the older Release has no Resistance");
  assert.equal("resistances" in (await getCharacterSheet(oldId)), false, "the older Character's sheet carries no Resistances");
  const resistances = { human: await resistOf(human.id), dwarf: await resistOf(dwarf.id), stacker: await resistOf(stacker.id), diversifier: await resistOf(diversifier.id), appliedInPlay: false };

  // Awareness Range = 15 ft × PER + the rank bonus: the Human is Trained in Awareness (+5 ft); the Dwarf is not.
  assert.deepEqual([human.awarenessRange?.base, human.awarenessRange?.total], [15 * human.per, 15 * human.per + 5], JSON.stringify(human.awarenessRange));
  assert.deepEqual([dwarf.awarenessRange?.base, dwarf.awarenessRange?.total], [15 * dwarf.per, 15 * dwarf.per], JSON.stringify(dwarf.awarenessRange));

  // B3 (checkpoint 9): the first Spell construction journey on the INSTALLED pack. An Arcana-Trained Human (PRO 5) builds
  // Direct Damage twice — Attack Roll (2 dice, Single Target) and Saving Throw (3 dice, chosen Save AGI) — and finalizes
  // both. Costs follow s842 (4 MP per die) + s628 (Single Target 3 MP); AP = max(1, floor(MP / PRO)) (s650). The outcomes
  // are calculated (hit full / miss none; failed Save full / successful Save half); play applies no damage.
  const caster = await coreCharacter(coreId, "ancestry.human", true);
  const pin = (k: string) => { const d = bundle.definitions.find((x) => x.canonicalKey === k); assert(d, `${k} is in the installed Release`); return { entityId: d.entityId, entityVersionId: d.entityVersionId, canonicalKey: d.canonicalKey, definitionKind: d.definitionKind, systemFamily: d.systemFamily }; };
  const spellDraft = (name: string, parameters: Record<string, unknown>) => ({
    schemaVersion: 1, concept: { name, description: "", visualDescription: "", notes: "", narrativeTags: [] }, authority: "ARCANE_AUTHORITY", affinity: null,
    targeting: { definition: pin("spell.targeting.single_target"), parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pin("spell.effect.direct_damage"), parameters }],
    effectChain: null, traits: [], duration: { definition: pin("spell.duration.instant"), parameters: {} }, castingConditions: [], constructionOptions: { effectSlotsTradedForTraits: 0 }, additionalAffinityTraits: [],
  });
  const build = async (name: string, parameters: Record<string, unknown>) => {
    const created = await createCharacterSignatureSpell(caster.id, { name });
    const saved = await updateCharacterSignatureSpellDraft(caster.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft: spellDraft(name, parameters) });
    const done = await finalizeCharacterSignatureSpell(caster.id, created.spell.id, { expectedVersion: saved.spell.lockVersion });
    return JSON.parse(JSON.stringify(await getCharacterSignatureSpell(caster.id, done.spell.id))) as { spell: { id: string; status: string; current: { evaluation: { state: string; cost: { finalMpCost: number; finalApCost: number }; effects: Array<{ resolution: string; validSaves: string[]; damage: { dice: number; damageType: string }; outcomes: Array<{ outcomeKey: string; operations: Array<{ data: { amount: string; applied: boolean } }> }> }> } } } };
  };
  const outcomeAmounts = (d: Awaited<ReturnType<typeof build>>) => d.spell.current.evaluation.effects[0]!.outcomes.map((o) => [o.outcomeKey, o.operations[0]!.data.amount, o.operations[0]!.data.applied]);
  const attack = await build("Raw Mana Bolt", { dice: 2, resolution: "ATTACK_ROLL" });
  const save = await build("Crushing Pressure", { dice: 3, resolution: "SAVING_THROW", save: "AGI" });
  for (const d of [attack, save]) assert.equal(d.spell.status, "ACTIVE", JSON.stringify(d.spell.current.evaluation).slice(0, 2000));
  const pro = (await getCharacterSheet(caster.id)).mechanics.stats.find((x) => x.stat === "PRO")!.total;
  const ap = (mp: number) => Math.max(1, Math.floor(mp / pro));
  assert.deepEqual([attack.spell.current.evaluation.cost.finalMpCost, attack.spell.current.evaluation.cost.finalApCost], [11, ap(11)], "Attack: 2 × 4 + 3 = 11 MP; AP = max(1, floor(11 / PRO))");
  assert.deepEqual([save.spell.current.evaluation.cost.finalMpCost, save.spell.current.evaluation.cost.finalApCost], [15, ap(15)], "Save: 3 × 4 + 3 = 15 MP; AP = max(1, floor(15 / PRO))");
  assert.deepEqual([attack.spell.current.evaluation.effects[0]!.resolution, save.spell.current.evaluation.effects[0]!.resolution, save.spell.current.evaluation.effects[0]!.validSaves], ["ATTACK_ROLL", "SAVING_THROW", ["AGI"]]);
  assert.deepEqual(outcomeAmounts(attack), [["SUCCESS", "FULL", false], ["FAILURE", "NO_DAMAGE", false]]);
  assert.deepEqual(outcomeAmounts(save), [["SUCCESS", "FULL", false], ["FAILURE", "HALF", false]]);
  assert.deepEqual([attack.spell.current.evaluation.effects[0]!.damage.damageType, attack.spell.current.evaluation.effects[0]!.damage.dice], ["BLUDGEONING", 2]);
  const spells = { pro, attack: { mp: 11, ap: ap(11) }, save: { mp: 15, ap: ap(15), save: "AGI" } };

  // B3 Healing (s920, s925, s927) and Medicine's cost reduction (W2-G17) on the INSTALLED pack. Healing Effects need Arcana
  // Expert and Medicine Trained (P-04, provisional). The Arcana-Trained caster without Medicine cannot finalize one; a
  // healer (Arcana advanced to Expert at Level 3, Medicine Trained) builds Direct Healing (2 CD), Self Healing (2 CD) and
  // Stabilization. Each has its listed cost, and one "Skill benefit" row of −1 MP from Medicine — Trained. Play changes no HP.
  const healDraft = (name: string, effect: string, targeting: string, parameters: Record<string, unknown>) => ({ ...spellDraft(name, parameters), targeting: { definition: pin(targeting), parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pin(effect), parameters }] });
  const tryHealing = async (who: { id: string }, name: string, effect: string, targeting: string, parameters: Record<string, unknown>) => {
    const created = await createCharacterSignatureSpell(who.id, { name });
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft: healDraft(name, effect, targeting, parameters) });
    return { created, saved };
  };
  const casterTry = await tryHealing(caster, "Not yet a healer", "spell.effect.direct_healing", "spell.targeting.single_target", { dice: 1 });
  assert.notEqual(await refusal(() => finalizeCharacterSignatureSpell(caster.id, casterTry.created.spell.id, { expectedVersion: casterTry.saved.spell.lockVersion })), false, "Arcana Trained without Medicine cannot finalize a Healing Spell");
  const healer = await coreCharacter(coreId, "ancestry.human", "healer");
  const arcanaSkill = bundle.definitions.find((d) => d.canonicalKey === "skill.arcana")!;
  for (const [stat, up] of [["PER", false], ["PRO", true]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: healer.id } });
    await advanceCharacter(healer.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: up ? [{ action: "UPGRADE", skill: { entityId: arcanaSkill.entityId, entityVersionId: arcanaSkill.entityVersionId } }] : [], affinityChoice: null } });
  }
  type Cost = { finalMpCost: number; contributions: Array<{ source: string; componentKey: string; operation: string; value: number; definition: { canonicalKey: string } }> };
  const heal = async (name: string, effect: string, targeting: string, parameters: Record<string, unknown>) => {
    const { created, saved } = await tryHealing(healer, name, effect, targeting, parameters);
    const done = await finalizeCharacterSignatureSpell(healer.id, created.spell.id, { expectedVersion: saved.spell.lockVersion });
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(healer.id, done.spell.id))) as { spell: { status: string; current: { evaluation: { state: string; cost: Cost; effects: Array<{ family: string; resolution: string | null }> } } } };
    assert.equal(view.spell.status, "ACTIVE", JSON.stringify(view.spell.current.evaluation).slice(0, 1500));
    return view.spell.current.evaluation;
  };
  const rows = (c: Cost) => c.contributions.map((x) => [x.source, x.operation, x.value, x.definition.canonicalKey]);
  const sum = (c: Cost) => c.contributions.reduce((t, x) => (x.operation === "SUBTRACT_MP" ? t - x.value : x.operation === "ADD_MP" ? t + x.value : t), 0);
  const direct = await heal("Mending Touch", "spell.effect.direct_healing", "spell.targeting.single_target", { dice: 2 });
  const self = await heal("Second Breath", "spell.effect.self_healing", "spell.targeting.self", { dice: 2 });
  const stab = await heal("Hold On", "spell.effect.stabilization", "spell.targeting.touch", {});
  const healing: Record<string, unknown> = {};
  for (const [label, e, listed] of [["direct", direct, 12], ["self", self, 8], ["stabilization", stab, 10]] as const) {
    assert.ok(rows(e.cost).some((r) => r[0] === "EFFECT" && r[2] === listed), `${label}: the Effect's listed cost ${listed}: ${JSON.stringify(rows(e.cost))}`);
    assert.deepEqual(rows(e.cost).filter((r) => r[0] === "SKILL_BENEFIT"), [["SKILL_BENEFIT", "SUBTRACT_MP", 1, "benefit.medicine.trained"]], `${label}: one −1 MP row from Medicine — Trained`);
    assert.equal(e.cost.finalMpCost, sum(e.cost), `${label}: no percentage applies (Arcane Authority), so the final MP is the base MP`);
    healing[label] = { listed, finalMp: e.cost.finalMpCost, rows: rows(e.cost) };
  }
  for (const e of [direct, self, stab]) assert.deepEqual([e.effects[0]!.family, e.effects[0]!.resolution], ["HEALING", "AUTOMATIC"], "a Healing Effect, no roll; play applies no healing (RULES-WO3)");
  // W2-G17 regression on the INSTALLED pack: Arcana Expert and Medicine Expert (Medicine advanced at Level 5). Medicine
  // Trained and Expert both name `healing_base_mp`; each is its own row, attributed to its benefit. Direct Healing with
  // two dice and Single Target: 3 + 12 − 1 − 1 = 13 MP. It is read back again after finalizing (and after restart and
  // restore through the state snapshot).
  const expertHealer = await coreCharacter(coreId, "ancestry.human", "healer");
  const medicineSkill = bundle.definitions.find((d) => d.canonicalKey === "skill.medicine")!;
  for (const [stat, skill] of [["PER", null], ["PRO", arcanaSkill], ["CON", null], ["RES", medicineSkill]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: expertHealer.id } });
    await advanceCharacter(expertHealer.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: skill === null ? [] : [{ action: "UPGRADE", skill: { entityId: skill.entityId, entityVersionId: skill.entityVersionId } }], affinityChoice: null } });
  }
  const expertTry = await tryHealing(expertHealer, "Expert Mending", "spell.effect.direct_healing", "spell.targeting.single_target", { dice: 2 });
  const expertDone = await finalizeCharacterSignatureSpell(expertHealer.id, expertTry.created.spell.id, { expectedVersion: expertTry.saved.spell.lockVersion });
  const expertView = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(expertHealer.id, expertDone.spell.id))) as { spell: { status: string; current: { evaluation: { cost: Cost } } } };
  const expertRows = rows(expertView.spell.current.evaluation.cost);
  assert.equal(expertView.spell.status, "ACTIVE");
  assert.deepEqual(expertRows.filter((r) => r[0] === "SKILL_BENEFIT").sort(), [["SKILL_BENEFIT", "SUBTRACT_MP", 1, "benefit.medicine.expert"], ["SKILL_BENEFIT", "SUBTRACT_MP", 1, "benefit.medicine.trained"]], "Medicine Trained and Expert: two rows, each attributed");
  assert.equal(expertView.spell.current.evaluation.cost.finalMpCost, 13, "Direct Healing (2 CD, Single Target): 3 + 12 − 2 = 13 MP");
  assert.deepEqual(JSON.parse(JSON.stringify(await getCharacterSignatureSpell(expertHealer.id, expertDone.spell.id))).spell.current.evaluation.cost, expertView.spell.current.evaluation.cost, "read back identically");
  healing.expertDirect = { finalMp: 13, rows: expertRows };

  // W2-C26 Healing prices on the INSTALLED pack: the Healing Effects carry keyword.healing, so a Spell that names its
  // caster's owned Affinity is priced by that Affinity's Strengths and Weaknesses (WO4 stages, one net percentage).
  // Order (unchanged): base MP (listed costs − Medicine's separate row) → one net percentage → round half up once.
  // Each Character is a Medicine-Trained, Arcana-Expert Human whose PRIMARY (Trained) Affinity is the one named.
  const halfUpOnce = (x: number) => Math.floor(x + 0.5);
  type PricedCost = Cost & { baseMp: number; netPercent: number; unroundedMp: number; percentages: Array<{ source: string; operation: string; percent: number; applied: boolean }> };
  const pricedHealer = async (affinityKey: string, expert: boolean) => {
    const who = await coreCharacter(coreId, "ancestry.human", "healer", true, affinityKey);
    const plan = expert ? [["PER", null], ["PRO", arcanaSkill], ["CON", null], ["RES", medicineSkill]] as const : [["PER", null], ["PRO", arcanaSkill]] as const;
    for (const [stat, skill] of plan) {
      const row = await prisma.character.findUniqueOrThrow({ where: { id: who.id } });
      await advanceCharacter(who.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: skill === null ? [] : [{ action: "UPGRADE", skill: { entityId: skill.entityId, entityVersionId: skill.entityVersionId } }], affinityChoice: null } });
    }
    return who;
  };
  const pricedHeal = async (who: { id: string }, name: string, affinityKey: string, effect: string, targeting: string, parameters: Record<string, unknown>) => {
    const created = await createCharacterSignatureSpell(who.id, { name });
    const draft = { ...healDraft(name, effect, targeting, parameters), affinity: pin(affinityKey) };
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft });
    const done = await finalizeCharacterSignatureSpell(who.id, created.spell.id, { expectedVersion: saved.spell.lockVersion });
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, done.spell.id))) as { spell: { status: string; current: { evaluation: { cost: PricedCost } } } };
    assert.equal(view.spell.status, "ACTIVE", JSON.stringify(view.spell.current.evaluation).slice(0, 1500));
    assert.deepEqual(JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, done.spell.id))).spell.current.evaluation.cost, view.spell.current.evaluation.cost, `${name}: read back identically`);
    return view.spell.current.evaluation.cost;
  };
  // Expected net percentage per Affinity (affinity.json; Strength discount from the WO4 rank rule at Trained; only the
  // HIGHEST matching Weakness applies): Enhancement Strength HEALING −10; Evocation Weakness HEALING +30; Conjuration
  // HEALING_OR_BUFF +30 and INSTANT_EFFECT +20 → highest only, +30; Divination HEALING +30; Manipulation HEALING +20.
  const expectedNet: Record<string, number> = { "affinity.enhancement": 90, "affinity.evocation": 130, "affinity.conjuration": 130, "affinity.divination": 130, "affinity.manipulation": 120 };
  const healingSpells = [["direct", "spell.effect.direct_healing", "spell.targeting.single_target", { dice: 2 }], ["self", "spell.effect.self_healing", "spell.targeting.self", { dice: 2 }], ["stabilization", "spell.effect.stabilization", "spell.targeting.touch", {}]] as const;
  const healingPrices: Record<string, unknown> = {};
  for (const [affinityKey, net] of Object.entries(expectedNet)) {
    for (const expert of affinityKey === "affinity.enhancement" || affinityKey === "affinity.evocation" ? [false, true] : [false]) {
      const who = await pricedHealer(affinityKey, expert);
      for (const [label, effect, targeting, parameters] of healingSpells) {
        if (expert && label !== "direct") continue;
        const c = await pricedHeal(who, `${affinityKey} ${label}${expert ? " expert" : ""}`, affinityKey, effect, targeting, parameters);
        const medicine = c.contributions.filter((x) => x.source === "SKILL_BENEFIT").map((x) => [x.operation, x.value, x.definition.canonicalKey]).sort();
        assert.deepEqual(medicine, expert ? [["SUBTRACT_MP", 1, "benefit.medicine.expert"], ["SUBTRACT_MP", 1, "benefit.medicine.trained"]] : [["SUBTRACT_MP", 1, "benefit.medicine.trained"]], `${affinityKey} ${label}: Medicine is its own row(s) in base MP`);
        const listed = sum({ ...c, contributions: c.contributions.filter((x) => x.source !== "SKILL_BENEFIT") });
        assert.equal(c.baseMp, listed - medicine.length, `${affinityKey} ${label}: base MP = listed costs − Medicine`);
        assert.equal(c.netPercent, net, `${affinityKey} ${label}: net percentage ${JSON.stringify(c.percentages)}`);
        assert.equal(c.unroundedMp, (c.baseMp * net) / 100, `${affinityKey} ${label}: unrounded = base × net ÷ 100`);
        assert.equal(c.finalMpCost, halfUpOnce((c.baseMp * net) / 100), `${affinityKey} ${label}: rounded half up once`);
        const applied = c.percentages.filter((x) => x.applied && x.percent !== 0).map((x) => x.source).sort();
        assert.deepEqual(applied, net < 100 ? ["AFFINITY_STRENGTH"] : ["AFFINITY_WEAKNESS"], `${affinityKey} ${label}: ${JSON.stringify(c.percentages)}`);
        // For comparison only (NOT the rule): Medicine taken AFTER the percentage and rounding.
        const reductionAfter = halfUpOnce((listed * net) / 100) - medicine.length;
        healingPrices[`${affinityKey.replace("affinity.", "")}.${label}${expert ? ".expert" : ""}`] = { listed, medicine: -medicine.length, baseMp: c.baseMp, netPercent: c.netPercent, unroundedMp: c.unroundedMp, finalMp: c.finalMpCost, ifReductionAfterPercent: reductionAfter, percentages: c.percentages };
      }
    }
  }
  // The worked examples (Direct Healing, 2 CD, Single Target; listed 15).
  const priceOf = (k: string) => (healingPrices[k] as { finalMp: number }).finalMp;
  assert.deepEqual([priceOf("enhancement.direct"), priceOf("enhancement.direct.expert"), priceOf("evocation.direct"), priceOf("evocation.direct.expert"), priceOf("conjuration.direct"), priceOf("divination.direct"), priceOf("manipulation.direct")], [13, 12, 18, 17, 18, 18, 17], JSON.stringify(healingPrices));
  healing.prices = healingPrices;
  // Owner decisions W2-G23 option 1a and W2-C25 options 2a + 3a (checkpoint 18). The four Characters of the decision table
  // (all Humans with a Trained Enhancement Affinity) try Direct Healing, 1 CD, Single Target, Instant:
  //   Affinity Authority (Enhancement): 6 + 3 − 1 (Medicine) = 8 × 90% = 7.2 → 7 MP; Arcana is not required there,
  //   Medicine is; the general Targeting and Duration records are open to every Affinity.
  //   Arcane Authority: Arcana Expert and Medicine Trained.
  const authorityDraft = (name: string, authority: string, conditions: string[] = []) => ({ ...healDraft(name, "spell.effect.direct_healing", "spell.targeting.single_target", { dice: 1 }), authority, affinity: pin("affinity.enhancement"), castingConditions: conditions.map((k, i) => ({ componentKey: `condition${i + 1}`, order: i + 1, definition: pin(k), parameters: {} })) });
  const tryAuthority = async (who: { id: string }, name: string, authority: string, conditions: string[] = []) => {
    const created = await createCharacterSignatureSpell(who.id, { name });
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft: authorityDraft(name, authority, conditions) });
    const refused = await refusal(() => finalizeCharacterSignatureSpell(who.id, created.spell.id, { expectedVersion: saved.spell.lockVersion }));
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, created.spell.id))) as { spell: { status: string; current: { evaluation: { cost: CondCostView; construction: { prerequisites: Array<{ componentKey: string; ruleKey: string; satisfied: boolean }>; affinityAccess: Array<{ componentKey: string; satisfied: boolean }> } | null } } | null; draft: { evaluation: { construction: { prerequisites: Array<{ componentKey: string; ruleKey: string; satisfied: boolean }>; affinityAccess: Array<{ componentKey: string; satisfied: boolean }> } | null } | null } | null } };
    const evaluation = view.spell.current?.evaluation ?? view.spell.draft?.evaluation ?? null;
    const prerequisites = (evaluation?.construction?.prerequisites ?? []).map((x) => [x.ruleKey.replace(/^prerequisite\.effect1\./, ""), x.satisfied]).sort();
    const issues = ((evaluation as { issues?: Array<{ code?: string; message?: string }> } | null)?.issues ?? []).map((x) => `${x.code ?? ""}: ${x.message ?? ""}`);
    return { refused, status: view.spell.status, finalMp: view.spell.current?.evaluation.cost.finalMpCost ?? null, prerequisites, access: (evaluation?.construction?.affinityAccess ?? []).map((x) => [x.componentKey, x.satisfied]), ...(refused === false ? {} : { issues }) };
  };
  type CondCostView = { finalMpCost: number; netPercent: number; baseMp: number };
  const upgrade = async (who: { id: string }, plan: ReadonlyArray<readonly [string, typeof arcanaSkill | null]>) => {
    for (const [stat, skill] of plan) {
      const row = await prisma.character.findUniqueOrThrow({ where: { id: who.id } });
      await advanceCharacter(who.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: skill === null ? [] : [{ action: "UPGRADE", skill: { entityId: skill.entityId, entityVersionId: skill.entityVersionId } }], affinityChoice: null } });
    }
  };
  const vessa = await coreCharacter(coreId, "ancestry.human", "healer", true, "affinity.enhancement");
  await upgrade(vessa, [["PER", null], ["PRO", arcanaSkill]]); // Arcana Expert, Medicine Trained
  // Each reaches Level 3, where the Primary Affinity becomes Trained (affinity.standard_progression).
  const corin = await coreCharacter(coreId, "ancestry.human", "healer", true, "affinity.enhancement"); // Arcana Trained, Medicine Trained
  const athleticsSkill = bundle.definitions.find((d) => d.canonicalKey === "skill.athletics")!;
  await upgrade(corin, [["PER", null], ["CON", athleticsSkill]]); // Level 3's Skill advancement goes to Athletics
  const bram = await coreCharacter(coreId, "ancestry.human", "healer", true, "affinity.enhancement", ["skill.medicine", "skill.awareness"]); // no Arcana
  await upgrade(bram, [["PER", null], ["CON", athleticsSkill]]);
  const ilse = await coreCharacter(coreId, "ancestry.human", true, true, "affinity.enhancement"); // Arcana + Awareness, no Medicine
  await upgrade(ilse, [["PER", null], ["PRO", arcanaSkill]]); // Arcana Expert
  const decision: Record<string, unknown> = {};
  for (const [label, who] of [["vessa", vessa], ["corin", corin], ["bram", bram]] as const) {
    const r = await tryAuthority(who, `${label} Enhancement mending`, "AFFINITY_AUTHORITY");
    assert.deepEqual([r.refused, r.status, r.finalMp], [false, "ACTIVE", 7], `${label}: Enhancement-Authority Direct Healing builds at 7 MP ${JSON.stringify(r)}`);
    assert.deepEqual(r.prerequisites, [["medicine_trained", true]], `${label}: under Affinity Authority only Medicine is a prerequisite (Arcana is scoped to Arcane Authority) ${JSON.stringify(r)}`);
    assert.deepEqual(r.access, [["targeting", true], ["effect1", true], ["duration", true]], `${label}: Single Target and Instant are open to Enhancement (1a); the Effect's Native Access needs Enhancement Trained`);
    decision[label] = r;
  }
  const ilseAffinity = await tryAuthority(ilse, "ilse Enhancement mending", "AFFINITY_AUTHORITY");
  assert.equal(ilseAffinity.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Ilse (no Medicine) is refused under Affinity Authority (3a)");
  assert.deepEqual(ilseAffinity.prerequisites, [["medicine_trained", false]]);
  const ilseArcane = await tryAuthority(ilse, "ilse Arcane mending", "ARCANE_AUTHORITY");
  assert.equal(ilseArcane.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Ilse is refused under Arcane Authority too (3a)");
  assert.deepEqual(ilseArcane.prerequisites, [["arcana_expert", true], ["medicine_trained", false]]);
  const corinArcane = await tryAuthority(corin, "corin Arcane mending", "ARCANE_AUTHORITY");
  assert.equal(corinArcane.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Corin (Arcana Trained) cannot build it through Arcane Authority: Arcana Expert applies there");
  const vessaArcane = await tryAuthority(vessa, "vessa Arcane mending", "ARCANE_AUTHORITY");
  assert.deepEqual([vessaArcane.refused, vessaArcane.finalMp], [false, 7], "Vessa through Arcane Authority, naming Enhancement for its price: also 7 MP");
  // Affinity Authority with the Verbal Casting Condition (general Casting Conditions are open to every Affinity):
  // Enhancement −10 and Verbal −10 → 80%; 8 × 0.8 = 6.4 → 6 MP. Owner decision W2-C28 (checkpoint 19): Casting Condition
  // capacity follows the chosen Authority's rank — the governing Affinity's under Affinity Authority, Arcane Rank under
  // Arcane Authority (Trained 1, Expert 2, Master 3), never combined. Each case uses a fresh Character (Signature capacity).
  const verbal = await tryAuthority(corin, "corin spoken mending", "AFFINITY_AUTHORITY", ["spell.casting_condition.verbal"]);
  assert.deepEqual([verbal.refused, verbal.status, verbal.finalMp], [false, "ACTIVE", 6], `Corin's Affinity-Authority Direct Healing with Verbal: 6 MP ${JSON.stringify(verbal)}`);
  // A Level 3 Character with no Arcana (Medicine and Awareness), its primary Affinity Trained.
  const noArcana = async (affinityKey: string) => {
    const who = await coreCharacter(coreId, "ancestry.human", "healer", true, affinityKey, ["skill.medicine", "skill.awareness"]);
    await upgrade(who, [["PER", null], ["CON", athleticsSkill]]);
    return who;
  };
  const bramVerbal = await tryAuthority(await noArcana("affinity.enhancement"), "bram spoken mending", "AFFINITY_AUTHORITY", ["spell.casting_condition.verbal"]);
  assert.deepEqual([bramVerbal.refused, bramVerbal.status, bramVerbal.finalMp], [false, "ACTIVE", 6], `Bram adds Verbal through Enhancement Trained (capacity 1): 6 MP ${JSON.stringify(bramVerbal)}`);
  const bramTwo = await tryAuthority(await noArcana("affinity.enhancement"), "bram two conditions", "AFFINITY_AUTHORITY", ["spell.casting_condition.verbal", "spell.casting_condition.immobile"]);
  assert.equal(bramTwo.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "two Casting Conditions exceed Enhancement Trained's capacity of 1");
  assert.ok((bramTwo as { issues?: string[] }).issues?.some((x) => x.includes("capacity.conditions")), JSON.stringify(bramTwo));
  // Never the higher rank from the other Authority: Vessa (Arcana Expert, Enhancement Trained) has capacity 1 under
  // Affinity Authority and 2 under Arcane Authority.
  const vessaAffinityTwo = await tryAuthority(await pricedHealer("affinity.enhancement", false), "vessa two conditions (affinity)", "AFFINITY_AUTHORITY", ["spell.casting_condition.verbal", "spell.casting_condition.immobile"]);
  assert.equal(vessaAffinityTwo.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Arcana Expert does not raise Affinity-Authority capacity");
  const vessaArcaneTwo = await tryAuthority(await pricedHealer("affinity.enhancement", false), "vessa two conditions (arcane)", "ARCANE_AUTHORITY", ["spell.casting_condition.verbal", "spell.casting_condition.immobile"]);
  assert.deepEqual([vessaArcaneTwo.refused, vessaArcaneTwo.finalMp], [false, 6], `Arcana Expert: capacity 2 under Arcane Authority; Enhancement −10, Verbal −10, Immobile −10 → 70%; 8 × 0.7 = 5.6 → 6 ${JSON.stringify(vessaArcaneTwo)}`);
  // W2-C29 (checkpoint 19): every Effect with explicit Native Affinity Access — Native Access replaces Arcana under Affinity
  // Authority; the stated Affinity rank still applies; Arcane Authority keeps Arcana.
  const effectBuild = async (who: { id: string }, name: string, authority: string, affinityKey: string, effect: string, parameters: Record<string, unknown>, duration: string, durationParameters: Record<string, unknown> = {}) => {
    const created = await createCharacterSignatureSpell(who.id, { name });
    const draft = { ...spellDraft(name, parameters), authority, affinity: pin(affinityKey), targeting: { definition: pin("spell.targeting.single_target"), parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pin(effect), parameters }], duration: { definition: pin(duration), parameters: durationParameters } };
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft });
    const refused = await refusal(() => finalizeCharacterSignatureSpell(who.id, created.spell.id, { expectedVersion: saved.spell.lockVersion }));
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, created.spell.id))).spell as { status: string; current: { evaluation: { cost: { finalMpCost: number } } } | null; draft: { evaluation: { issues?: Array<{ message?: string }>; construction?: { affinityAccess?: Array<{ componentKey: string; satisfied: boolean }>; prerequisites?: Array<{ ruleKey: string; satisfied: boolean }> } | null } | null } | null };
    return { refused, finalMp: view.current?.evaluation.cost.finalMpCost ?? null, access: view.draft?.evaluation?.construction?.affinityAccess?.map((x) => [x.componentKey, x.satisfied]) ?? null, prerequisites: view.draft?.evaluation?.construction?.prerequisites?.map((x) => [x.ruleKey, x.satisfied]) ?? null };
  };
  // Root (s1090: Transmutation Trained, Manipulation Trained, Emission Expert) by a Transmutation-Trained Character with no
  // Arcana: 12 + 3 = 15 MP, Transmutation has no Control Strength or Weakness → 15 MP.
  const rootTrans = await effectBuild(await noArcana("affinity.transmutation"), "Stone Grip", "AFFINITY_AUTHORITY", "affinity.transmutation", "spell.effect.root", { save: "STR" }, "spell.duration.rounds", { rounds: 1 });
  assert.deepEqual([rootTrans.refused, rootTrans.finalMp], [false, 15], `no Arcana, Transmutation Trained: Root under Affinity Authority ${JSON.stringify(rootTrans)}`);
  // Insufficient Affinity rank: Emission needs Expert for Root; an Evocation-Trained Character is refused (access, not Arcana).
  const rootEvo = await effectBuild(await noArcana("affinity.evocation"), "Ember Grip", "AFFINITY_AUTHORITY", "affinity.evocation", "spell.effect.root", { save: "STR" }, "spell.duration.rounds", { rounds: 1 });
  assert.equal(rootEvo.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Emission Trained is below Root's Native Access rank (Expert)");
  assert.deepEqual(rootEvo.access?.find((x) => x[0] === "effect1"), ["effect1", false], JSON.stringify(rootEvo));
  // Arcane Authority keeps Arcana: the same no-Arcana Character cannot build Root through Arcane Authority.
  const rootArcane = await effectBuild(await noArcana("affinity.transmutation"), "Stone Grip (arcane)", "ARCANE_AUTHORITY", "affinity.transmutation", "spell.effect.root", { save: "STR" }, "spell.duration.rounds", { rounds: 1 });
  assert.equal(rootArcane.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Arcane Authority still needs Arcana");
  // Direct Damage (s842: Emission Trained) by an Evocation-Trained Character with no Arcana: 4 + 3 = 7 MP.
  const ddEvo = await effectBuild(await noArcana("affinity.evocation"), "Ember Bolt", "AFFINITY_AUTHORITY", "affinity.evocation", "spell.effect.direct_damage", { dice: 1, resolution: "ATTACK_ROLL" }, "spell.duration.instant");
  assert.deepEqual([ddEvo.refused, ddEvo.finalMp], [false, 7], `no Arcana, Emission Trained: Direct Damage under Affinity Authority ${JSON.stringify(ddEvo)}`);
  // The builder catalog: Direct Healing is ELIGIBLE for Bram and Corin (Arcana is scoped to Arcane Authority, and shown
  // so); INELIGIBLE for Ilse (Medicine).
  const eligibilityOf = async (who: { id: string }, spellId: string) => {
    const b = JSON.parse(JSON.stringify(await getSignatureSpellBuilder(who.id, spellId))) as { catalog: { effects: Array<{ ref: { canonicalKey: string }; eligibility: { status: string; requirements: Array<{ prerequisiteKey: string; satisfied: boolean; authorities?: string[] }> } | null }> } };
    const e = b.catalog.effects.find((x) => x.ref.canonicalKey === "spell.effect.direct_healing")!.eligibility!;
    return [e.status, e.requirements.map((r) => [r.prerequisiteKey, r.satisfied, r.authorities ?? null])];
  };
  const anySpell = async (who: { id: string }) => (await createCharacterSignatureSpell(who.id, { name: "catalog" })).spell.id;
  assert.deepEqual(await eligibilityOf(bram, await anySpell(bram)), ["ELIGIBLE", [["ARCANA_EXPERT", false, ["ARCANE_AUTHORITY"]], ["MEDICINE_TRAINED", true, null]]]);
  assert.deepEqual(await eligibilityOf(corin, await anySpell(corin)), ["ELIGIBLE", [["ARCANA_EXPERT", false, ["ARCANE_AUTHORITY"]], ["MEDICINE_TRAINED", true, null]]]);
  assert.deepEqual(await eligibilityOf(ilse, await anySpell(ilse)), ["INELIGIBLE", [["ARCANA_EXPERT", true, ["ARCANE_AUTHORITY"]], ["MEDICINE_TRAINED", false, null]]]);
  healing.authorityDecision = { ...decision, ilseAffinity: ilseAffinity.refused, ilseArcane: ilseArcane.refused, corinArcane: corinArcane.refused, vessaArcane: vessaArcane.finalMp, corinVerbal: verbal.finalMp, bramVerbal: bramVerbal.finalMp, bramTwoConditions: bramTwo.refused, vessaAffinityTwo: vessaAffinityTwo.refused, vessaArcaneTwo: vessaArcaneTwo.finalMp, rootTransmutation: rootTrans.finalMp, rootEvocationTrained: rootEvo.refused, rootArcaneNoArcana: rootArcane.refused, directDamageEvocation: ddEvo.finalMp };

  // B3 Debuff and Control Effects (checkpoint 18; P-05 compatibility): Save chosen when the Spell is built (saveChoice),
  // the Rounds Duration with its per-round price, Arcana on both Authorities. Vessa (Arcana Expert, Enhancement Trained).
  type EffView = { status: string; current: { evaluation: { cost: { finalMpCost: number; baseMp: number; netPercent: number; contributions: Array<{ source: string; value: number; definition: { canonicalKey: string } }> }; effects: Array<{ family: string; resolution: string | null; validSaves?: string[]; saveSelectionPolicy?: string | null }> } } | null };
  const buildEffect = async (who: { id: string }, name: string, effect: string, targeting: string, parameters: Record<string, unknown>, affinityKey: string | null, duration = "spell.duration.rounds") => {
    const created = await createCharacterSignatureSpell(who.id, { name });
    // The round count belongs to the Rounds Duration; the Effect's per-round price reads it (durationRounds).
    const { rounds, ...effectParameters } = parameters;
    const draft = { ...spellDraft(name, effectParameters), affinity: affinityKey === null ? null : pin(affinityKey), targeting: { definition: pin(targeting), parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pin(effect), parameters: effectParameters }], duration: { definition: pin(duration), parameters: duration === "spell.duration.rounds" && rounds !== undefined ? { rounds } : {} } };
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft });
    const refused = await refusal(() => finalizeCharacterSignatureSpell(who.id, created.spell.id, { expectedVersion: saved.spell.lockVersion }));
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, created.spell.id))).spell as EffView & { draft: { evaluation: { issues?: Array<{ code?: string; message?: string }> } | null } | null };
    const issues = refused === false ? undefined : (view.draft?.evaluation?.issues ?? []).map((x) => `${x.code ?? ""}: ${x.message ?? ""}`);
    return { refused, status: view.status, cost: view.current?.evaluation.cost ?? null, effect: view.current?.evaluation.effects[0] ?? null, ...(issues ? { issues } : {}) };
  };
  const debuffs: Record<string, unknown> = {};
  {
    // Each Spell is built by its own Arcana-Expert caster (Enhancement Trained), so Signature capacity never interferes.
    const fresh = () => pricedHealer("affinity.enhancement", false);
    // Encumbering Pressure, 2 rounds, Save CON: 10 + 3 (Single Target) + 4 = 17 MP; no Affinity named; Medicine adds nothing.
    const ep = await buildEffect(await fresh(), "Heavy Steps", "spell.effect.encumbering_pressure", "spell.targeting.single_target", { rounds: 2, save: "CON" }, null);
    assert.deepEqual([ep.refused, ep.status, ep.cost?.finalMpCost, ep.cost?.contributions.some((c) => c.source === "SKILL_BENEFIT")], [false, "ACTIVE", 17, false], JSON.stringify(ep));
    assert.deepEqual([ep.effect?.family, ep.effect?.resolution, ep.effect?.validSaves, (ep.effect as { resolutionChoice?: { parameter: unknown; chosenSave: unknown } } | null)?.resolutionChoice?.chosenSave, (ep.effect as { parameters?: Array<{ parameter: string; value: unknown }> } | null)?.parameters?.find((x) => x.parameter === "rounds")?.value], ["DEBUFF", "SAVING_THROW", ["CON"], "CON", 2], JSON.stringify(ep.effect));
    // Combat Interference, Damage Rolls, 1 round, Save PER: 10 + 3 = 13 MP.
    const ci = await buildEffect(await fresh(), "Shaken Hands", "spell.effect.combat_interference", "spell.targeting.single_target", { rounds: 1, save: "PER", rollType: "DAMAGE_ROLLS" }, null);
    assert.deepEqual([ci.refused, ci.cost?.finalMpCost], [false, 13], JSON.stringify(ci));
    // Stun naming Enhancement (Weakness CONTROL +10, the governed Affinity Alignment Keyword keyword.control): 18 + 3 = 21 × 1.1 = 23.1 → 23.
    const st = await buildEffect(await fresh(), "Thunderclap Mind", "spell.effect.stun", "spell.targeting.single_target", { rounds: 1, save: "RES" }, "affinity.enhancement");
    assert.deepEqual([st.refused, st.cost?.baseMp, st.cost?.netPercent, st.cost?.finalMpCost, st.effect?.family], [false, 21, 110, 23, "CONTROL"], JSON.stringify(st));
    // The Save must be chosen (no default); a Save outside the list is refused; Instant is not allowed (Rounds only).
    const noSave = await buildEffect(await fresh(), "Unchosen", "spell.effect.root", "spell.targeting.single_target", { rounds: 1 }, null);
    assert.equal(noSave.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "the Save is chosen when the Spell is built; nothing is assumed");
    const badSave = await refusal(async () => buildEffect(await fresh(), "Wrong Save", "spell.effect.root", "spell.targeting.single_target", { rounds: 1, save: "AGI" }, null));
    const badSaveRefused = badSave !== false || (await buildEffect(await fresh(), "Wrong Save 2", "spell.effect.root", "spell.targeting.single_target", { rounds: 1, save: "AGI" }, null)).refused !== false;
    assert.ok(badSaveRefused, "Root's Saves are STR, CON or PRO");
    const onEffect = await refusal(async () => {
      const who = await fresh();
      const created = await createCharacterSignatureSpell(who.id, { name: "Rounds on the Effect" });
      const draft = { ...spellDraft("Rounds on the Effect", {}), targeting: { definition: pin("spell.targeting.single_target"), parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pin("spell.effect.root"), parameters: { rounds: 3, save: "STR" } }], duration: { definition: pin("spell.duration.rounds"), parameters: { rounds: 1 } } };
      const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft });
      await finalizeCharacterSignatureSpell(who.id, created.spell.id, { expectedVersion: saved.spell.lockVersion });
    });
    assert.notEqual(onEffect, false, "the round count is the Rounds Duration's, never chosen on the Effect");
    const instant = await buildEffect(await fresh(), "Instant Root", "spell.effect.root", "spell.targeting.single_target", { rounds: 1, save: "STR" }, null, "spell.duration.instant");
    assert.equal(instant.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Root lasts rounds (s1090)");
    // Arcana Master (Mana Disruption) is refused for an Arcana Expert.
    const md = await buildEffect(await fresh(), "Mana Static", "spell.effect.mana_disruption", "spell.targeting.single_target", { rounds: 1, save: "RES" }, null);
    assert.equal(md.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Mana Disruption needs Arcana Master");
    Object.assign(debuffs, { encumberingPressure: [ep.cost?.finalMpCost, ep.effect?.validSaves], combatInterference: ci.cost?.finalMpCost, stun: [st.cost?.baseMp, st.cost?.netPercent, st.cost?.finalMpCost], noSave: noSave.refused, instant: instant.refused, manaDisruption: md.refused });
  }
  healing.debuffControl = debuffs;

  // B3 Buff Effects (checkpoint 19, W2-G25): the Spell's Duration selects the listed price (durationTier); the Rounds
  // Duration sets the round count; Rank Value is the caster's CURRENT rank on the chosen Authority ("Use the Rank that
  // qualified the spell", s1035) — never the Effect's minimum access rank. Enhancement names Buff as a Strength (−10% at
  // Trained). Every price includes Single Target's 3 MP base. Each Spell is built by a fresh Character (Signature capacity).
  type BuffView = { status: string; current: { evaluation: { cost: { finalMpCost: number; baseMp: number; netPercent: number }; effects: Array<{ family: string; rankScaled?: Array<{ formulaKey: string; value: number }>; parameters?: Array<{ parameter: string; value: unknown }> }> } } | null; draft: { evaluation: { issues?: Array<{ code?: string; message?: string }> } | null } | null };
  const buffBuild = async (who: { id: string }, name: string, authority: string, effect: string, parameters: Record<string, unknown>, duration: string, durationParameters: Record<string, unknown> = {}, affinityKey = "affinity.enhancement", traits: string[] = []) => {
    const created = await createCharacterSignatureSpell(who.id, { name });
    const draft = { ...spellDraft(name, parameters), authority, affinity: pin(affinityKey), targeting: { definition: pin("spell.targeting.single_target"), parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pin(effect), parameters }], traits: traits.map((k, i) => ({ componentKey: `trait${i + 1}`, order: i + 1, definition: pin(k), parameters: {}, appliesTo: { scope: "EFFECT_SPECIFIC", componentKey: "effect1" } })), duration: { definition: pin(duration), parameters: durationParameters } };
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft });
    const refused = await refusal(() => finalizeCharacterSignatureSpell(who.id, created.spell.id, { expectedVersion: saved.spell.lockVersion }));
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, created.spell.id))).spell as BuffView;
    const e = view.current?.evaluation.effects[0];
    return { refused, finalMp: view.current?.evaluation.cost.finalMpCost ?? null, baseMp: view.current?.evaluation.cost.baseMp ?? null, formula: Object.fromEntries((e?.rankScaled ?? []).map((f) => [f.formulaKey, f.value])), tier: e?.parameters?.find((x) => x.parameter === "durationTier")?.value ?? null, ...(refused === false ? {} : { issues: (view.draft?.evaluation?.issues ?? []).map((x) => `${x.code ?? ""}: ${x.message ?? ""}`) }) };
  };
  const buffs: Record<string, unknown> = {};
  {
    const vessa = () => pricedHealer("affinity.enhancement", false); // Arcana Expert, Enhancement Trained
    const bramLike = () => noArcana("affinity.enhancement"); // no Arcana, Enhancement Trained
    // Armor Reinforcement (s1045): 6 MP base, +3 per extra round; Combat +10, Scene +10, Mission +18.
    const armorAff = await buffBuild(await bramLike(), "Stone Skin", "AFFINITY_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([armorAff.refused, armorAff.baseMp, armorAff.finalMp, armorAff.formula.armorBonus, armorAff.tier], [false, 9, 8, 1, "ROUNDS"], `no Arcana, Enhancement Trained: Rank Value 1; (6 + 3) × 0.9 = 8.1 → 8 ${JSON.stringify(armorAff)}`);
    const armorArc = await buffBuild(await vessa(), "Stone Skin (arcane)", "ARCANE_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([armorArc.refused, armorArc.finalMp, armorArc.formula.armorBonus], [false, 8, 2], `Arcane Authority, Arcana Expert: Rank Value 2 (the current Arcana rank, not the Effect's Trained minimum) ${JSON.stringify(armorArc)}`);
    const armorVessaAff = await buffBuild(await vessa(), "Stone Skin (vessa, affinity)", "AFFINITY_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([armorVessaAff.refused, armorVessaAff.formula.armorBonus], [false, 1], `Affinity Authority reads Enhancement Trained (1), never the higher Arcana rank ${JSON.stringify(armorVessaAff)}`);
    const armor3 = await buffBuild(await bramLike(), "Stone Skin III", "AFFINITY_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.rounds", { rounds: 3 });
    assert.deepEqual([armor3.baseMp, armor3.finalMp], [15, 14], `3 rounds: 6 + 3 + 3 + 3 = 15 × 0.9 = 13.5 → 14 ${JSON.stringify(armor3)}`);
    const armorCombat = await buffBuild(await bramLike(), "Stone Skin (combat)", "AFFINITY_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.combat");
    assert.deepEqual([armorCombat.refused, armorCombat.baseMp, armorCombat.finalMp, armorCombat.tier], [false, 19, 17, "COMBAT"], `Combat: 6 + 3 + 10 = 19 × 0.9 = 17.1 → 17 (no round price) ${JSON.stringify(armorCombat)}`);
    const armorMission = await buffBuild(await bramLike(), "Stone Skin (mission)", "AFFINITY_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.mission");
    assert.deepEqual([armorMission.baseMp, armorMission.finalMp], [27, 24], `Mission: 6 + 3 + 18 = 27 × 0.9 = 24.3 → 24 ${JSON.stringify(armorMission)}`);
    // The Duration tier belongs to the Spell's Duration, never chosen on the Effect.
    const tierOnEffect = await buffBuild(await bramLike(), "Chosen Tier", "AFFINITY_AUTHORITY", "spell.effect.armor_reinforcement", { durationTier: "COMBAT" }, "spell.duration.rounds", { rounds: 1 });
    assert.notEqual(tierOnEffect.refused, false, "the Duration tier is the Spell's Duration, never chosen on the Effect");
    // Stat Enhancement (s1040): 8 MP per +1 to one chosen Stat, up to the Rank Value; Combat +15, Scene +20.
    const statAff = await buffBuild(await bramLike(), "Bull's Vigor", "AFFINITY_AUTHORITY", "spell.effect.stat_enhancement", { stat: "STR", bonus: 1 }, "spell.duration.combat");
    assert.deepEqual([statAff.refused, statAff.baseMp, statAff.finalMp], [false, 26, 23], `Combat: 8 + 3 + 15 = 26 × 0.9 = 23.4 → 23 ${JSON.stringify(statAff)}`);
    const statOver = await buffBuild(await bramLike(), "Bull's Vigor +2", "AFFINITY_AUTHORITY", "spell.effect.stat_enhancement", { stat: "STR", bonus: 2 }, "spell.duration.combat");
    assert.equal(statOver.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "+2 exceeds Enhancement Trained's Rank Value (1)");
    const statArc = await buffBuild(await vessa(), "Bull's Vigor +2 (arcane)", "ARCANE_AUTHORITY", "spell.effect.stat_enhancement", { stat: "STR", bonus: 2 }, "spell.duration.scene");
    assert.deepEqual([statArc.refused, statArc.baseMp, statArc.finalMp], [false, 39, 35], `Arcana Expert (Rank Value 2): 8 + 8 + 3 + 20 = 39 × 0.9 = 35.1 → 35 ${JSON.stringify(statArc)}`);
    const statNoStat = await buffBuild(await bramLike(), "Unnamed Vigor", "AFFINITY_AUTHORITY", "spell.effect.stat_enhancement", { bonus: 1 }, "spell.duration.combat");
    assert.equal(statNoStat.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "the Stat is chosen when the Spell is created");
    const statArcNoArcana = await buffBuild(await bramLike(), "Bull's Vigor (no Arcana)", "ARCANE_AUTHORITY", "spell.effect.stat_enhancement", { stat: "STR", bonus: 1 }, "spell.duration.combat");
    assert.equal(statArcNoArcana.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Arcane Authority keeps Arcana Expert");
    // Tactical Advantage (s1042), Saving Throw 6 MP, Mission +25: (6 + 3 + 25) = 34 × 0.9 = 30.6 → 31.
    const ta = await buffBuild(await bramLike(), "Steady Nerve", "AFFINITY_AUTHORITY", "spell.effect.tactical_advantage", { category: "SAVING_THROW" }, "spell.duration.mission");
    assert.deepEqual([ta.refused, ta.baseMp, ta.finalMp], [false, 34, 31], JSON.stringify(ta));
    // Elemental Resistance (s1046): Combat by default and included; Scene +10; the Rounds Duration is not offered.
    const erCombat = await buffBuild(await bramLike(), "Fire Ward", "AFFINITY_AUTHORITY", "spell.effect.elemental_resistance", { damageType: "FIRE", steps: 1 }, "spell.duration.combat");
    assert.deepEqual([erCombat.refused, erCombat.baseMp, erCombat.finalMp], [false, 13, 12], `Combat included: (10 + 3) × 0.9 = 11.7 → 12 ${JSON.stringify(erCombat)}`);
    const erScene = await buffBuild(await bramLike(), "Fire Ward (scene)", "AFFINITY_AUTHORITY", "spell.effect.elemental_resistance", { damageType: "FIRE", steps: 2 }, "spell.duration.scene");
    assert.deepEqual([erScene.refused, erScene.baseMp, erScene.finalMp], [false, 33, 30], `2 steps, Scene: 10 + 10 + 3 + 10 = 33 × 0.9 = 29.7 → 30 ${JSON.stringify(erScene)}`);
    const erRounds = await buffBuild(await bramLike(), "Fire Ward (rounds)", "AFFINITY_AUTHORITY", "spell.effect.elemental_resistance", { damageType: "FIRE", steps: 1 }, "spell.duration.rounds", { rounds: 1 });
    assert.equal(erRounds.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Elemental Resistance lasts Combat, Scene or Mission");
    // Haste Protocol (s1049) lists Enhancement Expert: refused for Enhancement Trained even though Buff is an Enhancement
    // Strength (W2-C29: the stated Affinity rank is kept).
    const haste = await buffBuild(await bramLike(), "Quickening", "AFFINITY_AUTHORITY", "spell.effect.haste_protocol", {}, "spell.duration.rounds", { rounds: 1 });
    assert.equal(haste.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Haste Protocol needs Enhancement Expert");
    // Stat Enhancement lists Transmutation Expert: a Transmutation-Trained caster is refused (Buff is a Transmutation
    // Strength, but the stated rank is kept).
    const statTrans = await buffBuild(await noArcana("affinity.transmutation"), "Iron Sinew", "AFFINITY_AUTHORITY", "spell.effect.stat_enhancement", { stat: "STR", bonus: 1 }, "spell.duration.combat", {}, "affinity.transmutation");
    assert.equal(statTrans.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Transmutation Trained is below Stat Enhancement's stated Transmutation Expert");
    // Owner decision W2-C31 option (a) (checkpoint 20): an Effect with a Native Affinity Access table is open under Affinity
    // Authority only to the Affinities it lists. Haste Protocol lists Enhancement and Manipulation: a Transmutation-Trained
    // caster is refused even though Buff is a Transmutation Strength (at checkpoint 19 it built at 16 MP). The Weakness
    // route is closed the same way: Conjuration (Buff Weakness +30%, unlisted for Stat Enhancement) is refused.
    const hasteTrans = await buffBuild(await noArcana("affinity.transmutation"), "Quickstep", "AFFINITY_AUTHORITY", "spell.effect.haste_protocol", {}, "spell.duration.rounds", { rounds: 1 }, "affinity.transmutation");
    assert.equal(hasteTrans.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", `an unlisted Affinity gains no access through its Strength (W2-C31) ${JSON.stringify(hasteTrans)}`);
    const statConj = await buffBuild(await noArcana("affinity.conjuration"), "Borrowed Might", "AFFINITY_AUTHORITY", "spell.effect.stat_enhancement", { stat: "STR", bonus: 1 }, "spell.duration.combat", {}, "affinity.conjuration");
    assert.equal(statConj.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", `an unlisted Affinity gains no access through its Weakness (W2-C31) ${JSON.stringify(statConj)}`);
    // Armor Shear (s996, a Rank-Value Debuff): Arcane Authority, Arcana Expert → −2 Armor; 8 + 3 (Single Target) = 11 MP
    // (Enhancement has no Debuff Strength or Weakness).
    const shear = await buffBuild(await vessa(), "Rending Word", "ARCANE_AUTHORITY", "spell.effect.armor_shear", { save: "CON" }, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([shear.refused, shear.finalMp, shear.formula.armorReduction], [false, 11, 2], JSON.stringify(shear));
    // W2-C30 (owner, checkpoint 20): Evasive Surge and Evasion Suppression modify the existing Dodge value and carry
    // keyword.dodge. Evasive Surge, Arcana Expert, Arcane Authority naming Enhancement (Buff Strength), +2, Combat:
    // (6 × 2 + 3 + 10) × 90% = 22.5 → 23 MP; Enhancement Trained under Affinity Authority: "not available" (cap 0).
    const surge = await buffBuild(await vessa(), "Quicksilver Step", "ARCANE_AUTHORITY", "spell.effect.evasive_surge", { bonus: 2 }, "spell.duration.combat");
    assert.deepEqual([surge.refused, surge.baseMp, surge.finalMp], [false, 25, 23], JSON.stringify(surge));
    const surgeTrained = await buffBuild(await bramLike(), "Quicksilver Step (trained)", "AFFINITY_AUTHORITY", "spell.effect.evasive_surge", { bonus: 1 }, "spell.duration.rounds", { rounds: 1 });
    assert.equal(surgeTrained.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Evasive Surge is not available at Trained (s1047)");
    // Evasion Suppression, Arcana Expert, Arcane Authority: −2 Dodge; 6 + 3 = 9 MP (no Debuff Strength or Weakness).
    const suppress = await buffBuild(await vessa(), "Leaden Feet", "ARCANE_AUTHORITY", "spell.effect.evasion_suppression", { save: "AGI" }, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([suppress.refused, suppress.finalMp, suppress.formula.dodgeReduction], [false, 9, 2], JSON.stringify(suppress));
    // Checkpoint 20 Debuffs (s1000, s1002, s1003, s1005). Vulnerable: 6 MP for +1 Character Die, +6 MP per additional die,
    // total dice up to the caster's Rank Value (Arcana Expert → 2): 6 + 6 + 3 = 15 MP; a third die is refused.
    const vuln = await buffBuild(await vessa(), "Marked Flesh", "ARCANE_AUTHORITY", "spell.effect.vulnerable", { save: "RES", bonusDice: 2 }, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([vuln.refused, vuln.finalMp], [false, 15], JSON.stringify(vuln));
    const vulnOver = await buffBuild(await vessa(), "Marked Flesh (3 dice)", "ARCANE_AUTHORITY", "spell.effect.vulnerable", { save: "RES", bonusDice: 3 }, "spell.duration.rounds", { rounds: 1 });
    assert.equal(vulnOver.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "a third bonus die exceeds Arcana Expert's Rank Value 2");
    const vulnLong = await buffBuild(await vessa(), "Marked Flesh (2 rounds)", "ARCANE_AUTHORITY", "spell.effect.vulnerable", { save: "RES", bonusDice: 1 }, "spell.duration.rounds", { rounds: 2 });
    assert.equal(vulnLong.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Vulnerable lasts 1 round (s1000)");
    // Enhancement Trained (listed) under Affinity Authority, one die: 6 + 3 = 9 MP.
    const vulnAff = await buffBuild(await bramLike(), "Marked Flesh (affinity)", "AFFINITY_AUTHORITY", "spell.effect.vulnerable", { save: "CON", bonusDice: 1 }, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([vulnAff.refused, vulnAff.finalMp], [false, 9], JSON.stringify(vulnAff));
    // Range Compression, Arcana Expert: 10 + 3 = 13 MP; Action Drain: 14 + 3 = 17 MP, 2 rounds 22 MP.
    const rangeC = await buffBuild(await vessa(), "Shortened Reach", "ARCANE_AUTHORITY", "spell.effect.range_compression", { save: "PER" }, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([rangeC.refused, rangeC.finalMp], [false, 13], JSON.stringify(rangeC));
    const drain = await buffBuild(await vessa(), "Sapping Word", "ARCANE_AUTHORITY", "spell.effect.action_drain", { save: "RES" }, "spell.duration.rounds", { rounds: 2 });
    assert.deepEqual([drain.refused, drain.finalMp], [false, 22], JSON.stringify(drain));
    // Targeting Distortion lists Divination and Manipulation only: Enhancement under Affinity Authority is refused (W2-C31).
    const distortEnh = await buffBuild(await bramLike(), "Blurred Sight", "AFFINITY_AUTHORITY", "spell.effect.targeting_distortion", { save: "PER" }, "spell.duration.rounds", { rounds: 1 });
    assert.equal(distortEnh.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", `Enhancement is not listed for Targeting Distortion (W2-C31) ${JSON.stringify(distortEnh)}`);
    // Checkpoint 21 Debuffs and Control Effects. Vessa (Arcana Expert) names Enhancement: Enhancement has a Control Weakness
    // (+10%) and no Debuff Strength or Weakness. Poisoned State: 8 + 3 = 11 MP.
    const poisoned = await buffBuild(await vessa(), "Venom Mark", "ARCANE_AUTHORITY", "spell.effect.poisoned_state", { save: "CON" }, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([poisoned.refused, poisoned.finalMp], [false, 11], JSON.stringify(poisoned));
    // Force Push (Instant, 5 ft × Prowess): (10 + 3) × 110% = 14.3 → 14 MP.
    const push = await buffBuild(await vessa(), "Repulse", "ARCANE_AUTHORITY", "spell.effect.force_push", { save: "STR" }, "spell.duration.instant");
    assert.deepEqual([push.refused, push.finalMp], [false, 14], JSON.stringify(push));
    // Suppress, 2 rounds: (12 + 4 + 3) × 110% = 20.9 → 21 MP.
    const suppress2 = await buffBuild(await vessa(), "Quell", "ARCANE_AUTHORITY", "spell.effect.suppress", { save: "RES" }, "spell.duration.rounds", { rounds: 2 });
    assert.deepEqual([suppress2.refused, suppress2.finalMp], [false, 21], JSON.stringify(suppress2));
    // Shock lasts exactly 1 round; 2 rounds are refused. Shock is not open to Enhancement under Affinity Authority (W2-C31).
    const shock2 = await buffBuild(await vessa(), "Static Snap (2 rounds)", "ARCANE_AUTHORITY", "spell.effect.shock", { save: "AGI" }, "spell.duration.rounds", { rounds: 2 });
    assert.equal(shock2.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Shock lasts 1 round (s1098)");
    const shockEnh = await buffBuild(await bramLike(), "Static Snap (affinity)", "AFFINITY_AUTHORITY", "spell.effect.shock", { save: "AGI" }, "spell.duration.rounds", { rounds: 1 });
    assert.equal(shockEnh.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Enhancement is not listed for Shock (W2-C31)");
    // Sleep and Seal need Arcana Master: Vessa (Expert) is refused.
    const sleepExpert = await buffBuild(await vessa(), "Lull", "ARCANE_AUTHORITY", "spell.effect.sleep", { save: "RES" }, "spell.duration.scene");
    assert.equal(sleepExpert.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Sleep needs Arcana Master (s1088)");
    // Ongoing Damage (s847), 2 dice, 2 rounds: 6 + 6 + 3 + 3 (Single Target) = 18; Enhancement's Damage Weakness +30%: 23.4 → 23 MP.
    const ongoing = await buffBuild(await vessa(), "Grinding Pressure", "ARCANE_AUTHORITY", "spell.effect.ongoing_damage", { dice: 2, save: "CON" }, "spell.duration.rounds", { rounds: 2 });
    assert.deepEqual([ongoing.refused, ongoing.finalMp], [false, 23], JSON.stringify(ongoing));
    Object.assign(buffs, { ongoingDamage2Dice2Rounds: ongoing.finalMp });
    // Checkpoint 22 (W2-G28). Saving Throw Distortion: the resisting Save may not be the affected Save — RES / RES refused,
    // RES resisting with AGI affected: 6 + 3 = 9 MP. Corrode: the Rounds Duration starts at 3 — 2 rounds refused, 3 rounds
    // 8 + 3 = 11 MP. Control Zone and Ongoing Healing need Arcana Master: refused for Vessa (Arcana Expert).
    const stdSame = await buffBuild(await vessa(), "Doubt (same Save)", "ARCANE_AUTHORITY", "spell.effect.saving_throw_distortion", { save: "RES", affectedSave: "RES" }, "spell.duration.rounds", { rounds: 1 });
    assert.equal(stdSame.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", `the affected Save may not be the resisting Save (s992 b17) ${JSON.stringify(stdSame)}`);
    const std = await buffBuild(await vessa(), "Doubt", "ARCANE_AUTHORITY", "spell.effect.saving_throw_distortion", { save: "RES", affectedSave: "AGI" }, "spell.duration.rounds", { rounds: 1 });
    assert.deepEqual([std.refused, std.finalMp], [false, 9], JSON.stringify(std));
    const corrode2 = await buffBuild(await vessa(), "Rust (2 rounds)", "ARCANE_AUTHORITY", "spell.effect.corrode", { save: "CON" }, "spell.duration.rounds", { rounds: 2 });
    assert.equal(corrode2.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Corrode lasts at least 3 rounds (s998)");
    const corrode3 = await buffBuild(await vessa(), "Rust", "ARCANE_AUTHORITY", "spell.effect.corrode", { save: "CON" }, "spell.duration.rounds", { rounds: 3 });
    assert.deepEqual([corrode3.refused, corrode3.finalMp], [false, 11], JSON.stringify(corrode3));
    const zoneExpert = await buffBuild(await vessa(), "Hold Ground", "ARCANE_AUTHORITY", "spell.effect.control_zone", { save: "STR", mode: "ANCHOR_FIELD" }, "spell.duration.rounds", { rounds: 1 });
    assert.equal(zoneExpert.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Control Zone is refused here: it needs Arcana Master and the Zone Targeting (s1106)");
    // Checkpoint 23 (W2-G29, SPELL_TRAIT version 2). Armor Shear (Defense Degradation, 11 MP for Vessa) with Lingering
    // Pressure (round-duration Debuffs, +8): 19 MP; with Spread Pressure (Single Target Debuffs, +14): 25 MP; with
    // Escalating Tax (Cost Increase Debuffs only): refused. Encumbering Pressure (Cost Increase) with Escalating Tax: +6 MP.
    // Lingering Pressure needs the Rounds Duration: refused with Combat. Armor Reinforcement (Defensive Buff) with Layered
    // Buff (Arcana Master): refused for Vessa (Arcana Expert); with Shared Buff (+10 MP before the Buff Strength).
    const g29Lingering = await buffBuild(await vessa(), "Rending Word, Lingering", "ARCANE_AUTHORITY", "spell.effect.armor_shear", { save: "CON" }, "spell.duration.rounds", { rounds: 1 }, "affinity.enhancement", ["spell.trait.lingering_pressure"]);
    assert.deepEqual([g29Lingering.refused, g29Lingering.finalMp], [false, 19], JSON.stringify(g29Lingering));
    const g29Spread = await buffBuild(await vessa(), "Rending Word, Spread", "ARCANE_AUTHORITY", "spell.effect.armor_shear", { save: "CON" }, "spell.duration.rounds", { rounds: 1 }, "affinity.enhancement", ["spell.trait.spread_pressure"]);
    assert.deepEqual([g29Spread.refused, g29Spread.finalMp], [false, 25], JSON.stringify(g29Spread));
    const g29TaxOnShear = await buffBuild(await vessa(), "Rending Word, Taxed", "ARCANE_AUTHORITY", "spell.effect.armor_shear", { save: "CON" }, "spell.duration.rounds", { rounds: 1 }, "affinity.enhancement", ["spell.trait.escalating_tax"]);
    assert.equal(g29TaxOnShear.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", `Escalating Tax modifies Cost Increase Debuffs only (s1018) ${JSON.stringify(g29TaxOnShear)}`);
    const g29Plain = await buffBuild(await vessa(), "Heavy Steps", "ARCANE_AUTHORITY", "spell.effect.encumbering_pressure", { save: "CON" }, "spell.duration.rounds", { rounds: 2 });
    const g29Tax = await buffBuild(await vessa(), "Heavy Steps, Taxed", "ARCANE_AUTHORITY", "spell.effect.encumbering_pressure", { save: "CON" }, "spell.duration.rounds", { rounds: 2 }, "affinity.enhancement", ["spell.trait.escalating_tax"]);
    assert.deepEqual([g29Plain.refused, g29Tax.refused, (g29Tax.finalMp ?? 0) - (g29Plain.finalMp ?? 0)], [false, false, 6], `Escalating Tax adds 6 MP (s1018) ${JSON.stringify([g29Plain, g29Tax])}`);
    const g29LingeringCombat = await buffBuild(await vessa(), "Steady Shear", "ARCANE_AUTHORITY", "spell.effect.armor_shear", { save: "CON" }, "spell.duration.combat", {}, "affinity.enhancement", ["spell.trait.lingering_pressure"]);
    assert.equal(g29LingeringCombat.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Lingering Pressure needs a round-based Duration (s1012)");
    const g29Layered = await buffBuild(await vessa(), "Stone Skin, Layered", "ARCANE_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.rounds", { rounds: 1 }, "affinity.enhancement", ["spell.trait.layered_buff"]);
    assert.equal(g29Layered.refused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Layered Buff needs Arcana Master (s1071)");
    const g29Shared = await buffBuild(await vessa(), "Stone Skin, Shared", "ARCANE_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.rounds", { rounds: 1 }, "affinity.enhancement", ["spell.trait.shared_buff"]);
    assert.equal(g29Shared.refused, false, JSON.stringify(g29Shared));
    Object.assign(buffs, { g29: { lingering: g29Lingering.finalMp, spread: g29Spread.finalMp, taxOnShear: g29TaxOnShear.refused, taxOnEncumbering: [g29Plain.finalMp, g29Tax.finalMp], lingeringWithCombat: g29LingeringCombat.refused, layeredBuffArcanaExpert: g29Layered.refused, sharedBuff: g29Shared.finalMp } });
    Object.assign(buffs, { savingThrowDistortionSameSave: stdSame.refused, savingThrowDistortion: std.finalMp, corrode2Rounds: corrode2.refused, corrode3Rounds: corrode3.finalMp, controlZoneArcanaExpert: zoneExpert.refused });
    Object.assign(buffs, { poisonedArcane: poisoned.finalMp, forcePushArcane: push.finalMp, suppress2Rounds: suppress2.finalMp, shock2Rounds: shock2.refused, shockUnlisted: shockEnh.refused, sleepArcanaExpert: sleepExpert.refused });
    Object.assign(buffs, { vulnerableArcane2Dice: vuln.finalMp, vulnerable3DiceExpert: vulnOver.refused, vulnerable2Rounds: vulnLong.refused, vulnerableAffinity: vulnAff.finalMp, rangeCompressionArcane: rangeC.finalMp, actionDrain2Rounds: drain.finalMp, targetingDistortionUnlisted: distortEnh.refused });
    Object.assign(buffs, { evasiveSurgeArcane: surge.finalMp, evasiveSurgeTrained: surgeTrained.refused, evasionSuppressionArcane: [suppress.finalMp, suppress.formula.dodgeReduction], armorShearArcane: [shear.finalMp, shear.formula.armorReduction], armorAffinity: [armorAff.finalMp, armorAff.formula.armorBonus], armorArcane: [armorArc.finalMp, armorArc.formula.armorBonus], armorVessaAffinity: armorVessaAff.formula.armorBonus, armor3Rounds: armor3.finalMp, armorCombat: armorCombat.finalMp, armorMission: armorMission.finalMp, tierOnEffect: tierOnEffect.refused, statCombat: statAff.finalMp, statOverRank: statOver.refused, statArcaneScene: statArc.finalMp, statUnchosen: statNoStat.refused, statArcaneNoArcana: statArcNoArcana.refused, tacticalSaveMission: ta.finalMp, resistanceCombat: erCombat.finalMp, resistanceScene2: erScene.finalMp, resistanceRounds: erRounds.refused, haste: haste.refused, statTransmutationTrained: statTrans.refused, hasteTransmutationUnlisted: hasteTrans.refused, statConjurationUnlistedWeakness: statConj.refused });
  }
  healing.buffs = buffs;

  // B3 Durations and Casting Conditions (s656–s676; copied from the shipped M5-WO9 module) on the INSTALLED pack.
  // Casting Conditions join the Affinity stages in ONE net percentage (M5-SC-028), capped at a flat 30% (M5-SC-021).
  type CondCost = PricedCost & { finalApCost: number; baseAp: number; pro: number; castingConditions: { listedPercent: number; effectivePercent: number; maximumPercent: number } | null; apModifiers?: unknown };
  const conditionHeal = async (who: { id: string }, name: string, affinityKey: string, conditions: Array<[string, Record<string, unknown>]>, duration = "spell.duration.instant") => {
    const created = await createCharacterSignatureSpell(who.id, { name });
    const draft = { ...healDraft(name, "spell.effect.direct_healing", "spell.targeting.single_target", { dice: 2 }), affinity: pin(affinityKey), duration: { definition: pin(duration), parameters: {} }, castingConditions: conditions.map(([k, parameters], i) => ({ componentKey: `condition${i + 1}`, order: i + 1, definition: pin(k), parameters })) };
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft });
    return { created, saved };
  };
  const finalizedCost = async (who: { id: string }, t: Awaited<ReturnType<typeof conditionHeal>>) => {
    const done = await finalizeCharacterSignatureSpell(who.id, t.created.spell.id, { expectedVersion: t.saved.spell.lockVersion });
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, done.spell.id))) as { spell: { status: string; current: { evaluation: { cost: CondCost } } } };
    assert.equal(view.spell.status, "ACTIVE", JSON.stringify(view.spell.current.evaluation).slice(0, 1500));
    assert.deepEqual(JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, done.spell.id))).spell.current.evaluation.cost, view.spell.current.evaluation.cost, "read back identically");
    return view.spell.current.evaluation.cost;
  };
  const conditions: Record<string, unknown> = {};
  {
    const enh = await pricedHealer("affinity.enhancement", false);
    const evo = await pricedHealer("affinity.evocation", false);
    // Verbal alone: Enhancement −10, Verbal −10 → 80%; 14 × 0.8 = 11.2 → 11.
    const verbal = await finalizedCost(enh, await conditionHeal(enh, "Spoken Mending", "affinity.enhancement", [["spell.casting_condition.verbal", {}]]));
    assert.deepEqual([verbal.baseMp, verbal.netPercent, verbal.unroundedMp, verbal.finalMpCost, verbal.castingConditions?.listedPercent, verbal.castingConditions?.effectivePercent], [14, 80, 11.2, 11, 10, 10], JSON.stringify(verbal.percentages));
    // Limited Use (Mission) + Anchored: 45% listed, 30% effective (flat cap); Enhancement −10 → 60%; 14 × 0.6 = 8.4 → 8.
    const capped = await finalizedCost(enh, await conditionHeal(enh, "Rooted Mending", "affinity.enhancement", [["spell.casting_condition.limited_use", { period: "MISSION" }], ["spell.casting_condition.anchored", {}]]));
    assert.deepEqual([capped.netPercent, capped.unroundedMp, capped.finalMpCost, capped.castingConditions?.listedPercent, capped.castingConditions?.effectivePercent, capped.castingConditions?.maximumPercent], [60, 8.4, 8, 45, 30, 30], JSON.stringify(capped.percentages));
    // Casting Condition capacity follows Arcane Rank (shipped construction rule: Expert 2): a third Condition is refused.
    const third = await conditionHeal(enh, "Overbound Mending", "affinity.enhancement", [["spell.casting_condition.verbal", {}], ["spell.casting_condition.immobile", {}], ["spell.casting_condition.anchored", {}]]);
    const thirdRefused = await refusal(() => finalizeCharacterSignatureSpell(enh.id, third.created.spell.id, { expectedVersion: third.saved.spell.lockVersion }));
    assert.equal(thirdRefused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "three Casting Conditions exceed an Arcana Expert's capacity of 2");
    // Environmental — Darkness (exact authored instance, s675 −15%): Enhancement −10 − 15 → 75%; 14 × 0.75 = 10.5 → 11.
    const darkness = await finalizedCost(enh, await conditionHeal(enh, "Night Mending", "affinity.enhancement", [["spell.casting_condition.environmental_darkness", {}]]));
    assert.deepEqual([darkness.netPercent, darkness.unroundedMp, darkness.finalMpCost], [75, 10.5, 11], JSON.stringify(darkness.percentages));
    // Darkness and Light exclude each other.
    const both = await conditionHeal(enh, "Twilight Mending", "affinity.enhancement", [["spell.casting_condition.environmental_darkness", {}], ["spell.casting_condition.environmental_light", {}]]);
    assert.equal(await refusal(() => finalizeCharacterSignatureSpell(enh.id, both.created.spell.id, { expectedVersion: both.saved.spell.lockVersion })), "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Darkness and Light are incompatible restrictions");
    // Weakness and a Condition in the same net percentage: Evocation +30, Limited Use (Mission) −30 → 100%; 14 MP.
    const limited = await finalizedCost(evo, await conditionHeal(evo, "Once a Mission", "affinity.evocation", [["spell.casting_condition.limited_use", { period: "MISSION" }]]));
    assert.deepEqual([limited.netPercent, limited.finalMpCost], [100, 14], JSON.stringify(limited.percentages));
    // Somatic: −1 AP (minimum 1) after the MP-based AP.
    const somatic = await finalizedCost(evo, await conditionHeal(evo, "Gestured Mending", "affinity.evocation", [["spell.casting_condition.somatic", {}]]));
    assert.deepEqual([somatic.finalMpCost, somatic.finalApCost], [18, Math.max(1, somatic.baseAp - 1)], JSON.stringify(somatic.apModifiers ?? null));
    // Charge with 2 extra AP: −20% MP and +2 AP. Evocation +30 −20 → 110%; 14 × 1.1 = 15.4 → 15.
    const charge = await finalizedCost(evo, await conditionHeal(evo, "Charged Mending", "affinity.evocation", [["spell.casting_condition.charge", { extraAp: 2 }]]));
    assert.deepEqual([charge.netPercent, charge.finalMpCost, charge.finalApCost], [110, 15, charge.baseAp + 2], JSON.stringify(charge));
    // A Timed Duration is in the Release, but the Healing Effects allow only Instant: the draft is not finalizable.
    const timed = await conditionHeal(enh, "Lasting Mending", "affinity.enhancement", [], "spell.duration.rounds");
    const timedRefused = await refusal(() => finalizeCharacterSignatureSpell(enh.id, timed.created.spell.id, { expectedVersion: timed.saved.spell.lockVersion }));
    assert.equal(timedRefused, "CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE", "Direct Healing allows only the Instant Duration (s920 b9)");
    for (const k of ["spell.duration.rounds", "spell.duration.combat", "spell.duration.scene", "spell.duration.mission", "spell.casting_condition.verbal", "spell.casting_condition.somatic", "spell.casting_condition.immobile", "spell.casting_condition.anchored", "spell.casting_condition.charge", "spell.casting_condition.limited_use"]) pin(k);
    for (const k of ["spell.duration.sustained", "spell.duration.mana_lock", "spell.duration.permanent_by_special_rule", "spell.casting_condition.material", "spell.casting_condition.delayed", "spell.casting_condition.environmental", "spell.casting_condition.risk", "spell.casting_condition.focus"]) assert.equal(bundle.definitions.some((d) => d.canonicalKey === k), false, `${k} is held`);
    Object.assign(conditions, { darkness: [darkness.netPercent, darkness.unroundedMp, darkness.finalMpCost], verbal: [verbal.netPercent, verbal.finalMpCost], capped: [capped.castingConditions, capped.finalMpCost], limitedMission: [limited.netPercent, limited.finalMpCost], somatic: [somatic.finalMpCost, somatic.baseAp, somatic.finalApCost], charge: [charge.netPercent, charge.finalMpCost, charge.baseAp, charge.finalApCost], thirdRefused, timedRefused });
  }
  healing.conditions = conditions;

  // W2-G14 typed Signature capacity on the INSTALLED pack (owner decision): Arcana Trained adds one Spell-only slot beside
  // the shared capacity (the Release's SIGNATURE_ABILITY_SLOTS rule). The caster's two finalized Spells are allocated by
  // the server: one in the Spell-only slot, one in a shared slot.
  const casterSlots = (await getCharacterAbilities(caster.id)).signature;
  assert.deepEqual(casterSlots.skillSlots.map((x) => [x.benefit.canonicalKey, x.scope, x.amount]).sort(), [["benefit.arcana.trained", "SPELL_ONLY", 1], ...(casterSlots.skillSlots.some((x) => x.benefit.canonicalKey === "benefit.martial.trained") ? [["benefit.martial.trained", "MANEUVER_ONLY", 1]] : [])].sort(), JSON.stringify(casterSlots.skillSlots));
  assert.deepEqual([casterSlots.used, casterSlots.byScope.find((x) => x.scope === "SPELL_ONLY")?.free, casterSlots.overCapacity], [2, 0, false]);
  assert.equal(casterSlots.total, casterSlots.capacity! + casterSlots.skillSlots.length, "total = the shared capacity plus each Skill-benefit slot");
  // W2-G14 Martial Expert "–1 Power Rating (min 2)": a Human advanced to Martial Expert previews the Long Blade with Power
  // − 1, naming the benefit; the Trained Dwarf's Long Blade keeps the authored Power; the weapon record is unchanged.
  const martialist = await coreCharacter(coreId, "ancestry.human");
  const martialSkill = bundle.definitions.find((d) => d.canonicalKey === "skill.martial")!;
  for (const [stat, up] of [["PER", false], ["CON", true]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: martialist.id } });
    await advanceCharacter(martialist.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: up ? [{ action: "UPGRADE", skill: { entityId: martialSkill.entityId, entityVersionId: martialSkill.entityVersionId } }] : [], affinityChoice: null } });
  }
  const mw = await getCharacterWeapons(martialist.id);
  const blade = mw.options.find((w) => w.weapon.canonicalKey === "weapon.long_blade")!;
  await updateCharacterWeaponLoadout(martialist.id, { expectedVersion: mw.loadout.version, mainHand: { entityId: blade.weapon.entityId, entityVersionId: blade.weapon.entityVersionId }, mainHandGrip: "ONE_HANDED", offHand: null });
  const powerOf = async (id: string) => (await getCharacterAttacks(id)).library.mainHand!.attacks.flatMap((x) => x.damage.map((d) => d.power)).find((x) => x !== null)!;
  const trainedPower = await powerOf(dwarf.id), expertPower = await powerOf(martialist.id);
  assert.deepEqual([trainedPower.adjusted, trainedPower.skillAdjustments], [trainedPower.authored, undefined], "Martial Trained: the authored Power");
  assert.deepEqual([expertPower.authored, expertPower.adjusted, expertPower.skillAdjustments?.map((x) => [x.benefit.canonicalKey, x.amount, x.minimum])], [trainedPower.authored, trainedPower.authored - 1, [["benefit.martial.expert", -1, 2]]], "Martial Expert: Power − 1 (min 2), with its source");
  assert.match(JSON.stringify((await prisma.entityVersion.findUniqueOrThrow({ where: { id: blade.weapon.entityVersionId } })).structuredData), new RegExp(`"power":${trainedPower.authored}[,}]`), "the Long Blade record keeps its authored Power");
  // Checkpoint 22 (owner decisions W2-C15 and the Cone correction): a complete Signature Maneuver from the installed candidate.
  // The Martial Expert Human attacks with the Long Blade and adds Impact Driver (s2038, +1 AP) and Armor Rend (s2040, +1 AP).
  const mAttack = (await getCharacterAttacks(martialist.id)).library.mainHand!.attacks.find((a) => a.damage.length > 0 && a.eligibility === "ELIGIBLE")!;
  const maneuverBuild = async (name: string, effects: Array<[string, Record<string, unknown>]>) => {
    const created = await createCharacterSignatureManeuver(martialist.id, { name });
    const draft = { schemaVersion: 1, concept: { name, description: "", visualDescription: "", notes: "", narrativeTags: [] }, actions: [{ componentKey: "attack", order: 1, source: { kind: "WEAPON_ATTACK", weapon: mAttack.weapon, attack: mAttack.attack, attackKey: mAttack.attackKey, damageProfileKey: mAttack.damage[0]!.profileKey } }], affinity: null,
      effects: effects.map(([k, parameters], i) => ({ componentKey: `effect${i + 1}`, order: i + 1, definition: pin(k), parameters })), effectAttachments: effects.map((_, i) => ({ effectKey: `effect${i + 1}`, actionKeys: ["attack"] })), traits: [], duration: { definition: pin("maneuver.duration.instant"), parameters: {} }, conditions: [], powerfulBlow: null };
    const saved = await updateCharacterSignatureManeuverDraft(martialist.id, created.maneuver.id, { expectedVersion: created.maneuver.lockVersion, draft });
    const refused = await refusal(() => finalizeCharacterSignatureManeuver(martialist.id, created.maneuver.id, { expectedVersion: saved.maneuver.lockVersion }));
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureManeuver(martialist.id, created.maneuver.id))) as Record<string, unknown>;
    return { refused, view };
  };
  const rending = await maneuverBuild("Rending Drive", [["maneuver.effect.impact_driver", {}], ["maneuver.effect.armor_rend", {}]]);
  assert.equal(rending.refused, false, `a Martial Expert finalizes a Signature Maneuver from the candidate ${JSON.stringify(rending.view).slice(0, 1500)}`);
  const masterOnly = await maneuverBuild("Chain Reach", [["maneuver.effect.chain_attack", {}]]);
  assert.equal(masterOnly.refused, "CHARACTER.SIGNATURE_MANEUVER_NOT_FINALIZABLE", `Chain Attack needs Martial Master ${String(masterOnly.refused)}`);
  const cone = await maneuverBuild("Fan Cut", [["maneuver.effect.cone_attack_conversion", {}]]);
  assert.equal(cone.refused, false, `the corrected Cone Attack Conversion finalizes at Martial Expert ${JSON.stringify(cone.view).slice(0, 1500)}`);
  // Checkpoint 23 (W2-G31, MANEUVER_EFFECT version 2): a requirement naming a weapon is checked against exactly the Action
  // the Effect is attached to — on the installed pack, through the service the builder uses (validated, not finalized).
  const blades = (await getCharacterAttacks(martialist.id)).library.mainHand!.attacks;
  const bladeMove = (suffix: string) => { const a = blades.find((x) => x.attack.canonicalKey.endsWith(suffix)); assert.ok(a, `the Long Blade has ${suffix}`); return a!; };
  const g31 = async (name: string, attacks: Array<[string, (typeof blades)[number]]>, effects: Array<[string, string[]]>) => {
    const created = await createCharacterSignatureManeuver(martialist.id, { name });
    const draft = { schemaVersion: 1, concept: { name, description: "", visualDescription: "", notes: "", narrativeTags: [] }, actions: attacks.map(([key, a], i) => ({ componentKey: key, order: i + 1, source: { kind: "WEAPON_ATTACK", weapon: a.weapon, attack: a.attack, attackKey: a.attackKey, damageProfileKey: a.damage[0]!.profileKey } })), affinity: null,
      effects: effects.map(([k], i) => ({ componentKey: `effect${i + 1}`, order: i + 1, definition: pin(k), parameters: {} })), effectAttachments: effects.map(([, to], i) => ({ effectKey: `effect${i + 1}`, actionKeys: to })), traits: [], duration: { definition: pin("maneuver.duration.instant"), parameters: {} }, conditions: [], powerfulBlow: null };
    const saved = await updateCharacterSignatureManeuverDraft(martialist.id, created.maneuver.id, { expectedVersion: created.maneuver.lockVersion, draft });
    const v = await validateCharacterSignatureManeuver(martialist.id, created.maneuver.id, { expectedVersion: saved.maneuver.lockVersion });
    return { state: v.evaluation.state.startsWith("VALID") ? "VALID" : v.evaluation.state, failed: v.evaluation.issues.map((q) => q.message).filter((m) => m.startsWith("prerequisite.")) };
  };
  const slash = bladeMove(".slash"), bash = bladeMove(".bash");
  const bleedOnSlash = await g31("Opening Cut", [["attack", slash]], [["maneuver.effect.bleeding_cut", ["attack"]]]);
  assert.equal(bleedOnSlash.state, "VALID", `Bleeding Cut on a Slashing Action ${JSON.stringify(bleedOnSlash)}`);
  const bleedOnBash = await g31("Blunt Cut", [["attack", bash]], [["maneuver.effect.bleeding_cut", ["attack"]]]);
  assert.deepEqual([bleedOnBash.state, bleedOnBash.failed], ["INVALID", ["prerequisite.effect1.requirement.attack"]], "Bleeding Cut is refused on the Long Blade's Bludgeoning bash");
  const crossed = await g31("Crossed Cut", [["attack1", slash], ["attack2", bash]], [["maneuver.effect.bleeding_cut", ["attack2"]]]);
  assert.deepEqual([crossed.state, crossed.failed.includes("prerequisite.effect1.requirement.attack2"), crossed.failed.some((m) => m.endsWith(".attack1"))], ["INVALID", true, false], "the Slashing Action of the same Maneuver does not satisfy the requirement for the bash");
  const stunOnBash = await g31("Bell Ringer", [["attack", bash]], [["maneuver.effect.stunning_blow", ["attack"]]]);
  assert.equal(stunOnBash.state, "VALID", `Stunning Blow on a Bludgeoning Action ${JSON.stringify(stunOnBash)}`);
  const thrown = await g31("Blade Toss", [["attack", slash]], [["maneuver.effect.thrown_form", ["attack"]]]);
  assert.equal(thrown.state, "VALID", `Thrown Form with a Balanced melee weapon ${JSON.stringify(thrown)}`);
  const radiusOnBash = await g31("Ground Burst", [["attack", bash]], [["maneuver.effect.radius_attack_conversion", ["attack"]]]);
  assert.equal(radiusOnBash.state, "VALID", `Radius Attack Conversion through the Bludgeoning alternative ${JSON.stringify(radiusOnBash)}`);
  const g31Proofs = { bleedOnSlash: bleedOnSlash.state, bleedOnBash: bleedOnBash.failed, crossed: crossed.failed, stunOnBash: stunOnBash.state, thrown: thrown.state, radiusOnBash: radiusOnBash.state };
  const maneuvers = { rending: rending.view, cone: cone.view, chainAtExpert: masterOnly.refused, g31: g31Proofs };
  const signatureCapacity = { maneuvers, caster: { capacity: casterSlots.capacity, total: casterSlots.total, used: casterSlots.used, byScope: casterSlots.byScope }, power: { authored: trainedPower.authored, martialExpert: expertPower.adjusted } };

  // The older Release, its Character, play state and encounter are exactly as recorded before the install.
  assert.deepEqual(await releaseSnapshot(world.release.id), olderBefore.release, "the older Release is unchanged");
  assert.deepEqual(await snapshot(oldId), olderBefore.character, "the older Character, sheet and play state are unchanged");
  assert.deepEqual(JSON.parse(JSON.stringify(await getEncounter(enc.id))), olderBefore.encounter, "the older encounter is unchanged");

  const state = {
    releases: { older: world.release.id, core: coreId }, characters: { older: oldId, human: human.id, dwarf: dwarf.id, caster: caster.id, stacker: stacker.id, diversifier: diversifier.id, martialist: martialist.id, healer: healer.id, expertHealer: expertHealer.id }, encounter: enc.id,
    snapshots: { olderRelease: olderBefore.release, coreRelease: await releaseSnapshot(coreId), older: await snapshot(oldId), human: await snapshot(human.id), dwarf: await snapshot(dwarf.id), caster: await snapshot(caster.id), stacker: await snapshot(stacker.id), diversifier: await snapshot(diversifier.id), martialist: await snapshot(martialist.id), healer: await snapshot(healer.id), expertHealer: await snapshot(expertHealer.id), encounter: olderBefore.encounter },
  };
  await writeFile(STATE, JSON.stringify(state, null, 2));
  console.log(JSON.stringify({ stage: "receiver", workspace: "equivalent-Keyword (constructed; not the released Demo workspace)", coreRelease: { id: coreId, versionLabel: core.versionLabel, manifestHash: core.manifestHash }, definitions: bundle.definitions.length, kinds, previewWritesNothing: true, tamperedRefused: true, replayUnchanged: true, human: { armor: human.armor, str: human.str, maximumHp: human.maximumHp, movement: human.movement, skillBenefits: human.skillBenefits, throwDistanceFromBonuses: human.throwDistance?.total ?? null }, dwarf: { armor: dwarf.armor, str: dwarf.str, stoneBuild: dwarf.armor - dwarf.strengthArmor, shielded, wornArmor }, savingThrows, resistances, spells, signatureCapacity, healing, olderUnchanged: true }));
}

/**
 * A workspace whose shared Affinity Alignment Keywords (buff, control, damage, debuff, healing, instant_effect, resistance and
 * the other Strength / Weakness Keywords) are UNCATEGORIZED test-world records (the WO12 world built
 * here, with new ids — not the released Demo records): the candidate pack is a Conflict on preview, install is refused,
 * and nothing is written. P-03 (provisional) accepts only the released Demo records with their provenance.
 */
async function conflict() {
  assert.equal(await prisma.rulesetRelease.count(), 0, "Use a fresh disposable workspace database");
  await preparePlaytestRelease(runId!);
  const bytes = await readFile(PACK);
  const keywordsBefore = await prisma.keywordDefinition.findMany({ orderBy: { canonicalKey: "asc" } });
  const before = await counts();
  const preview = await previewContentPack(bytes);
  assert.equal(preview.state, "Conflict");
  // The message carries the record id; compare without it, in a stable order (the ids are random per run).
  const conflicts = preview.conflicts.map((c) => c.replace(/\[[^\]]*\]/, "[…]")).sort();
  // Every Affinity Alignment Keyword the pack carries (checkpoint 19: each Affinity's Strength and Weakness Keywords) that
  // this world holds uncategorized is a conflict — the seven the Effects carry among them.
  const alignment = new Set((JSON.parse(await readFile(path.join(import.meta.dirname, "../../packages/prowess-game/src/content/core-playtest-v0.1/affinity.json"), "utf8")) as { keywords: Array<{ canonicalKey: string }> }).keywords.map((k) => k.canonicalKey));
  const expected = keywordsBefore.filter((k) => alignment.has(k.canonicalKey)).map((k) => k.canonicalKey).sort();
  for (const k of ["buff", "control", "damage", "debuff", "healing", "instant_effect", "resistance"]) assert(expected.includes(`keyword.${k}`), k);
  assert.deepEqual(conflicts, expected.map((k) => `Conflicting keyword-definitions identity […]: ${k} already exists here with a different Keyword Category`));
  let refused = false;
  try { await installContentPack(bytes, preview.previewFingerprint); } catch { refused = true; }
  assert(refused, "install is refused");
  assert.deepEqual(await counts(), before, "a refused install writes nothing");
  assert.deepEqual(await prisma.keywordDefinition.findMany({ orderBy: { canonicalKey: "asc" } }), keywordsBefore, "the workspace's Keywords are untouched");
  console.log(JSON.stringify({ stage: "conflict", state: preview.state, conflicts: conflicts.length, refused, unchanged: true }));
}

/**
 * RULES-WO2 browser journey (rules-wo2-spells.spec.ts): installs the exported candidate pack into a FRESH workspace
 * database exactly as a receiver does (preview, then install with its fingerprint) and creates one Arcana-Trained Human
 * there. Prints the installed Release and the Character; the spells are then built through the real UI.
 */
/**
 * Checkpoint 19: a GENUINELY FRESH workspace — no Release, no Keyword, no Keyword Category, no Demo — installs the pack and
 * prices Spells that name an Affinity, through its Strength and its Weakness. Before the pack carried each Affinity's
 * Strength and Weakness Keywords, every such Spell was "Cost unresolved" here.
 */
async function fresh() {
  assert.deepEqual([await prisma.rulesetRelease.count(), await prisma.keywordDefinition.count(), await prisma.keywordCategory.count(), await prisma.contentPackReceipt.count()], [0, 0, 0, 0], "Use a genuinely empty workspace database");
  const bytes = await readFile(PACK);
  const preview = await previewContentPack(bytes);
  assert.equal(preview.state, "Ready", JSON.stringify(preview.conflicts));
  assert.equal((await installContentPack(bytes, preview.previewFingerprint)).state, "Installed");
  const coreId = readContentPack(bytes).manifest.release.releaseId;
  const bundle = (await materializeProwessDefinitionsFromRelease(coreId)).bundle;
  // Every Strength and Weakness Keyword of every Affinity in the Release is installed.
  const affinityKeys = new Set(bundle.definitions.filter((d) => d.definitionKind === "AFFINITY").flatMap((d) => { const p = d.payload as unknown as { strengths: Array<{ matchAny: string[] }>; weaknesses: Array<{ matchAny: string[] }> }; return [...p.strengths, ...p.weaknesses].flatMap((x) => x.matchAny); }));
  const installed = new Set((await prisma.keywordDefinition.findMany({ select: { canonicalKey: true } })).map((k) => k.canonicalKey));
  const missing = [...affinityKeys].filter((k) => !installed.has(k));
  assert.deepEqual(missing, [], "every Affinity Strength and Weakness Keyword is installed");
  const pin = (k: string) => { const d = bundle.definitions.find((x) => x.canonicalKey === k)!; return { entityId: d.entityId, entityVersionId: d.entityVersionId, canonicalKey: d.canonicalKey, definitionKind: d.definitionKind, systemFamily: d.systemFamily }; };
  const arcanaE = bundle.definitions.find((d) => d.canonicalKey === "skill.arcana")!;
  // An Arcana-Expert caster (Level 3), Enhancement Trained, fresh per Spell (Signature capacity).
  const caster = async () => {
    const who = await coreCharacter(coreId, "ancestry.human", "healer", true, "affinity.enhancement");
    for (const [stat, up] of [["PER", false], ["PRO", true]] as const) {
      const row = await prisma.character.findUniqueOrThrow({ where: { id: who.id } });
      await advanceCharacter(who.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: up ? [{ action: "UPGRADE", skill: { entityId: arcanaE.entityId, entityVersionId: arcanaE.entityVersionId } }] : [], affinityChoice: null } });
    }
    return who;
  };
  const price = async (name: string, authority: string, effect: string, parameters: Record<string, unknown>, duration: string, durationParameters: Record<string, unknown> = {}) => {
    const who = await caster();
    const created = await createCharacterSignatureSpell(who.id, { name });
    const draft = { schemaVersion: 1, concept: { name, description: "", visualDescription: "", notes: "", narrativeTags: [] }, authority, affinity: pin("affinity.enhancement"), targeting: { definition: pin("spell.targeting.single_target"), parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pin(effect), parameters }], effectChain: null, traits: [], duration: { definition: pin(duration), parameters: durationParameters }, castingConditions: [], constructionOptions: { effectSlotsTradedForTraits: 0 }, additionalAffinityTraits: [] };
    const saved = await updateCharacterSignatureSpellDraft(who.id, created.spell.id, { expectedVersion: created.spell.lockVersion, draft });
    const done = await finalizeCharacterSignatureSpell(who.id, created.spell.id, { expectedVersion: saved.spell.lockVersion });
    const view = JSON.parse(JSON.stringify(await getCharacterSignatureSpell(who.id, done.spell.id))).spell as { status: string; current: { evaluation: { cost: { finalMpCost: number; baseMp: number; netPercent: number; percentages: Array<{ source: string; percent: number; applied: boolean }> } } } };
    assert.equal(view.status, "ACTIVE", name);
    const c = view.current.evaluation.cost;
    return { baseMp: c.baseMp, netPercent: c.netPercent, finalMp: c.finalMpCost, sources: c.percentages.filter((x) => x.applied && x.percent !== 0).map((x) => x.source).sort() };
  };
  // Strength: Armor Reinforcement (Buff) through Enhancement, Combat: (6 + 3 + 10) × 90% = 17.1 → 17.
  const strength = await price("Stone Skin", "AFFINITY_AUTHORITY", "spell.effect.armor_reinforcement", {}, "spell.duration.combat");
  assert.deepEqual([strength.baseMp, strength.netPercent, strength.finalMp, strength.sources], [19, 90, 17, ["AFFINITY_STRENGTH"]], JSON.stringify(strength));
  // Weakness: Stun (Control) naming Enhancement under Arcane Authority: (18 + 3) × 110% = 23.1 → 23.
  const weakness = await price("Thunderclap Mind", "ARCANE_AUTHORITY", "spell.effect.stun", { save: "RES" }, "spell.duration.rounds", { rounds: 1 });
  assert.deepEqual([weakness.baseMp, weakness.netPercent, weakness.finalMp, weakness.sources], [21, 110, 23, ["AFFINITY_WEAKNESS"]], JSON.stringify(weakness));
  console.log(JSON.stringify({ stage: "fresh", emptyBefore: true, installed: true, affinityKeywords: affinityKeys.size, strength, weakness }));
}

async function e2eInstall() {
  assert.equal(await prisma.rulesetRelease.count(), 0, "Use a fresh disposable workspace database");
  const bytes = await readFile(PACK);
  const preview = await previewContentPack(bytes);
  assert.equal(preview.state, "Ready", JSON.stringify(preview.conflicts));
  assert.equal((await installContentPack(bytes, preview.previewFingerprint)).state, "Installed");
  const coreId = readContentPack(bytes).manifest.release.releaseId;
  const caster = await coreCharacter(coreId, "ancestry.human", true);
  const pro = (await getCharacterSheet(caster.id)).mechanics.stats.find((x) => x.stat === "PRO")!.total;
  // W2-G05 journeys: a saved Draft (completed through the UI, which then asks for its Saving Throw choices) and a Level 2
  // Character (advanced to Level 3 through the UI with a Skill advancement, which then asks for the new choice).
  const draft = (await coreCharacter(coreId, "ancestry.dwarf", false, false)) as unknown as { id: string };
  const advancer = await coreCharacter(coreId, "ancestry.human");
  const c = await prisma.character.findUniqueOrThrow({ where: { id: advancer.id } });
  await advanceCharacter(advancer.id, { expectedLockVersion: c.lockVersion, choices: { statAllocations: { PER: 1 }, skillAdvancements: [], affinityChoice: null } });
  // B3 Healing (W2-G17): a Medicine-Trained Human with Arcana advanced to Expert (Level 3), for the Healing Spell journey.
  const healer = await coreCharacter(coreId, "ancestry.human", "healer");
  const bundleE = (await materializeProwessDefinitionsFromRelease(coreId)).bundle;
  const arcanaE = bundleE.definitions.find((d) => d.canonicalKey === "skill.arcana")!;
  for (const [stat, up] of [["PER", false], ["PRO", true]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: healer.id } });
    await advanceCharacter(healer.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: up ? [{ action: "UPGRADE", skill: { entityId: arcanaE.entityId, entityVersionId: arcanaE.entityVersionId } }] : [], affinityChoice: null } });
  }
  // W2-G17: an Arcana Expert / Medicine Expert healer (Medicine advanced at Level 5) for the two-reduction journey.
  const expertHealer = await coreCharacter(coreId, "ancestry.human", "healer");
  const medicineE = bundleE.definitions.find((d) => d.canonicalKey === "skill.medicine")!;
  for (const [stat, skill] of [["PER", null], ["PRO", arcanaE], ["CON", null], ["RES", medicineE]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: expertHealer.id } });
    await advanceCharacter(expertHealer.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: skill === null ? [] : [{ action: "UPGRADE", skill: { entityId: skill.entityId, entityVersionId: skill.entityVersionId } }], affinityChoice: null } });
  }
  // Checkpoint 18: an Arcana-Expert caster (Level 3, Enhancement Trained) with free Signature capacity for the Debuff journey.
  const debuffer = await coreCharacter(coreId, "ancestry.human", "healer", true, "affinity.enhancement");
  for (const [stat, up] of [["PER", false], ["PRO", true]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: debuffer.id } });
    await advanceCharacter(debuffer.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: up ? [{ action: "UPGRADE", skill: { entityId: arcanaE.entityId, entityVersionId: arcanaE.entityVersionId } }] : [], affinityChoice: null } });
  }
  // checkpoint 19: a second Arcana-Expert, Enhancement-Trained caster for the Buff (its own Signature capacity).
  const buffer = await coreCharacter(coreId, "ancestry.human", "healer", true, "affinity.enhancement");
  for (const [stat, up] of [["PER", false], ["PRO", true]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: buffer.id } });
    await advanceCharacter(buffer.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: up ? [{ action: "UPGRADE", skill: { entityId: arcanaE.entityId, entityVersionId: arcanaE.entityVersionId } }] : [], affinityChoice: null } });
  }
  // Checkpoint 22 (W2-C15): a Martial Expert Human with the Long Blade for the Signature Maneuver journey.
  const martialistE = await coreCharacter(coreId, "ancestry.human");
  const martialE = bundleE.definitions.find((d) => d.canonicalKey === "skill.martial")!;
  for (const [stat, up] of [["PER", false], ["CON", true]] as const) {
    const row = await prisma.character.findUniqueOrThrow({ where: { id: martialistE.id } });
    await advanceCharacter(martialistE.id, { expectedLockVersion: row.lockVersion, choices: { statAllocations: { [stat]: 1 }, skillAdvancements: up ? [{ action: "UPGRADE", skill: { entityId: martialE.entityId, entityVersionId: martialE.entityVersionId } }] : [], affinityChoice: null } });
  }
  const mwE = await getCharacterWeapons(martialistE.id);
  const bladeE = mwE.options.find((w) => w.weapon.canonicalKey === "weapon.long_blade")!;
  await updateCharacterWeaponLoadout(martialistE.id, { expectedVersion: mwE.loadout.version, mainHand: { entityId: bladeE.weapon.entityId, entityVersionId: bladeE.weapon.entityVersionId }, mainHandGrip: "ONE_HANDED", offHand: null });
  console.log(JSON.stringify({ stage: "e2e-install", releaseId: coreId, casterId: caster.id, martialistId: martialistE.id, draftId: draft.id, advancerId: advancer.id, healerId: healer.id, expertHealerId: expertHealer.id, debufferId: debuffer.id, bufferId: buffer.id, pro, archiveSha256: readContentPack(bytes).archiveSha256 }));
}

async function resume() {
  const state = JSON.parse(await readFile(STATE, "utf8")) as { releases: { older: string; core: string }; characters: { older: string; human: string; dwarf: string; caster: string; stacker: string; diversifier: string; martialist: string; healer: string; expertHealer: string }; encounter: string; snapshots: Record<string, unknown> };
  const before = await counts();
  assert.deepEqual(await releaseSnapshot(state.releases.older), state.snapshots.olderRelease, "the older Release reads identically");
  assert.deepEqual(await releaseSnapshot(state.releases.core), state.snapshots.coreRelease, "the Core Playtest Release reads identically");
  for (const k of ["older", "human", "dwarf", "caster", "stacker", "diversifier", "martialist", "healer", "expertHealer"] as const) assert.deepEqual(await snapshot(state.characters[k]), state.snapshots[k], `the ${k} Character reads identically`);
  assert.deepEqual(JSON.parse(JSON.stringify(await getEncounter(state.encounter))), state.snapshots.encounter, "the encounter reads identically");
  assert.deepEqual(await counts(), before, "reading writes nothing");
  console.log(JSON.stringify({ stage: "resume", database: new URL(process.env.DATABASE_URL!).pathname.slice(1), unchanged: true }));
}

try {
  if (role === "export") await exportPack();
  else if (role === "receiver") await receiver();
  else if (role === "resume") await resume();
  else if (role === "e2e-install") await e2eInstall();
  else if (role === "conflict") await conflict();
  else if (role === "fresh") await fresh();
  else throw new Error(`unknown role ${role}`);
} finally {
  await prisma.$disconnect();
}
