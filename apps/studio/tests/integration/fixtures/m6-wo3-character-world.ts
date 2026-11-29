/**
 * PAS-10 M6-WO3 Studio API fixture — a published, Character-Creation-capable Release built through the ordinary public
 * @prowess/db services (Entities, approved revisions, Manifest, Canon Policy, ChangeSet, publication). Studio never
 * imports the M5 domain package: the canonical Core Playtest core / runtime Definitions and executable Affinities are
 * read from their JSON content files (stored under test-only canonical keys), Definition families and EntityTypes come
 * from the server's authoring catalog, and the character content (Creation Rule, five Skills, the "Orcani" Ancestry) is
 * TEST-ONLY data identical to packages/prowess-game/src/testing/character-fixtures.ts. Never game canon.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  approveChangeSet,
  approveRuleset,
  createCanonPolicy,
  createChangeSet,
  createEntity,
  createEntityVersion,
  createRuleset,
  createRulesetManifest,
  getAuthoringCatalog,
  prisma,
  publishRulesetRelease,
  submitChangeSetForReview,
  submitRulesetForReview,
  transitionEntityVersionStatus,
} from "@prowess/db";

const CONTENT = path.resolve(__dirname, "../../../../../packages/prowess-game/src/content/core-playtest-v0.1");
type Row = { canonicalKey: string; definitionKind: string; schemaVersion?: number; payload: unknown };
const rows = (file: string) => (JSON.parse(readFileSync(path.join(CONTENT, file), "utf8")) as { definitions: Row[] }).definitions;
const SOURCE = { locators: ["s20"], conflicts: [] };
export const SKILL_KEYS = ["test.m6wo3.skill.athletics", "test.m6wo3.skill.survival", "test.m6wo3.skill.stealth", "test.m6wo3.skill.arcana", "test.m6wo3.skill.perception"] as const;
export const RULE_KEY = "test.m6wo3.character_creation_rule";
export const ANCESTRY_KEY = "test.m6wo3.ancestry.orcani";

export interface Pin {
  entityId: string;
  entityVersionId: string;
  canonicalKey: string;
  definitionKind: string;
  systemFamily: string;
}
export interface CharacterWorld {
  readonly rulesetId: string;
  readonly policyId: string;
  readonly release: { id: string; manifestId: string; releaseNumber: number };
  readonly pins: Map<string, Pin>;
}

async function kinds(): Promise<Map<string, { family: string; entityType: string }>> {
  const catalog = await getAuthoringCatalog();
  return new Map(catalog.kinds.map((k) => [k.definitionKind, { family: k.systemFamily, entityType: k.allowedEntityTypes[0] as string }]));
}
async function approvedVersion(entityId: string, displayName: string, structuredData: object) {
  const v = await createEntityVersion(entityId, { displayName, structuredData, shortDescription: `${displayName} — test fixture` });
  await transitionEntityVersionStatus(v.id, "IN_REVIEW");
  return transitionEntityVersionStatus(v.id, "APPROVED");
}
const ancestryPayload = (pins: Map<string, Pin>, baseHp = 10) => ({
  baseHp,
  baseMp: 4,
  statGrants: [
    { grantKey: "orcani_strength", kind: "FIXED", stat: "STR", amount: 2 },
    { grantKey: "orcani_versatility", kind: "CHOOSE_DISTINCT", count: 2, amount: 1, allowedStats: ["AGI", "CON", "PER", "RES", "PRO"] },
  ],
  skillGrants: [{ grantKey: "orcani_upbringing", rankKey: "TRAINED", selectionKind: "CHOOSE_FROM", count: 1, options: [pins.get("test.m6wo3.skill.athletics"), pins.get("test.m6wo3.skill.survival")] }],
  source: SOURCE,
});

/** Seeds and publishes Release 1 under `prefix`. */
/** The playtest advancement cadence (Levels 2–10) as a TEST Character Advancement Rule payload (M6-WO4). */
export const ADVANCEMENT_RULE_KEY = "test.m6wo4.advancement_rule";
export const advancementRulePayload = (statPoints: (level: number) => number = (l) => (l === 10 ? 2 : 1)) => ({
  levels: [2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) => ({ level, statPoints: statPoints(level), skillAdvancements: [3, 5, 6, 8, 9, 10].includes(level) ? 1 : 0 })),
  source: { locators: ["s159"], conflicts: [] },
});

