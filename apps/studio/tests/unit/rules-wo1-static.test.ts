// @vitest-environment node
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { expectedFrozenHash } from "./later-milestone-schema";

/**
 * RULES-WO1 gate — Complete Game Authoring (Phase B scope). Pins the boundaries this Work Order relies on:
 *   - exactly its approved @prowess/game change (three additive kinds, their reader, evaluator and preview) at exact
 *     hashes, one registered route and NO schema change;
 *   - authored rules are evaluated only by M4 and read only by their own consumers: nothing in play or combat reads the
 *     Concentration rule, and the preview says so;
 *   - no unstated base or canonical Carry formula is invented; the shipped content is unchanged;
 *   - build identity reaches Studio's About page; the invariants, CI gate and negative controls.
 */
const ROOT = path.resolve(process.cwd(), "../..");
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8");
const sha = (f: string) => createHash("sha256").update(readFileSync(path.join(ROOT, f))).digest("hex");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const walk = (d: string): string[] =>
  readdirSync(path.join(ROOT, d)).flatMap((e) => {
    const f = path.join(d, e);
    return statSync(path.join(ROOT, f)).isDirectory() ? walk(f) : [f];
  });
const G = "packages/prowess-game/src/";
const GAME_CODE = walk(G.slice(0, -1)).map((f) => f.split(path.sep).join("/")).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.includes("/testing/"));

