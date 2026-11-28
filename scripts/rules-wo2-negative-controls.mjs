/** RULES-WO2 mutation matrix (CLOSEOUT-03 harness). Each control mutates one uniquely anchored REAL source location; the
 * intended guard must fail for the named reason, and every file is restored byte-for-byte. Covers the Stone Build value
 * from the source (01), version 1 of ANCESTRY staying unchanged (02), the sheet applying the Ancestry Armor (03), older
 * Releases staying byte-identical (04), M4-only Armor arithmetic (05), Orcani held out (06), Cone held out (07), the
 * manual-resolution notice on once-per-Mission racial features (08), the exact registered M5 change (09) and the guided
 * version-2 Ancestry editor (10), no invented Throw Distance base (11), the application version Stone Build needs (12),
 * the granted Skill-benefit bonuses (13) and the candidate's Maximum HP bonuses term (14) — W2-G04 — and bounded,
 * collision-resistant bonus identifiers (15); worn Armor (W2-G10): the Dodge cap (16), the Movement penalty (17), the
 * Strength Requirement (18), the armor's value in the Armor total (19), the services reading the stored choice (20), and
 * the cap following the Release's own Dodge formula: none without an Agility term (21), none by guess (22); SPELL_EFFECT
 * version 2 (B3, Direct Damage): an open Attack / Save choice is never valid (23), a Save Effect's outcomes stay full /
 * half (24), authored outcomes beside a damage rule are refused (25), ranked Affinity access is enforced (26), the
 * converted Damage Type replaces the default Keyword (27), and the candidate's Direct Damage keeps its source cost (28);
 * content-pack Keyword sharing: the Category is part of a Keyword's meaning (29, 30), and a re-exported Release is the
 * installed one only when Keyword identity is all that differs (31, 32). */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { applyEdits, runControls, vitestGuard } from "./lib/control-harness.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const options = { timeout: 600_000, ciEnv: false };