/** M6-WO6: replaces every `{ "$ref": "<content key>" }` of a content payload with this world's exact pin. */
export function resolveContentRefs(value: unknown, pins: Map<string, Pin>): unknown {
  if (Array.isArray(value)) return value.map((v) => resolveContentRefs(v, pins));
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 1 && keys[0] === "$ref") {
      const p = pins.get(record.$ref as string);
      if (p === undefined) throw new Error(`no pin for ${String(record.$ref)}`);
      return { entityId: p.entityId, entityVersionId: p.entityVersionId, canonicalKey: p.canonicalKey, definitionKind: p.definitionKind, systemFamily: p.systemFamily };
    }
    return Object.fromEntries(keys.map((k) => [k, resolveContentRefs(record[k], pins)]));
  }
  return value;
}
/** M6-WO6: the approved baseline Weapon catalog content file (source data, read as JSON — never a runtime constant). */
export const weaponRows = () => (JSON.parse(readFileSync(path.join(CONTENT, "weapons.json"), "utf8")) as { definitions: (Row & { displayName: string })[] }).definitions;

/** M6-WO7: the M5 Spell test components (packages/prowess-game/src/testing/m6-wo7-spell-world.json; test content, never canon). */
const SPELL_WORLD = path.resolve(__dirname, "../../../../../packages/prowess-game/src/testing/m6-wo7-spell-world.json");
export const spellWorld = () => JSON.parse(readFileSync(SPELL_WORLD, "utf8")) as { keywords: string[]; definitions: Array<Row & { schemaVersion: number }> };

const MANEUVER_WORLD = path.resolve(__dirname, "../../../../../packages/prowess-game/src/testing/m6-wo8-maneuver-world.json");
export const maneuverWorld = () => JSON.parse(readFileSync(MANEUVER_WORLD, "utf8")) as ReturnType<typeof spellWorld>;

