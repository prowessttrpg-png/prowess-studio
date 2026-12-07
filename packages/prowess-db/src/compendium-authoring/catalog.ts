import {
  ABILITY_COMPONENT_CONTRACTS,
  COMPATIBILITY_RELATIONS,
  MAGE_ART_ACTIVE_EFFECT_WINDOWS,
  CALCULATED_VALUE_PLACEMENTS,
  CANON_STATUSES,
  VALUE_INPUT_KINDS,
  BENEFIT_AMOUNT_INPUT_KINDS,
  CONCENTRATION_CAPACITY_INPUT_KINDS,
  CONCENTRATION_UPKEEP_INPUT_KINDS,
  ARMOR_CATEGORIES,
  STEALTH_EFFECTS,
  CONDITION_DURATION_MODELS,
  CONDITION_ONGOING_TIMINGS,
  CONDITION_STACKING,
  SUMMON_ENGINES,
  SUMMON_SUSTAIN_MODES,
  SUMMON_COST_INPUT_KINDS,
  SUMMON_LIMIT_INPUT_KINDS,
  MISSION_RULE_SHAPES,
  REFERENCE_RULE_SHAPES,
  CLOCK_VISIBILITIES,
  METAMAGIC_FORMS,
  CONDITION_TRIGGERS,
  SUMMON_ACTION_MODELS,
  SUMMON_ACTION_TIMINGS,
  SUMMON_RESOURCE_OWNERS,
  SUMMON_RESTRICTION_KINDS,
  SUMMON_DISMISSALS,
  MAGE_ART_BENEFIT_KINDS,
  MAGE_ART_EXCEPTION_KINDS,
  WEAPON_MODIFICATION_CHANGE_KINDS,
  SKILL_BENEFIT_GROUP_MODES,
  MAGE_ART_SCALING_INPUT_KINDS,
  ANCESTRY_SKILL_SELECTION_KINDS,
  ANCESTRY_STAT_GRANT_KINDS,
  ATTACK_AREA_SHAPES,
  ATTACK_RESOLUTION_MODES,
  ATTACK_SCALINGS,
  ATTACK_TARGETING_MODES,
  DAMAGE_OUTCOMES,
  EQUIPMENT_MODIFIER_TARGETS,
  SAVING_THROW_DCS,
  TRAIT_PARAMETER_KINDS,
  TRAIT_USE_SITES,
  WEAPON_REQUIREMENT_KINDS,
  DAMAGE_TYPES,
  EQUIPMENT_ROLES,
  TRAIT_EXECUTION_STATUSES,
  WEAPON_CATEGORIES,
  WEAPON_HANDEDNESS,
  WEAPON_PROFILE_KINDS,
  WEAPON_SCALING_MODELS,
  CANONICAL_AFFINITIES,
  COST_CURRENCIES,
  DURATION_CONCEPTS,
  PROWESS_DEFINITION_KINDS,
  PROWESS_DEFINITION_KIND_NAMES,
  PROWESS_STATS,
  PROWESS_SYSTEM_FAMILIES,
  RESOLUTION_MODES,
  TARGETING_SEMANTIC_SHAPES,
  TERMINOLOGY_INVENTORY,
  TRAIT_SCOPES,
  isProwessDefinitionKind,
  type ProwessDefinitionKind,
  BONUS_TARGETS,
  CORE_PROCEDURES,
  DERIVED_STATISTICS,
  AFFINITY_WEAKNESS_SEVERITIES,
  CREATURE_SIZES,
  TERRAIN_KINDS,
  ACTION_COST_MODELS,
  ACTION_IMPROVEMENT_MODIFICATION_KINDS,
  ACTION_IMPROVEMENT_PREREQUISITE_KINDS,
  ACTION_TIMINGS,
  AFFINITY_ADVANCEMENT_ACTIONS,
  AFFINITY_PROGRESSION_MODES,
  AFFINITY_RANKS,
  AFFINITY_RANK_UP_TARGETS,
  AFFINITY_ROLES,
  COMBAT_TIMING_EVENTS,
  INITIATIVE_TIEBREAK_KINDS,
  PAYMENT_POLICIES,
  RESOURCE_EXPIRY_TARGETS,
  RESOURCE_MAXIMUM_SOURCES,
  RESOURCE_SPENDING,
  RESOURCE_USAGE_RESTRICTIONS,
  ROLL_MODES,
  ROLL_PROCEDURES,
  RUNTIME_RESOURCE_KEYS,
  VARIABLE_COST_DETERMINERS,
  SPELL_EFFECT_FAMILIES,
  EFFECT_SUBFAMILIES,
  EFFECT_RESOLUTION_POLICIES,
  EFFECT_ATTACK_TYPES,
  EFFECT_SAVE_SELECTION_POLICIES,
  EFFECT_PARAMETER_KINDS,
  EFFECT_LIMIT_KINDS,
  EFFECT_COST_KINDS,
  EFFECT_OUTCOME_KEYS,
  EFFECT_OUTCOME_OPERATIONS,
  TARGET_CATEGORIES,
  TRAIT_FAMILIES,
  TRAIT_MODIFICATIONS,
  CONSTRUCTION_PREREQUISITE_KINDS,
  STACK_LIMIT_KINDS,
  CONSTRUCTION_SKILL_TRACKS,
  MAGE_ART_IMMUNITY_KINDS,
  MAGE_ART_CALCULATION_KINDS,
  MAGE_ART_RANGE_TARGET_KINDS,
  CONDITION_OUTCOME_KINDS,
  CONDITION_PREVENTIONS,
  TARGETING_MEASURES,
  DELIVERY_FAMILIES,
  TARGET_CARDINALITY_KINDS,
  TARGETING_RANGE_MODELS,
  TARGETING_MEASURE_STATUSES,
  TARGETING_ORIGIN_MODES,
  AURA_SOURCES,
  TARGETING_PLACEMENT_MODELS,
  SIGHT_POLICIES,
  COVER_POLICIES,
  TARGETING_PARAMETER_KINDS,
  TARGETING_COST_KINDS,
  CONDITION_COST_MEANINGS,
  DURATION_CONCENTRATION_MODES,
  CONDITION_NUMERIC_FACTS,
  CONDITION_SET_FACTS,
  TARGETING_VARIABLE_SOURCES,
  COMPONENT_AVAILABILITIES,
  FOUNDATION_ACTION_CATEGORIES,
  EFFECT_FORMULA_SOURCE_KINDS,
  COMPARISON_TARGETS,
  CRITICAL_THREAT_RULES,
  CRITICAL_HIT_RULES,
  CRITICAL_DAMAGE_RULES,
  STAT_MASTERY_SIGNALS,
  AFFINITY_AUTHORITY_CAPACITY_SOURCES,
  CASTING_CONDITION_CAPACITY_SOURCES,
  CHAIN_BEHAVIORS,
  MARTIAL_SAVE_CONTROLS,
  ACTIVE_MAGIC_DISMISSAL,
  ACTIVE_MAGIC_DURATIONS,
  MANA_LOCK_AMOUNT_KINDS,
  IMPROVED_AP_COST_MODELS,
  ROLL_COMPARISON_OPERATORS,
  ROLL_MODE_VARIABLES,
  CONSTRUCTION_FORMULA_INPUTS,
  CONDITION_POLICY_FORMULA_INPUTS,
  CONDITION_POLICY,
  MANEUVER_COST_POLICY,
  ACTIVE_MAGIC_FORMULA_INPUTS,
  EFFECT_EXECUTION_POLICY,
  ACTIVE_MAGIC_POLICY,
  ALTERNATIVE_KINDS,
  WEAPON_RANGE_CLASSES,
  TRAIT_MODIFICATIONS_V2,
  TRAIT_CONVERSION_DESTINATIONS,
  EFFECT_CATEGORIES,
} from "@prowess/game";
import { FORMULA_ROUNDING_MODES, RESOURCE_CEILINGS, RESOURCE_KINDS, RESOURCE_OVERFLOW_POLICIES, RESOURCE_REFRESH_TARGETS } from "@prowess/rules";
import { CHARACTER_FIELD_TOKENS, DERIVED_FORMULA_SOURCE_KINDS, FORMULA_SOURCE_KINDS, INITIATIVE_FORMULA_SOURCE_KINDS, MOVEMENT_GRANT_SOURCE_KINDS, ROLL_FORMULA_SOURCE_KINDS } from "../compendium-rules/formula-vocabulary.js";

