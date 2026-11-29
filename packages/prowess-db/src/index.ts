/**
 * @prowess/db
 *
 * Centralized PostgreSQL persistence boundary. Owns the Prisma schema,
 * migrations, and the single shared PrismaClient instance.
 *
 * Framework-independent domain packages (@prowess/model, @prowess/rules and
 * later @prowess/canon) must never import from this package or
 * from Prisma directly — the dependency direction is:
 *
 *   prowess-model  <-  this package (@prowess/db)  <-  application
 *
 * never the reverse.
 */
export { prisma } from "./client.js";
export {
  assertSafeToResetTestDatabase,
  assertRunningAgainstTestDatabase,
  UnsafeTestDatabaseResetError,
  type TestDatabaseGuardOptions,
} from "./testDatabaseGuard.js";
export { createEntity, getEntityById, findEntityByCanonicalKey } from "./entity/index.js";
export type { CreateEntityInput } from "./entity/index.js";
export {
  createEntityVersion,
  getEntityVersion,
  listEntityVersions,
  getLatestEntityVersion,
  updateDraftEntityVersion,
  transitionEntityVersionStatus,
} from "./entity-version/index.js";
export {
  createEntityAlias,
  listEntityAliases,
  findEntitiesByAlias,
  removeEntityAlias,
} from "./entity-alias/index.js";
export type { AliasEntityMatch } from "./entity-alias/index.js";
export {
  createKeywordCategory,
  getKeywordCategory,
  findKeywordCategoryByCanonicalKey,
  listKeywordCategories,
} from "./keyword-category/index.js";
export {
  createKeywordDefinition,
  getKeywordDefinition,
  findKeywordDefinitionByCanonicalKey,
  listKeywordDefinitions,
  changeKeywordPresentation,
  getKeywordUsage,
  type KeywordPresentationEdit,
} from "./keyword-definition/index.js";
export {
  assignKeywordToEntity,
  removeKeywordFromEntity,
  listEntityKeywords,
  findEntitiesByKeyword,
} from "./entity-keyword/index.js";
export type { EntityKeywordAssignment, EntityKeywordMatch } from "./entity-keyword/index.js";
export {
  assignKeywordToEntityVersion,
  removeKeywordFromEntityVersion,
  listEntityVersionKeywords,
  findEntityVersionsByKeyword,
} from "./entity-version-keyword/index.js";
export type {
  EntityVersionKeywordAssignment,
  EntityVersionKeywordMatch,
} from "./entity-version-keyword/index.js";
export {
  createEntityRelationship,
  getEntityRelationship,
  getOutgoingRelationships,
  getIncomingRelationships,
  removeEntityRelationship,
} from "./entity-relationship/index.js";
export type { RelationshipWithCounterpart } from "./entity-relationship/index.js";
export {
  createSourceDocument,
  getSourceDocument,
  listSourceDocuments,
} from "./source-document/index.js";
export {
  createSourceReference,
  getSourceReference,
  listSourceReferencesForVersion,
  listSourceReferencesForDocument,
  removeSourceReference,
} from "./source-reference/index.js";
export {
  createSourceSnapshot,
  findSourceSnapshotByContentHash,
  getSourceSnapshot,
  listSourceSnapshots,
} from "./source-snapshot/index.js";
export {
  getSourceAsset,
  getSourceBlock,
  getSourceSection,
  getSourceSectionContent,
  getSourceSnapshotIngestion,
  getSourceStructure,
  getSourceTable,
  hashSourceStructure,
  ingestSourceStructure,
  listSourceAssetPlacements,
  listSourceAssets,
  listSourceSectionChildren,
} from "./source-structure/index.js";
export type { IngestSourceStructureResult } from "./source-structure/index.js";
export { ingestSourceSnapshot, parseDocxStructure, DOCX_MIME_TYPE, DOCX_PARSER_NAME, DOCX_PARSER_VERSION } from "./source-ingestion/index.js";
export type { DocxDeclaredMetadata, IngestSourceSnapshotInput, IngestSourceSnapshotResult, ParsedDocx } from "./source-ingestion/index.js";
export { createImportBatch, getImportBatch, getImportBatchSummary, listImportBatches } from "./import-batch/index.js";
export type { CreateImportBatchResult } from "./import-batch/index.js";
export { getExtractionCandidate, listExtractionCandidates, recordExtractionCandidates } from "./extraction-candidate/index.js";
export type { RecordExtractionCandidatesResult } from "./extraction-candidate/index.js";
export { extractImportBatch, getExtractionResult, verifyExtractionOutput } from "./extraction/index.js";
export {
  analyzeImportBatchMatches,
  getCandidateMatchAssessment,
  getImportMatchRun,
  listCandidateDuplicateGroups,
  listCandidateMatchAssessments,
  listImportMatchRuns,
} from "./import-match/index.js";
export {
  analyzeImportConflicts,
  completeImportReview,
  getImportDecision,
  getImportReviewSummary,
  listImportDecisionsForBatch,
  listImportDecisionsForCandidate,
  reviewImportCandidate,
} from "./import-review/index.js";
export { listEntities } from "./entity-query/index.js";
export type {
  EntityListItem,
  ListEntitiesQuery,
  ListEntitiesResult,
} from "./entity-query/index.js";
export type { PrismaClient } from "../generated/prisma/client.js";
export { createRuleset, findRulesetByCanonicalKey, getRuleset, listRulesets } from "./ruleset/index.js";
export type { ListRulesetsFilters } from "./ruleset/index.js";
export {
  createRulesetManifest,
  getLatestRulesetManifest,
  getManifestEntry,
  getRulesetManifest,
  listRulesetManifests,
  resolveEntityVersionFromManifest,
} from "./ruleset-manifest/index.js";
export { getEffectiveManifestEntries, resolveEffectiveEntityVersion } from "./ruleset-inheritance/index.js";
// M4-WO2: exact Manifest / Release → the M4 RulesetContext consumed by pure evaluation. No Ruleset-id-only resolver exists.
export { resolveRulesetContextFromManifest, resolveRulesetContextFromRelease } from "./ruleset-context/index.js";

