import { readFileSync } from "node:fs";
/**
 * EntityVersion lifecycle & mutation integration tests (PAS-10 M1-WO3
 * §20–29).
 *
 * Runs only against prowess_studio_test — see tests/integration/setup.mjs
 * and the assertRunningAgainstTestDatabase() guard in beforeAll below.
 * Uses only the public Entity/EntityVersion services.
 */
import {
  DomainError,
  ENTITY_VERSION_ERROR_CODES,
  type EntityVersion,
  type EntityVersionStatus,
} from "@prowess/model";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as DbPackage from "../../src/index";
import {
  createEntity,
  createEntityVersion,
  getEntityVersion,
  prisma,
  transitionEntityVersionStatus,
  updateDraftEntityVersion,
} from "../../src/index";
import { assertRunningAgainstTestDatabase } from "../../src/testDatabaseGuard";
import { getTestDatabaseUrl } from "./env";

const TEST_DATABASE_URL = getTestDatabaseUrl();
const FIXTURE_PREFIX = "test.";
// Cleanup touches ONLY this file's own fixtures (PRE-M7-WO1 F12): a database-wide "test." sweep also deleted — or, when
// another suite's rows were still referenced, failed on — fixtures this file does not own.
const OWN_PREFIX = `${FIXTURE_PREFIX}lifecycle.`;
let fixtureCounter = 0;

/** Unique canonical keys per test, so tests never collide with each other. */
function nextCanonicalKey(label: string): string {
  fixtureCounter += 1;
  return `${FIXTURE_PREFIX}lifecycle.${label}_${fixtureCounter}`;
}

/** Creates an Entity plus a single DRAFT EntityVersion for it. */
async function createDraftVersion(
  label: string,
  overrides: Partial<Parameters<typeof createEntityVersion>[1]> = {},
): Promise<EntityVersion> {
  const entity = await createEntity({
    entityType: "GENERIC_RULE",
    canonicalKey: nextCanonicalKey(label),
  });
  return createEntityVersion(entity.id, { displayName: label, ...overrides });
}

/** Applies a sequence of valid transitions in order, returning the final Version. */
async function progressThrough(
  versionId: string,
  path: readonly EntityVersionStatus[],
): Promise<EntityVersion> {
  let current: EntityVersion | undefined;
  for (const status of path) {
    current = await transitionEntityVersionStatus(versionId, status);
  }
  return current!;
}