export { CHARACTER_FIELD_TOKENS, DERIVED_FORMULA_SOURCE_KINDS, FORMULA_SOURCE_KINDS };

/**
 * The Compendium authoring catalog (PAS-10 M6-WO1 §8, §40) — a read-only PROJECTION of the certified M5 Definition
 * registry, never a second list. Every row is computed from `PROWESS_DEFINITION_KINDS`; every option list is an M5
 * vocabulary constant passed through unchanged. Nothing here decides legality: the M5 contract does, at validation.
 *
 * A kind is AUTHORABLE exactly when M5 supports at least one payload schema version for it. A kind with
 * `schemaVersions: []` is known but RESERVED — its payload contract belongs to a later Work Order — so authoring
 * fails closed for it (§55) instead of guessing a shape.
 */
import { capabilityOf, type KindCapability } from "../compendium-rules/capabilities.js";

export interface AuthoringDefinitionKind {
  readonly definitionKind: ProwessDefinitionKind;
  readonly systemFamily: string;
  readonly branch: string | null;
  readonly sharedContract: string | null;
  readonly allowedEntityTypes: readonly string[];
  readonly supportedSchemaVersions: readonly number[];
  /** The highest supported payload version — what a NEW Definition of this kind is authored at. Null when reserved. */
  readonly authoringSchemaVersion: number | null;
  readonly authorable: boolean;
}