// M5-WO1: exact Prowess Definition materialization — loads the exact pinned versions of an exact RulesetContext.
export {
  materializeProwessDefinitionBundle,
  materializeProwessDefinitionsFromManifest,
  materializeProwessDefinitionsFromRelease,
} from "./prowess-definition/index.js";
export {
  createCanonPolicy,
  getCanonPolicy,
  getLatestCanonPolicy,
  getSourceAuthorityRecord,
  listCanonPolicies,
  resolveSourceAuthority,
} from "./canon-policy/index.js";
export { createRuleConflict, getRuleConflict, listRuleConflicts, listRuleConflictsForEntity } from "./rule-conflict/index.js";
export { createCanonDecision, getCanonDecision, listCanonDecisions, listCanonDecisionsForConflict } from "./canon-decision/index.js";
export {
  analyzeChangeSetImpact,
  createChangeSet,
  getChangeSet,
  listChangeSets,
  proposeChangeSetFromCanonDecision,
} from "./change-set/index.js";
export { approveChangeSet, approveRuleset, rejectChangeSet, submitChangeSetForReview, submitRulesetForReview } from "./review-lifecycle/index.js";
export {
  compareRulesetReleases,
  getLatestRulesetRelease,
  getRulesetRelease,
  listRulesetReleases,
  publishRulesetRelease,
  verifyRulesetReleaseManifestHash,
} from "./ruleset-release/index.js";
export { createMigrationPlan, getMigrationPlan, listMigrationPlans, previewRulesetMigration } from "./migration-plan/index.js";
export {
  AUTHORING_ISSUE_CODES,
  createAuthoredDefinition,
  createAuthoredRevision,
  getAuthoringCatalog,
  listAuthoringDefinitions,
  proposeDefinitionChangeSet,
  updateAuthoredDraftDefinition,
  searchAuthoringKeywords,
  searchDefinitionReferences,
  submitAuthoredRevisionForReview,
  validateAuthoringCandidate,
  validateStoredRevision,
} from "./compendium-authoring/index.js";
export type {
  AuthoredDefinitionResult,
  AuthoringCatalog,
  AuthoringDefinitionKind,
  AuthoringDefinitionListItem,
  AuthoringValidationIssue,
  AuthoringValidationResult,
  CreateAuthoredDefinitionInput,
  CreateAuthoredRevisionInput,
  DefinitionReferenceCandidate,
  ProposeDefinitionChangeSetInput,
  UpdateAuthoredDraftDefinitionInput,
} from "./compendium-authoring/index.js";

