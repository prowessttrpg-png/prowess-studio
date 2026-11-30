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
 * installed one only when Keyword identity is all that differs (31, 32); chosen Saving Throw bonuses (W2-G05): the sheet
 * adds an applied bonus (33), a pending choice applies nothing (34), a benefit not granted adds nothing (35), only a
 * listed Save may be chosen (36), a Release without such bonuses keeps its sheet (37), the curated list keeps the
 * section's Saves (38), the service validates before it records (39), a recorded choice is never updated (40), and the
 * editor offers the field (41); checkpoint 11 — P-03 (provisional, W2-C21) accepts only the released Demo records (42),
 * only against Affinity Alignment (43) and only with their provenance (44); the wizards ask for pending choices (45), and
 * the prompt is shown only when a choice is still to make (46); a transferred statement must match the released record
 * (47), must come with the record's owner receipt (48), and an exporter states only verified provenance (49); chosen
 * Resistance (W2-G06, checkpoint 13): a pending choice contributes nothing (50), only an offered Damage Type may be chosen
 * (51), each benefit's choice is its own so the same type stacks and another diversifies (52), the service validates
 * before it records (53), a recorded choice is never updated (54), the sheet states that play does not apply Resistance
 * (55), the curated Survival benefits keep every governed Damage Type (56), a Release without Resistance gets none on its
 * sheet (57), the wizards ask for pending Resistance choices (58), and the prompt is shown only when a choice is still
 * to make (59); typed Signature capacity (W2-G14, owner decision): a restricted slot accepts only its kind (60), restricted
 * slots are filled before flexible ones (61), the whole set must fit (62), a construction SKILL_SLOT must accept the
 * Ability's kind (63) and uses no shared slot (64), a Release without Skill-benefit slots is unchanged (65); –1 Power
 * Rating never raises a Power below its minimum (66) and reaches the weapon preview (67); the Studio shows each slot's
 * restriction and source (68); the curated Arcana slot is Spell-only (69); Medicine's Healing cost reduction (W2-G17):
 * only the named Effect family (70), only GRANTED benefits (71), a subtraction (72) the Character layer passes on (73);
 * Healing access keeps Medicine (74), the Healing Effects carry the Healing Keyword (75), the cost row shows the subtraction (76), and
 * Medicine Expert adds −1 (not −2) beside Trained's (77); a cost contribution's identity names its originating Definition (78); P-03 is never broadened past the 63
 * released records (79); the Casting Conditions keep the source's benefits (80) and are in the candidate (81); Authority-scoped prerequisites are admitted (82) and used by Healing (85); a Save choice has no
 * default (83); the Debuff prices follow the source (84). */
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
const prompt = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-save-prompt-ui.test.tsx", "--maxWorkers=1", "--reporter=dot"], options);
const saves = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-saving-throws.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const resist = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-resistances.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const resistUi = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-resistance-ui.test.tsx", "--maxWorkers=1", "--reporter=dot"], options);
const slots = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-signature-slots.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const slotsUi = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-signature-capacity-ui.test.tsx", "--maxWorkers=1", "--reporter=dot"], options);
const healing = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-healing.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const healingUi = vitestGuard(root, "apps/studio", ["tests/unit/rules-wo2-healing-ui.test.tsx", "--maxWorkers=1", "--reporter=dot"], options);
const reductions = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-spell-cost-reductions.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const content = vitestGuard(root, "packages/prowess-db", ["--config", "vitest.unit.config.ts", "tests/unit/rules-wo2-content.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const authority = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-authority-prerequisites.test.ts", "--maxWorkers=1", "--reporter=dot"], options);
const saveChoice = vitestGuard(root, "packages/prowess-game", ["src/rules-wo2-save-choice.test.ts", "--maxWorkers=1", "--reporter=dot"], options);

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
const SAVES = "packages/prowess-game/src/character/saving-throw-bonuses.ts";
const RESIST = "packages/prowess-game/src/character/resistance-choices.ts";
const RESIST_MIGRATION = "packages/prowess-db/prisma/migrations/20261129010000_rules_wo2_character_resistance_choices/migration.sql";
const SLOTS = "packages/prowess-game/src/character/signature-slots.ts";
const LEGALITY_SLOTS = "packages/prowess-game/src/construction/legality.ts";
const SAVES_MIGRATION = "packages/prowess-db/prisma/migrations/20261127010000_rules_wo2_character_saving_throw_choices/migration.sql";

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
  ["33 the sheet ignores an applied Saving Throw bonus", SHEET, [["savingThrowExplicitBonuses(savingThrowApplied, stat) : []", "[] : []"]], saves, /a fixed bonus: \+1 to the Perception Save only/],
  ["34 a pending Saving Throw choice is applied to its first Save", SAVES, [['stat: choice?.stat ?? null, status: choice ? "APPLIED" : "CHOICE_NEEDED" });', 'stat: choice?.stat ?? options[0]!, status: "APPLIED" });']], saves, /a choice not yet made is listed and applies nothing/],
  ["35 a Skill benefit not granted adds its Saving Throw bonus", SAVES, [["    if (!granted.has(d.entityVersionId)) continue;", "    void granted;"]], saves, /a benefit whose rank is not reached adds nothing/],
  ["36 a Save the benefit does not list may be chosen", SAVES, [['  if (!b.stats.includes(choice.stat)) return `this bonus applies to one of ${b.stats.join(", ")}`;', ""]], saves, /only a GRANTED choice of the Character's own Release/],
  ["37 a Release without Saving Throw bonuses gets them on its sheet", SHEET, [["releaseHasSavingThrowBonuses(bundle) ? savingThrowBonusesFor(", "(true as boolean) ? savingThrowBonusesFor("]], saves, /Release isolation/],
  ["38 a curated benefit drifts from its section's Save list", "content/core-playtest/b2-skill-animal-handling.json", [['       "RES",\n       "CON",', '       "RES",\n       "PRO",']], content, /carries exactly that \+1 list/],
  ["39 the service records a choice without validating it", "packages/prowess-db/src/character/saving-throw-service.ts", [["  if (problem !== null) throw fail(", "  if ((false as boolean) && problem !== null) throw fail("]], gate, /only the CHOICE is stored, once/],
  ["40 a recorded Saving Throw choice may be updated", SAVES_MIGRATION, [['CREATE TRIGGER "character_saving_throw_choices_no_update" BEFORE UPDATE', 'CREATE TRIGGER "character_saving_throw_choices_no_update" AFTER INSERT']], gate, /only the CHOICE is stored, once/],
  ["41 the editor does not offer Saving Throw bonuses", DESCRIPTORS, [['    { key: "savingThrowBonuses", label: "Saving Throw bonuses",', '    { key: "savingThrowBonusesX", label: "Saving Throw bonuses",']], editor, /W2-G05: Saving Throw bonuses are optional rows/],
  ["42 P-03 accepts any uncategorized Keyword with the key", SHARING, [["return LEGACY_DEMO_KEYWORDS.find((k) => k.id === row.id && k.canonicalKey === row.canonicalKey", "return LEGACY_DEMO_KEYWORDS.find((k) => k.canonicalKey === row.canonicalKey"]], sharing, /Not the record any more|names exactly the six released records/],
  ["43 P-03 accepts the released Demo record against any Category", SHARING, [['incomingLegacy === null && incomingCategoryKey === LEGACY_DEMO_CATEGORY_KEY && (', 'incomingLegacy === null && incomingCategoryKey !== null && (']], sharing, /any other Category, any other uncategorized Keyword/],
  ["44 P-03 skips the released provenance", SHARING, [["(legacyProvenanceHolds(localLegacy, input.localProvenance) || sameReleaseReExport(", "(true || sameReleaseReExport("]], sharing, /without the released provenance it is a conflict/],
  ["45 Core Creation no longer asks for the Saving Throw choices", "apps/studio/app/characters/_components/CharacterWizard.tsx", [["      if (pending !== null) {\n        setSavePrompt(pending);", "      if ((false as boolean) && pending !== null) {\n        setSavePrompt(pending);"]], gate, /Saving Throw choices are asked for after creation and advancement/],
  ["46 the prompt is shown when nothing is left to choose", "apps/studio/app/characters/_components/SavingThrowPrompt.tsx", [['return view.bonuses.some((b) => b.status === "CHOICE_NEEDED") ? view : null;', "return view;"]], prompt, /pendingSavingThrows: a view only when a choice is still to make/],
  ["47 an inconsistent provenance statement is accepted", SHARING, [["if (canonicalJson(entry) !== canonicalJson(legacyClaimOf(legacy))) return", "if ((false as boolean) && canonicalJson(entry) !== canonicalJson(legacyClaimOf(legacy))) return"]], sharing, /a pack's provenance statements must name a released record/],
  ["48 a statement proves provenance without the record's owner receipt", SHARING, [["if (provenance.carriedStatement && provenance.ownerReceipt !== null) return true;", "if (provenance.carriedStatement) return true;"]], sharing, /a statement without an owner receipt|a record transferred with a consistent provenance statement/],
  ["49 an exporter states provenance it does not hold", PACKS, [["if (legacy !== null && legacyProvenanceHolds(legacy, await localLegacyProvenance(tx, row))) keywordProvenance.push(legacyClaimOf(legacy));", "if (legacy !== null) keywordProvenance.push(legacyClaimOf(legacy));"]], gate, /an exporter states a released record's provenance only when it verifiably holds it/],
  ["50 a pending Resistance choice contributes to the total", RESIST, [['resistances.filter((r) => r.status === "APPLIED" && r.damageType === t)', 'resistances.filter((r) => r.damageType === t || r.status === "CHOICE_NEEDED")']], resist, /a pending choice contributes nothing/],
  ["51 a Damage Type the benefit does not offer may be chosen", RESIST, [["  if (!r.damageTypes.includes(choice.damageType)) return", "  if ((false as boolean) && !r.damageTypes.includes(choice.damageType)) return"]], resist, /only a GRANTED choice of the Character's own Release/],
  ["52 one benefit's recorded choice applies to another benefit", RESIST, [["const choice = choices.find((c) => c.benefit.entityId === d.entityId && c.benefit.entityVersionId === d.entityVersionId && c.choiceKey === r.choiceKey", "const choice = choices.find((c) => c.choiceKey === r.choiceKey"]], resist, /the same Damage Type stacks; another diversifies/],
  ["53 the service records a Resistance choice without validating it", "packages/prowess-db/src/character/resistance-service.ts", [["  if (problem !== null) throw fail(", "  if ((false as boolean) && problem !== null) throw fail("]], gate, /only the CHOICE is stored, once: one table \(insert-only, governed Damage Types\)/],
  ["54 a recorded Resistance choice may be updated", RESIST_MIGRATION, [['CREATE TRIGGER "character_resistance_choices_no_update" BEFORE UPDATE', 'CREATE TRIGGER "character_resistance_choices_no_update" AFTER INSERT']], gate, /only the CHOICE is stored, once: one table \(insert-only, governed Damage Types\)/],
  ["55 the sheet hides that play does not apply Resistance", "apps/studio/app/characters/_components/sheet/ResistancesPanel.tsx", [['      <p className="sheet-muted" data-testid="sheet-resist-not-in-play">{RESISTANCE_NOT_IN_PLAY_NOTE}</p>\n', ""]], resistUi, /play limitation is stated/],
  ["56 Survival Expert drops a Damage Type", "content/core-playtest/b2-skill-survival.json", [['      "s420"\n     ],\n     "conflicts": []\n    },\n    "bonuses": [\n     {\n      "bonusKey": "hp",\n      "appliesTo": "MAXIMUM_HP",\n      "amount": 5\n     }\n    ],\n    "resistanceChoices": [\n     {\n      "choiceKey": "resistance",\n      "amount": 1,\n      "damageTypes": [\n       "SLASHING",', '      "s420"\n     ],\n     "conflicts": []\n    },\n    "bonuses": [\n     {\n      "bonusKey": "hp",\n      "appliesTo": "MAXIMUM_HP",\n      "amount": 5\n     }\n    ],\n    "resistanceChoices": [\n     {\n      "choiceKey": "resistance",\n      "amount": 1,\n      "damageTypes": [']], content, /W2-G06: Trained and Expert each carry their own Resistance 1 choice/],
  ["57 a Release without Resistance gets Resistances on its sheet", "packages/prowess-db/src/character/sheet-service.ts", [["const resistances = releaseHasResistanceChoices(bundle) ? resistancesFor(", "const resistances = (true as boolean) ? resistancesFor("]], gate, /only the CHOICE is stored, once: one table \(insert-only, governed Damage Types\)/],
  ["58 the wizards no longer ask for the Resistance choices", "apps/studio/app/characters/_components/AdvancementWizard.tsx", [["      } else if (resist !== null) {\n        setResistPrompt(resist);", "      } else if ((false as boolean) && resist !== null) {\n        setResistPrompt(resist);"]], gate, /the prompts and the sheet record through the one ResistanceChoiceForm/],
  ["59 the Resistance prompt is shown when nothing is left to choose", "apps/studio/app/characters/_components/ResistancePrompt.tsx", [['return view.resistances.some((r) => r.status === "CHOICE_NEEDED") ? view : null;', "return view;"]], resistUi, /pendingResistances: a view only when a choice is still to make/],
  ["60 a restricted Signature slot accepts the other Ability kind", SLOTS, [["  pass((s, a) => s.scope === restrictedTo(a.kind));", '  pass((s) => s.scope === "SPELL_ONLY" || s.scope === "MANEUVER_ONLY");']], slots, /all-Spell and all-Maneuver limits/],
  ["61 flexible slots are filled before restricted ones", SLOTS, [['  pass((s, a) => s.scope === restrictedTo(a.kind));\n  pass((s) => s.scope === "FLEXIBLE");', '  pass((s) => s.scope === "FLEXIBLE");\n  pass((s, a) => s.scope === restrictedTo(a.kind));']], slots, /restricted slots first/],
  ["62 a candidate is accepted although the whole set does not fit", SLOTS, [["  if (allocation.overCapacity) return deepFreeze(", "  if ((false as boolean) && allocation.overCapacity) return deepFreeze("]], slots, /the candidate's construction input/],
  ["63 a SKILL_SLOT of another Ability kind is accepted by construction", LEGALITY_SLOTS, [["if (d === undefined || slot === undefined || !slot.abilityKinds.includes(abilityKind)) {", "if (d === undefined || slot === undefined) {"]], gate, /a SKILL_SLOT must be the exact benefit's slot/],
  ["64 a Skill-benefit slot also charges a shared slot", LEGALITY_SLOTS, [['slotUse === "SKILL_SLOT" ? NO_SHARED_SLOT : R.signature.defaultSlotCost;', 'slotUse === "SKILL_SLOT" ? R.signature.defaultSlotCost : R.signature.defaultSlotCost;']], gate, /a SKILL_SLOT must be the exact benefit's slot/],
  ["65 a Release without Skill-benefit slots goes through the typed allocation", "packages/prowess-db/src/character/signature-capacity.ts", [["  if (!releaseHasSkillSignatureSlots(ctx.bundle)) return { usedSlots: others.length,", "  if ((false as boolean) && !releaseHasSkillSignatureSlots(ctx.bundle)) return { usedSlots: others.length,"]], gate, /a Release without Skill-benefit slots is unchanged/],
  ["66 –1 Power Rating raises a Power below its minimum", "packages/prowess-game/src/equipment/damage.ts", [['const floor = modify(adjustment.minimum, [{ operation: "MIN", operand: power, phaseOrder: 0 }]);', 'const floor = modify(adjustment.minimum, [{ operation: "SET", operand: adjustment.minimum, phaseOrder: 0 }]);']], slots, /never below 2/],
  ["67 the weapon preview ignores the Skill-benefit Power adjustment", "packages/prowess-game/src/equipment/library.ts", [["...(skillPowerAdjustments.length === 0 ? {} : { skillPowerAdjustments })", "...({})"]], gate, /–1 Power Rating goes through the M4 Modifier engine/],
  ["68 the capacity summary hides each slot's restriction and source", "apps/studio/app/characters/_components/SignatureCapacitySummary.tsx", [["{`${x.amount} ${SCOPE_LABELS[x.scope] ?? x.scope} — from ${x.name ?? x.benefit.canonicalKey}`}", "{`${x.amount} slot`}"]], slotsUi, /total, restrictions with their sources/],
  ["69 the curated Arcana slot accepts Maneuvers", "content/core-playtest/b2-skill-arcana.json", [['"slotKey": "signature_spell",\n      "amount": 1,\n      "abilityKinds": [\n       "SPELL"\n      ]', '"slotKey": "signature_spell",\n      "amount": 1,\n      "abilityKinds": [\n       "SPELL",\n       "MANEUVER"\n      ]']], content, /Arcana: one Spell-only slot/],
  ["70 the Healing reduction applies to any Effect family", "packages/prowess-game/src/character/skill-spell-cost.ts", [["if (family === r.effectFamily) out.push(", "if (family !== null) out.push("]], healing, /each GRANTED benefit reduces each Effect use of the HEALING family once/],
  ["71 a benefit not yet reached reduces Healing costs", "packages/prowess-game/src/character/skill-spell-cost.ts", [["      if (!granted.has(b.entityVersionId)) continue;\n", ""]], healing, /each GRANTED benefit reduces each Effect use of the HEALING family once/],
  ["72 the Medicine reduction is added instead of subtracted", "packages/prowess-game/src/ability/spell-cost.ts", [['definition: sr.benefit, operation: "SUBTRACT_MP", rule: "SKILL_BENEFIT_REDUCTION"', 'definition: sr.benefit, operation: "ADD_MP", rule: "SKILL_BENEFIT_REDUCTION"']], gate, /only GRANTED benefits, only Effect uses of the named family/],
  ["73 the Character layer drops the Skill-benefit reductions", "packages/prowess-game/src/character/signature-spell.ts", [['sourceKey: "character.signature_spell", sourceId }, skillReductions) : null;', 'sourceKey: "character.signature_spell", sourceId }, []) : null;']], gate, /only GRANTED benefits, only Effect uses of the named family/],
  ["74 Direct Healing no longer requires Medicine", "content/core-playtest/b3-spell-healing.json", [['"amount": 6,\n       "includedUnits": 0\n      }\n     }\n    ],\n    "rules": {\n     "construction": {\n      "prerequisites": [\n       {\n        "prerequisiteKey": "ARCANA_EXPERT",\n        "kind": "SKILL_RANK_AT_LEAST",\n        "skillKey": "skill.arcana",\n        "minimumRank": "EXPERT",\n        "authorities": [\n         "ARCANE_AUTHORITY"\n        ]\n       },\n       {\n        "prerequisiteKey": "MEDICINE_TRAINED",\n        "kind": "SKILL_RANK_AT_LEAST",\n        "skillKey": "skill.medicine",', '"amount": 6,\n       "includedUnits": 0\n      }\n     }\n    ],\n    "rules": {\n     "construction": {\n      "prerequisites": [\n       {\n        "prerequisiteKey": "ARCANA_EXPERT",\n        "kind": "SKILL_RANK_AT_LEAST",\n        "skillKey": "skill.arcana",\n        "minimumRank": "EXPERT",\n        "authorities": [\n         "ARCANE_AUTHORITY"\n        ]\n       },\n       {\n        "prerequisiteKey": "MEDICINE_TRAINED",\n        "kind": "SKILL_RANK_AT_LEAST",\n        "skillKey": "skill.arcana",']], content, /needs Arcana Expert and Medicine Trained/],
  ["75 Direct Healing loses the Healing Keyword", "content/core-playtest/b3-spell-healing.json", [['"keywords": [\n     "keyword.healing",\n     "keyword.instant_effect",\n     "keyword.scaling",\n     "keyword.single_target"\n    ]', '"keywords": [\n     "keyword.instant_effect",\n     "keyword.scaling",\n     "keyword.single_target"\n    ]']], content, /carries the Healing Keyword/],
  ["76 the cost breakdown hides that a row is subtracted", "apps/studio/app/characters/_components/spells/SpellReview.tsx", [['{q.operation === "SUBTRACT_MP" ? `−${q.value}` : q.value} MP', "{q.value} MP"]], healingUi, /is a subtraction row named by the Skill benefit/],
  ["77 Medicine Expert counts the stated total again", "content/core-playtest/b2-skill-medicine.json", [['"amount": 1\n     }\n    ]\n   }\n  }\n ]\n}', '"amount": 2\n     }\n    ]\n   }\n  }\n ]\n}']], content, /Medicine Trained and Expert each reduce Healing Effects' base MP by 1/],
  ["78 a Skill-benefit contribution's identity omits its originating benefit", "packages/prowess-game/src/ability/spell-cost.ts", [["const identity = `${c.source}:${c.componentKey}:${c.definition.entityVersionId}:${c.contributionKey}`;", "const identity = `${c.source}:${c.componentKey}:${c.contributionKey}`;"], ["add({ contributionKey: `${sr.componentKey}.skill.${sr.benefit.canonicalKey}.${sr.reductionKey}`,", "add({ contributionKey: `${sr.componentKey}.skill.${sr.reductionKey}`,"]], reductions, /two distinct benefits with the same reduction key/],
  ["79 P-03 is broadened to a Keyword the released Demo artifacts do not contain", "packages/prowess-db/src/content-pack/sharing.ts", [['  { id: "0f2a3721-463b-4af6-99f5-875f410f114c", canonicalKey: "keyword.healing", createdAt: "2026-11-24T06:39:00.240Z", source: DEMO_0_1_3 },\n', '  { id: "0f2a3721-463b-4af6-99f5-875f410f114c", canonicalKey: "keyword.healing", createdAt: "2026-11-24T06:39:00.240Z", source: DEMO_0_1_3 },\n  { id: "b23b0ad9-58ea-458c-b7de-09961dae7000", canonicalKey: "keyword.single_target", createdAt: "2026-11-24T06:39:00.240Z", source: DEMO_0_1_3 },\n']], sharing, /names exactly the 63 released records/],
  ["80 Verbal reduces MP by 20% instead of the source's 10%", "content/core-playtest/b3-durations-casting-conditions.json", [['"contributionKey": "verbal.mp",\n      "currency": "MP",\n      "data": {\n       "kind": "FIXED",\n       "amount": 10,', '"contributionKey": "verbal.mp",\n      "currency": "MP",\n      "data": {\n       "kind": "FIXED",\n       "amount": 20,']], content, /executable Casting Conditions with the source's benefits/],
  ["81 the candidate omits the Durations and Casting Conditions", "content/core-playtest/candidate.json", [['    { "curated": "b3-durations-casting-conditions.json" },\n', '']], content, /holds Sustained, Mana Lock, Permanent/],
  ["82 Authority-scoped prerequisites are not admitted on a version-2 Spell Effect", "packages/prowess-game/src/definition/ability-construction-payload.ts", [['const allowed = options.authorityScopedPrerequisites === true ? [...fields, "authorities"] : fields;', 'const allowed = fields;']], authority, /a scoped prerequisite is read with its Authorities/],
  ["83 a Save choice may carry a default Save", "packages/prowess-game/src/definition/effect-payload.ts", [['if (!q || q.kind !== "TOKEN" || !sameSet(q.allowed, validSaves) || q.default !== null) p.add(E.INVALID_EFFECT_RULES, [...at, "parameter"], `the Save choice is', 'if (!q || q.kind !== "TOKEN" || !sameSet(q.allowed, validSaves)) p.add(E.INVALID_EFFECT_RULES, [...at, "parameter"], `the Save choice is']], saveChoice, /refuses a Save parameter with a default/],
  ["84 Weapon Tax costs 13 MP instead of the source's 12", "content/core-playtest/b3-spell-debuff-control.json", [['"contributionKey": "effect.weapon_tax.base",\n      "currency": "MP",\n      "data": {\n       "kind": "FIXED",\n       "amount": 12', '"contributionKey": "effect.weapon_tax.base",\n      "currency": "MP",\n      "data": {\n       "kind": "FIXED",\n       "amount": 13']], content, /weapon_tax: family, price/],
  ["85 the Healing Effects' Arcana requirement applies under Affinity Authority too", "content/core-playtest/b3-spell-healing.json", [['"amount": 6,\n       "includedUnits": 0\n      }\n     }\n    ],\n    "rules": {\n     "construction": {\n      "prerequisites": [\n       {\n        "prerequisiteKey": "ARCANA_EXPERT",\n        "kind": "SKILL_RANK_AT_LEAST",\n        "skillKey": "skill.arcana",\n        "minimumRank": "EXPERT",\n        "authorities": [\n         "ARCANE_AUTHORITY"\n        ]\n       },', '"amount": 6,\n       "includedUnits": 0\n      }\n     }\n    ],\n    "rules": {\n     "construction": {\n      "prerequisites": [\n       {\n        "prerequisiteKey": "ARCANA_EXPERT",\n        "kind": "SKILL_RANK_AT_LEAST",\n        "skillKey": "skill.arcana",\n        "minimumRank": "EXPERT"\n       },']], content, /scope Arcana to Arcane Authority/],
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