export interface AuthoringCatalog {
  readonly kinds: readonly AuthoringDefinitionKind[];
  readonly systemFamilies: readonly string[];
  /** M5 vocabularies the authoring descriptors render as option lists — values verbatim from @prowess/game. */
  readonly vocabularies: Readonly<Record<string, readonly string[]>>;
  /** Inventoried LEGACY → CANONICAL terminology pairs: the only legacy terms provenance may record (§68). */
  readonly legacyTerms: readonly { readonly legacyTerm: string; readonly canonicalTerm: string }[];
  /** RULES-WO1: what the application does with each kind (live / partial / reference only), for truthful status. */
  readonly capabilities: Readonly<Record<string, KindCapability>>;
  /**
   * RULES-WO1 Phase H: fixed lists that are not option vocabularies — the natural rolls of each roll mode, the inputs each
   * construction / policy Formula slot reads, and the roll comparison operators. Values verbatim from @prowess/game.
   */
  readonly fixedLists: Readonly<Record<string, readonly string[]>>;
  /** RULES-WO1 Phase H: the Core Playtest rulings an author may start an optional engine policy from (then adjust). */
  readonly rulingDefaults: Readonly<Record<string, unknown>>;
}

function kindRow(kind: ProwessDefinitionKind): AuthoringDefinitionKind {
  const spec = PROWESS_DEFINITION_KINDS[kind];
  const versions = [...spec.schemaVersions].sort((a, b) => a - b);
  return {
    definitionKind: kind,
    systemFamily: spec.family,
    branch: spec.branch,
    sharedContract: spec.contract,
    allowedEntityTypes: [...spec.entityTypes],
    supportedSchemaVersions: versions,
    authoringSchemaVersion: versions.length === 0 ? null : (versions[versions.length - 1] as number),
    authorable: versions.length > 0,
  };
}