export {
  GENERIC_KIND_FACET,
  compareReferenceReleases,
  getReferenceEntry,
  getReferenceRelease,
  listReferenceEntries,
  listReferenceReleases,
  resolveLatestReferenceRelease,
} from "./compendium-reference/index.js";
export type {
  DeclaredDefinition,
  ReferenceComparison,
  ReferenceComparisonEntry,
  ReferenceDefinitionReference,
  ReferenceEntryCard,
  ReferenceEntryDetail,
  ReferenceEntryPage,
  ReferenceEntryQuery,
  ReferenceKindInfo,
  ReferenceRelationship,
  ReferenceReleaseDetail,
  ReferenceReleaseSummary,
  ReferenceRulesetSummary,
  ReferenceSource,
} from "./compendium-reference/index.js";
export {
  createCharacter,
  finalizeCharacterCoreCreation,
  getCharacter,
  getCharacterCreationContext,
  getReleaseCharacterCreationCapability,
  listCharacters,
  saveCharacterCreation,
  updateCharacterProfile,
  validateCharacterCandidate,
} from "./character/index.js";
export type { CharacterCreationContext, CharacterDetail, CharacterListItem, CharacterReleaseSummary, CharacterStoredChoices, CreationOption } from "./character/index.js";
// PAS-10 M6-WO4 — Character advancement (one Level per atomic commit, from the exact Release) and read-only access.
export {
  advanceCharacter,
  getCharacterAccess,
  getCharacterAdvancementContext,
  getCharacterDefinitionEligibility,
  listCharacterEligibleDefinitions,
  previewCharacterAdvancementFor,
} from "./character/index.js";
export type { AdvancementOption, CharacterAccess, CharacterAdvancementContext, CharacterAdvancementHistoryEntry } from "./character/index.js";
// PAS-10 M6-WO5 — Digital Character Sheet (one read model; play state, sheet text and portrait framing; no mechanics).
export {
  PORTRAIT_MAX_BYTES,
  PORTRAIT_MIME_TYPES,
  SHEET_TEXT_LIMITS,
  checkPortraitImage,
  getCharacterPortraitImage,
  getCharacterSheet,
  removeCharacterPortrait,
  sniffPortraitType,
  updateCharacterPlayState,
  updateCharacterPortraitFraming,
  updateCharacterSheetNotes,
  uploadCharacterPortrait,
} from "./character/index.js";
export type { CharacterSheetView } from "./character/index.js";
export { getReferenceAttackLibrary, getReferenceWeaponLibrary } from "./weapon-library/index.js";
export type { ReferenceAttack, ReferenceTraitUse, ReferenceWeapon, ReferenceWeaponLibrary } from "./weapon-library/index.js";
// PAS-10 M6-WO6 — Weapon & Attack Library (loadout choice; the Attack Library and shield bonuses are derived by @prowess/game).
export { getCharacterAttacks, getCharacterWeapons, updateCharacterWeaponLoadout } from "./character/index.js";
export { getCharacterArmor, updateCharacterWornArmor, type CharacterArmorView } from "./character/index.js";
export { getCharacterSavingThrows, recordCharacterSavingThrowChoice, type CharacterSavingThrowsView } from "./character/index.js";
export { getCharacterResistances, recordCharacterResistanceChoice, type CharacterResistancesView } from "./character/index.js";
export type { CharacterAttacksView, CharacterWeaponOption, CharacterWeaponsView, EquippedSummary } from "./character/index.js";
// PAS-10 M6-WO7 — Signature Spell Builder (Character-owned Spells; the M5 engine evaluates every read and write).
export {
  createCharacterSignatureSpell,
  finalizeCharacterSignatureSpell,
  getCharacterAbilities,
  getCharacterSignatureSpell,
  getSignatureSpellBuilder,
  rebuildCharacterSignatureSpell,
  retireCharacterSignatureSpell,
  updateCharacterSignatureSpellDraft,
  validateCharacterSignatureSpell,
} from "./character/index.js";
export type { CharacterAbilitiesView, SignatureSpellBuilderView, SignatureSpellDetailView, SignatureSpellEntry, SheetSignatureSpell } from "./character/index.js";

