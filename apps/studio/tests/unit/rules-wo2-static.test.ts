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
        "character-creation.test.ts", // ANCESTRY is version [1, 2]
        "character/advancement.ts", // Ancestry Armor grants → armor total; GRANTED v2 Skill-benefit bonuses → skillBenefitBonuses
        "character/sheet.ts", // the sheet's Armor total; procedures read skillBenefitBonuses
        "core-contracts.test.ts",
        "definition/character-payload.ts", // the version-2 reader (version 1 unchanged)
        "definition/payload.ts", // passes the schema version to the character and rules-authoring readers
        "definition/rules-authoring-payload.ts", // SKILL_BENEFIT version 2: bonuses (version 1 unchanged)
        "m6-wo3-registry.test.ts",
        "m6-wo4-registry.test.ts",
        "m6-wo6-registry.test.ts",
        "m6-wo9-registry.test.ts",
        "play/engine.ts", // play reads skillBenefitBonuses with the equipment bonuses
        "rules-wo1-authoring.test.ts", // SKILL_BENEFIT is version [1, 2]
        "vocabulary/core.ts", // bonus targets gain MAXIMUM_HP
        "vocabulary/families.ts", // ANCESTRY and SKILL_BENEFIT schemaVersions [1] → [1, 2]
      ].map((f) => G + f),
    );
    expect(Object.keys(entry.addedFiles)).toEqual([G + "rules-wo2-ancestry.test.ts", G + "rules-wo2-skill-bonuses.test.ts"]);
    for (const [f, h] of [...Object.entries(entry.changedFiles), ...Object.entries(entry.addedFiles)]) expect(sha(f), f).toBe(h);
  });

  it("only ANCESTRY and SKILL_BENEFIT gain a version (version 1 unchanged); the bonus targets gain only MAXIMUM_HP", () => {
    const families = read(G + "vocabulary/families.ts");
    expect(families).toContain('ANCESTRY: { ...active("ANCESTRY"), schemaVersions: [1, 2] },');
    expect(families).toContain('SKILL_BENEFIT: { ...active("SKILL"), schemaVersions: [1, 2] }, // RULES-WO2 (W2-G04): version 2 adds structured bonuses');
    expect(read(G + "vocabulary/core.ts")).toContain('export const BONUS_TARGETS = deepFreeze(["CORE_ROLL", "SKILL_CHECK", "SAVING_THROW", "ATTACK_ROLL", "DODGE", "CHARACTER_DC", "INITIATIVE", "MOVEMENT", "MAXIMUM_HP"] as const);');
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
    for (const f of ["character/sheet.ts", "play/engine.ts"]) expect(read(G + f), f).toContain("explicitBonuses: [...(profile.equipment?.explicitBonuses ?? []), ...(profile.skillBenefitBonuses ?? [])],");
    expect(advancement).toContain('const total = totals([{ key: "armor", base: strengthArmor.value }], contributions.map(');
    expect(advancement).toContain('profileArmor = { base: strengthArmor.value, total: total.get("armor") as number, contributions };');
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

