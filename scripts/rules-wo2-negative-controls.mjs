/** RULES-WO2 mutation matrix (CLOSEOUT-03 harness). Each control mutates one uniquely anchored REAL source location; the
 * intended guard must fail for the named reason, and every file is restored byte-for-byte. Covers the Stone Build value
 * from the source (01), version 1 of ANCESTRY staying unchanged (02), the sheet applying the Ancestry Armor (03), older
 * Releases staying byte-identical (04), M4-only Armor arithmetic (05), Orcani held out (06), Cone held out (07), the
 * manual-resolution notice on once-per-Mission racial features (08), the exact registered M5 change (09) and the guided
 * version-2 Ancestry editor (10), no invented Throw Distance base (11), the application version Stone Build needs (12),
 * the granted Skill-benefit bonuses (13) and the candidate's Maximum HP bonuses term (14) — W2-G04 — and bounded,
 * collision-resistant bonus identifiers (15). */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyEdits, runControls, vitestGuard } from "./lib/control-harness.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const options = { timeout: 600_000, ciEnv: false };
const gate = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-static.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const editor = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-descriptors.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const game = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-ancestry.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const bonuses = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-skill-bonuses.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const content = vitestGuard(root, "packages/prowess-db", ["--config", "vitest.unit.config.ts", "tests/unit/rules-wo2-content.test.ts", "--maxWorkers=1", "--reporter=dot"], options);

const B1 = "content/core-playtest/b1-characters.json";
const CANDIDATE = "content/core-playtest/candidate.json";
const READER = "packages/prowess-game/src/definition/character-payload.ts";
const SHEET = "packages/prowess-game/src/character/sheet.ts";
const PROFILE = "packages/prowess-game/src/character/advancement.ts";
const FAMILIES = "packages/prowess-game/src/vocabulary/families.ts";
const DESCRIPTORS = "apps/studio/app/compendium/admin/_lib/descriptors.ts";
const ATHLETICS = "content/core-playtest/b2-skill-athletics.json";

const rows = [
  ["01 Stone Build drifts from the source's +2 Armor", B1, [['      "grantKey": "stone_build",\n      "amount": 2', '      "grantKey": "stone_build",\n      "amount": 3']], content, /Stone Build \(s176\)/],
  ["02 version 1 of ANCESTRY accepts Armor grants", READER, [["  const r = readRecord(value, at, p, C.INVALID_PAYLOAD, fields, fields);", '  const r = readRecord(value, at, p, C.INVALID_PAYLOAD, [...fields, "armorGrants"], fields);']], game, /version 1 refuses the field/],
  ["03 the sheet ignores the Ancestry's Armor", SHEET, [["      armor: profile.armor ? {", "      armor: (false as boolean) && profile.armor ? {"]], game, /Stone Build: the sheet's Armor/],
  ["04 an older Release gains an Armor total", PROFILE, [["  if (state.armorGrants.length > 0) {", "  if (state.armorGrants.length >= 0) {"]], game, /older Release/],
  ["05 the Armor total is summed outside M4", PROFILE, [['    profileArmor = { base: strengthArmor.value, total: total.get("armor") as number, contributions };', "    profileArmor = { base: strengthArmor.value, total: strengthArmor.value + contributions.reduce((s, x) => s + x.value, 0), contributions };"]], gate, /computed by the M4 Modifier total/],
  ["06 Orcani enters the candidate before W2-C01 is decided", CANDIDATE, [[',\n    "ancestry.orcani": "Held: racial Skill count unresolved (decision register W2-C01)"', ""]], content, /Orcani is held out/],
  ["07 the Cone correction enters the candidate without approval", CANDIDATE, [['    "maneuver.effect.cone_attack_conversion": "Correction prepared (5 * martialRankValue); publication needs the owner\'s approval (decision register D)",\n', ""]], content, /Orcani is held out/],
  ["08 a once-per-Mission racial feature no longer says it is resolved manually", B1, [["a failed roll by spending your Counter Action. Manual resolution", "a failed roll by spending your Counter Action. Resolution"]], content, /resolved manually/],
  ["09 a registered M5 file changes after review", FAMILIES, [["RULES-WO2: ANCESTRY version 2 adds structured", "RULES-WO2: ANCESTRY version 2 adds"]], gate, /at exact hashes/],
  ["10 the version-2 Ancestry editor is not offered", DESCRIPTORS, [["  if (schemaVersion === 2 && CHARACTER_KIND_DESCRIPTORS[kind.definitionKind] === ANCESTRY_BASE) return ANCESTRY_V2;\n", ""]], editor, /plus Armor grants/],
  ["11 a base Throw Distance is invented", ATHLETICS, [['    "base": null,', '    "base": { "expression": "10", "rounding": "NONE", "minimum": null, "maximum": null, "unit": "ft", "variables": [] },']], content, /none is invented/],
  ["12 the application stays at the released version", "apps/studio/package.json", [['"version": "0.1.4"', '"version": "0.1.3"']], gate, /the candidate is application 0\.1\.4/],
  ["13 a granted Skill-benefit bonus is ignored", PROFILE, [["  return skillBonuses.length === 0 ? first : profileWith(bundle, ruleset, c, state, add, equipment, skillBonuses);", "  return first;"]], bonuses, /a GRANTED benefit adds/],
  ["14 the candidate's Maximum HP loses its bonuses term", "content/core-playtest/b2-core-revisions.json", [['"expression": "base_hp + con + bonuses"', '"expression": "base_hp + con"']], content, /revises Maximum HP/],
  ["15 the bonus identifier is the raw concatenation again", PROFILE, [["      const bonusKey = skillBenefitBonusKey(d.canonicalKey, payload.benefitKey, b.bonusKey);", "      const bonusKey = `${payload.benefitKey.toLowerCase()}_${b.bonusKey}`;"]], bonuses, /a maximal benefitKey/],
];

runControls({
  root,
  title: "RULES-WO2",
  controls: rows.map(([name, file, edits, guard, intended]) => ({
    name,
    file,
    mutate: applyEdits(name, edits),
    guard,
    expect: new RegExp(`(?:AssertionError|expected|FAIL)[\\s\\S]*${intended.source}|${intended.source}[\\s\\S]*(?:AssertionError|expected|FAIL)`, "i"),
  })),
  caught: (name) => `Caught and restored: ${name}`,
  done: (count) => `All ${count} RULES-WO2 controls caught and restored.`,
});