export function getAuthoringCatalog(): AuthoringCatalog {
  return {
    kinds: PROWESS_DEFINITION_KIND_NAMES.map(kindRow),
    systemFamilies: [...PROWESS_SYSTEM_FAMILIES],
    vocabularies: {
      targetingSemanticShapes: [...TARGETING_SEMANTIC_SHAPES],
      resolutionModes: [...RESOLUTION_MODES],
      traitScopes: [...TRAIT_SCOPES],
      durationConcepts: [...DURATION_CONCEPTS],
      costCurrencies: [...COST_CURRENCIES],
      canonicalAffinities: [...CANONICAL_AFFINITIES],
      componentContracts: [...ABILITY_COMPONENT_CONTRACTS],
      // RULES-WO1: the relations a compatibility rule may name, offered as a list (never typed).
      compatibilityRelations: [...COMPATIBILITY_RELATIONS],
      // M6-WO3: the character-facing contracts (ANCESTRY / CHARACTER_CREATION_RULE) — Stat tokens and grant grammar.
      prowessStats: [...PROWESS_STATS],
      ancestryStatGrantKinds: [...ANCESTRY_STAT_GRANT_KINDS],
      ancestrySkillSelectionKinds: [...ANCESTRY_SKILL_SELECTION_KINDS],
      // M6-WO6: the EQUIPMENT-family contracts (WEAPON / ATTACK / EQUIPMENT_TRAIT) — closed grammar tokens only.
      weaponCategories: [...WEAPON_CATEGORIES],
      weaponHandedness: [...WEAPON_HANDEDNESS],
      weaponScalingModels: [...WEAPON_SCALING_MODELS],
      attackScalings: [...ATTACK_SCALINGS],
      weaponProfileKinds: [...WEAPON_PROFILE_KINDS],
      equipmentRoles: [...EQUIPMENT_ROLES],
      damageTypes: [...DAMAGE_TYPES],
      traitExecutionStatuses: [...TRAIT_EXECUTION_STATUSES],
      traitUseSites: [...TRAIT_USE_SITES],
      traitParameterKinds: [...TRAIT_PARAMETER_KINDS],
      attackTargetingModes: [...ATTACK_TARGETING_MODES],
      attackAreaShapes: [...ATTACK_AREA_SHAPES],
      attackResolutionModes: [...ATTACK_RESOLUTION_MODES],
      damageOutcomes: [...DAMAGE_OUTCOMES],
      savingThrowDcs: [...SAVING_THROW_DCS],
      equipmentModifierTargets: [...EQUIPMENT_MODIFIER_TARGETS],
      weaponRequirementKinds: [...WEAPON_REQUIREMENT_KINDS],
      // PRE-M7-WO1: the core Formula grammar the guided rule editor renders (DERIVED_STAT / CORE_RESOLUTION). The
      // statistic / procedure / bonus-target lists are the M5 constants; the source kinds and Character fields mirror
      // the M5 Formula reader (not exported by @prowess/game) and are pinned by a test that feeds each value through
      // that reader, so the mirror cannot drift silently.
      derivedStatistics: [...DERIVED_STATISTICS],
      coreProcedures: [...CORE_PROCEDURES],
      bonusTargets: [...BONUS_TARGETS],
      formulaSourceKinds: [...FORMULA_SOURCE_KINDS],
      derivedFormulaSourceKinds: [...DERIVED_FORMULA_SOURCE_KINDS],
      characterFields: [...CHARACTER_FIELD_TOKENS],
      formulaRoundings: [...FORMULA_ROUNDING_MODES],
      // PRE-M7-WO1 guided editors for the runtime / progression kinds.
      creatureSizes: [...CREATURE_SIZES],
      terrainKinds: [...TERRAIN_KINDS],
      weaknessSeverities: [...AFFINITY_WEAKNESS_SEVERITIES],
      movementFormulaSourceKinds: ["MOVEMENT_DISTANCE"],
      rollFormulaSourceKinds: [...ROLL_FORMULA_SOURCE_KINDS],
      initiativeFormulaSourceKinds: [...INITIATIVE_FORMULA_SOURCE_KINDS],
      movementGrantSourceKinds: [...MOVEMENT_GRANT_SOURCE_KINDS],
      mageArtActiveEffectWindows: [...MAGE_ART_ACTIVE_EFFECT_WINDOWS],
      // PRE-M7-WO1 guided editors for actions, resources, core procedures, Affinity rules and action improvements.
      actionTimings: [...ACTION_TIMINGS],
      actionCostModels: [...ACTION_COST_MODELS],
      variableCostDeterminers: [...VARIABLE_COST_DETERMINERS],
      paymentPolicies: [...PAYMENT_POLICIES],
      combatTimingEvents: [...COMBAT_TIMING_EVENTS],
      runtimeResourceKeys: [...RUNTIME_RESOURCE_KEYS],
      resourceKinds: [...RESOURCE_KINDS],
      resourceMaximumSources: [...RESOURCE_MAXIMUM_SOURCES],
      resourceRefreshTargets: [...RESOURCE_REFRESH_TARGETS],
      resourceExpiryTargets: [...RESOURCE_EXPIRY_TARGETS],
      resourceSpending: [...RESOURCE_SPENDING],
      resourceCeilings: [...RESOURCE_CEILINGS],
      resourceOverflowPolicies: [...RESOURCE_OVERFLOW_POLICIES],
      resourceUsageRestrictions: [...RESOURCE_USAGE_RESTRICTIONS],
      rollModes: [...ROLL_MODES],
      rollProcedures: [...ROLL_PROCEDURES],
      initiativeTiebreakKinds: [...INITIATIVE_TIEBREAK_KINDS],
      affinityRanks: [...AFFINITY_RANKS],
      affinityProgressionModes: [...AFFINITY_PROGRESSION_MODES],
      affinityAdvancementActions: [...AFFINITY_ADVANCEMENT_ACTIONS],
      affinityRankUpTargets: [...AFFINITY_RANK_UP_TARGETS],
      affinityRoles: [...AFFINITY_ROLES],
      actionImprovementPrerequisites: [...ACTION_IMPROVEMENT_PREREQUISITE_KINDS],
      actionImprovementModifications: [...ACTION_IMPROVEMENT_MODIFICATION_KINDS],
      // RULES-WO1: authored calculated values, Skill benefits and the Concentration rule (M5 constants; the per-field
      // input lists are exactly what the M5 reader allows at that field).
      canonStatuses: [...CANON_STATUSES],
      calculatedValuePlacements: [...CALCULATED_VALUE_PLACEMENTS],
      valueInputKinds: [...VALUE_INPUT_KINDS],
      // The guided input list omits reading ANOTHER calculated value (no static list of values exists to pick from).
      valueBaseSourceKinds: [...BENEFIT_AMOUNT_INPUT_KINDS],
      benefitAmountSourceKinds: [...BENEFIT_AMOUNT_INPUT_KINDS],
      concentrationCapacitySourceKinds: [...CONCENTRATION_CAPACITY_INPUT_KINDS],
      concentrationUpkeepSourceKinds: [...CONCENTRATION_UPKEEP_INPUT_KINDS],
      // RULES-WO1 Phase C reference families.
      armorCategories: [...ARMOR_CATEGORIES],
      stealthEffects: [...STEALTH_EFFECTS],
      conditionDurationModels: [...CONDITION_DURATION_MODELS],
      conditionOngoingTimings: [...CONDITION_ONGOING_TIMINGS],
      conditionStacking: [...CONDITION_STACKING],
      summonEngines: [...SUMMON_ENGINES],
      summonSustainModes: [...SUMMON_SUSTAIN_MODES],
      summonCostSourceKinds: [...SUMMON_COST_INPUT_KINDS],
      summonLimitSourceKinds: [...SUMMON_LIMIT_INPUT_KINDS],
      missionRuleShapes: [...MISSION_RULE_SHAPES],
      referenceRuleShapes: [...REFERENCE_RULE_SHAPES],
      clockVisibilities: [...CLOCK_VISIBILITIES],
      metamagicForms: [...METAMAGIC_FORMS],
      // RULES-WO1 Phase D.
      conditionTriggers: [...CONDITION_TRIGGERS],
      summonActionModels: [...SUMMON_ACTION_MODELS],
      summonActionTimings: [...SUMMON_ACTION_TIMINGS],
      summonResourceOwners: [...SUMMON_RESOURCE_OWNERS],
      summonRestrictionKinds: [...SUMMON_RESTRICTION_KINDS],
      summonDismissals: [...SUMMON_DISMISSALS],
      mageArtBenefitKinds: [...MAGE_ART_BENEFIT_KINDS],
      mageArtExceptionKinds: [...MAGE_ART_EXCEPTION_KINDS],
      weaponModificationChangeKinds: [...WEAPON_MODIFICATION_CHANGE_KINDS],
      prerequisiteGroupModes: [...SKILL_BENEFIT_GROUP_MODES],
      mageArtScalingSourceKinds: [...MAGE_ART_SCALING_INPUT_KINDS],
      // RULES-WO1 Phase F: the guided Spell / Maneuver component editors (Effects, Traits, construction rules).
      spellEffectFamilies: [...SPELL_EFFECT_FAMILIES],
      effectSubfamilies: [...EFFECT_SUBFAMILIES],
      effectResolutionPolicies: [...EFFECT_RESOLUTION_POLICIES],
      effectAttackTypes: [...EFFECT_ATTACK_TYPES],
      effectSaveSelectionPolicies: [...EFFECT_SAVE_SELECTION_POLICIES],
      effectParameterKinds: [...EFFECT_PARAMETER_KINDS],
      effectLimitKinds: [...EFFECT_LIMIT_KINDS],
      effectCostKinds: [...EFFECT_COST_KINDS],
      effectOutcomeKeys: [...EFFECT_OUTCOME_KEYS],
      effectOutcomeOperations: [...EFFECT_OUTCOME_OPERATIONS],
      targetCategories: [...TARGET_CATEGORIES],
      traitFamilies: [...TRAIT_FAMILIES],
      traitModifications: [...TRAIT_MODIFICATIONS],
      constructionPrerequisiteKinds: [...CONSTRUCTION_PREREQUISITE_KINDS],
      // RULES-WO2 W2-G31 / W2-G29.
      alternativeKinds: [...ALTERNATIVE_KINDS],
      weaponRangeClasses: [...WEAPON_RANGE_CLASSES],
      traitModificationsV2: [...TRAIT_MODIFICATIONS_V2],
      traitConversionDestinations: [...TRAIT_CONVERSION_DESTINATIONS],
      stackLimitKinds: [...STACK_LIMIT_KINDS],
      constructionSkillTracks: [...CONSTRUCTION_SKILL_TRACKS],
      mageArtImmunityKinds: [...MAGE_ART_IMMUNITY_KINDS],
      mageArtCalculationKinds: [...MAGE_ART_CALCULATION_KINDS],
      mageArtRangeTargetKinds: [...MAGE_ART_RANGE_TARGET_KINDS],
      targetingMeasures: [...TARGETING_MEASURES],
      conditionOutcomeKinds: [...CONDITION_OUTCOME_KINDS],
      conditionPreventions: [...CONDITION_PREVENTIONS],
      deliveryFamilies: [...DELIVERY_FAMILIES],
      targetCardinalityKinds: [...TARGET_CARDINALITY_KINDS],
      targetingRangeModels: [...TARGETING_RANGE_MODELS],
      targetingMeasureStatuses: [...TARGETING_MEASURE_STATUSES],
      targetingOriginModes: [...TARGETING_ORIGIN_MODES],
      auraSources: [...AURA_SOURCES],
      targetingPlacementModels: [...TARGETING_PLACEMENT_MODELS],
      sightPolicies: [...SIGHT_POLICIES],
      coverPolicies: [...COVER_POLICIES],
      targetingParameterKinds: [...TARGETING_PARAMETER_KINDS],
      targetingCostKinds: [...TARGETING_COST_KINDS],
      conditionCostMeanings: [...CONDITION_COST_MEANINGS],
      durationConcentrationModes: [...DURATION_CONCENTRATION_MODES],
      conditionNumericFacts: [...CONDITION_NUMERIC_FACTS],
      conditionSetFacts: [...CONDITION_SET_FACTS],
      targetingVariableSources: [...TARGETING_VARIABLE_SOURCES],
      componentAvailability: [...COMPONENT_AVAILABILITIES],
      foundationActionCategories: [...FOUNDATION_ACTION_CATEGORIES],
      effectFormulaSourceKinds: [...EFFECT_FORMULA_SOURCE_KINDS],
      comparisonTargets: [...COMPARISON_TARGETS],
      criticalThreatRules: [...CRITICAL_THREAT_RULES],
      criticalHitRules: [...CRITICAL_HIT_RULES],
      criticalDamageRules: [...CRITICAL_DAMAGE_RULES],
      statMasterySignals: [...STAT_MASTERY_SIGNALS],
      affinityAuthorityCapacitySources: [...AFFINITY_AUTHORITY_CAPACITY_SOURCES],
      castingConditionCapacitySources: [...CASTING_CONDITION_CAPACITY_SOURCES],
      chainBehaviors: [...CHAIN_BEHAVIORS],
      martialSaveControls: [...MARTIAL_SAVE_CONTROLS],
      activeMagicDismissals: [...ACTIVE_MAGIC_DISMISSAL],
      activeMagicDurations: [...ACTIVE_MAGIC_DURATIONS],
      manaLockAmountKinds: [...MANA_LOCK_AMOUNT_KINDS],
      improvedApCostModels: [...IMPROVED_AP_COST_MODELS],
    },
    fixedLists: Object.fromEntries([
      ["rollComparisonOperators", [...ROLL_COMPARISON_OPERATORS]],
      ["martialSaveRanks", Object.keys(EFFECT_EXECUTION_POLICY.martialSaveControl)],
      ...Object.entries(EFFECT_CATEGORIES).map(([family, list]) => [`effectCategories:${family}`, [...list]]),
      ...Object.entries(ROLL_MODE_VARIABLES).map(([mode, vars]) => [`naturalRolls:${mode}`, [...vars]]),
      ...Object.entries(CONSTRUCTION_FORMULA_INPUTS).map(([slot, vars]) => [`constructionInputs:${slot}`, [...vars]]),
      ...Object.entries(CONDITION_POLICY_FORMULA_INPUTS).map(([slot, vars]) => [`conditionPolicyInputs:${slot}`, [...vars]]),
      ...Object.entries(MANEUVER_COST_POLICY.formulas).map(([slot, f]) => [`maneuverCostInputs:${slot}`, [...f.variables]]),
      ...Object.entries(ACTIVE_MAGIC_FORMULA_INPUTS).map(([slot, vars]) => [`activeMagicInputs:${slot}`, [...vars]]),
    ]),
    rulingDefaults: JSON.parse(JSON.stringify({ conditionPolicy: CONDITION_POLICY, maneuverCostPolicy: MANEUVER_COST_POLICY, effectExecutionPolicy: EFFECT_EXECUTION_POLICY, activeMagicPolicy: ACTIVE_MAGIC_POLICY })) as Record<string, unknown>,
    legacyTerms: TERMINOLOGY_INVENTORY.filter((t) => t.status === "LEGACY" && t.canonicalTerm !== null)
      .map((t) => ({ legacyTerm: t.term, canonicalTerm: t.canonicalTerm as string }))
      .sort((a, b) => (a.legacyTerm < b.legacyTerm ? -1 : a.legacyTerm > b.legacyTerm ? 1 : 0)),
    capabilities: Object.fromEntries(PROWESS_DEFINITION_KIND_NAMES.map((k) => [k, capabilityOf(k)])),
  };
}

/** The catalog row of a kind, or null when the value is not an M5 Definition kind at all. */
export function authoringKind(kind: unknown): AuthoringDefinitionKind | null {
  return isProwessDefinitionKind(kind) ? kindRow(kind) : null;
}