describe("RULES-WO1 gate — the approved M5 change is additive and exact", () => {
  const entry = (JSON.parse(read("docs/architecture/m6-approved-m5-changes.json")) as Record<string, { changedFiles: Record<string, string>; addedFiles: Record<string, string> }>)["RULES-WO1"]!;

  it("registers exactly the kinds, readers, evaluator, preview, sheet extension and characterizing tests — at their exact hashes", () => {
    expect(Object.keys(entry.changedFiles).sort()).toEqual(
      [
        "ability/duration-conditions.ts", // Phase G: reads its construction-fact keys from the exported CONDITION_MECHANIC_FACTS (values unchanged)
        "card-phase-b.test.ts", // MAGE_ART reads versions 1 and 2 (the card stays UNAVAILABLE)
        "card/action.ts", // Phase D (R08): an Action card names the Skill benefits granting it (only when one does)
        "card/contract.ts", // the optional grantedBySkills field of a General Action card
        "character/action-improvement.ts", // evaluatePrerequisiteList shared with Skill benefits; the evaluator is unchanged
        "character/advancement.ts", // Phase F: releaseMaximumLevel (read-only) for the Skill-benefit preview sample
        "character/sheet.ts",
        "compilation/compile.ts",
        "definition-envelope.test.ts",
        "definition/ability-construction-payload.ts", // Phase H: exports CONSTRUCTION_FORMULA_INPUTS (unchanged lists) for the guided slot Formulas
        "definition/action-improvement-payload.ts", // readPrerequisite is shared with Skill benefits (R08); behaviour unchanged
        "definition/active-magic-policy.ts", // Phase H: exports its fixed Formula inputs and Mana Lock amount kinds (same lists)
        "definition/authored-ability-payload.ts", // Phase G: exports FOUNDATION_ACTION_CATEGORIES (the same closed list)
        "definition/condition-policy.ts", // Phase H: exports CONDITION_POLICY_FORMULA_INPUTS (derived from the same content)
        "definition/core-payload.ts", // Phase H: the Stat Mastery signal list is the exported STAT_MASTERY_SIGNALS (unchanged)
        "definition/duration-condition-payload.ts", // Phase G: exports its closed lists (availability, meanings, Concentration, construction facts)
        "definition/effect-execution-policy.ts", // Phase H: exports CHAIN_BEHAVIORS (unchanged list)
        "definition/effect-payload.ts", // Phase G: exports EFFECT_FORMULA_SOURCE_KINDS (the same closed list) for the guided Effect formulas
        "definition/mage-art-payload.ts",
        "definition/payload.ts",
        "index.ts",
        "m6-wo3-registry.test.ts",
        "m6-wo4-registry.test.ts",
        "m6-wo6-registry.test.ts",
        "m6-wo9-registry.test.ts",
        "pre-m7-wo1-mage-art.test.ts",
        "stored-definition-validation.test.ts",
        "vocabulary.test.ts",
        "vocabulary/core.ts", // Phase H: adds STAT_MASTERY_SIGNALS
        "vocabulary/families.ts",
      ].map((f) => G + f),
    );
    expect(Object.keys(entry.addedFiles).sort()).toEqual(
      ["ability/concentration-preview.ts", "character/calculated-values.ts", "character/skill-benefits.ts", "definition/rules-authoring-payload.ts", "definition/rules-reference-payload.ts", "reference/preview.ts", "rules-wo1-authoring.test.ts", "rules-wo1-cone-conversion.test.ts", "rules-wo1-reference.test.ts", "rules-wo1-skill-benefit-preview.test.ts", "rules-wo1-targeting-preview.test.ts"].map((f) => G + f),
    );
    // A LATER registered change (RULES-WO2) may replace a file's hash; each file must match the latest registered hash.
    for (const [f, h] of [...Object.entries(entry.changedFiles), ...Object.entries(entry.addedFiles)]) expect(sha(f), f).toBe(expectedFrozenHash(f, h));
  });

  it("adds six version-1 kinds, activates five reserved kinds and MAGE_ART v2, and keeps SUMMON_ACTION_MODEL reserved", () => {
    const families = read(G + "vocabulary/families.ts");
    for (const line of [
      'CALCULATED_VALUE: active("CHARACTER"),',
      // RULES-WO2 (registered, pinned by rules-wo2-static) gives SKILL_BENEFIT a version 2 beside version 1.
      'SKILL_BENEFIT: { ...active("SKILL"), schemaVersions: [1, 2] },',
      'CONCENTRATION_RULE: active("ABILITY"),',
      'METAMAGIC: active("SPELL"),',
      'JOB_TEMPLATE: active("CHARACTER"),',
      'ARMOR: active("EQUIPMENT"),',
      'SUMMON_TYPE: active("SUMMON"),',
      'SUMMON_TRAIT: active("SUMMON"),',
      'STATUS_CONDITION: active("CONDITION"),',
      'MISSION_RULE: active("MISSION"),',
      'REFERENCE_RULE: active("CORE"),',
      'SUMMON_ACTION_MODEL: reserved("SUMMON"),',
    ])
      expect(families).toContain(line);
    for (const k of ["CALCULATED_VALUE", "SKILL_BENEFIT", "CONCENTRATION_RULE", "METAMAGIC", "JOB_TEMPLATE", "ARMOR", "SUMMON_TYPE", "SUMMON_TRAIT", "STATUS_CONDITION", "MISSION_RULE", "REFERENCE_RULE"]) expect(read(G + "compilation/compile.ts")).toContain(`  ${k}: null,`);
    expect(read(G + "definition/payload.ts")).toContain("else if (isRulesReferencePayloadKind(kind)) payload = readRulesReferencePayload(kind, value, at, p);");
    // RULES-WO2 passes the schema version through (SKILL_BENEFIT version 2); the dispatch is otherwise the same.
    expect(read(G + "definition/payload.ts")).toMatch(/else if \(isRulesAuthoringPayloadKind\(kind\)\) payload = readRulesAuthoringPayload\(kind, value, at, p(?:, schemaVersion)?\);/);
  });

  it("registers four read-only / preview routes, the Keyword presentation edit and its usage read, and no schema or migration change", () => {
    expect((JSON.parse(read("docs/architecture/m6-api-routes.json")) as Record<string, unknown>)["RULES-WO1"]).toEqual([
      "apps/studio/app/api/compendium-rules/authored-preview/route.ts",
      "apps/studio/app/api/compendium-rules/authoring-options/route.ts",
      "apps/studio/app/api/compendium-rules/reference-preview/route.ts",
      "apps/studio/app/api/compendium-rules/source-sections/route.ts",
      // Phase D (R09): the ONE write route — presentation only (name, description, deprecated); never the key or category.
      "apps/studio/app/api/keywords/[keywordId]/presentation/route.ts",
      "apps/studio/app/api/keywords/[keywordId]/usage/route.ts",
    ]);
    const edit = read("apps/studio/app/api/keywords/[keywordId]/presentation/route.ts");
    expect(edit).toContain('["expected", "name", "description", "deprecated"]');
    expect(edit).not.toMatch(/canonicalKey|categoryId/);
    expect((JSON.parse(read("docs/architecture/m6-schema-changes.json")) as Record<string, unknown>)["RULES-WO1"]).toBeUndefined();
    expect(read("packages/prowess-db/prisma/schema.prisma")).not.toContain("RULES-WO1");
  });
});