describe("EntityVersion lifecycle & mutation (prowess_studio_test only)", () => {
  beforeAll(() => {
    assertRunningAgainstTestDatabase(TEST_DATABASE_URL);
  });

  afterAll(async () => {
    const testEntities = await prisma.entity.findMany({
      where: { canonicalKey: { startsWith: OWN_PREFIX } },
      select: { id: true },
    });
    const testEntityIds = testEntities.map((e) => e.id);
    await prisma.entityVersion.deleteMany({ where: { entityId: { in: testEntityIds } } });
    await prisma.entity.deleteMany({ where: { canonicalKey: { startsWith: OWN_PREFIX } } });
  });

  it("updates a DRAFT Version's content, changing updatedAt but not createdAt/id/revisionNumber", async () => {
    const draft = await createDraftVersion("draft_mutation", {
      structuredData: { value: 1 },
    });

    // Ensure a measurable clock difference before the update.
    await new Promise((resolve) => setTimeout(resolve, 10));

    const updated = await updateDraftEntityVersion(draft.id, {
      displayName: "Updated Name",
      rulesText: "New rules text",
      structuredData: { value: 2 },
    });

    expect(updated.id).toBe(draft.id);
    expect(updated.revisionNumber).toBe(draft.revisionNumber);
    expect(updated.displayName).toBe("Updated Name");
    expect(updated.rulesText).toBe("New rules text");
    expect(updated.structuredData).toEqual({ value: 2 });
    expect(updated.createdAt.getTime()).toBe(draft.createdAt.getTime());
    expect(updated.updatedAt.getTime()).toBeGreaterThan(draft.updatedAt.getTime());
  });

  describe("protected statuses reject content mutation with ENTITY_VERSION.IMMUTABLE", () => {
    const cases: Array<{ status: EntityVersionStatus; path: EntityVersionStatus[] }> = [
      { status: "IN_REVIEW", path: ["IN_REVIEW"] },
      { status: "APPROVED", path: ["IN_REVIEW", "APPROVED"] },
      { status: "PLAYTEST", path: ["IN_REVIEW", "APPROVED", "PLAYTEST"] },
      { status: "CANON", path: ["IN_REVIEW", "APPROVED", "PLAYTEST", "CANON"] },
      {
        status: "SUPERSEDED",
        path: ["IN_REVIEW", "APPROVED", "PLAYTEST", "SUPERSEDED"],
      },
      { status: "ARCHIVED", path: ["ARCHIVED"] },
    ];

    it.each(cases)("rejects mutation once a Version reaches $status", async ({ status, path }) => {
      const draft = await createDraftVersion(`protected_${status.toLowerCase()}`);
      const progressed = await progressThrough(draft.id, path);
      expect(progressed.status).toBe(status);

      const attempt = updateDraftEntityVersion(draft.id, { displayName: "Should not apply" });

      await expect(attempt).rejects.toMatchObject({ code: ENTITY_VERSION_ERROR_CODES.IMMUTABLE });
      await expect(attempt.catch((e: unknown) => e)).resolves.toBeInstanceOf(DomainError);

      const stillUnchanged = await getEntityVersion(draft.id);
      expect(stillUnchanged.displayName).not.toBe("Should not apply");
    });
  });

  it("allows IN_REVIEW to reopen to DRAFT and become editable again", async () => {
    const draft = await createDraftVersion("reopen_review");
    await transitionEntityVersionStatus(draft.id, "IN_REVIEW");

    const blocked = updateDraftEntityVersion(draft.id, { displayName: "Blocked" });
    await expect(blocked).rejects.toMatchObject({ code: ENTITY_VERSION_ERROR_CODES.IMMUTABLE });

    await transitionEntityVersionStatus(draft.id, "DRAFT");
    const edited = await updateDraftEntityVersion(draft.id, { displayName: "Edited after reopen" });

    expect(edited.displayName).toBe("Edited after reopen");
    expect(edited.status).toBe("DRAFT");
  });

  it("progresses through the full valid lifecycle sequence, persisting each transition", async () => {
    const draft = await createDraftVersion("full_progression");
    const sequence: EntityVersionStatus[] = [
      "IN_REVIEW",
      "APPROVED",
      "PLAYTEST",
      "CANON",
      "SUPERSEDED",
      "ARCHIVED",
    ];

    for (const status of sequence) {
      const result = await transitionEntityVersionStatus(draft.id, status);
      expect(result.status).toBe(status);
      const reread = await getEntityVersion(draft.id);
      expect(reread.status).toBe(status);
    }
  });

  describe("invalid transitions are rejected and leave status unchanged", () => {
    it("DRAFT -> CANON is rejected", async () => {
      const draft = await createDraftVersion("invalid_draft_to_canon");
      await expect(transitionEntityVersionStatus(draft.id, "CANON")).rejects.toMatchObject({
        code: ENTITY_VERSION_ERROR_CODES.INVALID_STATUS_TRANSITION,
      });
      const reread = await getEntityVersion(draft.id);
      expect(reread.status).toBe("DRAFT");
    });

    it("CANON -> DRAFT is rejected", async () => {
      const draft = await createDraftVersion("invalid_canon_to_draft");
      await progressThrough(draft.id, ["IN_REVIEW", "APPROVED", "PLAYTEST", "CANON"]);
      await expect(transitionEntityVersionStatus(draft.id, "DRAFT")).rejects.toMatchObject({
        code: ENTITY_VERSION_ERROR_CODES.INVALID_STATUS_TRANSITION,
      });
      const reread = await getEntityVersion(draft.id);
      expect(reread.status).toBe("CANON");
    });

    it("ARCHIVED -> DRAFT is rejected (ARCHIVED is terminal)", async () => {
      const draft = await createDraftVersion("invalid_archived_to_draft");
      await progressThrough(draft.id, ["ARCHIVED"]);
      await expect(transitionEntityVersionStatus(draft.id, "DRAFT")).rejects.toMatchObject({
        code: ENTITY_VERSION_ERROR_CODES.INVALID_STATUS_TRANSITION,
      });
      const reread = await getEntityVersion(draft.id);
      expect(reread.status).toBe("ARCHIVED");
    });

    it("SUPERSEDED -> CANON is rejected", async () => {
      const draft = await createDraftVersion("invalid_superseded_to_canon");
      await progressThrough(draft.id, ["IN_REVIEW", "APPROVED", "PLAYTEST", "SUPERSEDED"]);
      await expect(transitionEntityVersionStatus(draft.id, "CANON")).rejects.toMatchObject({
        code: ENTITY_VERSION_ERROR_CODES.INVALID_STATUS_TRANSITION,
      });
      const reread = await getEntityVersion(draft.id);
      expect(reread.status).toBe("SUPERSEDED");
    });
  });

  it("lets a CANON Version serve as the parent of a new DRAFT revision, unchanged", async () => {
    const rev1 = await createDraftVersion("canon_parent", { structuredData: { value: 10 } });
    const entityId = rev1.entityId;
    await progressThrough(rev1.id, ["IN_REVIEW", "APPROVED", "PLAYTEST", "CANON"]);

    const rev2 = await createEntityVersion(entityId, {
      displayName: "Successor",
      parentVersionId: rev1.id,
    });

    expect(rev2.status).toBe("DRAFT");
    expect(rev2.parentVersionId).toBe(rev1.id);

    const rev1AfterChildCreation = await getEntityVersion(rev1.id);
    expect(rev1AfterChildCreation.status).toBe("CANON");
    expect(rev1AfterChildCreation.structuredData).toEqual({ value: 10 });
  });

  it("keeps historical revisions independent through a DRAFT mutation, then protects the mutated one", async () => {
    const rev1 = await createDraftVersion("historical_independence", {
      structuredData: { value: 10 },
    });
    const entityId = rev1.entityId;
    const rev2 = await createEntityVersion(entityId, {
      displayName: "Revision 2",
      structuredData: { value: 20 },
    });

    const rev2Mutated = await updateDraftEntityVersion(rev2.id, { structuredData: { value: 30 } });
    expect(rev2Mutated.structuredData).toEqual({ value: 30 });

    const rev1Unchanged = await getEntityVersion(rev1.id);
    expect(rev1Unchanged.structuredData).toEqual({ value: 10 });

    await transitionEntityVersionStatus(rev2.id, "IN_REVIEW");
    const furtherMutation = updateDraftEntityVersion(rev2.id, { structuredData: { value: 40 } });
    await expect(furtherMutation).rejects.toMatchObject({ code: ENTITY_VERSION_ERROR_CODES.IMMUTABLE });
  });

  it("race safety: a concurrent content mutation and DRAFT->IN_REVIEW transition never corrupt state", async () => {
    const draft = await createDraftVersion("race_safety", { displayName: "Original" });

    const [mutationResult, transitionResult] = await Promise.allSettled([
      updateDraftEntityVersion(draft.id, { displayName: "Mutated" }),
      transitionEntityVersionStatus(draft.id, "IN_REVIEW"),
    ]);

    // The transition has no content precondition beyond status === DRAFT,
    // which held at least once — it must always eventually succeed.
    expect(transitionResult.status).toBe("fulfilled");

    const final = await getEntityVersion(draft.id);
    expect(final.status).toBe("IN_REVIEW");

    if (mutationResult.status === "fulfilled") {
      // The mutation's atomic UPDATE committed before the transition's —
      // valid outcome (a): content changed, and the transition still
      // succeeded afterward since it doesn't check content.
      expect(final.displayName).toBe("Mutated");
    } else {
      // The transition's atomic UPDATE committed first — valid outcome
      // (b): the mutation's conditional WHERE status='DRAFT' matched
      // nothing once status had already moved, so it must have failed
      // with exactly IMMUTABLE, never a raw/opaque error, and content
      // must be untouched.
      expect(mutationResult.reason).toMatchObject({
        code: ENTITY_VERSION_ERROR_CODES.IMMUTABLE,
      });
      expect(final.displayName).toBe("Original");
    }
  });

  it("exposes no public operation that bypasses lifecycle rules via a generic update", () => {
    // Regression guard (PAS-10 M1-WO3 §29): enumerate @prowess/db's actual
    // public export surface and confirm it matches exactly the intended
    // allowlist — no generic `updateEntityVersion`/`setEntityVersion`-style
    // function, and no raw Prisma update payload type, ever gets added
    // without this test failing first.
    const exportedNames = Object.keys(DbPackage).sort();
    // PRE-M7-WO1 added formulaGuide (pure: classifies / prints the engine-validated Formula tree), getStatImpacts and
    // getRuleUsage (reads of one exact Release's rule graph) and previewRuleCandidate (evaluates a never-persisted
    // candidate; no write). None mutates anything.
    // RULES-WO1 added previewAuthoredRules (evaluates the published Release and a never-persisted candidate overlay;
    // no write — proven by the row counts in rules-wo1-authored-rules.test.ts). Its Phase C adds three reads:
    // RULES-WO1 Phase E adds changeKeywordPresentation (a compare-and-set edit of a Keyword's NAME / description /
    // deprecated mark only — never its key or category; imported Keywords refused; not an EntityVersion write) and
    // getKeywordUsage (counts; SELECT-only). Proven in rules-wo1-authored-rules.test.ts.
    // listAuthoringOptions (named Skill ranks and calculated values for pickers), lookupSourceSections (section titles
    // for the readable source picker) and previewReferenceDefinition (a sample-input preview of one stored revision).
    // All are SELECT-only — no mutation (rules-wo1-authored-rules.test.ts).
    // M4-WO2 added resolveRulesetContextFromManifest / resolveRulesetContextFromRelease: exact-id, read-only builders of
    // the M4 RulesetContext (SELECTs only — proven by the table fingerprints in ruleset-context.test.ts). No mutation.
    // M3-WO6 added reviewImportCandidate (the ONLY Candidate status change: an explicit, append-only, atomic decision),
    // completeImportReview (REVIEWING -> COMPLETED) and reads. No generic setter; nothing is materialized.
    // M3-WO4 added analyzeImportBatchMatches (idempotent, insert-only identity analysis) and five reads. Matching never
    // creates or updates an Entity, alias, Version or Candidate.
    // M3-WO3 added extractImportBatch (explicit, idempotent extraction of the Batch's exact registered extractor),
    // getExtractionResult and verifyExtractionOutput (reads). No status setter, review or Entity operation.
    // M3-WO2 added createImportBatch (idempotent), recordExtractionCandidates (idempotent, atomic, INSERT-only) and
    // reads (get/list Batch, Batch summary, get/list Candidate). No update, delete, status setter or review operation.
    // M3-WO1 added the structured-source layer: one creation (createSourceSnapshot), two idempotent INSERT-only
    // ingestions (ingestSourceSnapshot, ingestSourceStructure), the structural parser and its constants, a hash
    // helper, and reads. No update, delete or status setter for any source-structure record.
    // M2-WO8 added five review transitions and six release operations (publish + five reads; no release mutation or delete).
    // M2-WO7 added five ChangeSet operations (create, two reads, explicit decision translation, read-only impact; no apply/execute).
    // M2-WO6 added four decision operations (create + reads only; no update, apply, delete, or status setter).
    // M2-WO5 added four conflict operations (create + reads only; no status transition, edit, or delete).
    // M2-WO4 added six policy operations (create + reads + authority resolution; no mutation).
    // M2-WO3 added two inheritance operations (effective resolution and effective composition; reads only).
    // M2-WO2 added six manifest operations (create + reads only; no entry mutation).
    // M2-WO1 added createRuleset / findRulesetByCanonicalKey / getRuleset / listRulesets
    // (read + create only — no Ruleset mutation is exposed yet).
    // M1-WO11: this allowlist was frozen at M1-WO3's 13 names and never
    // updated as M1-WO4..WO8 legitimately added more (found by the first real
    // CI run). It is now the reviewed M1 surface. Adding an export still
    // fails this test first, by design — update the list deliberately.
    expect(exportedNames).toEqual(
      [
        "UnsafeTestDatabaseResetError",
        "assertRunningAgainstTestDatabase",
        "assertSafeToResetTestDatabase",
        "assignKeywordToEntity",
        "assignKeywordToEntityVersion",
        "changeKeywordPresentation",
        "createEntity",
        "createCanonPolicy",
        "createCanonDecision",
        "createChangeSet",
        "createMigrationPlan",
        "getMigrationPlan",
        "listMigrationPlans",
        "previewRulesetMigration",
        "submitChangeSetForReview",
        "approveChangeSet",
        "rejectChangeSet",
        "submitRulesetForReview",
        "approveRuleset",
        "publishRulesetRelease",
        "getRulesetRelease",
        "listRulesetReleases",
        "getLatestRulesetRelease",
        "verifyRulesetReleaseManifestHash",
        "compareRulesetReleases",
        "createRuleConflict",
        "createEntityAlias",
        "createEntityRelationship",
        "createEntityVersion",
        "createRuleset",
        "createRulesetManifest",
        "createKeywordCategory",
        "createKeywordDefinition",
        "createSourceDocument",
        "createSourceReference",
        "createSourceSnapshot",
        "createImportBatch",
        "getImportBatch",
        "getImportBatchSummary",
        "listImportBatches",
        "recordExtractionCandidates",
        "getExtractionCandidate",
        "listExtractionCandidates",
        "extractImportBatch",
        "getExtractionResult",
        "verifyExtractionOutput",
        "analyzeImportBatchMatches",
        "getImportMatchRun",
        "listImportMatchRuns",
        "getCandidateMatchAssessment",
        "listCandidateMatchAssessments",
        "listCandidateDuplicateGroups",
        "reviewImportCandidate",
        "getImportDecision",
        "listImportDecisionsForCandidate",
        "listImportDecisionsForBatch",
        "analyzeImportConflicts",
        "getImportReviewSummary",
        "completeImportReview",
        "DOCX_MIME_TYPE",
        "DOCX_PARSER_NAME",
        "DOCX_PARSER_VERSION",
        "findSourceSnapshotByContentHash",
        "getSourceAsset",
        "getSourceBlock",
        "getSourceSection",
        "getSourceSectionContent",
        "getSourceSnapshot",
        "getSourceSnapshotIngestion",
        "getSourceStructure",
        "getSourceTable",
        "hashSourceStructure",
        "ingestSourceSnapshot",
        "ingestSourceStructure",
        "listSourceAssetPlacements",
        "listSourceAssets",
        "listSourceSectionChildren",
        "listSourceSnapshots",
        "lookupSourceSections",
        // M5-WO1: exact Prowess Definition materialization — read-only loads of an exact RulesetContext's pinned versions.
        "materializeProwessDefinitionBundle",
        "materializeProwessDefinitionsFromManifest",
        "materializeProwessDefinitionsFromRelease",
        "parseDocxStructure",
        "findEntitiesByAlias",
        "findEntitiesByKeyword",
        "findEntityByCanonicalKey",
        "findEntityVersionsByKeyword",
        "findKeywordCategoryByCanonicalKey",
        "findKeywordDefinitionByCanonicalKey",
        "findRulesetByCanonicalKey",
        "getEntityById",
        "getEffectiveManifestEntries",
        "getCanonPolicy",
        "getCanonDecision",
        "getChangeSet",
        "getRuleConflict",
        "getEntityRelationship",
        "getEntityVersion",
        "getIncomingRelationships",
        "getKeywordCategory",
        "getKeywordDefinition",
        "getKeywordUsage",
        "getLatestEntityVersion",
        "getLatestCanonPolicy",
        "getLatestRulesetManifest",
        "getManifestEntry",
        "getOutgoingRelationships",
        "getRuleset",
        "getRulesetManifest",
        "getSourceDocument",
        "getSourceReference",
        "getSourceAuthorityRecord",
        "listEntities",
        "listCanonPolicies",
        "listCanonDecisions",
        "listCanonDecisionsForConflict",
        "listChangeSets",
        "proposeChangeSetFromCanonDecision",
        "analyzeChangeSetImpact",
        "listRuleConflicts",
        "listRuleConflictsForEntity",
        "listEntityAliases",
        "listEntityKeywords",
        "listEntityVersionKeywords",
        "listEntityVersions",
        "listKeywordCategories",
        "listKeywordDefinitions",
        "listRulesets",
        "listRulesetManifests",
        "listSourceDocuments",
        "listSourceReferencesForDocument",
        "listSourceReferencesForVersion",
        "prisma",
        "removeEntityAlias",
        "removeEntityRelationship",
        "removeKeywordFromEntity",
        "removeKeywordFromEntityVersion",
        "removeSourceReference",
        "resolveEffectiveEntityVersion",
        "resolveRulesetContextFromManifest",
        "resolveRulesetContextFromRelease",
        "resolveSourceAuthority",
        "resolveEntityVersionFromManifest",
        "transitionEntityVersionStatus",
        "updateDraftEntityVersion",
        // M6-WO1 Compendium authoring: two creations composed of M1 creations (createAuthoredDefinition,
        // createAuthoredRevision — DRAFT only, server-allocated numbers), one DRAFT-only edit through M1's atomic guard
        // (updateAuthoredDraftDefinition), two named commands delegating to M1 / M2 (submitAuthoredRevisionForReview,
        // proposeDefinitionChangeSet), and side-effect-free reads / validation. No generic setter, no delete.
        "AUTHORING_ISSUE_CODES",
        "createAuthoredDefinition",
        "createAuthoredRevision",
        "getAuthoringCatalog",
        "listAuthoringDefinitions",
        "listAuthoringOptions",
        "proposeDefinitionChangeSet",
        "searchAuthoringKeywords",
        "searchDefinitionReferences",
        "submitAuthoredRevisionForReview",
        "updateAuthoredDraftDefinition",
        "validateAuthoringCandidate",
        "validateStoredRevision",
        // M6-WO2 Compendium Rules Reference: read-only, Release-scoped reads (no write of any kind).
        "GENERIC_KIND_FACET",
        "compareReferenceReleases",
        "getReferenceEntry",
        "getReferenceRelease",
        "listReferenceEntries",
        "listReferenceReleases",
        "resolveLatestReferenceRelease",
        // M6-WO3 Character domain: player state in its own tables (never an EntityVersion write). Creation, an
        // all-or-nothing creation save, a profile edit, finalization and read-only reads.
        "createCharacter",
        "finalizeCharacterCoreCreation",
        "getCharacter",
        "getCharacterCreationContext",
        "getReleaseCharacterCreationCapability",
        "listCharacters",
        "saveCharacterCreation",
        "updateCharacterProfile",
        "validateCharacterCandidate",
        // M6-WO4 Character advancement: one append-only advancement per atomic commit (Character tables only) and
        // read-only context / preview / access / eligibility reads.
        "advanceCharacter",
        "getCharacterAccess",
        "getCharacterAdvancementContext",
        "getCharacterDefinitionEligibility",
        "listCharacterEligibleDefinitions",
        "previewAuthoredRules",
        "previewCharacterAdvancementFor",
        // M6-WO5 Digital Character Sheet: one read model, play-state / sheet-text / portrait writes to their OWN tables
        // (each a lockVersion compare-and-set), portrait validation helpers and constants. None touches entity_versions.
        "PORTRAIT_MAX_BYTES",
        "PORTRAIT_MIME_TYPES",
        "SHEET_TEXT_LIMITS",
        "checkPortraitImage",
        "getCharacterPortraitImage",
        "getCharacterSheet",
        "removeCharacterPortrait",
        "sniffPortraitType",
        "updateCharacterPlayState",
        "updateCharacterPortraitFraming",
        "updateCharacterSheetNotes",
        "uploadCharacterPortrait",
        // M6-WO6 Weapon & Attack Library: two exact-Release reference reads, two Character reads (Weapons, Attack
        // Library) and the loadout CHOICE write to its OWN table (a lockVersion compare-and-set). None touches entity_versions.
        "getCharacterAttacks",
        "getCharacterWeapons",
        "getReferenceAttackLibrary",
        "getReferenceWeaponLibrary",
        "updateCharacterWeaponLoadout",
        // RULES-WO2 worn Armor (W2-G10): one Character read and the worn-armor CHOICE write to its OWN table (a lockVersion
        // compare-and-set). Neither touches entity_versions.
        "getCharacterArmor",
        "updateCharacterWornArmor",
        // RULES-WO2 chosen Saving Throw bonuses (W2-G05): one Character read and the CHOICE insert to its OWN table
        // (recorded once). Neither touches entity_versions.
        "getCharacterSavingThrows",
        "recordCharacterSavingThrowChoice",
        "getCharacterResistances",
        "recordCharacterResistanceChoice",
        // M6-WO7: Character-owned Signature Spell commands and exact-Release reads; no Canon mutation.
        "createCharacterSignatureSpell",
        "finalizeCharacterSignatureSpell",
        "getCharacterAbilities",
        "getCharacterSignatureSpell",
        "getSignatureSpellBuilder",
        "rebuildCharacterSignatureSpell",
        "retireCharacterSignatureSpell",
        "updateCharacterSignatureSpellDraft",
        "validateCharacterSignatureSpell",
        // M6-WO8 additive own-kind commands and exact-Release reads. Maneuver drafts delegate to the existing
        // lifecycle-aware shared repository; no operation exposes generic Entity/Version or history mutation.
        "createCharacterSignatureManeuver",
        "finalizeCharacterSignatureManeuver",
        "getCharacterSignatureManeuver",
        "getSignatureManeuverBuilder",
        "rebuildCharacterSignatureManeuver",
        "retireCharacterSignatureManeuver",
        "updateCharacterSignatureManeuverDraft",
        "validateCharacterSignatureManeuver",
        // M6-WO9 Character Ability Card System: two read-only, exact-Release Character reads (Card Library and Action
        // Directory). No write of any kind; no Entity/Version, history or Canon mutation.
        "getCharacterActionDirectory",
        "getCharacterCardLibrary",
        // M6-WO10 Character Play Workspace: the workspace read, a no-write preview, the event history read and the ONE
        // play commit (sheet play state + play runtime + one append-only ledger event, in one transaction). Character
        // play state only — no Entity/Version, history, Release or Canon mutation (pinned by m6-wo10-static).
        "commitCharacterPlayOperation",
        "getCharacterPlayWorkspace",
        "listCharacterPlayEvents",
        "previewCharacterPlayOperation",
        "previewReferenceDefinition",
        // PRE-M7-WO1 Compendium rule control: reads and side-effect-free evaluations only (pinned by pre-m7-wo1-static).
        "formulaGuide",
        "getRuleUsage",
        "getStatImpacts",
        "previewRuleCandidate",
        // M7-WO1 Encounter foundation: encounter preparation only. Five reads and two writes (createEncounter,
        // commandEncounter) that touch only the encounter tables — never an Entity/Version, Release, Character or play
        // state (pinned by m7-wo1-static and the encounter integration suite's Character fingerprints).
        "commandEncounter",
        "createEncounter",
        "getEncounter",
        "listEncounterCandidates",
        "listEncounterEvents",
        "listEncounters",
      ].sort(),
    );

    // The property this guard exists for, stated directly: the ONLY mutating
    // "update"/"set"/"delete"-style operation on a Version is the
    // lifecycle-aware updateDraftEntityVersion (+ status transition). No
    // generic bypass may appear, whatever else is added to the surface.
    const mutatorLike = exportedNames.filter((n) => /^(update|set|patch|overwrite|delete|upsert)/i.test(n));
    // M6-WO1: updateAuthoredDraftDefinition is not a second write path — it validates, then DELEGATES to the
    // lifecycle-aware updateDraftEntityVersion (its only write). Proven from its source here.
    // M6-WO3: updateCharacterProfile edits a Character's name / concept only — the character repository never touches
    // entity_versions (proven from its source here).
    // M6-WO5: the three sheet updates write only the Character's sheet-state tables (proven from the repository below).
    // M6-WO6: updateCharacterWeaponLoadout writes only character_weapon_loadouts (proven from the repository below).
    // M6-WO7: updateCharacterSignatureSpellDraft writes only
    // character_signature_abilities (compare-and-set on lockVersion;
    // proven from signature-spell-repository.ts).
    expect(mutatorLike).toEqual(["updateAuthoredDraftDefinition", "updateCharacterPlayState", "updateCharacterPortraitFraming", "updateCharacterProfile", "updateCharacterSheetNotes", "updateCharacterSignatureManeuverDraft", "updateCharacterSignatureSpellDraft", "updateCharacterWeaponLoadout", "updateCharacterWornArmor", "updateDraftEntityVersion"]);
    const characterRepo = readFileSync(new URL("../../src/character/repository.ts", import.meta.url), "utf8");
    expect(characterRepo).not.toMatch(/entityVersion\.(create|update|upsert|delete)/);
    const advancementRepo = readFileSync(new URL("../../src/character/advancement-repository.ts", import.meta.url), "utf8");
    expect(advancementRepo).not.toMatch(/entityVersion\.(create|update|upsert|delete)/);
    const sheetRepo = readFileSync(new URL("../../src/character/sheet-repository.ts", import.meta.url), "utf8");
    expect(sheetRepo).not.toMatch(/entityVersion\.(create|update|upsert|delete)/);
    const weaponRepo = readFileSync(new URL("../../src/character/weapon-repository.ts", import.meta.url), "utf8");
    expect(weaponRepo).not.toMatch(/entityVersion\.(create|update|upsert|delete)/);
    // RULES-WO2: updateCharacterWornArmor writes only character_worn_armor.
    const armorRepo = readFileSync(new URL("../../src/character/armor-repository.ts", import.meta.url), "utf8");
    expect(armorRepo).not.toMatch(/\b(entity|entityVersion|ruleset|rulesetManifest|rulesetManifestEntry|rulesetRelease)\.(create|update|upsert|delete)/);
    const signatureSpellRepo = readFileSync(new URL("../../src/character/signature-spell-repository.ts", import.meta.url), "utf8");
    expect(signatureSpellRepo).not.toMatch(/\b(entity|entityVersion|ruleset|rulesetManifest|rulesetManifestEntry|rulesetRelease)\.(create|update|upsert|delete)/);
    // Both kinds keep retired history immutable and require an explicit rebuild before editing ACTIVE content.
    expect(signatureSpellRepo).toContain('if (row.status === "RETIRED") throw new Outcome');
    expect(signatureSpellRepo).toContain('row.status === "ACTIVE" && row.draftPayload === null && draft !== null');
    const maneuverRepo = readFileSync(new URL("../../src/character/signature-maneuver-repository.ts", import.meta.url), "utf8");
    expect(maneuverRepo).toContain('writeSignatureSpellDraft(characterId, id, expected, draft, "MANEUVER")');
    expect(maneuverRepo).not.toMatch(/\b(entity|entityVersion|ruleset|rulesetManifest|rulesetManifestEntry|rulesetRelease)\.(create|update|upsert|delete)/);
    expect(signatureSpellRepo).not.toMatch(/\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM|TRUNCATE(?:\s+TABLE)?)\s+"?(entities|entity_versions|rulesets|ruleset_manifests|ruleset_manifest_entries|ruleset_releases)\b/i);
    const authoring = readFileSync(new URL("../../src/compendium-authoring/service.ts", import.meta.url), "utf8");
    const body = authoring.slice(authoring.indexOf("export async function updateAuthoredDraftDefinition("), authoring.indexOf("\n}\n", authoring.indexOf("export async function updateAuthoredDraftDefinition(")));
    expect(body).toMatch(/await updateDraftEntityVersion\(versionId, \{/);
    expect(body).not.toMatch(/prisma|createEntityVersion|transitionEntityVersionStatus/);
  });
});
