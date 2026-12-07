// @vitest-environment node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * RULES-WO2 gate — Content Population. Pins the one approved @prowess/game change this Work Order needed (W2-G01:
 * ANCESTRY version 2 with structured Armor grants, so the Dwarves' Stone Build is applied to the sheet's Armor) at exact
 * hashes, and characterizes it: version 1 is unchanged, the registry changes ONLY ANCESTRY's schemaVersions, and the
 * sheet reads the new total only when an Ancestry grants Armor.
 */
const ROOT = path.resolve(process.cwd(), "../..");
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");
const sha = (f: string) => createHash("sha256").update(readFileSync(path.join(ROOT, f))).digest("hex");
const G = "packages/prowess-game/src/";

describe("RULES-WO2 gate — the approved M5 change is narrow and exact", () => {
  const entry = (JSON.parse(read("docs/architecture/m6-approved-m5-changes.json")) as Record<string, { changedFiles: Record<string, string>; addedFiles: Record<string, string> }>)["RULES-WO2"]!;

  it("registers exactly the ANCESTRY v2 and SKILL_BENEFIT v2 readers, the profile / sheet / play wiring and the characterizing tests — at exact hashes", () => {
    expect(Object.keys(entry.changedFiles).sort()).toEqual(
      [
        "ability/active-magic.ts", // W2-G27 option A: accepts a validated Release view (identity-checked); ordinary inputs unchanged
        "ability/compile.ts", // W2-G29: SPELL_TRAIT version-2 category limit and constraints as M4 steps; W2-G31: the Maneuver context carries the attachments; W2-G25: a Trait parameter maximum reads FIXED or STAT only (type narrowing; AUTHORITY_RANK is Spell Effect v2 only)
        "ability/duration-conditions.ts", // W2-G25: the same narrowing for Duration and Casting Condition parameters
        "ability/effect-execution.ts", // W2-G27 option A: accepts a validated Release view (identity-checked); ordinary inputs unchanged
        "ability/maneuver-cost.ts", // W2-G14: a Signature Maneuver may occupy a Skill-benefit SKILL_SLOT (never an exemption); W2-G27 option A: accepts a validated Release view (identity-checked)
        "ability/spell-cost.ts", // W2-G17: a GRANTED Skill benefit's base-MP reduction of matching Effect uses (SKILL_BENEFIT rows)
        "affinity/compile.ts", // W2-G27 option A: accepts a validated Release view (identity-checked); ordinary inputs unchanged
        "character-creation.test.ts", // ANCESTRY is version [1, 2]
        "character/advancement.ts", // Ancestry Armor grants → armor total; GRANTED v2 Skill-benefit bonuses → skillBenefitBonuses
        "character/sheet.ts", // the sheet's Armor total; procedures read skillBenefitBonuses; W2-G05 applied Save bonuses
        "character/eligibility.ts", // B3: reads ranked Affinity access of a SPELL_EFFECT version 2; W2-C25 Authority-scoped requirements
        "character/signature-maneuver-catalog.ts", // W2-G31: a version-2 Maneuver Effect option shows its requirement alternatives (checked against the attached Action)
        "character/signature-maneuver.ts", // W2-G31: passes each bound Attack's governed weapon properties; W2-G14: the candidate's slot use comes from the shared allocation
        "character/signature-spell-catalog.ts", // B3: projects the resolution choice, damage rule and access rank; the Duration-set parameters
        "character/signature-spell.ts", // B3: the evaluation carries the chosen resolution, Save and calculated damage outcomes; W2-G14 slot use
        "compilation/compile.ts", // W2-G27 option A: accepts a validated Release view (identity-checked); ordinary inputs unchanged
        "construction/legality.ts", // W2-G31: requirement alternatives emitted per attached Action as M4 ANY requirements; B3: ranked Affinity access is an M4 RANK_AT_LEAST of the governing Affinity; W2-G14 SKILL_SLOT; W2-C25 a prerequisite scoped to other Authorities does not apply; W2-C28 Casting Condition capacity by the chosen Authority's rank; W2-C29 a listed stated rank is kept; W2-C31 an unlisted Affinity gains no access through Strength / Weakness when a Native Access table exists; W2-G27 option A: accepts a validated Release view (identity-checked)
        "construction/maneuver-context.ts", // W2-G31: the trusted Maneuver context carries the Effect attachments and each Action's weapon facts
        "core-contracts.test.ts",
        "core/compile.ts", // W2-G27 option A: accepts a validated Release view (identity-checked); ordinary inputs unchanged
        "definition/ability-construction-payload.ts", // W2-G31: MANEUVER_EFFECT version-2 requirement alternatives; B3: ranked Affinity access entries and (W2-C25) Authority-scoped prerequisites (SPELL_EFFECT version 2 only)
        "definition/character-payload.ts", // the version-2 reader (version 1 unchanged)
        "definition/effect-payload.ts", // W2-G29: version-2 effectCategory; B3: the version-2 resolution choice, damage rule, Save choice, Rounds-Duration round count, (W2-G25) Duration tier and Authority-rank values; W2-G28 saveChoice.distinctFrom / byParameter, a Rounds minimum above 1 and durationTier.requirements (version 1 unchanged)
        "definition/payload.ts", // passes the schema version to the character and rules-authoring readers; SPELL_EFFECT v2 reading
        "definition/trait-payload.ts", // W2-G29: SPELL_TRAIT version 2 — Trait category, constraints and the version-2 Effect modifications (version 1 unchanged)
        "effect/compile.ts", // B3: compiles the chosen resolution / Save, the governed Damage Type, derived damage outcomes, the Rounds-Duration round count and (W2-G25) the Duration tier and Authority Rank Value; W2-G28 Save exclusion, Save-by-mode and Duration-tier Stat requirements as M4 steps; W2-G27 option A: accepts a validated Release view (identity-checked)
        "definition/rules-authoring-payload.ts", // SKILL_BENEFIT version 2: bonuses and (W2-G05) savingThrowBonuses (version 1 unchanged)
        "equipment/damage.ts", // W2-G14: a GRANTED Skill benefit's Power adjustment (M4 Modifier engine), with its source
        "equipment/library.ts", // W2-G14: passes the Character's Skill-benefit Power adjustments to the preview
        "equipment/loadout.ts", // W2-G10: the equipment context gains an optional wornArmor
        "index.ts", // W2-G10: exports the worn-armor API; W2-G05: the Saving Throw bonus API; W2-G27 option A: prepareReleaseView / isReleaseView / ReleaseView
        "m6-wo3-registry.test.ts",
        "m6-wo4-registry.test.ts",
        "m6-wo6-registry.test.ts",
        "m6-wo9-registry.test.ts",
        "play/engine.ts", // play reads skillBenefitBonuses with the equipment bonuses
        "rules-wo1-authoring.test.ts", // SKILL_BENEFIT is version [1, 2]
        "targeting/compile.ts", // W2-G27 option A: accepts a validated Release view (identity-checked); ordinary inputs unchanged
        "vocabulary/ability-construction.ts", // W2-G14: SIGNATURE_SLOT_USES gains SKILL_SLOT; W2-C28: Casting Condition capacity source AUTHORITY_RANK
        "vocabulary/core.ts", // bonus targets gain MAXIMUM_HP
        "vocabulary/equipment.ts", // W2-G31: RANGED_ATTACK_TARGETING_MODES (a weapon is ranged for a Maneuver Effect requirement)
        "vocabulary/families.ts", // MANEUVER_EFFECT and SPELL_TRAIT [1, 2] (W2-G31, W2-G29); ANCESTRY, SKILL_BENEFIT and (B3) SPELL_EFFECT schemaVersions [1] → [1, 2]
      ].map((f) => G + f).sort(),
    );
    // W2-G10 adds equipment/worn-armor.ts; internal/stable-id.ts holds the bounded Skill-benefit bonus identifier digest;
    // W2-G05 adds character/saving-throw-bonuses.ts; W2-G06 adds character/resistance-choices.ts; W2-G14 adds
    // character/signature-slots.ts and character/skill-power.ts; W2-G17 adds character/skill-spell-cost.ts.
    expect(Object.keys(entry.addedFiles)).toEqual([G + "bundle/release-view.ts", G + "character/resistance-choices.ts", G + "character/saving-throw-bonuses.ts", G + "character/signature-slots.ts", G + "character/skill-power.ts", G + "character/skill-spell-cost.ts", G + "equipment/worn-armor.ts", G + "internal/stable-id.ts", G + "rules-wo2-ancestry.test.ts", G + "rules-wo2-authority-prerequisites.test.ts", G + "rules-wo2-duration-tier.test.ts", G + "rules-wo2-g28.test.ts", G + "rules-wo2-g29.test.ts", G + "rules-wo2-g31.test.ts", G + "rules-wo2-healing.test.ts", G + "rules-wo2-release-view.test.ts", G + "rules-wo2-resistances.test.ts", G + "rules-wo2-save-choice.test.ts", G + "rules-wo2-saving-throws.test.ts", G + "rules-wo2-signature-slots.test.ts", G + "rules-wo2-skill-bonuses.test.ts", G + "rules-wo2-spell-cost-reductions.test.ts", G + "rules-wo2-spell-effect-v2.test.ts", G + "rules-wo2-worn-armor.test.ts"]);
    for (const [f, h] of [...Object.entries(entry.changedFiles), ...Object.entries(entry.addedFiles)]) expect(sha(f), f).toBe(h);
  });

  it("B3: SPELL_EFFECT gains version 2 (version 1 unchanged); damage types and outcomes come from the shared vocabularies; play applies no damage", () => {
    expect(read(G + "vocabulary/families.ts")).toContain('SPELL_EFFECT: { ...component("SPELL", "EFFECT", ["SPELL_EFFECT"]), schemaVersions: [1, 2] },');
    const effect = read(G + "definition/effect-payload.ts");
    expect(effect).toContain('import { DAMAGE_OUTCOMES, DAMAGE_TYPES, type DamageOutcome, type DamageType } from "../vocabulary/equipment.js";');
    expect(effect).toContain('const v2 = schemaVersion >= 2 && branch === "SPELL";');
    expect(effect).toContain('...(v2 ? ["resolutionChoice", "damage", "saveChoice", "durationRounds", "durationTier", "effectCategory"] : [])'); // checkpoint 18: Save chosen at construction; Rounds-Duration count; checkpoint 19 (W2-G25): the Duration price tier
    expect(read(G + "definition/payload.ts")).toContain("if (schemaVersion >= 2 && branch === \"SPELL\" && effectFamily !== null && usesSpellEffectV2((payload as unknown as EffectDefinitionPayload).rules as JsonObject)) readSpellEffectV2(");
    const compile = read(G + "effect/compile.ts");
    expect(compile).toContain("amount, applied: false");
    expect(compile).toContain("readEffectRules(rawEffectRules, payload.effectFamily, branch, payload.resolution, [...eAt, \"rules\", \"effect\"], p, envelope.schemaVersion)");
    expect(read(G + "definition/ability-construction-payload.ts")).toContain('d.definitionKind === "SPELL_EFFECT" && d.schemaVersion >= 2 ? { rankedAffinityAccess: true, authorityScopedPrerequisites: true } : d.definitionKind === "MANEUVER_EFFECT" && d.schemaVersion >= 2 ? { actionAlternatives: true } : {}');
    // W2-G31 / W2-G29 (checkpoint 23): MANEUVER_EFFECT and SPELL_TRAIT gain version 2; version 1 reads as before.
    expect(read(G + "vocabulary/families.ts")).toContain('MANEUVER_EFFECT: { ...component("MANEUVER", "EFFECT", ["GENERIC_RULE"]), schemaVersions: [1, 2] },');
    expect(read(G + "vocabulary/families.ts")).toContain('SPELL_TRAIT: { ...component("SPELL", "TRAIT", ["SPELL_TRAIT"]), schemaVersions: [1, 2] },');
    expect(read(G + "definition/trait-payload.ts")).toContain('const v2 = schemaVersion >= 2 && family === "SPELL";');
    // W2-C25 (checkpoint 18): a prerequisite scoped to other Authorities does not apply on this path.
    expect(read(G + "construction/legality.ts")).toContain("if (q.authorities !== undefined && !(q.authorities as readonly string[]).includes(path)) continue;");
  });

  it("only ANCESTRY and SKILL_BENEFIT gain a version (version 1 unchanged); the bonus targets gain only MAXIMUM_HP", () => {
    const families = read(G + "vocabulary/families.ts");
    expect(families).toContain('ANCESTRY: { ...active("ANCESTRY"), schemaVersions: [1, 2] },');
    expect(families).toContain('SKILL_BENEFIT: { ...active("SKILL"), schemaVersions: [1, 2] }, // RULES-WO2 (W2-G04): version 2 adds structured bonuses');
    expect(read(G + "vocabulary/core.ts")).toContain('export const BONUS_TARGETS = deepFreeze(["CORE_ROLL", "SKILL_CHECK", "SAVING_THROW", "ATTACK_ROLL", "DODGE", "CHARACTER_DC", "INITIATIVE", "MOVEMENT", "MAXIMUM_HP", "MAXIMUM_MP", "MANA_EFFICIENCY"] as const);'); // W2-G04 MAXIMUM_HP; W2-G15 MAXIMUM_MP, MANA_EFFICIENCY
    const authoring = read(G + "definition/rules-authoring-payload.ts");
    expect(authoring).toContain('const FIELDS = ["benefitKey", "skill", "minimumRankKey", "contributions", "grantedActions", "prerequisiteGroups", "writtenBenefit", "source", ...(schemaVersion === 2 ? ["bonuses"] : [])];');
    const payload = read(G + "definition/character-payload.ts");
    expect(payload).toContain('ANCESTRY: ["baseHp", "baseMp", "statGrants", "skillGrants", "source"],');
    expect(payload).toContain('const ANCESTRY_V2_FIELDS = ["baseHp", "baseMp", "statGrants", "skillGrants", "armorGrants", "source"];');
  });

  it("the sheet reads the Ancestry Armor total only when one exists, computed by the M4 Modifier total; otherwise its earlier Armor logic is unchanged", () => {
    const sheet = read(G + "character/sheet.ts");
    expect(sheet).toContain('armor: profile.armor ? { ...derived("STRENGTH_ARMOR"), value: profile.armor.total } : profile.equipment?.armor ? { ...derived("STRENGTH_ARMOR"), value: profile.equipment.armor.total } : derived("STRENGTH_ARMOR"),');
    const advancement = read(G + "character/advancement.ts");
    expect(advancement).toContain("if (state.armorGrants.length > 0) {");
    expect(advancement).toContain("...(profileArmor === null ? {} : { armor: profileArmor }),");
    // W2-G04: the second evaluation happens ONLY when a GRANTED version-2 benefit carries bonuses.
    expect(advancement).toContain("return skillBonuses.length === 0 ? first : profileWith(bundle, ruleset, c, state, add, equipment, skillBonuses);");
    expect(advancement).toContain("...(skillBonuses.length === 0 ? {} : { skillBenefitBonuses: skillBonuses }),");
    expect(read(G + "play/engine.ts")).toContain("explicitBonuses: [...(profile.equipment?.explicitBonuses ?? []), ...(profile.skillBenefitBonuses ?? [])],");
    // W2-G05: the sheet appends the applied Saving Throw bonuses of one Save (`extra`, empty for every other procedure).
    expect(read(G + "character/sheet.ts")).toContain("explicitBonuses: [...(profile.equipment?.explicitBonuses ?? []), ...(profile.skillBenefitBonuses ?? []), ...extra],");
    expect(advancement).toContain('const total = totals([{ key: "armor", base: strengthArmor.value }], contributions.map(');
    expect(advancement).toContain('profileArmor = { base: strengthArmor.value, total: total.get("armor") as number, contributions };');
  });
});