const gate = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-static.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const editor = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-descriptors.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const game = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-ancestry.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const armor = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-worn-armor.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const bonuses = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-skill-bonuses.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const sharing = vitestGuard(root, "packages/prowess-db", ["--config", "vitest.unit.config.ts", "tests/unit/rules-wo2-keyword-sharing.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const spell = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-spell-effect-v2.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const content = vitestGuard(root, "packages/prowess-db", ["--config", "vitest.unit.config.ts", "tests/unit/rules-wo2-content.test.ts", "--maxWorkers=1", "--reporter=dot"], options);

const B1 = "content/core-playtest/b1-characters.json";
const CANDIDATE = "content/core-playtest/candidate.json";
const READER = "packages/prowess-game/src/definition/character-payload.ts";
const SHEET = "packages/prowess-game/src/character/sheet.ts";
const PROFILE = "packages/prowess-game/src/character/advancement.ts";
const FAMILIES = "packages/prowess-game/src/vocabulary/families.ts";
const DESCRIPTORS = "apps/studio/app/compendium/admin/_lib/descriptors.ts";
const ATHLETICS = "content/core-playtest/b2-skill-athletics.json";
const WORN = "packages/prowess-game/src/equipment/worn-armor.ts";
const COMPILE = "packages/prowess-game/src/effect/compile.ts";
const LEGALITY = "packages/prowess-game/src/construction/legality.ts";
const PAYLOAD = "packages/prowess-game/src/definition/payload.ts";
const DIRECT = "content/core-playtest/b3-spell-direct-damage.json";
const SHARING = "packages/prowess-db/src/content-pack/sharing.ts";
const PACKS = "packages/prowess-db/src/content-pack/service.ts";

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
  ["16 a worn armor's Dodge cap is ignored", PROFILE, [["      derived = derived.map((d) => (d.statistic === \"DODGE\" ? dodge : d));", "      void dodge;"]], armor, /a Dodge cap counts AGI only up to the cap/],
  ["17 a worn armor's Movement penalty is dropped", PROFILE, [["    ...(movementPenaltySupported && worn.movementPenaltyFeet > 0 ? [{", "    ...((false as boolean) ? [{"]], armor, /Heavy armor: –5 ft Movement/],
  ["18 an unmet Strength Requirement is ignored", WORN, [["  if (meetsRequirement(str, c.strengthRequirement) !== true) {", "  if (false as boolean) {"]], armor, /an unmet Strength Requirement refuses the armor/],
  ["19 the worn armor's value is left out of the Armor total", PROFILE, [['      ...(equipment.wornArmor === undefined ? [] : [{ definition: equipment.wornArmor.definition, modifierKey: "worn_armor", value: equipment.wornArmor.armorValue }]),', ""]], armor, /Light armor: Armor = Strength Armor/],
  ["20 the services stop reading the stored worn armor", "packages/prowess-db/src/character/weapon-service.ts", [["  const equipment = withWornArmor(equipmentContextOf(resolved), wornArmor);", "  const equipment = equipmentContextOf(resolved); void withWornArmor;"]], gate, /only the worn-armor CHOICE is stored/],
  ["21 the Dodge cap is applied to a Dodge formula without Agility", PROFILE, [["    } else if (!reach.direct) {", "    } else if (false as boolean) {"]], armor, /an edited formula without Agility/],
  ["22 Agility reaching Dodge through another statistic is capped by guess", PROFILE, [["    } else if (reach.through.length > 0 || reach.opaque) {", "    } else if (false as boolean) {"]], armor, /reaching Dodge only through another statistic/],
  ["23 an open Attack / Save choice compiles as a valid Effect", COMPILE, [["input.targeting.valid && choiceProblems(input.plan.outputs.resolutionChoice).length === 0;", "input.targeting.valid;"]], spell, /an open choice is an incomplete Effect/],
  ["24 a Save outcome is read from the attack row", COMPILE, [["  const amounts = mode === null ? undefined : rule.outcomes[mode];", "  const amounts = mode === null ? undefined : rule.outcomes.ATTACK_ROLL;"]], spell, /successful Save = half/],
  ["25 authored outcomes are accepted beside the damage rule", PAYLOAD, [["  if (effect?.damage && payload.outcomes.length > 0) p.add(", "  if ((false as boolean) && effect?.damage && payload.outcomes.length > 0) p.add("]], spell, /damage outcomes are derived/],
  ["26 a ranked Affinity access entry grants access at any rank", LEGALITY, [["      const componentAccess = listed && requiredRank === null ? [target] : [];", "      const componentAccess = listed ? [target] : [];"]], spell, /refused at Trained, granted at Expert/],
  ["27 a converted Effect keeps its default Damage Type Keyword", COMPILE, [["const effectKeywords = conversion === null ? payload.keywords :", "const effectKeywords = (true as boolean) ? payload.keywords :"]], spell, /the default Keyword is replaced/],
  ["28 the candidate's Direct Damage drifts from 4 MP per Character Die", DIRECT, [['       "amount": 4,', '       "amount": 5,']], content, /Direct Damage \(s842\)/],
  ["29 a shared Keyword's Category is ignored", SHARING, [['[row.canonicalKey, row.categoryId ?? null]', '[row.canonicalKey]']], sharing, /a different Category, or a Category on one side only|a Keyword is its canonical key and its \(mapped\) Category/],
  ["30 a Category conflict is reused instead of refused", PACKS, [["if (sharedSemantics(kind, shared) === sharedSemantics(kind, row)) {", "if ((true as boolean) || sharedSemantics(kind, shared) === sharedSemantics(kind, row)) {"]], gate, /protected meaning \(canonical key and mapped Category\)/],
  ["31 any other digest for an installed Release is accepted", PACKS, [["&& onlyKeywordIdentityDiffers(manifest, receipt.manifest as unknown as ContentPackManifest))) {", "&& (true as boolean))) {"]], gate, /only Keyword identity differs/],
  ["32 a changed non-Keyword record file passes as Keyword identity", SHARING, [['    if (a.get(name) !== b.get(name)) return false;', '    void name;']], sharing, /any other record file, an asset/],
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