export async function seedCharacterWorld(prefix: string, label = "R1", options: { advancement?: boolean; weapons?: boolean; spells?: boolean; maneuvers?: boolean } = {}): Promise<CharacterWorld> {
  const k = await kinds();
  const tag = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const pins = new Map<string, Pin>();
  const stored = (kind: string, schemaVersion: number, payload: unknown) => ({ prowessDefinition: { schemaVersion, systemFamily: k.get(kind)!.family, definitionKind: kind, payload } });
  const add = async (contentKey: string, kind: string, schemaVersion: number, payload: unknown, displayName = contentKey) => {
    const canonicalKey = `${prefix}.${contentKey.replace(/\./g, "_")}_${tag}`;
    const e = await createEntity({ entityType: k.get(kind)!.entityType, canonicalKey });
    const v = await approvedVersion(e.id, displayName, stored(kind, schemaVersion, payload));
    pins.set(contentKey, { entityId: e.id, entityVersionId: v.id, canonicalKey, definitionKind: kind, systemFamily: k.get(kind)!.family });
  };
  for (const d of [...rows("core-resolution.json"), ...rows("runtime-resources.json"), ...rows("affinity.json")]) await add(d.canonicalKey, d.definitionKind, d.schemaVersion ?? 1, d.payload);
  await add(RULE_KEY, "CHARACTER_CREATION_RULE", 1, { startingLevel: 1, statPointBudget: 15, freeTrainedSkillCount: 2, startingSkillRankKey: "TRAINED", requiredAncestryCount: 1, requiredPrimaryAffinityCount: 1, source: SOURCE });
  for (const s of SKILL_KEYS) await add(s, "SKILL", 1, { ladderKey: "SKILL", source: SOURCE });
  await add(ANCESTRY_KEY, "ANCESTRY", 1, ancestryPayload(pins));
  if (options.advancement === true) {
    // M6-WO4: the advancement rule, the canonical Ability Construction Rule (Skills renamed to this world's test-scoped
    // Arcana / Martial Skills) and one component whose structured prerequisite is Arcana EXPERT.
    await add(ADVANCEMENT_RULE_KEY, "CHARACTER_ADVANCEMENT_RULE", 1, advancementRulePayload());
    for (const k of ["skill.arcana", "skill.martial"]) await add(k, "SKILL", 1, { ladderKey: "SKILL", source: SOURCE });
    // `spells: true` (M6-WO7) pins the CURRENT construction rule (WO9 … WO13 policies) the Spell engine reads.
    const ruleSource = options.maneuvers === true ? maneuverWorld().definitions.find(d => d.definitionKind === "ABILITY_CONSTRUCTION_RULE")!.payload : options.spells === true ? spellWorld().definitions.find((d) => d.definitionKind === "ABILITY_CONSTRUCTION_RULE")!.payload : rows("ability-construction.json")[0]!.payload;
    const rule = JSON.parse(JSON.stringify(ruleSource)) as { spell: { arcaneAuthority: { skillKey: string } }; maneuver: { martial: { skillKey: string } }; effectExecutionPolicy?: { martialSkillKey: string } };
    rule.spell.arcaneAuthority.skillKey = pins.get("skill.arcana")!.canonicalKey;
    rule.maneuver.martial.skillKey = pins.get("skill.martial")!.canonicalKey;
    if (rule.effectExecutionPolicy !== undefined) rule.effectExecutionPolicy.martialSkillKey = pins.get("skill.martial")!.canonicalKey;
    await add("construction.ability_rules", "ABILITY_CONSTRUCTION_RULE", 1, rule);
    await add("test.m6wo4.effect.expert_lore", "SPELL_EFFECT", 1, {
      effectFamily: "UTILITY",
      resolution: { mode: "SAVING_THROW", data: { authored: true } },
      outcomes: [{ outcomeKey: "on-fail", data: { authored: true } }],
      rules: { construction: { prerequisites: [{ prerequisiteKey: "ARCANA_EXPERT", kind: "SKILL_RANK_AT_LEAST", skillKey: pins.get("skill.arcana")!.canonicalKey, minimumRank: "EXPERT" }] } },
    });
  }

  // M6-WO7: every Spell component of the M5 Spell test fixture, refs resolved to this world's pins and Skill keys to its
  // test-scoped Skills, plus the M1 Keywords they author (needs `advancement: true`).
  if (options.spells === true) {
    const world = spellWorld();
    for (const key of world.keywords) await prisma.keywordDefinition.upsert({ where: { canonicalKey: key }, create: { canonicalKey: key, name: key.replace(/^keyword\./, "").replaceAll("_", " ") }, update: {} });
    const skills: Record<string, string> = { "skill.arcana": pins.get("skill.arcana")!.canonicalKey, "skill.martial": pins.get("skill.martial")!.canonicalKey };
    const rekey = (v: unknown): unknown => (Array.isArray(v) ? v.map(rekey) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([key, x]) => [key, key === "skillKey" && typeof x === "string" ? (skills[x] ?? x) : rekey(x)])) : v);
    for (const d of world.definitions.filter((x) => x.definitionKind !== "ABILITY_CONSTRUCTION_RULE")) await add(d.canonicalKey, d.definitionKind, d.schemaVersion, rekey(resolveContentRefs(d.payload, pins)));
  }

  // M6-WO6: the approved baseline Weapon catalog — Equipment Traits, Attacks, then Weapons (exact refs to this world's pins).
  if (options.weapons === true) {
    for (const kind of ["EQUIPMENT_TRAIT", "ATTACK", "WEAPON"]) for (const d of weaponRows().filter((x) => x.definitionKind === kind)) await add(d.canonicalKey, kind, 1, resolveContentRefs(d.payload, pins), d.displayName);
  }

  if (options.maneuvers === true) {
    const world = maneuverWorld();
    for (const key of world.keywords) await prisma.keywordDefinition.upsert({ where: { canonicalKey: key }, create: { canonicalKey: key, name: key.replace(/^keyword\./, "").replaceAll("_", " ") }, update: {} });
    for (const kind of ["SKILL", "MANEUVER_TARGETING", "MANEUVER_EFFECT", "MANEUVER_TRAIT", "MANEUVER_DURATION", "MANEUVER_CONDITION", "MANEUVER_FOUNDATION"]) for (const d of world.definitions.filter(d => d.definitionKind === kind)) {
      const skills: Record<string, string> = { "skill.arcana": pins.get("skill.arcana")!.canonicalKey, "skill.martial": pins.get("skill.martial")!.canonicalKey, ...(pins.has("test.wo8.skill.performance") ? { "test.wo8.skill.performance": pins.get("test.wo8.skill.performance")!.canonicalKey } : {}) };
      const rekey = (v: unknown): unknown => Array.isArray(v) ? v.map(rekey) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([key, x]) => [key, key === "skillKey" && typeof x === "string" ? skills[x] ?? x : rekey(x)])) : v;
      await add(d.canonicalKey, d.definitionKind, d.schemaVersion, rekey(resolveContentRefs(d.payload, pins)));
    }
  }

  const r = await createRuleset({ canonicalKey: `${prefix}.ruleset_${tag}`, name: `M6-WO3 API ${tag}`, channel: "CORE_PLAYTEST", versionLabel: label });
  await submitRulesetForReview(r.id);
  await approveRuleset(r.id);
  const policy = await createCanonPolicy(r.id, { name: `P ${tag}`, authorities: [] });
  const m = await createRulesetManifest(r.id, { entries: [...pins.values()].map((p) => ({ entityId: p.entityId, entityVersionId: p.entityVersionId })) });
  const release = await publishRulesetRelease({ rulesetId: r.id, baseManifestId: m.id, canonPolicyId: policy.id, versionLabel: label });
  return { rulesetId: r.id, policyId: policy.id, release: { id: release.id, manifestId: release.manifestId, releaseNumber: release.releaseNumber }, pins };
}