describe("RULES-WO2 gate — worn Armor (W2-G10)", () => {
  it("the profile applies the worn ARMOR: its value joins the armor total, AGI counts toward Dodge only up to the cap, the Movement penalty is subtracted", () => {
    const advancement = read(G + "character/advancement.ts");
    expect(advancement).toContain('...(equipment.wornArmor === undefined ? [] : [{ definition: equipment.wornArmor.definition, modifierKey: "worn_armor", value: equipment.wornArmor.armorValue }]),');
    expect(advancement).toContain('operation: "MIN", operand: cap,'); // MIN(AGI, cap) through M4
    // The cap re-evaluates the Release's own Dodge formula with the capped Agility — never a fixed AGI − cap subtraction.
    expect(advancement).toContain('const capped = evaluateDerived({ ...statScores, AGI: counted }, "rules-wo2.worn-armor.dodge-cap");');
    expect(advancement).toContain('derived = derived.map((d) => (d.statistic === "DODGE" ? dodge : d));');
    expect(advancement).not.toContain("worn_armor_dodge_cap");
    expect(advancement).toContain('...(movementPenaltySupported && worn.movementPenaltyFeet > 0 ? [{ bonusKey: "worn_armor_movement", appliesTo: "MOVEMENT" as const, value: -worn.movementPenaltyFeet,');
    expect(advancement).toContain("if (worn === undefined) return weapons;");
    const armor = read(G + "equipment/worn-armor.ts");
    expect(armor).toContain('const envelope = bundle.definitions.find((d) => d.entityId === armor.entityId && d.entityVersionId === armor.entityVersionId && d.definitionKind === "ARMOR");');
    expect(armor).toContain("if (meetsRequirement(str, c.strengthRequirement) !== true) {");
    expect(armor).toContain('numericCompare(`stat.${ARMOR_REQUIREMENT_STAT}`, str, ">=", required)'); // the M4 Requirement engine
    expect(armor).toContain('if (worn.status !== "VALID" || worn.armor === null) return context;');
  });
  it("only the worn-armor CHOICE is stored: one registered table and migration, one registered route; the services read it into the one profile", () => {
    // W2-G05 adds the Saving Throw choice table and route beside it; W2-G06 the Resistance choice table and route (pinned below).
    expect((JSON.parse(read("docs/architecture/m6-schema-changes.json")) as Record<string, unknown>)["RULES-WO2"]).toEqual({ migrations: ["20261126010000_rules_wo2_character_worn_armor", "20261127010000_rules_wo2_character_saving_throw_choices", "20261129010000_rules_wo2_character_resistance_choices"], models: ["CharacterWornArmor", "CharacterSavingThrowChoice", "CharacterResistanceChoice"] });
    expect((JSON.parse(read("docs/architecture/m6-api-routes.json")) as Record<string, unknown>)["RULES-WO2"]).toEqual(["apps/studio/app/api/characters/[characterId]/armor/route.ts", "apps/studio/app/api/characters/[characterId]/saving-throws/route.ts", "apps/studio/app/api/characters/[characterId]/resistances/route.ts"]);
    const migration = read("packages/prowess-db/prisma/migrations/20261126010000_rules_wo2_character_worn_armor/migration.sql");
    expect(migration).toMatch(/CREATE TABLE "character_worn_armor"/);
    expect(migration).not.toMatch(/CASCADE|SET NULL|CREATE (OR REPLACE )?FUNCTION|CREATE TRIGGER|DROP |ALTER TABLE "(characters|entity_versions|character_\w+)" (ADD|ALTER|DROP) COLUMN/i);
    const schema = read("packages/prowess-db/prisma/schema.prisma");
    expect(schema.slice(schema.indexOf("// >>> RULES-WO2"), schema.indexOf("// RULES-WO2 Character Saving Throw choices")).replace(/^\s*\/\/.*$/gm, "")).not.toMatch(/armorValue|maxAgi|movement|dodge|stealth/i); // the choice only
    expect(read("packages/prowess-db/src/character/weapon-service.ts")).toContain("const equipment = withWornArmor(equipmentContextOf(resolved), wornArmor);");
    expect(read("apps/studio/app/api/characters/[characterId]/armor/route.ts")).toContain('readStrictBody(request, ["expectedVersion", "armor"])');
  });
});

