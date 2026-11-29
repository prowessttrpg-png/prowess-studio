/**
 * PAS-10 M6-WO3 test fixture — a published, Character-Creation-capable Release built through the ordinary M1 / M2
 * services (Entities, approved revisions, Manifest, Canon Policy, publication). Content: the canonical Core Playtest
 * core / runtime Definitions and the canonical executable Affinities (stored under test-only canonical keys), plus
 * TEST-ONLY character content: a Character Creation Rule, five Skills and the "Orcani" test Ancestry. Never game canon.
 *
 * Shared by the @prowess/db integration suite, the Studio API integration suite and the Playwright flow.
 */
import type { CreateChangeSetOperationInput } from "@prowess/model";
import { PROWESS_DEFINITION_KINDS, type ProwessDefinitionKind, type ProwessDefinitionRef } from "@prowess/game";
import {
  approveChangeSet,
  approveRuleset,
  createCanonPolicy,
  createChangeSet,
  createEntity,
  createEntityVersion,
  createRuleset,
  createRulesetManifest,
  prisma,
  publishRulesetRelease,
  submitChangeSetForReview,
  submitRulesetForReview,
  transitionEntityVersionStatus,
} from "../../src/index";
import { PLAYTEST_DEFINITIONS } from "../../../prowess-game/src/testing/core-fixtures.js";
import { TEST_ANCESTRY_KEY, TEST_RULE_KEY, TEST_SKILL_KEYS, ancestryPayload, creationRulePayload, skillPayload } from "../../../prowess-game/src/testing/character-fixtures.js";
import affinityContent from "../../../prowess-game/src/content/core-playtest-v0.1/affinity.json";
import { ADVANCEMENT_RULE_KEY, advancementRulePayload } from "../../../prowess-game/src/testing/advancement-fixtures.js";
import { CONSTRUCTION_RULE_PAYLOAD } from "../../../prowess-game/src/testing/construction-fixtures.js";
import { effectPayload } from "../../../prowess-game/src/testing/fixtures.js";
import { WEAPON_DEFINITIONS, resolveContentRefs } from "../../../prowess-game/src/testing/weapon-fixtures.js";
import spellWorld from "../../../prowess-game/src/testing/m6-wo7-spell-world.json";
import maneuverWorld from "../../../prowess-game/src/testing/m6-wo8-maneuver-world.json";

export interface Pin {
  entityId: string;
  entityVersionId: string;
  canonicalKey: string;
  definitionKind: ProwessDefinitionKind;
}

const SPELL_WORLD = spellWorld as unknown as { keywords: string[]; definitions: Array<{ canonicalKey: string; definitionKind: ProwessDefinitionKind; schemaVersion: number; payload: Record<string, unknown> }> };
const MANEUVER_WORLD = maneuverWorld as unknown as typeof SPELL_WORLD;
const AFFINITIES = (affinityContent as unknown as { definitions: Array<{ canonicalKey: string; definitionKind: ProwessDefinitionKind; schemaVersion: number; payload: Record<string, unknown> }> }).definitions;

const DISPLAY: Record<string, string> = {
  [TEST_ANCESTRY_KEY]: "Orcani (test)",
  [TEST_RULE_KEY]: "Character Creation Rule (test)",
  "test.m6wo3.skill.athletics": "Athletics (test)",
  "test.m6wo3.skill.survival": "Survival (test)",
  "test.m6wo3.skill.stealth": "Stealth (test)",
  "test.m6wo3.skill.arcana": "Arcana (test)",
  "test.m6wo3.skill.perception": "Perception (test)",
  "affinity.evocation": "Evocation (test)",
};

const stored = (kind: ProwessDefinitionKind, schemaVersion: number, payload: unknown) => ({ prowessDefinition: { schemaVersion, systemFamily: PROWESS_DEFINITION_KINDS[kind].family, definitionKind: kind, payload } });

async function approvedVersion(entityId: string, displayName: string, structuredData: object, extra: { shortDescription?: string; rulesText?: string } = {}) {
  const v = await createEntityVersion(entityId, { displayName, structuredData, ...extra });
  await transitionEntityVersionStatus(v.id, "IN_REVIEW");
  return transitionEntityVersionStatus(v.id, "APPROVED");
}