export const selOf = (pins: Map<string, Pin>, contentKey: string) => {
  const p = pins.get(contentKey)!;
  return { entityId: p.entityId, entityVersionId: p.entityVersionId };
};

/** The worked Orcani Character's creation choices against `pins`. */
export function workedChoices(pins: Map<string, Pin>) {
  return {
    ancestry: selOf(pins, ANCESTRY_KEY),
    ancestryStatChoices: [
      { grantKey: "orcani_versatility", stat: "AGI" },
      { grantKey: "orcani_versatility", stat: "PRO" },
    ],
    statAllocations: { STR: 3, AGI: 3, CON: 3, PER: 2, RES: 2, PRO: 2 },
    skills: [
      { skill: selOf(pins, "test.m6wo3.skill.athletics"), sourceKind: "ANCESTRY", sourceGrantKey: "orcani_upbringing" as string | null },
      { skill: selOf(pins, "test.m6wo3.skill.stealth"), sourceKind: "FREE", sourceGrantKey: null as string | null },
      { skill: selOf(pins, "test.m6wo3.skill.arcana"), sourceKind: "FREE", sourceGrantKey: null as string | null },
    ],
    primaryAffinity: selOf(pins, "affinity.evocation"),
  };
}

/** Publishes the next Release with NEW approved revisions of the given content keys (Ancestry revision: Base HP 12). */
export async function publishNextRelease(world: CharacterWorld, contentKeys: readonly string[], label: string, overrides: Readonly<Record<string, unknown>> = {}): Promise<CharacterWorld> {
  const pins = new Map(world.pins);
  const operations = [];
  const ordered = [...contentKeys].sort((a, b) => (a === ANCESTRY_KEY ? 1 : b === ANCESTRY_KEY ? -1 : 0));
  for (const key of ordered) {
    const old = pins.get(key)!;
    const current = await prisma.entityVersion.findUniqueOrThrow({ where: { id: old.entityVersionId } });
    const data = current.structuredData as { prowessDefinition: { schemaVersion: number; systemFamily: string; definitionKind: string; payload: unknown } };
    // An override may be a function of the new Release's pins (M6-WO6: a revised Weapon naming its revised Attack).
    const override = typeof overrides[key] === "function" ? (overrides[key] as (p: Map<string, Pin>) => unknown)(pins) : overrides[key];
    const payload = override ?? (key === ANCESTRY_KEY ? ancestryPayload(pins, 12) : data.prowessDefinition.payload);
    const v = await approvedVersion(old.entityId, `${current.displayName} (revised)`, { prowessDefinition: { ...data.prowessDefinition, payload } });
    pins.set(key, { ...old, entityVersionId: v.id });
    operations.push({ operationType: "REPLACE_ENTITY_VERSION" as const, targetEntityId: old.entityId, fromEntityVersionId: old.entityVersionId, toEntityVersionId: v.id });
  }
  const cs = await createChangeSet(world.rulesetId, { name: `${label} ${Date.now()}`, operations });
  await submitChangeSetForReview(cs.id);
  await approveChangeSet(cs.id);
  const release = await publishRulesetRelease({ rulesetId: world.rulesetId, baseManifestId: world.release.manifestId, canonPolicyId: world.policyId, changeSetId: cs.id, versionLabel: label });
  return { ...world, release: { id: release.id, manifestId: release.manifestId, releaseNumber: release.releaseNumber }, pins };
}