describe("RULES-WO2 gate — chosen Saving Throw bonuses (W2-G05)", () => {
  it("SKILL_BENEFIT version 2 may list Saving Throw bonuses; version 1 is unchanged; the sheet adds only applied bonuses, only when the Release has any", () => {
    const payload = read(G + "definition/rules-authoring-payload.ts");
    expect(payload).toContain('"savingThrowBonuses"');
    const saves = read(G + "character/saving-throw-bonuses.ts");
    expect(saves).toContain('if (options.length === 1) { bonuses.push({ ...base, kind: "FIXED", stat: options[0]!, status: "APPLIED" }); continue; }');
    expect(saves).toContain('bonuses.push({ ...base, kind: "CHOSEN", stat: choice?.stat ?? null, status: choice ? "APPLIED" : "CHOICE_NEEDED" });');
    expect(saves).toContain('.filter((b) => b.status === "APPLIED" && b.stat === stat)');
    expect(saves).toContain('if (!granted.has(d.entityVersionId)) continue;');
    expect(saves).not.toMatch(/prisma|fetch\(|Date\.now|Math\.random/);
    const sheet = read(G + "character/sheet.ts");
    expect(sheet).toContain("releaseHasSavingThrowBonuses");
  });
  it("only the CHOICE is stored, once: one table (insert-only), one route; the sheet service reads it; play is unchanged", () => {
    const migration = read("packages/prowess-db/prisma/migrations/20261127010000_rules_wo2_character_saving_throw_choices/migration.sql");
    expect(migration).toMatch(/CREATE TABLE "character_saving_throw_choices"/);
    expect(migration).toContain('CREATE TRIGGER "character_saving_throw_choices_no_update" BEFORE UPDATE ON "character_saving_throw_choices"');
    expect(migration).toContain(`CHECK ("stat" IN ('STR', 'AGI', 'CON', 'PER', 'RES', 'PRO'))`);
    expect(migration).not.toMatch(/CASCADE|SET NULL|DROP |ALTER TABLE "(characters|entity_versions|character_(?!saving)\w+)" /i);
    const schema = read("packages/prowess-db/prisma/schema.prisma");
    // One RULES-WO2 schema block (the frozen schema gates remove exactly one marked block per Work Order).
    expect(schema.match(/^\/\/ >>> RULES-WO2/gm)).toHaveLength(1);
    const block = schema.slice(schema.indexOf("// RULES-WO2 Character Saving Throw choices (W2-G05)"), schema.indexOf("// <<< RULES-WO2"));
    expect(block).toContain("model CharacterSavingThrowChoice");
    expect(block.replace(/^\s*\/\/.*$/gm, "")).not.toMatch(/total|amount|modifier/i); // the choice only, nothing derived
    expect(read("packages/prowess-db/src/character/sheet-service.ts")).toContain("selectSavingThrowChoices");
    expect(read("packages/prowess-db/src/character/play-service.ts")).not.toContain("SavingThrowChoice");
    expect(read("apps/studio/app/api/characters/[characterId]/saving-throws/route.ts")).toContain('readStrictBody(request, ["benefit", "bonusKey", "stat"])');
    // The service validates every choice against the Character's own Release and profile before the one insert.
    expect(read("packages/prowess-db/src/character/saving-throw-service.ts")).toContain("if (problem !== null) throw fail(CHARACTER_ERROR_CODES.INVALID_SAVING_THROW_CHOICE, `This Save cannot be chosen: ${problem}`);");
  });
});

describe("RULES-WO2 gate — the application update that Stone Build requires", () => {
  it("the candidate is application 0.1.4: the released 0.1.3 reads ANCESTRY version 1 only and refuses a pack with a version-2 Ancestry", () => {
    expect((JSON.parse(read("apps/studio/package.json")) as { version: string }).version).toBe("0.1.4");
  });
  it("the installed-upgrade baseline is the released build (main 46ec828, app 0.1.3, CI #288), and CI installs the candidate pack after the upgrade", () => {
    const baseline = JSON.parse(read("scripts/distribution/upgrade-baseline.json")) as { commit: string; tree: string; appVersion: string; artifact: { name: string; runId: number } };
    expect(baseline).toMatchObject({ commit: "46ec828b582ff08c408be47c287b9ac978635224", tree: "4221902995ca67b631f1f873bae7ce3bfbb41bcd", appVersion: "0.1.3", artifact: { name: "prowess-windows-x64-46ec828b582ff08c408be47c287b9ac978635224", runId: 45341311312 } });
    const ci = read(".github/workflows/ci.yml");
    const job = ci.slice(ci.indexOf("\n  windows-upgrade:"), ci.indexOf("\n  # ---- Tier summaries"));
    expect(job).toContain("needs: [windows-package, db-api]");
    expect(job).toContain("name: rules-wo2-pack-evidence");
    expect(job).toContain("-ContentPack (Join-Path $env:RUNNER_TEMP 'rules-wo2-pack\\prowess-core-candidate.prowesspack')");
    const proof = read("scripts/distribution/desktop/installed-upgrade.mjs");
    expect(proof).toContain('await api("/api/content-packs/preview", packRequest(bytes), 422);'); // the released build refuses
    expect(proof).toContain('"the Dwarf\'s sheet Armor is Strength Armor + 2 (Stone Build)"');
  });
});

describe("RULES-WO2 gate — content-pack Keyword sharing is narrow", () => {
  const service = read("packages/prowess-db/src/content-pack/service.ts");
  it("a shared Keyword is reused only when its protected meaning (canonical key and mapped Category) agrees; otherwise a conflict", () => {
    expect(service).toContain("if (sharedSemantics(kind, shared) === sharedSemantics(kind, row)) {");
    expect(service).toContain("} else conflicts.push(`Conflicting ${kind} identity ${key}: ${String(row.canonicalKey)} already exists here with a different Keyword Category`);");
  });
  it("another digest for an installed Release is accepted only when nothing is added, nothing conflicts and only Keyword identity differs", () => {
    // Checkpoint 11: a NEW Category that no incoming Keyword uses once Keywords are mapped (P-03) is not counted as added.
    expect(service).toContain("if (receipt && receipt.contentDigest !== manifest.contentDigest && !(conflicts.length === 0 && added - unusedNewCategories === 0 && onlyKeywordIdentityDiffers(manifest, receipt.manifest as unknown as ContentPackManifest))) {");
    expect(service).toContain("const unusedNewCategories = (toInsert.get(\"keyword-categories\") ?? []).filter((r) => !usedCategories.has(r.id)).length;");
    expect(read("packages/prowess-db/src/content-pack/sharing.ts")).toContain('const KEYWORD_IDENTITY_FILES: ReadonlySet<string> = new Set(["keyword-categories", "keyword-definitions", "entity-keywords", "entity-version-keywords"]);');
  });
  it("P-03 (W2-C21, extended by W2-C26 and P-05): only the 63 released Demo Keyword records, only against Affinity Alignment, only with their provenance", () => {
    const sharing = read("packages/prowess-db/src/content-pack/sharing.ts");
    expect(sharing).toContain('export const LEGACY_DEMO_CATEGORY_KEY = "keyword_category.affinity_alignment";');
    expect((sharing.match(/\{ id: "[0-9a-f-]{36}", canonicalKey: "keyword\.(damage|instant_effect)", createdAt: "[^"]+", source: DEMO_0_1_[023] \}/g) ?? []).length).toBe(6);
    expect((sharing.match(/\{ id: "[0-9a-f-]{36}", canonicalKey: "keyword\.healing", createdAt: "[^"]+", source: DEMO_0_1_[023] \}/g) ?? []).length).toBe(3);
    // Every listed record is one of the artifacts' own (the unit test compares them with the records read from the artifacts).
    expect((sharing.match(/\{ id: "[0-9a-f-]{36}", canonicalKey: "keyword\.[a-z_]+", createdAt: "[^"]+", source: DEMO_0_1_[023] \}/g) ?? []).length).toBe(63);
    expect(sharing).toContain("return LEGACY_DEMO_KEYWORDS.find((k) => k.id === row.id && k.canonicalKey === row.canonicalKey && k.createdAt === createdAt && (row.categoryId ?? null) === null) ?? null;");
    expect(sharing).toContain('incomingCategoryKey === LEGACY_DEMO_CATEGORY_KEY && (legacyProvenanceHolds(localLegacy, input.localProvenance) || sameReleaseReExport(input.localProvenance, input.incomingReleaseId))) return "LOCAL_LEGACY";');
    expect(sharing).toContain('if (incomingLegacy !== null && localLegacy === null && localCategoryKey === LEGACY_DEMO_CATEGORY_KEY) return "INCOMING_LEGACY";');
    expect(sharing).toContain("return r !== null && r.contentDigest === s.contentDigest && r.archiveSha256 === s.archiveSha256 && r.releaseId === s.releaseId;");
    // Used only for a Keyword whose Category disagrees, and only by the plan.
    expect(service).toContain('} else if (kind === "keyword-definitions" && await legacyDemoMatch(tx, shared, row, categoryKeys, manifest.release.releaseId) !== null) {');
    expect(service.match(/legacyDemoMatch\(/g)?.length).toBe(2); // the definition and its one use
  });
  it("P-03 transfer: an exporter states a released record's provenance only when it verifiably holds it; a receiver refuses an inconsistent statement", () => {
    const sharing = read("packages/prowess-db/src/content-pack/sharing.ts");
    expect(service).toContain("if (legacy !== null && legacyProvenanceHolds(legacy, await localLegacyProvenance(tx, row))) keywordProvenance.push(legacyClaimOf(legacy));");
    expect(service).toContain("...(keywordProvenance.length > 0 ? { keywordProvenance } : {}),");
    expect(service).toContain("if (provenanceProblem !== null) throw new ContentPackManifestError(provenanceProblem);");
    expect(service).toContain("const carriedStatement = owner !== null && legacy !== null && claimStates(");
    expect(sharing).toContain("if (provenance.carriedStatement && provenance.ownerReceipt !== null) return true;");
    expect(sharing).toContain("if (canonicalJson(entry) !== canonicalJson(legacyClaimOf(legacy))) return");
    expect(read("packages/prowess-db/src/content-pack/manifest.ts")).toContain("keywordProvenance: z.array(keywordProvenanceEntry).min(1).max(64).optional(),");
  });
});

describe("RULES-WO2 gate — Saving Throw choices are asked for after creation and advancement through ONE control (W2-G05)", () => {
  const C = "apps/studio/app/characters/_components/";
  it("both wizards read the pending choices after committing, and show the prompt only when there is one", () => {
    for (const f of ["CharacterWizard.tsx", "AdvancementWizard.tsx"]) {
      const src = read(C + f);
      expect(src, f).toContain("const pending = await pendingSavingThrows(");
      expect(src, f).toContain("<SavingThrowPrompt characterId=");
      expect(src, f).toContain("if (pending !== null) {\n        setSavePrompt(pending);");
    }
  });
  it("the prompt and the sheet record through the one SavingThrowChoiceForm, which calls the validated route only", () => {
    expect(read(C + "SavingThrowPrompt.tsx")).toContain('<SavingThrowChoiceForm characterId={characterId} bonus={b} onSaved={() => void reload()} testIdBase="save-prompt-choice" />');
    expect(read(C + "sheet/SavingThrowChoices.tsx")).toContain("<SavingThrowChoiceForm characterId={sheet.identity.id} bonus={b} onSaved={onSaved} />");
    const form = read(C + "SavingThrowChoiceForm.tsx");
    expect(form).toContain("await recordSavingThrowChoice(characterId, { benefit: { entityId: bonus.benefit.entityId, entityVersionId: bonus.benefit.entityVersionId }, bonusKey: bonus.bonusKey, stat });");
    expect(form).not.toMatch(/fetch\(|\.total|savingThrow\.value/); // nothing calculated here
  });
});


describe("RULES-WO2 gate — chosen Resistance (W2-G06)", () => {
  const C = "apps/studio/app/characters/_components/";
  const RESIST_MIGRATION = "packages/prowess-db/prisma/migrations/20261129010000_rules_wo2_character_resistance_choices/migration.sql";
  it("the reader uses the governed Damage Types and the M4 Modifier engine; each benefit's choice is its own; play is unchanged", () => {
    const reader = read(G + "character/resistance-choices.ts");
    expect(reader).toContain('import { DAMAGE_TYPES, type DamageType } from "../vocabulary/equipment.js";');
    expect(reader).toContain("const choice = choices.find((c) => c.benefit.entityId === d.entityId && c.benefit.entityVersionId === d.entityVersionId && c.choiceKey === r.choiceKey && options.includes(c.damageType));");
    expect(reader).toContain('stacking: { policy: "STACK" as const },');
    expect(reader).toContain("appliedInPlay: false as const");
    expect(read(G + "definition/rules-authoring-payload.ts")).toContain('[...FIELDS, "savingThrowBonuses", "resistanceChoices", "signatureSlots", "powerAdjustments", "spellCostReductions"]');
    for (const f of ["character/sheet.ts", "play/engine.ts", "character/advancement.ts"]) expect(read(G + f), f).not.toContain("resistance");
    expect(read("packages/prowess-db/src/character/play-service.ts")).not.toContain("ResistanceChoice");
  });
  it("only the CHOICE is stored, once: one table (insert-only, governed Damage Types), one route; the service validates first", () => {
    const migration = read(RESIST_MIGRATION);
    expect(migration).toMatch(/CREATE TABLE "character_resistance_choices"/);
    expect(migration).toContain('CREATE TRIGGER "character_resistance_choices_no_update" BEFORE UPDATE ON "character_resistance_choices"');
    expect(migration).toContain(`CHECK ("damage_type" IN ('SLASHING', 'PIERCING', 'BLUDGEONING', 'FIRE', 'ENERGY', 'SHOCK', 'ELEMENTAL'))`);
    expect(migration).not.toMatch(/CASCADE|SET NULL|DROP |ALTER TABLE "(characters|entity_versions|character_(?!resistance)\w+)" /i);
    const schema = read("packages/prowess-db/prisma/schema.prisma");
    const block = schema.slice(schema.indexOf("// RULES-WO2 Character Resistance choices (W2-G06)"), schema.indexOf("// <<< RULES-WO2"));
    expect(block).toContain("model CharacterResistanceChoice");
    expect(block.replace(/^\s*\/\/.*$/gm, "")).not.toMatch(/total|amount|modifier/i);
    expect(read("apps/studio/app/api/characters/[characterId]/resistances/route.ts")).toContain('readStrictBody(request, ["benefit", "choiceKey", "damageType"])');
    expect(read("packages/prowess-db/src/character/resistance-service.ts")).toContain("if (problem !== null) throw fail(CHARACTER_ERROR_CODES.INVALID_RESISTANCE_CHOICE, `This Resistance cannot be chosen: ${problem}`);");
    // A Release without Resistance gets no `resistances` on its sheet view.
    const sheetService = read("packages/prowess-db/src/character/sheet-service.ts");
    expect(sheetService).toContain("const resistances = releaseHasResistanceChoices(bundle) ? resistancesFor({ bundle, profile, choices: await selectResistanceChoices(c.id) }) : undefined;");
    expect(sheetService).toContain("...(resistances === undefined ? {} : { resistances })");
  });
  it("the prompts and the sheet record through the one ResistanceChoiceForm; the panel states play does not apply it", () => {
    for (const f of ["CharacterWizard.tsx", "AdvancementWizard.tsx"]) {
      const src = read(C + f);
      expect(src, f).toContain("const resist = await pendingResistances(");
      expect(src, f).toContain("} else if (resist !== null) {\n        setResistPrompt(resist);");
      expect(src, f).toContain("<ResistancePrompt characterId=");
    }
    expect(read(C + "ResistancePrompt.tsx")).toContain('<ResistanceChoiceForm characterId={characterId} resistance={r} onSaved={() => void reload()} testIdBase="resist-prompt-choice" />');
    const panel = read(C + "sheet/ResistancesPanel.tsx");
    expect(panel).toContain("<ResistanceChoiceForm characterId={sheet.identity.id} resistance={r} onSaved={onSaved} />");
    expect(panel).toContain("{RESISTANCE_NOT_IN_PLAY_NOTE}");
    const form = read(C + "ResistanceChoiceForm.tsx");
    expect(form).toContain("await recordResistanceChoice(characterId, { benefit: { entityId: resistance.benefit.entityId, entityVersionId: resistance.benefit.entityVersionId }, choiceKey: resistance.choiceKey, damageType });");
    expect(form).toContain('export const RESISTANCE_NOT_IN_PLAY_NOTE = "Shown for reference: play does not yet reduce damage by Resistance.";');
    expect(form + panel).not.toMatch(/fetch\(|\.reduce\(|\+=/); // nothing calculated here
  });
});

describe("RULES-WO2 gate — typed Signature capacity and the Skill-benefit Power adjustment (W2-G14)", () => {
  it("the allocation is automatic, restricted-first and whole-set; the shared capacity stays the Release's own rule", () => {
    const slots = read(G + "character/signature-slots.ts");
    expect(slots).toContain("pass((s, a) => s.scope === restrictedTo(a.kind));\n  pass((s) => s.scope === \"FLEXIBLE\");\n  pass((s) => s.scope === \"SHARED\");");
    expect(slots).toContain('if (allocation.overCapacity) return deepFreeze({ usedSlots: allocation.byScope.find((x) => x.scope === "SHARED")!.total, candidate: { slotUse: "DEFAULT" as const }, allocation });');
    expect(slots).toContain("return deepFreeze({ shared: profile.signatureCapacity, skillSlots });"); // the SIGNATURE_ABILITY_SLOTS rule, not PRO
    expect(slots.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")).not.toMatch(/\bPRO\b|Math\.|\.reduce\(/);
  });
  it("construction: a SKILL_SLOT must be the exact benefit's slot for this Ability kind, and uses no shared slot", () => {
    const legality = read(G + "construction/legality.ts");
    expect(legality).toContain("if (d === undefined || slot === undefined || !slot.abilityKinds.includes(abilityKind)) {");
    expect(legality).toContain('const candidateCost = slotUse === "EXEMPT" ? R.signature.exemptSlotCost : slotUse === "SKILL_SLOT" ? NO_SHARED_SLOT : R.signature.defaultSlotCost;');
    expect(read(G + "ability/maneuver-cost.ts")).toContain('if (assigned && slotUse !== "DEFAULT" && slotUse !== "SKILL_SLOT") {');
  });
  it("both builders use the ONE server allocation under the Character lock; a Release without Skill-benefit slots is unchanged", () => {
    const capacity = read("packages/prowess-db/src/character/signature-capacity.ts");
    expect(capacity).toContain('if (!releaseHasSkillSignatureSlots(ctx.bundle)) return { usedSlots: others.length, signatureCandidate: { slotUse: "DEFAULT" } };');
    expect(read("packages/prowess-db/src/character/signature-spell-service.ts")).toContain('const useOf = (ctx: SpellContext, all: readonly StoredSignatureAbility[], id: string) => signatureUseOf(ctx, all, id, "SPELL");');
    expect(read("packages/prowess-db/src/character/signature-maneuver-service.ts")).toContain('signatureUseOf(ctx, all, id, "MANEUVER")');
    expect(read("packages/prowess-db/src/character/card-service.ts")).toContain('signatureUseOf(ctx, all, a.id, "SPELL")');
    // Nothing about slots is stored.
    expect(read("packages/prowess-db/prisma/schema.prisma")).not.toMatch(/signature_slot|SignatureSlot/);
  });
  it("–1 Power Rating goes through the M4 Modifier engine on the preview; the weapon record is never changed", () => {
    const damage = read(G + "equipment/damage.ts");
    expect(damage).toContain('const floor = modify(adjustment.minimum, [{ operation: "MIN", operand: power, phaseOrder: 0 }]);');
    expect(damage).toContain('return floor === null ? null : modify(power, [{ operation: "ADD", operand: adjustment.amount, phaseOrder: 0 }, { operation: "MAX", operand: floor, phaseOrder: 1 }]);');
    expect(read(G + "equipment/library.ts")).toContain("...(skillPowerAdjustments.length === 0 ? {} : { skillPowerAdjustments })");
    expect(read(G + "character/skill-power.ts")).not.toMatch(/payload\.power\s*=|\.power\s*-=/);
  });
  it("the builders and the Abilities panel show capacity from the server; nothing is calculated in the Studio", () => {
    const C = "apps/studio/app/characters/_components/";
    const summary = read(C + "SignatureCapacitySummary.tsx");
    expect(summary).not.toMatch(/\.reduce\(|Math\.|fetch\(/);
    for (const f of ["spells/AbilitiesPanel.tsx", "spells/SpellBuilder.tsx", "maneuvers/ManeuverBuilder.tsx", "maneuvers/ManeuverDetail.tsx"]) expect(read(C + f), f).toContain("<SignatureCapacitySummary signature={data.signature}");
  });
});

describe("RULES-WO2 gate — Medicine's Healing Spell cost reduction (W2-G17)", () => {
  it("only GRANTED benefits, only Effect uses of the named family; the cost stage SUBTRACTS each as its own row", () => {
    const match = read(G + "character/skill-spell-cost.ts");
    expect(match).toContain("if (!granted.has(b.entityVersionId)) continue;");
    expect(match).toContain("if (family === r.effectFamily) out.push(");
    const cost = read(G + "ability/spell-cost.ts");
    expect(cost).toContain('add({ contributionKey: `${sr.componentKey}.skill.${sr.benefit.canonicalKey}.${sr.reductionKey}`, source: "SKILL_BENEFIT", componentKey: sr.componentKey, definition: sr.benefit, operation: "SUBTRACT_MP", rule: "SKILL_BENEFIT_REDUCTION", selected: null }, null, { units: 1, included: 0, rate: sr.amount });');
    expect(read(G + "character/signature-spell.ts")).toContain('sourceKey: "character.signature_spell", sourceId }, skillReductions) : null;');
    // A contribution's identity includes its exact originating Definition (two Medicine benefits, one reduction key).
    expect(cost).toContain("const identity = `${c.source}:${c.componentKey}:${c.definition.entityVersionId}:${c.contributionKey}`;");
    // The authored-Spell cost API (Compendium Spells) is unchanged: no Character, no reduction.
    expect(cost).toContain("return compileSpellCostCore(p, r, plan, pro, { subjectRefs: [plan.definition], sourceKey: plan.definition.canonicalKey, sourceId: plan.definition.entityVersionId });");
  });
});
