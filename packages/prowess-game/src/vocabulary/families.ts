import type { EntityType } from "@prowess/model";
import { deepFreeze } from "../internal/plain-data.js";

/**
 * Stable Prowess vocabulary (PAS-10 M5-WO1 §81–83). Every list is closed, deep-frozen and declared exactly once.
 * Nothing in @prowess/game infers a family, kind or branch from the shape of a value: each is an explicit field.
 */

/**
 * High-level Prowess system families, from the Core Playtest system map (docs/architecture/m5-core-playtest-system-map.md).
 * A family groups Definition kinds; it is not a Definition kind and carries no mechanics.
 */
export const PROWESS_SYSTEM_FAMILIES = deepFreeze([
  "CORE",
  "CHARACTER",
  "ANCESTRY",
  "SKILL",
  "RESOURCE",
  "ACTION_ECONOMY",
  "AFFINITY",
  "ABILITY",
  "SPELL",
  "MANEUVER",
  "MAGE_ART",
  "EQUIPMENT",
  "SUMMON",
  "CONDITION",
  "MISSION",
] as const);
export type ProwessSystemFamily = (typeof PROWESS_SYSTEM_FAMILIES)[number];

/** The explicit Ability Construction branches (§23). AbilityKind is always authored, never inferred. */
export const ABILITY_KINDS = deepFreeze(["SPELL", "MANEUVER"] as const);
export type AbilityKind = (typeof ABILITY_KINDS)[number];

/**
 * The SHARED structural contracts of Ability Construction (§22, §83). A Definition kind may implement one of these;
 * implementing the same contract never makes two kinds interchangeable (M5-I038).
 */
export const ABILITY_COMPONENT_CONTRACTS = deepFreeze(["TARGETING", "EFFECT", "TRAIT", "DURATION", "ABILITY_CONDITION", "FOUNDATION"] as const);
export type AbilityComponentContract = (typeof ABILITY_COMPONENT_CONTRACTS)[number];

/**
 * Every Prowess Definition kind, with its family, Ability branch, shared contract, the existing M1 EntityTypes it may
 * be stored under, and the payload schema versions this build understands.
 *
 * Storage (M5-WO1 §232 — no schema change): the M1 `EntityType` enum is a coarse STORAGE classification that predates
 * M5. The Prowess DefinitionKind lives in the EntityVersion's structured envelope and is the semantic identity. Where
 * M1 already has a matching type (SPELL_EFFECT, SPELL_TRAIT, TARGETING, RESOURCE) that type is required; every other
 * kind is stored as GENERIC_RULE. Two kinds sharing an EntityType (SPELL_TARGETING / MANEUVER_TARGETING → TARGETING)
 * remain different Definition kinds.
 *
 * `schemaVersions: []` marks a kind as KNOWN but RESERVED: its payload contract belongs to a later M5 Work Order, so an
 * envelope of that kind is rejected as UNSUPPORTED_SCHEMA_VERSION rather than accepted with a guessed shape.
 */
export interface DefinitionKindSpec {
  readonly family: ProwessSystemFamily;
  readonly branch: AbilityKind | null;
  readonly contract: AbilityComponentContract | null;
  readonly entityTypes: readonly EntityType[];
  readonly schemaVersions: readonly number[];
}

const reserved = (family: ProwessSystemFamily, entityTypes: readonly EntityType[] = ["GENERIC_RULE"]): DefinitionKindSpec => ({
  family,
  branch: null,
  contract: null,
  entityTypes,
  schemaVersions: [],
});
/** A non-Ability kind with a version-1 payload contract (M5-WO2 core kinds, M5-WO3 runtime kinds). */
const active = (family: ProwessSystemFamily, entityTypes: readonly EntityType[] = ["GENERIC_RULE"]): DefinitionKindSpec => ({ family, branch: null, contract: null, entityTypes, schemaVersions: [1] });
const component = (family: "SPELL" | "MANEUVER", contract: AbilityComponentContract, entityTypes: readonly EntityType[]): DefinitionKindSpec => ({
  family,
  branch: family,
  contract,
  entityTypes,
  schemaVersions: [1],
});