/** FK-ordered teardown of every Character and world created under `prefix` (lifts the freeze guard for its own rows). */
export async function cleanupCharacterWorlds(prefix: string): Promise<void> {
  const rulesetIds = (await prisma.ruleset.findMany({ where: { canonicalKey: { startsWith: prefix } }, select: { id: true } })).map((r: { id: string }) => r.id);
  const releaseIds = (await prisma.rulesetRelease.findMany({ where: { rulesetId: { in: rulesetIds } }, select: { id: true } })).map((r: { id: string }) => r.id);
  const characterIds = (await prisma.character.findMany({ where: { rulesetReleaseId: { in: releaseIds } }, select: { id: true } })).map((c: { id: string }) => c.id);
  const guards = ["character_stat_allocations", "character_ancestry_stat_choices", "character_skill_ranks"];
  for (const t of guards) await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" DISABLE TRIGGER "${t}_guard"`);
  try {
    await prisma.characterSkillRank.deleteMany({ where: { characterId: { in: characterIds } } });
    await prisma.characterAncestryStatChoice.deleteMany({ where: { characterId: { in: characterIds } } });
    await prisma.characterStatAllocation.deleteMany({ where: { characterId: { in: characterIds } } });
  } finally {
    for (const t of guards) await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" ENABLE TRIGGER "${t}_guard"`);
  }
  // M6-WO4: committed advancement history is append-only (database guard); test teardown lifts it for its own rows.
  const advancementGuards = ["character_advancements", "character_stat_advancements", "character_skill_advancements", "character_affinity_advancement_choices"];
  for (const t of advancementGuards) await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" DISABLE TRIGGER "${t}_guard"`);
  try {
    const advancementIds = (await prisma.characterAdvancement.findMany({ where: { characterId: { in: characterIds } }, select: { id: true } })).map((a: { id: string }) => a.id);
    await prisma.characterStatAdvancement.deleteMany({ where: { advancementId: { in: advancementIds } } });
    await prisma.characterSkillAdvancement.deleteMany({ where: { advancementId: { in: advancementIds } } });
    await prisma.characterAffinityAdvancementChoice.deleteMany({ where: { advancementId: { in: advancementIds } } });
    await prisma.characterAdvancement.deleteMany({ where: { id: { in: advancementIds } } });
  } finally {
    for (const t of advancementGuards) await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" ENABLE TRIGGER "${t}_guard"`);
  }
  // M6-WO10: the append-only play ledger (guard trigger disabled for the deletion only), then the play runtime.
  await prisma.$executeRawUnsafe('ALTER TABLE "character_play_events" DISABLE TRIGGER "character_play_events_append_only"');
  try {
    await prisma.characterPlayEvent.deleteMany({ where: { characterId: { in: characterIds } } });
  } finally {
    await prisma.$executeRawUnsafe('ALTER TABLE "character_play_events" ENABLE TRIGGER "character_play_events_append_only"');
  }
  await prisma.characterPlayRuntime.deleteMany({ where: { characterId: { in: characterIds } } });
  // M6-WO5: sheet state (play state, notes, portrait) references the Character (RESTRICT).
  const sheetWhere = { where: { characterId: { in: characterIds } } };
  await prisma.characterResourceState.deleteMany(sheetWhere);
  await prisma.characterPlayState.deleteMany(sheetWhere);
  await prisma.characterSheetNotes.deleteMany(sheetWhere);
  await prisma.characterPortraitImage.deleteMany(sheetWhere);
  await prisma.characterPortrait.deleteMany(sheetWhere);
  // M6-WO6: the Weapon loadout references the Character and the exact Weapon EntityVersions (RESTRICT).
  await prisma.characterWeaponLoadout.deleteMany(sheetWhere);
  // RULES-WO2 (W2-G10): the worn-armor choice references the Character and the exact ARMOR EntityVersion (RESTRICT).
  await prisma.characterWornArmor.deleteMany(sheetWhere);
  await prisma.characterSavingThrowChoice.deleteMany(sheetWhere); // RULES-WO2 (W2-G05)
  await prisma.characterResistanceChoice.deleteMany(sheetWhere); // RULES-WO2 (W2-G06)
  // M6-WO7: Signature Spell revisions are append-only (database guard); teardown lifts it for its own rows only,
  // removing revisions newest first (each names its predecessor, RESTRICT).
  const abilityIds = (await prisma.characterSignatureAbility.findMany(sheetWhere)).map((a: { id: string }) => a.id);
  if (abilityIds.length > 0) {
    await prisma.characterSignatureAbility.updateMany({ where: { id: { in: abilityIds } }, data: { currentRevisionId: null, currentManeuverRevisionId: null, status: "DRAFT", retiredAt: null } });
    await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_spell_revisions" DISABLE TRIGGER "character_signature_spell_revisions_append_only"');
    try {
      const revisions = await prisma.characterSignatureSpellRevision.findMany({ where: { abilityId: { in: abilityIds } }, select: { id: true }, orderBy: { revisionNumber: "desc" } });
      for (const r of revisions) await prisma.characterSignatureSpellRevision.delete({ where: { id: r.id } });
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_spell_revisions" ENABLE TRIGGER "character_signature_spell_revisions_append_only"');
    }
    await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_maneuver_revisions" DISABLE TRIGGER "character_signature_maneuver_revisions_append_only"');
    try {
      const revisions = await prisma.characterSignatureManeuverRevision.findMany({ where: { abilityId: { in: abilityIds } }, select: { id: true }, orderBy: { revisionNumber: "desc" } });
      for (const r of revisions) await prisma.characterSignatureManeuverRevision.delete({ where: { id: r.id } });
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_maneuver_revisions" ENABLE TRIGGER "character_signature_maneuver_revisions_append_only"');
    }
    await prisma.characterSignatureAbility.deleteMany({ where: { id: { in: abilityIds } } });
  }
  await cleanupEncounters({ releaseIds, characterIds });
  await prisma.character.deleteMany({ where: { id: { in: characterIds } } });
  const inR = { rulesetId: { in: rulesetIds } };
  await prisma.rulesetRelease.deleteMany({ where: inR });
  await prisma.changeSetOperation.deleteMany({ where: inR });
  await prisma.changeSet.deleteMany({ where: inR });
  await prisma.sourceAuthorityRecord.deleteMany({ where: { canonPolicy: inR } });
  await prisma.canonPolicy.deleteMany({ where: inR });
  await prisma.rulesetManifestEntry.deleteMany({ where: { manifest: inR } });
  await prisma.rulesetManifest.updateMany({ where: inR, data: { parentManifestId: null } });
  await prisma.rulesetManifest.deleteMany({ where: inR });
  await prisma.ruleset.deleteMany({ where: { id: { in: rulesetIds } } });
  const entityIds = (await prisma.entity.findMany({ where: { canonicalKey: { startsWith: prefix } }, select: { id: true } })).map((e: { id: string }) => e.id);
  await prisma.entityVersionKeyword.deleteMany({ where: { entityVersion: { entityId: { in: entityIds } } } });
  await prisma.sourceReference.deleteMany({ where: { entityVersion: { entityId: { in: entityIds } } } });
  await prisma.entityVersion.updateMany({ where: { entityId: { in: entityIds } }, data: { parentVersionId: null } });
  await prisma.entityVersion.deleteMany({ where: { entityId: { in: entityIds } } });
  await prisma.entity.deleteMany({ where: { id: { in: entityIds } } });
}