describe("RULES-WO1 gate — authored rules are M4-evaluated and read only by their own consumers", () => {
  it("the evaluator and the preview run every number through M4 evaluateFormula", () => {
    for (const f of ["character/calculated-values.ts", "ability/concentration-preview.ts", "reference/preview.ts"]) {
      const src = strip(read(G + f));
      expect(src, f).toMatch(/import \{ evaluateFormula \} from "@prowess\/rules";/);
      expect(src, f).not.toMatch(/Math\.|\.reduce\(/);
    }
  });

  it("only the payload reader, the index, the evaluator, the preview and the sheet read the new contracts", () => {
    const readers = (needle: string) => GAME_CODE.filter((f) => strip(read(f)).includes(needle)).sort();
    // RULES-WO2 (W2-G04) adds the profile, which reads the version-2 Skill-benefit bonuses (type) and their GRANTED status.
    expect(readers("rules-authoring-payload")).toEqual([G + "ability/concentration-preview.ts", G + "character/advancement.ts", G + "character/calculated-values.ts", G + "character/resistance-choices.ts", G + "character/saving-throw-bonuses.ts", G + "character/signature-slots.ts", G + "character/skill-benefits.ts", G + "character/skill-power.ts", G + "character/skill-spell-cost.ts", G + "definition/payload.ts", G + "definition/rules-reference-payload.ts", G + "index.ts", G + "reference/preview.ts"]); // saving-throw-bonuses: RULES-WO2 W2-G05 (the Saving Throw bonuses of a version-2 benefit); resistance-choices: W2-G06 (its Resistances); signature-slots and skill-power: W2-G14 (its Signature slots and Power adjustments); skill-spell-cost: W2-G17 (its spell-cost reductions)
    // Phase D: Skill-benefit evaluation is read by the value evaluator, the sheet and the Action Directory card only.
    // RULES-WO2 (W2-G05): the Saving Throw bonus reader reads which benefits are GRANTED.
    expect(readers("skill-benefits")).toEqual([G + "card/action.ts", G + "character/advancement.ts", G + "character/calculated-values.ts", G + "character/resistance-choices.ts", G + "character/saving-throw-bonuses.ts", G + "character/sheet.ts", G + "character/signature-slots.ts", G + "character/skill-power.ts", G + "character/skill-spell-cost.ts", G + "index.ts"]); // resistance-choices: RULES-WO2 W2-G06 (which benefits are GRANTED)
    expect(readers("rules-reference-payload")).toEqual([G + "definition/mage-art-payload.ts", G + "definition/payload.ts", G + "index.ts"]);
    expect(readers("reference/preview")).toEqual([G + "index.ts"]);
    expect(readers("concentration-preview")).toEqual([G + "index.ts"]);
    expect(readers("calculated-values")).toEqual([G + "character/sheet.ts", G + "index.ts"]);
  });

  it("no play, combat or Active Magic module reads the Concentration rule or a reference family; previews state they do not apply in play", () => {
    // RULES-WO2 (W2-G10): equipment/worn-armor.ts is the one sanctioned reader of ARMOR Definitions (worn Armor).
    for (const f of GAME_CODE.filter((x) => /\/(play|ability|character|construction|equipment|card)\//.test(x) && !x.endsWith("concentration-preview.ts") && !x.endsWith("equipment/worn-armor.ts")))
      expect(strip(read(f)), f).not.toMatch(/CONCENTRATION_RULE|previewConcentration|definitionKind === "ARMOR"|STATUS_CONDITION|SUMMON_TYPE|SUMMON_TRAIT|MISSION_RULE|METAMAGIC|JOB_TEMPLATE|REFERENCE_RULE|AMMUNITION|WEAPON_MODIFICATION|rules-reference-payload|reference\/preview/);
    for (const fn of ["previewArmor", "previewSummonCosts", "previewMissionTable", "previewThreatClock", "previewReload", "previewMageArtScaling", "previewSummonEconomy"]) expect(read(G + "reference/preview.ts")).toMatch(new RegExp(`export function ${fn}[\\s\\S]*?appliesInPlay: false as const`));
    expect(read("apps/studio/app/compendium/admin/_components/ReferencePreviewPanel.tsx")).toContain("Preview only — play does not use this rule yet.");
    expect(read(G + "ability/concentration-preview.ts")).toContain("appliesInPlay: false as const,");
    expect(read("apps/studio/app/compendium/admin/_components/AuthoredRulePreviewPanel.tsx")).toContain("Preview only — combat does not use this rule yet.");
  });

  it("the Studio preview and sheet show server numbers only (no Formula evaluation in the browser)", () => {
    for (const f of ["apps/studio/app/compendium/admin/_components/AuthoredRulePreviewPanel.tsx", "apps/studio/app/characters/_components/sheet/SheetPanels.tsx"]) {
      expect(strip(read(f)), f).not.toMatch(/evaluateFormula|@prowess\/(game|rules|db)/);
    }
    expect(read("apps/studio/app/api/compendium-rules/authored-preview/route.ts")).toContain('Object.keys(body).filter((k) => !["releaseId", "drafts", "sample"].includes(k))');
  });
});

describe("RULES-WO1 gate — nothing unstated is invented", () => {
  it("the shipped content defines no calculated value, Skill benefit or Concentration rule (no canonical Carry formula)", () => {
    const content = walk(G + "content").filter((f) => /\.(json|ts)$/.test(f));
    for (const f of content) expect(read(f), f).not.toMatch(/CALCULATED_VALUE|SKILL_BENEFIT|CONCENTRATION_RULE|CARRY_CAPACITY/);
  });

  it("a non-canonical rule must say why, a canonical rule must cite its source, and an unstated base stays null", () => {
    const reader = strip(read(G + "definition/rules-authoring-payload.ts"));
    expect(reader).toContain('if (canonStatus === "CANONICAL" && rawSource === null)');
    expect(reader).toContain('if (canonStatus !== null && canonStatus !== "CANONICAL" && note === null)');
    expect(reader).toContain("const base = rawBase === null ? null :");
    expect(strip(read(G + "character/calculated-values.ts"))).toContain("const parts = [...(base === null ? [] : [base]),");
  });
});

describe("RULES-WO1 gate — ordinary authoring needs no machine keys", () => {
  it("rulebook sections are chosen by title; the section keys are only under Section keys (advanced)", () => {
    const picker = read("apps/studio/app/compendium/admin/_components/SourceSectionPicker.tsx");
    expect(picker).toContain("Find a rulebook section by its title");
    expect(picker).toMatch(/<details>\s*<summary>Section keys \(advanced\)<\/summary>/);
    const editor = strip(read("apps/studio/app/compendium/admin/_components/DefinitionEditor.tsx"));
    expect(editor).not.toContain("Source sections (comma-separated");
    expect(editor).toContain("<SourceSectionPicker value={value} onChange={onChange} />");
  });
  it("the Definition's name fields follow the Display Name until edited; the Canonical Key is one click (never silent)", () => {
    const form = read("apps/studio/app/compendium/admin/_components/NewDefinitionForm.tsx");
    expect(form).toContain("Suggest a Canonical Key from the Display Name");
    expect(form).not.toContain("keyEdited");
    expect(form).toContain('const auto = descriptor.fields.flatMap((f) => (f.input === "token" && f.fromName === true ? [f.key] : f.input === "missionRule" && f.nameKey !== undefined ? [f.nameKey] : []));');
  });
  it("About is in the primary navigation; Keywords have a screen", () => {
    expect(read("apps/studio/src/navigation.ts")).toContain('{ id: "about", label: "About", href: "/about" },');
    expect(existsSync(path.join(ROOT, "apps/studio/app/compendium/admin/keywords/page.tsx"))).toBe(true);
  });
});

describe("RULES-WO1 gate — build identity reaches Studio", () => {
  it("the desktop controller passes version, commit, tree and package fingerprint; Studio's About page reads them", () => {
    const controller = read("scripts/distribution/desktop/controller.mjs");
    expect(controller).toContain("PROWESS_APP_VERSION: manifest.appVersion, PROWESS_BUILD_COMMIT: manifest.build.commit, PROWESS_BUILD_TREE: manifest.build.tree,");
    expect(controller).toContain("PROWESS_PACKAGE_SHA256: manifest.packageSha256,");
    expect(read("apps/studio/app/about/page.tsx")).toContain("buildIdentity(process.env, studioPackage.version)");
    // RULES-WO1 released 0.1.3; RULES-WO2 moves the application to 0.1.4 (pinned by rules-wo2-static).
    expect(["0.1.3", "0.1.4"]).toContain((JSON.parse(read("apps/studio/package.json")) as { version: string }).version);
  });
});

describe("RULES-WO1 gate — invariants, CI and controls", () => {
  it("RW1-I001–I012 are documented and name existing guards", () => {
    const invariants = JSON.parse(read("docs/architecture/rules-wo1-invariants.json")) as { id: string; title: string; guards: string[] }[];
    expect(invariants.map((x) => x.id)).toEqual(Array.from({ length: 12 }, (_, i) => `RW1-I${String(i + 1).padStart(3, "0")}`));
    const md = read("docs/architecture/rules-wo1-invariants.md");
    for (const row of invariants) {
      expect(md).toContain(`### ${row.id} — ${row.title}`);
      for (const f of row.guards) expect(existsSync(path.join(ROOT, f)), `${row.id}: ${f}`).toBe(true);
    }
  });

  it("the CI gate runs this file, the UI test and the game contract test, then the negative controls", () => {
    const ci = read(".github/workflows/ci.yml");
    expect(ci).toContain(
      "node scripts/ci/verify-gate.mjs RULES-WO1 apps/studio/tests/unit/rules-wo1-static.test.ts apps/studio/tests/unit/rules-wo1-authoring-ui.test.tsx apps/studio/tests/unit/rules-wo1-phase-c-ui.test.tsx packages/prowess-game/src/rules-wo1-authoring.test.ts packages/prowess-game/src/rules-wo1-reference.test.ts packages/prowess-db/tests/unit/rules-wo1-capabilities.test.ts",
    );
    expect(ci).toMatch(/PROWESS_EXPECT_CONTROLS=\d+ node scripts\/rules-wo1-negative-controls\.mjs/);
  });
});