export interface CharacterReleaseWorld {
  readonly prefix: string;
  readonly rulesetId: string;
  readonly policyId: string;
  readonly release: { id: string; manifestId: string; releaseNumber: number };
  /** Content key (e.g. `affinity.evocation`) → its pin in the CURRENT (latest published) Release of this world. */
  readonly pins: Map<string, Pin>;
  readonly entityIds: string[];
}

/** Seeds and publishes Release 1. Every stored canonical key is `${prefix}.<content key>_<tag>`. */
export async function seedCharacterRelease(prefix: string, label = "R1", options: { characterContent?: boolean; advancement?: boolean; weapons?: boolean; spells?: boolean; maneuvers?: boolean; armor?: boolean; savingThrows?: boolean; resistances?: boolean; signatureSlots?: boolean; rulesetName?: string } = {}): Promise<CharacterReleaseWorld> {
  let progress = 0;
  const tag = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
  const key = (k: string) => `${prefix}.${k.replace(/\./g, "_")}_${tag}`;
  const pins = new Map<string, Pin>();
  const entityIds: string[] = [];
  const add = async (contentKey: string, kind: ProwessDefinitionKind, schemaVersion: number, payload: unknown) => {
    const e = await createEntity({ entityType: PROWESS_DEFINITION_KINDS[kind].entityTypes[0] as string, canonicalKey: key(contentKey) });
    entityIds.push(e.id);
    const v = await approvedVersion(e.id, DISPLAY[contentKey] ?? contentKey, stored(kind, schemaVersion, payload), { shortDescription: `${DISPLAY[contentKey] ?? contentKey} — test fixture` });
    pins.set(contentKey, { entityId: e.id, entityVersionId: v.id, canonicalKey: e.canonicalKey, definitionKind: kind });
    if (options.maneuvers === true && ++progress % 20 === 0) console.info(`WO8 test Release: ${progress} exact Definitions seeded`);
  };
  for (const d of PLAYTEST_DEFINITIONS) await add(d.canonicalKey, d.definitionKind, 1, d.payload);
  for (const d of AFFINITIES) await add(d.canonicalKey, d.definitionKind, d.schemaVersion, d.payload);
  // `characterContent: false` publishes only the core + Affinity content (a Release that is NOT yet Character-Creation
  // capable) so a test can author the character content through the M6-WO1 Compendium authoring services.
  if (options.characterContent !== false) {
    await add(TEST_RULE_KEY, "CHARACTER_CREATION_RULE", 1, creationRulePayload());
    for (const k of TEST_SKILL_KEYS) await add(k, "SKILL", 1, skillPayload());
    await add(TEST_ANCESTRY_KEY, "ANCESTRY", 1, ancestryPayload((k) => refOf(pins, k)));
  }
  // `advancement: true` (M6-WO4): the test Character Advancement Rule (the playtest cadence), the canonical Ability
  // Construction Rule, the two Skills it names and two test components with structured construction prerequisites.
  if (options.advancement === true) {
    await add(ADVANCEMENT_RULE_KEY, "CHARACTER_ADVANCEMENT_RULE", 1, advancementRulePayload());
    for (const k of ["skill.arcana", "skill.martial"]) await add(k, "SKILL", 1, skillPayload());
    // Skills are identified by their exact canonical key in M5 construction content; the stored keys are test-scoped.
    const arcana = pins.get("skill.arcana")!.canonicalKey;
    const martial = pins.get("skill.martial")!.canonicalKey;
    // `spells: true` (M6-WO7) pins the CURRENT construction rule (WO9 … WO13 policies) the Spell engine reads.
    const ruleSource = options.maneuvers === true ? MANEUVER_WORLD.definitions.find(d => d.definitionKind === "ABILITY_CONSTRUCTION_RULE")!.payload : options.spells === true ? (SPELL_WORLD.definitions.find((d) => d.definitionKind === "ABILITY_CONSTRUCTION_RULE")!.payload as object) : CONSTRUCTION_RULE_PAYLOAD;
    const rule = JSON.parse(JSON.stringify(ruleSource)) as { spell: { arcaneAuthority: { skillKey: string } }; maneuver: { martial: { skillKey: string } } };
    rule.spell.arcaneAuthority.skillKey = arcana;
    rule.maneuver.martial.skillKey = martial;
    if (options.spells === true || options.maneuvers === true) (rule as unknown as { effectExecutionPolicy: { martialSkillKey: string } }).effectExecutionPolicy.martialSkillKey = martial;
    await add("construction.ability_rules", "ABILITY_CONSTRUCTION_RULE", 1, rule);
    const construction = (prerequisites: unknown[]) => ({ rules: { construction: { prerequisites } } });
    await add("test.m6wo4.effect.expert_lore", "SPELL_EFFECT", 1, effectPayload("UTILITY", construction([{ prerequisiteKey: "ARCANA_EXPERT", kind: "SKILL_RANK_AT_LEAST", skillKey: arcana, minimumRank: "EXPERT" }])));
    await add("test.m6wo4.effect.evocation_trained", "SPELL_EFFECT", 1, effectPayload("DAMAGE", construction([{ prerequisiteKey: "EVOCATION_TRAINED", kind: "AFFINITY_RANK_AT_LEAST", affinity: refOf(pins, "affinity.evocation"), minimumRank: "TRAINED" }])));
  }

  // `spells: true` (M6-WO7): every Spell component of the M5 Spell fixture (Targeting, Effects, Traits, Durations, Casting
  // Conditions — test content, never canon), references resolved to this Release's exact pins and Skill keys to its
  // test-scoped Skills, plus the M1 Keywords they author (needs `advancement: true`).
  if (options.spells === true) {
    for (const k of SPELL_WORLD.keywords) await prisma.keywordDefinition.upsert({ where: { canonicalKey: k }, create: { canonicalKey: k, name: k.replace(/^keyword\./, "").replaceAll("_", " ") }, update: {} });
    const skills: Record<string, string> = { "skill.arcana": pins.get("skill.arcana")!.canonicalKey, "skill.martial": pins.get("skill.martial")!.canonicalKey };
    const rekey = (v: unknown): unknown => (Array.isArray(v) ? v.map(rekey) : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "skillKey" && typeof x === "string" ? (skills[x] ?? x) : rekey(x)])) : v);
    for (const d of SPELL_WORLD.definitions.filter((x) => x.definitionKind !== "ABILITY_CONSTRUCTION_RULE")) await add(d.canonicalKey, d.definitionKind, d.schemaVersion, rekey(resolveContentRefs(d.payload, (k) => refOf(pins, k))));
  }

  // `weapons: true` (M6-WO6): the approved baseline Weapon catalog (content file), in dependency order — Equipment Traits,
  // Attacks, then Weapons — each reference resolved to the exact revision this Release pins (needs `advancement: true`
  // for the Martial Skill named by the construction rule).
  if (options.weapons === true) {
    for (const kind of ["EQUIPMENT_TRAIT", "ATTACK", "WEAPON"] as const)
      for (const d of WEAPON_DEFINITIONS.filter((x) => x.definitionKind === kind)) {
        DISPLAY[d.canonicalKey] = d.displayName;
        await add(d.canonicalKey, d.definitionKind, 1, resolveContentRefs(d.payload, (k) => refOf(pins, k)));
      }
  }

  // RULES-WO2 (W2-G10) `armor: true`: three ARMOR Definitions (version 1) — Light, Heavy (STR 3, cap 1, −5 ft,
  // Stealth Disadvantage) and one no test Character can wear (STR 99).
  if (options.armor === true) {
    const armor = (armorKey: string, p: Record<string, unknown>) => ({ armorKey, category: "LIGHT", armorValue: 1, strengthRequirement: null, maxAgiForDodge: null, movementPenaltyFeet: 0, stealth: "NORMAL", notes: [], source: { locators: ["s553"], conflicts: [] }, ...p });
    for (const [k, name, payload] of [
      ["armor.test_coat", "Test Coat", armor("TEST_COAT", { armorValue: 2 })],
      ["armor.test_plate", "Test Plate", armor("TEST_PLATE", { category: "HEAVY", armorValue: 6, strengthRequirement: 3, maxAgiForDodge: 1, movementPenaltyFeet: 5, stealth: "DISADVANTAGE" })],
      ["armor.test_titan", "Test Titan Plate", armor("TEST_TITAN", { category: "HEAVY", armorValue: 8, strengthRequirement: 99, maxAgiForDodge: 0, movementPenaltyFeet: 10, stealth: "DISADVANTAGE" })],
    ] as const) {
      DISPLAY[k] = name;
      await add(k, "ARMOR", 1, payload);
    }
  }

  // RULES-WO2 (W2-G05) `savingThrows: true`: three version-2 Athletics benefits with Saving Throw bonuses — Trained:
  // choose +1 to STR / CON / AGI; Trained: a fixed +1 to PER; Expert (not reached by the worked Character): choose again.
  if (options.savingThrows === true) {
    const benefit = (benefitKey: string, rank: string, saves: Record<string, unknown>[]) => ({ benefitKey, skill: refOf(pins, "test.m6wo3.skill.athletics"), minimumRankKey: rank, contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Test Saving Throw bonus.", source: { locators: ["s225"], conflicts: [] }, bonuses: [], savingThrowBonuses: saves });
    for (const [k, name, payload] of [
      ["benefit.test_athletics_save", "Test Athletic Save", benefit("TEST_ATHLETIC_SAVE", "TRAINED", [{ bonusKey: "save", amount: 1, stats: ["STR", "CON", "AGI"] }])],
      ["benefit.test_alert_save", "Test Alert Save", benefit("TEST_ALERT_SAVE", "TRAINED", [{ bonusKey: "perception_save", amount: 1, stats: ["PER"] }])],
      ["benefit.test_expert_save", "Test Expert Save", benefit("TEST_EXPERT_SAVE", "EXPERT", [{ bonusKey: "save", amount: 1, stats: ["STR", "CON", "AGI"] }])],
    ] as const) {
      DISPLAY[k] = name;
      await add(k, "SKILL_BENEFIT", 2, payload);
    }
  }

  // RULES-WO2 (W2-G06) `resistances: true`: two TRAINED Athletics benefits, each "Resistance 1 to one Damage Type of your
  // choice" (so the same type stacks and another diversifies), and one EXPERT benefit the worked Character does not reach.
  if (options.resistances === true) {
    const ANY = ["SLASHING", "PIERCING", "BLUDGEONING", "FIRE", "ENERGY", "SHOCK", "ELEMENTAL"];
    const benefit = (benefitKey: string, rank: string) => ({ benefitKey, skill: refOf(pins, "test.m6wo3.skill.athletics"), minimumRankKey: rank, contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Test Resistance.", source: { locators: ["s408"], conflicts: [] }, bonuses: [], resistanceChoices: [{ choiceKey: "resistance", amount: 1, damageTypes: ANY }] });
    for (const [k, name, payload] of [
      ["benefit.test_resist_one", "Test Resistance One", benefit("TEST_RESIST_ONE", "TRAINED")],
      ["benefit.test_resist_two", "Test Resistance Two", benefit("TEST_RESIST_TWO", "TRAINED")],
      ["benefit.test_resist_expert", "Test Resistance Expert", benefit("TEST_RESIST_EXPERT", "EXPERT")],
    ] as const) {
      DISPLAY[k] = name;
      await add(k, "SKILL_BENEFIT", 2, payload);
    }
  }

  // RULES-WO2 (W2-G14) `signatureSlots: true` (with `maneuvers: true`): version-2 benefits granting typed Signature slots —
  // Spell-only (Arcana Trained), Maneuver-only (Martial Trained), flexible (Athletics Trained) — and a Power adjustment
  // (Martial Expert, "–1 Power Rating (min 2)"), each beside the Release's shared Signature capacity.
  if (options.signatureSlots === true) {
    const benefit = (benefitKey: string, skillKey: string, rank: string, extra: Record<string, unknown>) => ({ benefitKey, skill: refOf(pins, skillKey), minimumRankKey: rank, contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Test Signature benefit.", source: { locators: ["s188"], conflicts: [] }, bonuses: [], ...extra });
    for (const [k, name, payload] of [
      ["benefit.test_sig_spell", "Test Signature Spell", benefit("TEST_SIG_SPELL", "skill.arcana", "TRAINED", { signatureSlots: [{ slotKey: "signature_spell", amount: 1, abilityKinds: ["SPELL"] }] })],
      ["benefit.test_sig_maneuver", "Test Signature Maneuver", benefit("TEST_SIG_MANEUVER", "skill.martial", "TRAINED", { signatureSlots: [{ slotKey: "signature_maneuver", amount: 1, abilityKinds: ["MANEUVER"] }] })],
      ["benefit.test_sig_flexible", "Test Signature Spell or Maneuver", benefit("TEST_SIG_FLEXIBLE", "test.m6wo3.skill.athletics", "TRAINED", { signatureSlots: [{ slotKey: "signature_ability", amount: 1, abilityKinds: ["SPELL", "MANEUVER"] }] })],
      ["benefit.test_power_rating", "Test Power Rating", benefit("TEST_POWER_RATING", "skill.martial", "EXPERT", { powerAdjustments: [{ adjustmentKey: "power_rating", amount: -1, minimum: 2 }] })],
    ] as const) {
      DISPLAY[k] = name;
      await add(k, "SKILL_BENEFIT", 2, payload);
    }
  }

  // M6-WO8 isolated exact content, including the separately approved versioned policy and Performance fixture.
  // Weapon Attacks still come only from the ordinary WO6 catalog above; no synthetic Foundation Attack is published.
  if (options.maneuvers === true) {
    for (const k of MANEUVER_WORLD.keywords) await prisma.keywordDefinition.upsert({ where: { canonicalKey: k }, create: { canonicalKey: k, name: k.replace(/^keyword\./, "").replaceAll("_", " ") }, update: {} });
    const order = ["SKILL", "MANEUVER_TARGETING", "MANEUVER_EFFECT", "MANEUVER_TRAIT", "MANEUVER_DURATION", "MANEUVER_CONDITION", "MANEUVER_FOUNDATION"];
    for (const kind of order) for (const d of MANEUVER_WORLD.definitions.filter(d => d.definitionKind === kind)) {
      const skills: Record<string, string> = { "skill.arcana": pins.get("skill.arcana")!.canonicalKey, "skill.martial": pins.get("skill.martial")!.canonicalKey, ...(pins.has("test.wo8.skill.performance") ? { "test.wo8.skill.performance": pins.get("test.wo8.skill.performance")!.canonicalKey } : {}) };
      const rekey = (v: unknown): unknown => Array.isArray(v) ? v.map(rekey) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "skillKey" && typeof x === "string" ? skills[x] ?? x : rekey(x)])) : v;
      await add(d.canonicalKey, d.definitionKind, d.schemaVersion, rekey(resolveContentRefs(d.payload, k => refOf(pins, k))));
    }
  }

  const r = await createRuleset({ canonicalKey: key("ruleset"), name: options.rulesetName ?? `M6-WO3 Characters ${tag}`, channel: "CORE_PLAYTEST", versionLabel: label });
  await submitRulesetForReview(r.id);
  await approveRuleset(r.id);
  const policy = await createCanonPolicy(r.id, { name: `P ${tag}`, authorities: [] });
  const m = await createRulesetManifest(r.id, { entries: [...pins.values()].map((p) => ({ entityId: p.entityId, entityVersionId: p.entityVersionId })) });
  const release = await publishRulesetRelease({ rulesetId: r.id, baseManifestId: m.id, canonPolicyId: policy.id, versionLabel: label });
  return { prefix, rulesetId: r.id, policyId: policy.id, release: { id: release.id, manifestId: release.manifestId, releaseNumber: release.releaseNumber }, pins, entityIds };
}

export const refOf = (pins: Map<string, Pin>, contentKey: string): ProwessDefinitionRef => {
  const p = pins.get(contentKey);
  if (p === undefined) throw new Error(`no pin for ${contentKey}`);
  return { entityId: p.entityId, entityVersionId: p.entityVersionId, canonicalKey: p.canonicalKey, definitionKind: p.definitionKind, systemFamily: PROWESS_DEFINITION_KINDS[p.definitionKind].family } as unknown as ProwessDefinitionRef;
};
export const selOf = (pins: Map<string, Pin>, contentKey: string) => {
  const p = pins.get(contentKey)!;
  return { entityId: p.entityId, entityVersionId: p.entityVersionId };
};

/** The worked Orcani Character's creation choices against `pins`. */
export function workedChoices(pins: Map<string, Pin>) {
  return {
    ancestry: selOf(pins, TEST_ANCESTRY_KEY),
    ancestryStatChoices: [
      { grantKey: "orcani_versatility", stat: "AGI" },
      { grantKey: "orcani_versatility", stat: "PRO" },
    ],
    statAllocations: { STR: 3, AGI: 3, CON: 3, PER: 2, RES: 2, PRO: 2 },
    skills: [
      { skill: selOf(pins, "test.m6wo3.skill.athletics"), sourceKind: "ANCESTRY", sourceGrantKey: "orcani_upbringing" },
      { skill: selOf(pins, "test.m6wo3.skill.stealth"), sourceKind: "FREE", sourceGrantKey: null },
      { skill: selOf(pins, "test.m6wo3.skill.arcana"), sourceKind: "FREE", sourceGrantKey: null },
    ],
    primaryAffinity: selOf(pins, "affinity.evocation"),
  };
}

/**
 * Publishes the next Release of `world` with NEW approved revisions of the given content keys (the Ancestry revision
 * keeps referencing the Skill revisions pinned in the new Release). Returns the new world (pins of the new Release).
 */
export async function publishNextRelease(world: CharacterReleaseWorld, contentKeys: readonly string[], label: string, overrides: Readonly<Record<string, unknown>> = {}): Promise<CharacterReleaseWorld> {
  const pins = new Map(world.pins);
  const operations: CreateChangeSetOperationInput[] = [];
  const ordered = [...contentKeys].sort((a, b) => (a === TEST_ANCESTRY_KEY ? 1 : b === TEST_ANCESTRY_KEY ? -1 : 0));
  for (const k of ordered) {
    const old = pins.get(k)!;
    const current = await prisma.entityVersion.findUniqueOrThrow({ where: { id: old.entityVersionId } });
    const data = current.structuredData as { prowessDefinition: { schemaVersion: number; payload: Record<string, unknown> } };
    // An override may be a function of the new Release's pins (M6-WO6: a revised Weapon naming its revised Attack).
    const override = typeof overrides[k] === "function" ? (overrides[k] as (p: Map<string, Pin>) => unknown)(pins) : overrides[k];
    const payload = override ?? (k === TEST_ANCESTRY_KEY ? ancestryPayload((x) => refOf(pins, x), { baseHp: 12 }) : data.prowessDefinition.payload);
    const v = await approvedVersion(old.entityId, `${current.displayName} (revised)`, stored(old.definitionKind, data.prowessDefinition.schemaVersion, payload));
    pins.set(k, { ...old, entityVersionId: v.id });
    operations.push({ operationType: "REPLACE_ENTITY_VERSION", targetEntityId: old.entityId, fromEntityVersionId: old.entityVersionId, toEntityVersionId: v.id });
  }
  const cs = await createChangeSet(world.rulesetId, { name: `${label} ${Date.now()}`, operations });
  await submitChangeSetForReview(cs.id);
  await approveChangeSet(cs.id);
  const release = await publishRulesetRelease({ rulesetId: world.rulesetId, baseManifestId: world.release.manifestId, canonPolicyId: world.policyId, changeSetId: cs.id, versionLabel: label });
  return { ...world, release: { id: release.id, manifestId: release.manifestId, releaseNumber: release.releaseNumber }, pins };
}

/** FK-ordered teardown of every Character and world created under `prefix`. */
export async function cleanupCharacterWorlds(prefix: string): Promise<void> {
  const rulesetIds = (await prisma.ruleset.findMany({ where: { canonicalKey: { startsWith: prefix } }, select: { id: true } })).map((r) => r.id);
  const releaseIds = (await prisma.rulesetRelease.findMany({ where: { rulesetId: { in: rulesetIds } }, select: { id: true } })).map((r) => r.id);
  const characterIds = (await prisma.character.findMany({ where: { rulesetReleaseId: { in: releaseIds } }, select: { id: true } })).map((c) => c.id);
  // Completed Characters are frozen by a database guard; test teardown lifts it for its own rows only.
  await prisma.$executeRawUnsafe('ALTER TABLE "character_stat_allocations" DISABLE TRIGGER "character_stat_allocations_guard"');
  await prisma.$executeRawUnsafe('ALTER TABLE "character_ancestry_stat_choices" DISABLE TRIGGER "character_ancestry_stat_choices_guard"');
  await prisma.$executeRawUnsafe('ALTER TABLE "character_skill_ranks" DISABLE TRIGGER "character_skill_ranks_guard"');
  try {
    await prisma.characterSkillRank.deleteMany({ where: { characterId: { in: characterIds } } });
    await prisma.characterAncestryStatChoice.deleteMany({ where: { characterId: { in: characterIds } } });
    await prisma.characterStatAllocation.deleteMany({ where: { characterId: { in: characterIds } } });
  } finally {
    await prisma.$executeRawUnsafe('ALTER TABLE "character_stat_allocations" ENABLE TRIGGER "character_stat_allocations_guard"');
    await prisma.$executeRawUnsafe('ALTER TABLE "character_ancestry_stat_choices" ENABLE TRIGGER "character_ancestry_stat_choices_guard"');
    await prisma.$executeRawUnsafe('ALTER TABLE "character_skill_ranks" ENABLE TRIGGER "character_skill_ranks_guard"');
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
  // RULES-WO2 (W2-G05): the Saving Throw choices reference the Character and the exact SKILL_BENEFIT EntityVersion (RESTRICT).
  await prisma.characterSavingThrowChoice.deleteMany(sheetWhere);
  await prisma.characterResistanceChoice.deleteMany(sheetWhere); // RULES-WO2 (W2-G06)
  await cleanupSignatureAbilities(characterIds);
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
  const entityIds = (await prisma.entity.findMany({ where: { canonicalKey: { startsWith: prefix } }, select: { id: true } })).map((e) => e.id);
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
export async function cleanupEncounters(scope: { readonly releaseIds?: readonly string[]; readonly characterIds?: readonly string[]; readonly encounterIds?: readonly string[] }): Promise<void> {
  const ids = (
    await prisma.encounter.findMany({
      where: { OR: [{ id: { in: [...(scope.encounterIds ?? [])] } }, { rulesetReleaseId: { in: [...(scope.releaseIds ?? [])] } }, { participants: { some: { characterId: { in: [...(scope.characterIds ?? [])] } } } }] },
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

/**
 * M6-WO7 teardown (test database only): Signature Spell revisions are append-only — the guard trigger is disabled for
 * the deletion only, then re-enabled; revisions are removed newest first (each names its predecessor, RESTRICT).
 */
export async function cleanupSignatureAbilities(characterIds: readonly string[]): Promise<void> {
  if (characterIds.length === 0) return;
  const abilities = await prisma.characterSignatureAbility.findMany({ where: { characterId: { in: [...characterIds] } }, select: { id: true } });
  if (abilities.length === 0) return;
  const ids = abilities.map((a) => a.id);
  await prisma.characterSignatureAbility.updateMany({ where: { id: { in: ids } }, data: { currentRevisionId: null, currentManeuverRevisionId: null, status: "DRAFT", retiredAt: null } });
  await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_spell_revisions" DISABLE TRIGGER "character_signature_spell_revisions_append_only"');
  try {
    const revisions = await prisma.characterSignatureSpellRevision.findMany({ where: { abilityId: { in: ids } }, select: { id: true }, orderBy: { revisionNumber: "desc" } });
    for (const r of revisions) await prisma.characterSignatureSpellRevision.delete({ where: { id: r.id } });
  } finally {
    await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_spell_revisions" ENABLE TRIGGER "character_signature_spell_revisions_append_only"');
  }
  await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_maneuver_revisions" DISABLE TRIGGER "character_signature_maneuver_revisions_append_only"');
  try {
    const revisions = await prisma.characterSignatureManeuverRevision.findMany({ where: { abilityId: { in: ids } }, select: { id: true }, orderBy: { revisionNumber: "desc" } });
    for (const r of revisions) await prisma.characterSignatureManeuverRevision.delete({ where: { id: r.id } });
  } finally {
    await prisma.$executeRawUnsafe('ALTER TABLE "character_signature_maneuver_revisions" ENABLE TRIGGER "character_signature_maneuver_revisions_append_only"');
  }
  await prisma.characterSignatureAbility.deleteMany({ where: { id: { in: ids } } });
}