/**
 * M7-WO1 teardown (test database only): encounters prepared on these Releases or naming these Characters. Encounters are
 * never deleted and their history is append-only (database guards); teardown lifts those guards for its own rows only.
 */
export async function cleanupEncounters(scope: { readonly releaseIds?: readonly string[]; readonly characterIds?: readonly string[] }): Promise<void> {
  const ids = (
    await prisma.encounter.findMany({
      where: { OR: [{ rulesetReleaseId: { in: [...(scope.releaseIds ?? [])] } }, { participants: { some: { characterId: { in: [...(scope.characterIds ?? [])] } } } }] },
      select: { id: true },
    })
  ).map((e: { id: string }) => e.id);
  if (ids.length === 0) return;
  const guards: Array<[string, string]> = [["encounter_events", "encounter_events_append_only"], ["encounters", "encounters_no_delete"], ["encounters", "encounters_guard"], ["encounter_sides", "encounter_sides_roster_open"], ["encounter_participants", "encounter_participants_roster_open"]];
  for (const [t, g] of guards) await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" DISABLE TRIGGER "${g}"`);
  try {
    await prisma.encounterEvent.deleteMany({ where: { encounterId: { in: ids } } });
    await prisma.encounterParticipant.deleteMany({ where: { encounterId: { in: ids } } });
    await prisma.encounterSide.deleteMany({ where: { encounterId: { in: ids } } });
    await prisma.encounter.deleteMany({ where: { id: { in: ids } } });
  } finally {
    for (const [t, g] of guards) await prisma.$executeRawUnsafe(`ALTER TABLE "${t}" ENABLE TRIGGER "${g}"`);
  }
}