const DEFINITION_KIND_TABLE = {
  // Core resolution / character core / rank primitives — v1 payloads defined by M5-WO2 (definition/core-payload.ts).
  CORE_RESOLUTION: active("CORE"),
  CHARACTER_DIE_PROGRESSION: active("CORE"),
  STAT: active("CHARACTER"),
  DERIVED_STAT: active("CHARACTER"),
  RANK_LADDER: active("SKILL"),
  SKILL_RANK: active("SKILL"),
  // Ancestry / Skill catalogs — reserved by M5; activated at version 1 by PAS-10 M6-WO3 (definition/character-payload.ts)
  // so Character creation can select Release-pinned Ancestries and Skills. RULES-WO2: ANCESTRY version 2 adds structured
  // Armor grants (e.g. the Dwarves' Stone Build, s176) that the sheet's Armor total reads; version 1 is unchanged.
  ANCESTRY: { ...active("ANCESTRY"), schemaVersions: [1, 2] },
  SKILL: active("SKILL"),
  /** M6-WO3: the Level-1 creation values (point budget, free Skill count, starting rank) as authored Definition data. */
  CHARACTER_CREATION_RULE: active("CHARACTER"),
  /** M6-WO4: per-Level advancement entitlements (Stat Points, Skill advancements) as authored Definition data. */
  CHARACTER_ADVANCEMENT_RULE: active("CHARACTER"),
  // Runtime resources, the action catalog and the tactical movement identities — v1 payloads defined by M5-WO3
  // (definition/runtime-payload.ts). RESOURCE keeps the M1 RESOURCE storage type it was reserved under in WO1.
  RESOURCE: active("RESOURCE", ["RESOURCE"]),
  ACTION: active("ACTION_ECONOMY"),
  /** A creature Size's tactical identity: occupied space only — its movement adjustment is pending canon (M5-SC-033). */
  CREATURE_SIZE: active("CHARACTER"),
  /**
   * PAS-10 M6-WO9 (approved decision C1): an improvement to ONE exact existing ACTION — its own versioned identity, exact
   * parent ACTION reference, structured prerequisites and modifications (definition/action-improvement-payload.ts).
   * Additive: ACTION and its payload contract are unchanged.
   */
  ACTION_IMPROVEMENT: active("ACTION_ECONOMY"),
  /** A terrain kind's Movement-allowance cost (Difficult Terrain, s439). Hazard effects are later Effect / Condition work. */
  TERRAIN: active("ACTION_ECONOMY"),

  // Affinity — WO1 owned only its canonical identity (Evocation, never Emission): payload version 1 `{ affinity }`.
  // M5-WO4 adds payload version 2 (identity + exact Strength / Weakness rules) and the versioned Affinity rule kinds
  // (definition/affinity-payload.ts). Version 1 stays readable; only version 2 is executable.
  AFFINITY: { family: "AFFINITY", branch: null, contract: null, entityTypes: ["GENERIC_RULE"], schemaVersions: [1, 2] },
  /** The Affinity Rank table: explicit order, Strength discount and Authority capacity per rank (§33–§38). */
  AFFINITY_RANK_RULE: active("AFFINITY"),
  /** The standard Minor / Moderate / Major Weakness reference scale (s686) — reference only (§57). */
  AFFINITY_WEAKNESS_SEVERITY: active("AFFINITY"),
  /** Standard Affinity advancement (s161): explicit authored choices per Level (§39–§52). */
  AFFINITY_PROGRESSION: active("AFFINITY"),
  /**
   * M5-WO5 shared Ability Construction policy: Arcane / Martial capacities, Casting Condition capacity, the Spell Trait
   * exchange, minimum Effects and the Signature slot policy (definition/ability-construction-payload.ts).
   */
  ABILITY_CONSTRUCTION_RULE: active("ABILITY"),

  // Spell branch — separate canonical catalogs implementing the shared contracts.
  SPELL_DEFINITION: active("SPELL"),
  MANEUVER_DEFINITION: active("MANEUVER"),
  SHARED_TRAIT: { family: "ABILITY", branch: null, contract: "TRAIT", entityTypes: ["GENERIC_RULE"], schemaVersions: [1] },
  SPELL_TARGETING: component("SPELL", "TARGETING", ["TARGETING"]),
  // RULES-WO2: version 2 adds the construction-time resolution choice, the damage rule and ranked Affinity access.
  SPELL_EFFECT: { ...component("SPELL", "EFFECT", ["SPELL_EFFECT"]), schemaVersions: [1, 2] },
  SPELL_TRAIT: { ...component("SPELL", "TRAIT", ["SPELL_TRAIT"]), schemaVersions: [1, 2] }, // RULES-WO2 (W2-G29): version 2 adds Trait categories, constraints and Effect modifications
  SPELL_CASTING_CONDITION: component("SPELL", "ABILITY_CONDITION", ["GENERIC_RULE"]),
  SPELL_DURATION: component("SPELL", "DURATION", ["GENERIC_RULE"]),

  // Maneuver branch — same contracts, different catalogs.
  MANEUVER_TARGETING: component("MANEUVER", "TARGETING", ["TARGETING"]),
  MANEUVER_EFFECT: { ...component("MANEUVER", "EFFECT", ["GENERIC_RULE"]), schemaVersions: [1, 2] }, // RULES-WO2 (W2-G31): version 2 adds requirement alternatives
  MANEUVER_TRAIT: component("MANEUVER", "TRAIT", ["GENERIC_RULE"]),
  MANEUVER_CONDITION: component("MANEUVER", "ABILITY_CONDITION", ["GENERIC_RULE"]),
  MANEUVER_DURATION: component("MANEUVER", "DURATION", ["GENERIC_RULE"]),
  // M5-WO5 activates the Foundation contract structurally (a Maneuver must name one, §16); weapon formulas and
  // foundation costs remain later Work Orders.
  MANEUVER_FOUNDATION: { family: "MANEUVER", branch: "MANEUVER", contract: "FOUNDATION", entityTypes: ["GENERIC_RULE"], schemaVersions: [1] },

  // Later families — known, reserved.
  /**
   * PRE-M7-WO1: MAGE_ART payload version 1 — authoring and reference of a fixed Mage Art (definition/mage-art-payload.ts).
   * Not executable: nothing compiles, prices or plays a Mage Art; the Character card stays UNAVAILABLE.
   */
  MAGE_ART: { family: "MAGE_ART", branch: null, contract: null, entityTypes: ["GENERIC_RULE"], schemaVersions: [1, 2] }, // RULES-WO1: v2 adds scaling / benefits / exceptions
  // Weapons & Attacks — reserved by M5; WEAPON and EQUIPMENT_TRAIT are activated at version 1 and ATTACK is added by
  // PAS-10 M6-WO6 (definition/equipment-payload.ts). ARMOR stays reserved (worn Armor is later equipment work, §7).
  WEAPON: active("EQUIPMENT"),
  /** M6-WO6: one exact Weapon Move (a Moveset entry) — its own AP, damage, targeting and resolution (§12). */
  ATTACK: active("EQUIPMENT"),
  /** RULES-WO1: worn Armor, version 1 (reference and preview; the sheet does not equip it yet). */
  ARMOR: active("EQUIPMENT"),
  EQUIPMENT_TRAIT: active("EQUIPMENT"),
  /** RULES-WO1: one Summon engine (7 engines), version 1 (reference and cost preview; no Summon is played yet). */
  SUMMON_TYPE: active("SUMMON"),
  /** RULES-WO1: a trait a Summon engine can take, version 1 (reference). */
  SUMMON_TRAIT: active("SUMMON"),
  SUMMON_ACTION_MODEL: reserved("SUMMON"),
  /** A state applied TO a target (Burning, Prone …) — never an Ability Condition (M5-I040). */
  /** RULES-WO1: version 1 (reference; play does not apply Conditions yet). */
  STATUS_CONDITION: active("CONDITION"),
  /** RULES-WO1: GM / Mission rules — die-range tables, Threat Clocks, Intel and reference rules, version 1. */
  MISSION_RULE: active("MISSION"),

  // RULES-WO1 — authored rules without a new engine (definition/rules-authoring-payload.ts). Additive kinds: every
  // existing kind and its payload contract are unchanged.
  /** An authored game value (Carry Capacity, Throw Distance …): an M4 Formula over named inputs, with a canon status. */
  CALCULATED_VALUE: active("CHARACTER"),
  /** One benefit a Skill grants from a rank onward: value contributions, granted Actions and the written benefit. */
  SKILL_BENEFIT: { ...active("SKILL"), schemaVersions: [1, 2] }, // RULES-WO2 (W2-G04): version 2 adds structured bonuses
  /** The Concentration capacity / sustained-Spell upkeep / allocation rule (owner override). Reference and preview only. */
  CONCENTRATION_RULE: active("ABILITY"),
  /** RULES-WO1 Phase C: a Metamagic option or trait (reference). */
  METAMAGIC: active("SPELL"),
  /** RULES-WO1 Phase C: an OPTIONAL Job Class template (reference; Character creation does not read it). */
  JOB_TEMPLATE: active("CHARACTER"),
  /** RULES-WO1 Phase C: a written gameplay rule — a die-range table or written points (reference). */
  REFERENCE_RULE: active("CORE"),
  /** RULES-WO1 Phase D: a kind of ammunition for Ammo weapons (reference and reload preview; no ammunition count in play). */
  AMMUNITION: active("EQUIPMENT"),
  /** RULES-WO1 Phase D: a weapon attachment or crafted modification (reference and preview; nothing equips it yet). */
  WEAPON_MODIFICATION: active("EQUIPMENT"),
} as const satisfies Record<string, DefinitionKindSpec>;