export { createCharacterSignatureManeuver, getCharacterSignatureManeuver, getSignatureManeuverBuilder, updateCharacterSignatureManeuverDraft, validateCharacterSignatureManeuver, finalizeCharacterSignatureManeuver, rebuildCharacterSignatureManeuver, retireCharacterSignatureManeuver, type SignatureManeuverDetailView, type SignatureManeuverEntry, type SignatureManeuverBuilderView } from "./character/signature-maneuver-service.js";
// PAS-10 M6-WO9 — Ability Card System (Phase B): read-only Character Card Library and Action Directory (no routes yet).
export { getCharacterActionDirectory, getCharacterCardLibrary } from "./character/index.js";
export type { AbilityCardEntry, CardSlot, CharacterActionDirectoryView, CharacterCardLibraryView } from "./character/index.js";
// PAS-10 M6-WO10 Character Play Workspace.
export { commitCharacterPlayOperation, getCharacterPlayWorkspace, listCharacterPlayEvents, previewCharacterPlayOperation } from "./character/index.js";
export type { CharacterPlayWorkspaceView, PlayCommitResult, PlayEventView, PlayVersions } from "./character/index.js";
// PRE-M7-WO1: Compendium rule control — four read-only / side-effect-free operations: what a Stat affects, where a rule
// is used, the Draft preview (published Release vs never-persisted candidate) and the pure guided-Formula operation.
export { formulaGuide, getRuleUsage, getStatImpacts, previewAuthoredRules, previewReferenceDefinition, previewRuleCandidate } from "./compendium-rules/index.js";
export type { AuthoredRuleSample, AuthoredRulesPreview, AuthoredRulesSide } from "./compendium-rules/index.js";
export type { FormulaDescription, PreviewExample, PreviewOutcome, RuleCandidatePreview, RuleDefinitionSummary, RuleUsage, StatImpactRow, StatImpacts } from "./compendium-rules/index.js";
// M7-WO1 Encounter foundation and roster (encounter preparation only — no combat, no Character resource writes).
export { commandEncounter, createEncounter, getEncounter, listEncounterCandidates, listEncounterEvents, listEncounters } from "./encounter/index.js";
export type { EncounterCandidate, EncounterCommandResult, EncounterEventView, EncounterListItem, EncounterParticipantView, EncounterReadiness, EncounterReleaseView, EncounterSideView, EncounterView, ReadinessItem } from "./encounter/index.js";
export { listAuthoringOptions, lookupSourceSections } from "./compendium-rules/index.js";
export type { AuthoringOption, KindCapability, KindExecution, KindPreview, SourceSectionLookup, SourceSectionOption } from "./compendium-rules/index.js";