export type ProwessDefinitionKind = keyof typeof DEFINITION_KIND_TABLE;
export const PROWESS_DEFINITION_KINDS: Readonly<Record<ProwessDefinitionKind, DefinitionKindSpec>> = deepFreeze(DEFINITION_KIND_TABLE);
export const PROWESS_DEFINITION_KIND_NAMES = deepFreeze(Object.keys(PROWESS_DEFINITION_KINDS).sort() as ProwessDefinitionKind[]);

export const isProwessSystemFamily = (v: unknown): v is ProwessSystemFamily => typeof v === "string" && (PROWESS_SYSTEM_FAMILIES as readonly string[]).includes(v);
export const isProwessDefinitionKind = (v: unknown): v is ProwessDefinitionKind =>
  typeof v === "string" && (PROWESS_DEFINITION_KIND_NAMES as readonly string[]).includes(v);
export const isAbilityKind = (v: unknown): v is AbilityKind => typeof v === "string" && (ABILITY_KINDS as readonly string[]).includes(v);

export function definitionKindSpec(kind: ProwessDefinitionKind): DefinitionKindSpec {
  return PROWESS_DEFINITION_KINDS[kind];
}

/**
 * The exact Definition kind each Ability Construction slot requires, per branch (§29, §33, §44, §51–52, §83). This
 * table — not the shared contract — decides legality: a SPELL_EFFECT satisfies the EFFECT contract but is never a
 * legal MANEUVER effect.
 */
export const ABILITY_SLOT_KINDS = deepFreeze({
  SPELL: {
    targeting: "SPELL_TARGETING",
    effects: "SPELL_EFFECT",
    traits: "SPELL_TRAIT",
    duration: "SPELL_DURATION",
    conditions: "SPELL_CASTING_CONDITION",
    foundation: null,
  },
  MANEUVER: {
    targeting: "MANEUVER_TARGETING",
    effects: "MANEUVER_EFFECT",
    traits: "MANEUVER_TRAIT",
    duration: "MANEUVER_DURATION",
    conditions: "MANEUVER_CONDITION",
    foundation: "MANEUVER_FOUNDATION",
  },
} as const satisfies Record<AbilityKind, Record<string, ProwessDefinitionKind | null>>);
export type AbilitySlot = keyof (typeof ABILITY_SLOT_KINDS)["SPELL"];
