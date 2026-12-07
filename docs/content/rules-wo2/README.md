# RULES-WO2 — Content Population and Rule Reconciliation: Phase A report and plan

**Status: Phase A complete; Phase B in progress.** Branch `rules-wo2-content-population` from `main`
`46ec828b582ff08c408be47c287b9ac978635224` (tree `4221902995ca67b631f1f873bae7ce3bfbb41bcd`). Not merged. RULES-WO3 and
M7-WO2 are not started.

## 1. Baseline and authorization (W2-01)

| Record | Value | Checked |
| --- | --- | --- |
| Repository | `prowessttrpg-png/prowess-studio` | git remote |
| RULES-WO1 | PR #79, merged as `46ec828b582ff08c408be47c287b9ac978635224` (tree `4221902995ca67b631f1f873bae7ce3bfbb41bcd`, parents `23f3c03` and `e22efb7`) | `git fetch origin` on 24 Nov 2026: `main` has not advanced |
| Merged-main CI | Run #288 (id 45341311312), push on that commit, all 19 jobs succeeded, including `windows-package`, `windows-installed`, `windows-upgrade` and Tier 2 | GitHub REST API |
| Owner acceptance to proceed | The owner confirmed the WO1 application works and authorized RULES-WO2 ("Okay, it is working, i'm ready to move onto wo2"; "Okay, lets move onto Wo2"; and in this session: "I have confirmed that the WO1 application works and accept proceeding"). Recorded as acceptance to proceed from WO1. Individual T1–T32 results were not supplied and are not recorded. | owner messages |
| Still deferred | The DIST-WO1 standard-user Windows 11 lifecycle check (`verify-windows-lifecycle.ps1`) — not performed, not claimed | — |

## 2. Source authority

| Record | Value |
| --- | --- |
| Designated source | The Core Playtest packet (identity in `docs/import-reports/m3-wo9-core-playtest-v0.1.md`, per M3-I19), read from the owner's linked `prowess-studio` folder |
| Bytes / SHA-256 | 98,897,516 / prefix `21fa6771…` — **byte-identical** to the identity recorded in that report |
| Parser / structure | `prowess-docx-structure@1.0.0`, re-run on 24 Nov 2026: structure hash `3d9a429c8a52c493141f4c5a8971a098d7e84e65262aeb88f461fef18d9bf1e7` (**reproduces**); 2,487 sections (759 H1 / 1,394 H2 / 320 H3 / 14 H4), 14,269 nodes (13,461 blocks, 772 tables, 36 asset placements) |
| Precedence | Explicit owner overrides in their stated scope (OV-01–OV-04, `rules-wo1-complete-game-authoring.md` §2) → designer rulings recorded in `m5-core-playtest-source-conflicts.md` → the designated packet. Old assistant suggestions, fixture values and remembered conversation are not canon. |
| Concentration override | Capacity `1 + floor(RES / 3)`; Sustained Spell AP upkeep `max(1, floor(casting AP / 2))`; each point covers 1 AP and can be split or stacked; RES 6 → 3 points; a 5 AP cast → 2 AP upkeep. MP upkeep and Mana Lock are not waived. Lifecycle questions Q-01–Q-04 stay open (decision register). |
| Not committed | The DOCX, illustrations and extracted text. The parse is regenerated locally from the owner's file. |

## 3. Content lineage

- **Production content module:** `packages/prowess-game/src/content/core-playtest-v0.1/` — **367 Definitions**
  (`scripts/content/rules-wo2-existing.ts`): 6 STAT, 17 DERIVED_STAT, 7 CORE_RESOLUTION, 1 CHARACTER_DIE_PROGRESSION,
  1 RANK_LADDER, 1 SKILL_RANK, 6 AFFINITY + 3 Affinity rules, 6 RESOURCE, 13 ACTION, 5 CREATURE_SIZE, 2 TERRAIN,
  1 ABILITY_CONSTRUCTION_RULE, 12 SPELL_TARGETING, 9 MANEUVER_TARGETING, 10 SPELL_EFFECT, 8 MANEUVER_EFFECT,
  8 SPELL_DURATION, 3 MANEUVER_DURATION, 11 SPELL_CASTING_CONDITION, 11 MANEUVER_CONDITION, 47 WEAPON, 141 ATTACK,
  38 EQUIPMENT_TRAIT. Its own header calls the effect set "representative … the full library is intentionally deferred".
  It has **no ANCESTRY, SKILL, CHARACTER_CREATION_RULE or CHARACTER_ADVANCEMENT_RULE**, so no production Release can
  create a Character today.
- **No production Release or content pack exists.** Nothing builds a governed Release from the module; it is read by
  game tests and by test worlds.
- **Demo / test lineage (not canon):** the installed app's demo pack is the M6-WO12 isolated test Release (`manifest.demo`
  provenance "M6-WO12 isolated test Release, demo sample rules"; namespaced `test.m6wo12.…` keys, `test.m6wo3.…`
  Ancestry and Skills). WO1's "Carry Capacity = STR lb" exists only in test fixtures and stays test-only.
- **Owner's workspace:** not inspected; no claim is made about its Rulesets, Characters or the Cone Attack Conversion
  revision in it.

**Delivery plan.** A new governed Ruleset, **Prowess Core Playtest**, built by a reproducible preparation script through
the supported services (entities, versions, review transitions, manifest, canon policy, change sets, Release), exported
as a real `.prowesspack`. Installing it adds a new Ruleset beside the demo; it changes no existing Release, Character,
encounter or play state, and no Character is moved to it.

## 4. Source-to-content ledger (W2-02, first pass)

`docs/content/rules-wo2/source-ledger.csv` — one row per packet section (2,487), with chapter, batch, family, intended
Definition kinds, block / table / table-row counts, disposition and reason. `source-ledger-summary.json` has the totals.
Generated by `scripts/content/rules-wo2-ledger.mjs` (deterministic: a re-run is byte-identical).

Every row is **PROVISIONAL**: the batch and destination come from chapter ranges, the disposition from the conflict
register, existing locators and the heading's role. Entry-level review — each rule, table row and list item in a
section — happens in the batch checklists, which split a section into entries and replace a provisional disposition with
a reviewed one. A section is never counted as complete while any entry in it is unaccounted for.

Dispositions: **existing, unverified** (shipped content cites the section — verification pending), **partial** (the
family has shipped content without per-section locators), **missing**, **unresolved canon**, **reference-only**
(examples, design notes, templates, workflow prose), **duplicate** (summaries and restatements of a rule owned elsewhere),
**heading-only** (content lives in subsections). "Contract gap" and "outside scope" are assigned at entry level.

### By batch

| Batch | Sections | Tables (rows) | Existing, unverified | Partial | Missing | Unresolved | Reference-only | Duplicate | Heading-only |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 | 117 | 17 (105) | 45 | 0 | 49 | 0 | 22 | 1 | 0 |
| B2 | 362 | 101 (394) | 13 | 61 | 213 | 0 | 23 | 1 | 51 |
| B3 | 639 | 324 (1857) | 26 | 58 | 450 | 8 | 43 | 20 | 34 |
| B4 | 851 | 169 (1075) | 4 | 0 | 721 | 0 | 51 | 6 | 69 |
| B5 | 518 | 161 (1724) | 17 | 0 | 425 | 0 | 61 | 11 | 4 |

### By family

| Batch | Family | Sections | Tables (rows) | Existing, unverified | Partial | Missing | Unresolved | Reference-only | Duplicate | Heading-only |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 | ANCESTRY | 13 | 0 (0) | 0 | 0 | 13 | 0 | 0 | 0 | 0 |
| B1 | CHARACTER_CREATION | 51 | 10 (61) | 16 | 0 | 26 | 0 | 8 | 1 | 0 |
| B1 | CORE_RESOLUTION | 53 | 7 (44) | 29 | 0 | 10 | 0 | 14 | 0 | 0 |
| B2 | AFFINITY | 11 | 5 (26) | 7 | 0 | 3 | 0 | 0 | 1 | 0 |
| B2 | ARMOR | 22 | 12 (42) | 0 | 0 | 13 | 0 | 9 | 0 | 0 |
| B2 | SHIELD | 17 | 7 (21) | 0 | 0 | 15 | 0 | 2 | 0 | 0 |
| B2 | SKILL | 244 | 4 (17) | 4 | 0 | 182 | 0 | 8 | 0 | 50 |
| B2 | WEAPON | 68 | 73 (288) | 2 | 61 | 0 | 0 | 4 | 0 | 1 |
| B3 | MANEUVER_CONDITION | 26 | 23 (184) | 0 | 22 | 0 | 1 | 2 | 0 | 1 |
| B3 | MANEUVER_CONSTRUCTION | 45 | 24 (173) | 3 | 0 | 35 | 3 | 2 | 1 | 1 |
| B3 | MANEUVER_EFFECT | 71 | 27 (188) | 0 | 0 | 67 | 0 | 4 | 0 | 0 |
| B3 | METAMAGIC | 3 | 2 (12) | 0 | 0 | 3 | 0 | 0 | 0 | 0 |
| B3 | SPELL_CASTING_CONDITION | 8 | 3 (17) | 2 | 4 | 0 | 2 | 0 | 0 | 0 |
| B3 | SPELL_CONSTRUCTION | 67 | 25 (148) | 21 | 0 | 38 | 0 | 6 | 1 | 1 |
| B3 | SPELL_DURATION | 7 | 1 (9) | 0 | 5 | 0 | 2 | 0 | 0 | 0 |
| B3 | SPELL_EFFECT | 314 | 182 (862) | 0 | 0 | 261 | 0 | 7 | 15 | 31 |
| B3 | SPELL_TARGETING | 45 | 20 (141) | 0 | 27 | 0 | 0 | 15 | 3 | 0 |
| B3 | SPELL_TRAIT | 53 | 17 (123) | 0 | 0 | 46 | 0 | 7 | 0 | 0 |
| B4 | BOUND_SUMMON | 132 | 19 (117) | 0 | 0 | 110 | 0 | 9 | 0 | 13 |
| B4 | CONCENTRATION | 6 | 1 (6) | 0 | 0 | 6 | 0 | 0 | 0 | 0 |
| B4 | EQUIPMENT_SUMMONING | 97 | 14 (123) | 0 | 0 | 78 | 0 | 5 | 2 | 12 |
| B4 | FUSION | 44 | 12 (89) | 0 | 0 | 38 | 0 | 3 | 0 | 3 |
| B4 | MAGE_ART | 73 | 8 (48) | 0 | 0 | 68 | 0 | 1 | 1 | 3 |
| B4 | MANIFESTED_ENTITY | 90 | 16 (127) | 0 | 0 | 76 | 0 | 3 | 0 | 11 |
| B4 | PERSISTENT_CONSTRUCT | 123 | 35 (167) | 0 | 0 | 104 | 0 | 5 | 1 | 13 |
| B4 | SPELL_RESOURCES | 13 | 2 (15) | 4 | 0 | 5 | 0 | 4 | 0 | 0 |
| B4 | SUMMON | 52 | 7 (77) | 0 | 0 | 44 | 0 | 4 | 2 | 2 |
| B4 | SUMMON_ENTITY | 125 | 34 (192) | 0 | 0 | 111 | 0 | 11 | 0 | 3 |
| B4 | TOTEM | 96 | 21 (114) | 0 | 0 | 81 | 0 | 6 | 0 | 9 |
| B5 | COMBAT | 98 | 12 (81) | 15 | 0 | 63 | 0 | 14 | 6 | 0 |
| B5 | COMBAT_MOVEMENT | 16 | 0 (0) | 2 | 0 | 11 | 0 | 3 | 0 | 0 |
| B5 | EXAMPLE | 6 | 1 (9) | 0 | 0 | 3 | 0 | 2 | 1 | 0 |
| B5 | JOB_TEMPLATE | 22 | 5 (10) | 0 | 0 | 22 | 0 | 0 | 0 | 0 |
| B5 | MISSION | 367 | 143 (1624) | 0 | 0 | 326 | 0 | 33 | 4 | 4 |
| B5 | SETTING | 9 | 0 (0) | 0 | 0 | 0 | 0 | 9 | 0 | 0 |
| **All** | | **2487** | **772 (5155)** | **105** | **119** | **1858** | **8** | **200** | **39** | **158** |

**Reading the totals.** 1,858 sections (75%) have no governed content citing them. The 772 tables hold 5,155 rows
(headers included); in the large catalogues (Spell traits, Summon traits, Mission tables, the weapon tables) one row is one
entry, so the entry count will be well above the section count. The shipped module covers the foundations (Stats,
derived values, resolution, resources, Actions, sizes), the weapon library and a representative slice of ability
construction. It covers none of: Races, Skills and rank benefits, character creation and advancement rules, Armor and
Shields, the Spell branch catalogues (Damage, Healing, Cleanse, Debuff, Buff, Control, Interference), Spell traits, the
seven Summon engines, Mage Arts, the Maneuver Effect catalogue, Metamagic, Job classes, combat reference procedures and
the Mission system.

## 5. Unresolved decisions (W2-06)

`docs/content/rules-wo2/decision-register.md`. **16 open canon questions from the M5 register (M5-SC-042 … 053, with
M5-SC-044 split into its five subjects) and 9 WO1 questions**, plus one approval:

1. **Cone Attack Conversion** — approve the corrected revision (`5 * martialRankValue`) for the candidate Release? It is
   excluded until you approve it.
2. **Maneuver Conditions** (B3): Cannot Move This Turn −1 or −2 AP (s2020 vs s2099); Once per Mission −5 AP vs the 3 AP
   cap; Environmental Lock severity fixed or chosen in play.
3. **Casting Conditions** (B3): Material's benefit; Risk beyond −10% MP; whether Focus may carry a fixed authored value.
4. **Permanent Duration** (B3): access requirement and cost.
5. **Spell costs** (B3): Multi-Target additional-target pricing; Signature Spell MP discount authority; Elemental Damage
   Conversion cost.
6. **B4 lifecycle**: Mana Lock amount; Channel-completion MP; Concentration Q-01–Q-04; Mage Art D1–D3.
7. **B1**: Carry Capacity (no formula in the packet) and Throw Distance base — kept out of executable canon.

**Reconciled:** Massive Base Movement is settled (M5-SC-036: 40 ft × AGI) and shipped; WO1's listing and the CREATURE_SIZE
capability note are stale (a WO2 correction item). Projectile cost and Line width were ruled in M5-WO7 and ship in the
WO7 targeting amendments.

## 6. Batch checklists

Each batch: (1) split its provisional sections into entries; (2) author each settled entry through the guided contracts,
with source locators and an independent source-backed test; (3) mark not-applicable fields; (4) record conflicts here,
never default them; (5) validate with the M5 readers; (6) prepare into the isolated workspace and checkpoint.

| Batch | First targets (highest consumer impact) |
| --- | --- |
| B1 | Races → ANCESTRY; creation steps 1–8 and levelling → CHARACTER_CREATION_RULE / CHARACTER_ADVANCEMENT_RULE; verify the 45 cited foundation sections; Character creation must work on the candidate Release |
| B2 | the 13 Skills, their ranks and Trained / Expert / Master benefits (SKILL, SKILL_BENEFIT, granted Actions / Counter Actions); Armor and Shields; verify the 47 weapons and 141 attacks against s578–s611 |
| B3 | Spell branch Effects and Traits catalogues; Metamagic; Maneuver Effect catalogue; Maneuver Conditions (settled ones) |
| B4 | the seven Summon engines (SUMMON_TYPE / SUMMON_TRAIT); Mage Arts (MAGE_ART v2); Sustain / Concentration (CONCENTRATION_RULE with OV-01–OV-03) |
| B5 | Combat reference procedures (cover, grappling, flanking, high ground) as REFERENCE_RULE / ACTION; Job classes; Mission grades, types, tables, rewards, complications, Threat Clocks, Intel Tokens |

## 7. Initial WO3 integration inventory

From the capability registry (`packages/prowess-db/src/compendium-rules/capabilities.ts`): content in these kinds is
reference-only or partial in the application today, so populating it does not make it run:

| Kind | What is not live |
| --- | --- |
| CONCENTRATION_RULE | Combat and Active Magic still use the earlier Concentration policy |
| CALCULATED_VALUE, SKILL_BENEFIT | Combat / play do not read calculated values; granted Actions are shown, not used in play |
| JOB_TEMPLATE | Character creation does not offer Job templates |
| METAMAGIC | The Spell builder does not offer Metamagic |
| MAGE_ART | Nothing plays a Mage Art |
| ARMOR, AMMUNITION, WEAPON_MODIFICATION | Not equipped / counted / fitted |
| STATUS_CONDITION | Play does not apply Conditions |
| SUMMON_TYPE, SUMMON_TRAIT | No Summon is created or played |
| MISSION_RULE, REFERENCE_RULE | Nothing generates or runs Missions; reference only |
| TERRAIN, CREATURE_SIZE | Hazards not applied (CREATURE_SIZE note is stale — see §5) |

## 8. Progress (Phase B)

**Preparation pipeline** — `scripts/content/prepare-core-playtest.ts` (candidate definition `content/core-playtest/candidate.json`):
supported services only; dependency-ordered `$ref` resolution to exact pins; a new revision only when the Definition or its
written text changes (key-order-independent comparison, since `jsonb` reorders keys); a new Release only when the pin set
changes. Checked on a disposable `*_test` database: run 1 created 88 Entities, 88 revisions (every one validated by the M5
readers on its way to APPROVED), 29 Keywords and Release 1; an unchanged run 2 created **nothing** (88 revisions and 29
Keywords reused, no Release). The first attempt was not idempotent (the `jsonb` key-order defect) and was fixed before any
evidence was kept.

**Checkpoint 1 content** (Release 1 on the disposable database): the shipped foundations (Stats, derived statistics, core
resolution, Character Die, Skill ranks, resources, Actions, sizes, terrain, Affinities and their Keywords) and B1's curated
records (`content/core-playtest/b1-characters.json`): 15 Skills (identity), Human, Elf and Dwarf, the Character Creation
Rule and Levelling. A Human was created and finalized on it through the Character services (capability READY; HP 14 =
8 + CON 6; MP 9 = 6 + RES 3).

**Tests** — `packages/prowess-db/tests/unit/rules-wo2-content.test.ts` (11): every curated record passes the real M5 reader;
source-read expectations for Skills, Races, racial Skill grants, creation, levelling and the shipped foundations; exclusions
and no test content. A one-point Base HP drift fails it.

## 9. Checkpoint 2 — B1 proof and B2 under way

**Source identity re-verified (24 Nov 2026).** The full SHA-256, file name, owner modification time, bytes, parser and
structure hash are recorded in the approved import report (`docs/import-reports/m3-wo9-core-playtest-v0.1.md`, "RULES-WO2
re-verification"), computed on both the owner's device and the staged copy — identical. Per M3-I19 the full hash appears
only there.

**Stone Build applied (W2-G01 closed).** ANCESTRY version 2 adds structured Armor grants. The sheet's Armor for a Character
of a version-2 Ancestry is Strength Armor + its grants (+ equipped Armor modifiers), computed by the M4 Modifier total with
provenance; a version-1 Ancestry (every earlier Release) produces a byte-identical profile and sheet. The Dwarf is version 2
with `stone_build: 2`. Registered approved M5 change `RULES-WO2` (11 changed files, 1 added test), pinned by
`rules-wo2-static.test.ts`; the Compendium's guided editor shows "Armor grants" for version 2 only.

**Once-per-Mission racial features.** Lucky Creature and Studious Observer keep their effect and limit in the Race's rules
text and say plainly that the app does not apply them or count uses (entry status `MANUAL`, W2-G02).

**Entry-level ledger.** `scripts/content/rules-wo2-entries.mjs` breaks every section into its entries — 16,129 (10,974
blocks + 5,155 table rows) — each with a text hash, never text. Reviews live in `entry-reviews/<batch>.json`; outputs are
`entry-ledger.csv`, `section-status.csv`, `skill-coverage.csv` and `entry-summary.json`. A section is COMPLETE only when every
entry is resolved (COMPLETE_WITH_MANUAL when any entry is resolved manually at the table); DEFERRED (owned by a later batch),
HELD and PENDING entries are counted, never folded into coverage.

_Checkpoint-2 figures, superseded by the reconciled tables in §10._

| Batch | Entries | Populated | Manual | Ruled | Reference / duplicate | Deferred | Held | Pending | Sections complete |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 | 681 | 197 | 2 | 12 | 377 | 79 | 5 | 9 | 97 of 117 (2 with manual entries) |
| B2 (in progress) | 1,634 | 19 | 29 | 2 | 266 | 0 | 0 | 1,318 | 48 of 362 (11 with manual entries) |

B1 is therefore **not complete**: its remaining entries are the DC guideline table (s15, pending), Orcani (held, W2-C01),
and rules owned by later batches (weapon scaling and gear → B2; Spell AP cost → B3; Active Effects, Concentration and Mage
Art scaling → B4; the damage pipeline, save-use and when-to-roll references → B5).

**Skills.** Identity is populated for all 15 (SKILL records). **Athletics** (s223–s238) is the first Skill reviewed in full
(`content/core-playtest/b2-skill-athletics.json`): a Trained and an Expert Skill benefit and four new Actions (Leap, Air Step,
Athletic Escape, Save Conversion; Sprint is the core Action). The app applies the rank gate and each granted Action's AP or
Counter Action cost and timing; the chosen save bonuses, +HP / Base Movement / Initiative, Throw Distance (no stated base,
Q-06), distances, Surface Walk upkeep and passives are written and marked "Manual resolution" — no contribution or base is
invented. Status: COMPLETE_WITH_MANUAL (29 of 35 entries manual). The other 12 Skills with sections are PARTIAL; Engineering
and Stealth have no section in the packet (identity only).

**Pack proof** — `scripts/distribution/verify-rules-wo2-pack.mjs` (disposable databases only):

| Step | Result (local run, this branch) |
| --- | --- |
| Prepare, earlier candidate | B1 only: 88 Entities and revisions, 29 Keywords, Release `core-playtest-v0.1+wo2.1` |
| Prepare, full candidate | a governed ChangeSet adds the 6 Athletics records → Release `…+wo2.2`; Release 1 unchanged |
| Prepare, unchanged replay | created nothing; same Release, same content digest |
| Export | `prowess-core-candidate.prowesspack` of Release 2, 136,214 bytes |
| Independent workspace | already holds an older Release with a Character, saved play state and an encounter |
| Preview | Ready; writes nothing. A tampered copy is refused and writes nothing |
| Install, then replay | Installed; replay "Already installed", writes nothing |
| Content | 94 Definitions: 15 Skills, 3 Races (no Orcani), 2 Athletics benefits, 17 Actions, no Cone correction |
| Characters | Human: Armor 1 (= floor(STR 5 / 3)); Dwarf: Armor 3 (= 1 + Stone Build 2). Both Trained in Athletics: Trained benefit GRANTED, Expert RANK_NOT_REACHED |
| Older Release | Release, Character sheet, play state and encounter identical to before the install |
| Restart / restore | a new process, and a database restored from the workspace backup, read everything identically and write nothing |

The pack carries a version-2 Ancestry, so it installs only on an app build that contains RULES-WO2; the installed 0.1.3
app refuses it (it reads ANCESTRY version 1 only). Delivery to the owner's installed app therefore needs the next build.

**Gate.** `RULES-WO2` audit gate (static, descriptor, game and content suites) with 10 mutation controls, all caught and
restored; the pack proof runs in the db-api job and uploads the pack and evidence.

## 10. Checkpoint 3 — reconciled ledger, Athletics and Survival complete to the source, application 0.1.4

**Reconciled categories.** Every entry has exactly one of eight statuses, and every batch reconciles: the eight columns add
up to its entries, which equal its blocks plus table rows in the first-pass ledger; section statuses add up to its sections.
`rules-wo2-entries.mjs` fails if either does not hold, and `rules-wo2-content.test.ts` checks the committed outputs.
Resolved: populated, ruled (wording superseded by a recorded ruling), manual resolution, reference-only, duplicate.
Unresolved: unresolved canon (an open owner decision), unimplemented (this batch, no record yet), unimplemented (owned by a
later batch).

| Batch | Populated | Ruled | Manual resolution | Reference-only | Duplicate | Unresolved canon | Unimplemented (this batch) | Unimplemented (later batch) | **Total entries** |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 | 197 | 12 | 2 | 359 | 18 | 5 | 9 | 79 | **681** |
| B2 | 20 | 2 | 61 | 238 | 28 | 3 | 1,282 | 0 | **1,634** |
| B3 | 0 | 0 | 0 | 241 | 169 | 84 | 4,702 | 0 | **5,196** |
| B4 | 0 | 0 | 0 | 264 | 94 | 0 | 4,514 | 0 | **4,872** |
| B5 | 0 | 0 | 0 | 361 | 113 | 0 | 3,272 | 0 | **3,746** |
| All | 217 | 14 | 63 | 1,463 | 422 | 92 | 13,779 | 79 | **16,129** |

| Batch | Complete | Complete with manual | Partial | Unresolved canon | Unimplemented | Later batch | Structural (heading only) | **Total sections** |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 | 95 | 2 | 7 | 2 | 1 | 10 | 0 | **117** |
| B2 | 37 | 18 | 12 | 2 | 242 | 0 | 51 | **362** |
| B3 | 49 | 0 | 0 | 8 | 533 | 0 | 49 | **639** |
| B4 | 39 | 0 | 0 | 0 | 725 | 0 | 87 | **851** |
| B5 | 65 | 0 | 0 | 0 | 442 | 0 | 11 | **518** |

B1 and B2 are reviewed entry by entry where listed in `entry-reviews/`; B3–B5 are **not reviewed yet** — their
reference-only, duplicate and unresolved-canon counts come from heading roles and the conflict register, and everything
else is counted as unimplemented.

**Athletics — Trained, Expert and Master.** The packet has no Master Athletics section; its one Master-rank rule (Air Step:
spend 1 AP to sustain your position in the air, s234) is the Master benefit, granting "Air Step — Sustain Position" (1 AP).
**Throw Distance** is now a calculated value with **no base** (Q-06): the Trained bonus (+5 ft per STR, s226) is a
structured contribution, so a Trained Character's sheet and the Compendium preview show "+N ft from bonuses (base not stated
in the rulebook)" — e.g. STR 5 → +25 ft. The Expert "+5 to Base Throw Distance (total +10 at Expert)" is written but not
applied: whether it is +5 ft or +5 ft per STR is open (**W2-C02**). Athletics: 35 entries — 27 manual resolution, 1
unresolved canon (W2-C02), the rest populated, reference or duplicate.

**Survival — Trained, Expert and Master** (`content/core-playtest/b2-skill-survival.json`, s406–s420): three benefits and four
Actions (Adaptive Save and Brace for Impact, 1 Counter Action each; Reduce Lethal Harm, once per Scene; Second Wind Survival,
once per Mission). The Master benefit carries the one Master rule stated (Reduce Lethal Harm rolls 3 dice, W2-G03). "Choose
ANY ONE Saving Throw" does not state the bonus size, so it is written and not applied (**W2-C03**). Survival: 52 entries —
34 manual resolution, 2 unresolved canon.

**Stone Build needs application 0.1.4.** The released 0.1.3 reads ANCESTRY version 1 only; its pack check refuses the
candidate ("Unsupported Definition schema: ANCESTRY/ANCESTRY@2") and writes nothing. The application version is now
**0.1.4** (pinned by the RULES-WO2 gate). The installed-upgrade baseline moved to the released build (main `46ec828`, app
0.1.3, CI #288, artifact `prowess-windows-x64-46ec828…`). The Windows `windows-upgrade` job now also takes the candidate
pack built by `db-api`: the released app must refuse it and write nothing; after the upgrade the candidate must install
it, replay it unchanged, and show a Dwarf's sheet Armor as Strength Armor + 2; a restart must keep it. That job has not run
yet (no push access).

**Local upgrade proof** — `scripts/distribution/verify-rules-wo2-upgrade.mjs` (a checkout of the released build + this
build, one disposable database):

| Step | Result |
| --- | --- |
| Released build (46ec828, 0.1.3): older Release, completed Character, play state, encounter | prepared |
| Released build previews the candidate pack | **refused**: "Unsupported Definition schema: ANCESTRY/ANCESTRY@2"; nothing written |
| Upgrade: this build's migrations on the same database | 1 to apply (RULES-WO2 adds the empty `character_worn_armor` table) |
| Candidate (0.1.4) reads everything the released build recorded | identical (Release, Character rows, play state, sheet, encounter) |
| Candidate installs the pack; unchanged replay | Installed; replay writes nothing |
| Dwarf on the installed Release | STR 5 → Armor 3 (1 + Stone Build 2); wearing a Reinforced Breastplate → Armor 7 |
| After the install, and after a restart | the older state and the installed Release read identically |

**Pack proof (this content).** 104 Definitions (15 Skills, 3 Races, 6 Skill benefits, 22 Actions, Throw Distance; no
Orcani, no Cone correction). The earlier candidate (B1 + Athletics) is Release 1; the full candidate arrives as a governed
change set (Release 2) leaving Release 1 unchanged; an unchanged replay creates nothing. Human and Dwarf (both Trained in
Athletics and Survival): Trained benefits GRANTED, Expert and Master RANK_NOT_REACHED; Throw Distance +25 ft from bonuses at
STR 5, no base.

**Gate.** RULES-WO2 now has 12 mutation controls (adds: an invented Throw Distance base; the application left at 0.1.3).

**Verification.** Recorded per commit in `docs/reports/rules-wo2-checkpoint-3-verification.md`: the checkpoint-2 Studio
rerun (3,987 passed on `2b92634`), every local suite on `fcf4877`, and the control fix `4628b34` with all 13 affected
control scripts re-run. Hosted CI and the Windows jobs have not run.

## 11. Checkpoint 4 — corrected accounting, W2-G04 applied, B1 records complete, B2 weapons / shields / armor

**Accounting corrected.** "Manual resolution" is split in two. `TABLE_JUDGMENT` — the rule itself leaves the outcome to
the GM (environmental penalties, food and water, GM-run hazards, the DC guideline table, shield Cover) — is a resolution.
`APPLICATION_GAP` — settled mechanics written in their record that the app does not apply — is **not**, and each names a
gap (W2-G04 … W2-G11, decision register §B3) with the contract change it needs. Unreviewed sections stay provisional:
heading roles only suggest `PROVISIONAL_REFERENCE_ONLY` / `PROVISIONAL_DUPLICATE`, which count as unresolved, and an
unreviewed section is never COMPLETE.

| Batch | Populated | Ruled | Table judgment | Reference-only | Duplicate | Application gap | Unresolved canon | Unimplemented | Later batch | Provisional ref. | Provisional dup. | **Total** |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| B1 | 197 | 12 | 9 | 354 | 23 | 2 | 5 | 0 | 79 | 0 | 0 | **681** |
| B2 | 221 | 2 | 12 | 289 | 28 | 146 | 4 | 852 | 19 | 54 | 7 | **1,634** |

Sections — B1: 96 complete, 9 partial, 2 unresolved canon, 10 later batch (117). B2: 75 complete, 30 partial, 21
application gap, 2 unresolved canon, 174 unimplemented, 2 later batch, 7 provisional, 51 structural (362).

**W2-G04 closed — Skill benefit version 2.** SKILL_BENEFIT gains version 2 with structured flat bonuses; the bonus targets
gain MAXIMUM_HP; the profile adds the bonuses of GRANTED version-2 benefits (a second derived evaluation only when any
exist; a Release without them is byte-identical). The candidate revises the shipped Maximum HP Definition (a governed
override: Base HP + CON + bonuses). Athletics Trained / Expert now give +5 HP, +5 ft Movement and +1 Initiative each;
Survival Trained / Expert +5 HP each. A Human Trained in both: HP 24 (8 + CON 6 + 10), Movement 25 ft (5 × AGI 4 + 5); with Martial Trained (checkpoint 5) HP 29.
Registered in the RULES-WO2 approved-M5-change entry; RULES-WO2 controls 13–14.

**B1 records complete.** Every B1 rule has a record: the DC guideline table (s15) is a written reference rule
(`reference.difficulty_classes`, table judgment). B1 is still not complete: Orcani (W2-C01), the once-per-Mission
rerolls (W2-G07) and the rules owned by later batches.

**B2 weapons, shields and armor.**
- `scripts/content/rules-wo2-weapons.mjs` reconciles the shipped weapons with every packet family table
  (`b2-weapon-reconciliation.json`): 33 families (26 weapon families, 3 shields, 4 Unarmed ranks) and 86 moves — **all
  match** (category, Power, handedness, AP, damage dice and type, range). 14 shipped families have no packet section; they
  are the owner's approved M6-WO6 catalog (§106–§137). The generic Shield Slam of s576 matches no shipped shield move
  (**W2-C04**, held).
- The candidate now includes the weapon catalog (47 weapons, 141 attacks, 38 properties) and the ability construction
  rule (the Martial-rank binding weapon requirements read). A Dwarf with a Long Blade and a Light Shield: Armor 4
  (Strength 1 + Stone Build 2 + shield 1), Dodge +1.
- The nine packet armors are ARMOR records with their category rules. **Worn armor is applied (W2-G10)**: the Equipment &
  Gear Armor slot stores one exact ARMOR revision of the Character's Release (`character_worn_armor`, the choice only);
  the one profile adds its Armor to the M4 Armor total, counts MIN(AGI, cap) toward Dodge and subtracts the Movement
  penalty after Movement from Agility, for the sheet and play alike. Armor whose Strength Requirement is not met is not
  applied (s541; the GM's alternatives stay at the table). The proof Dwarf (STR below 5) is refused Heavy armor and wears a
  Reinforced Breastplate: +4 Armor. Heavy armor's Stealth Disadvantage is shown, not enforced (the W2-G10 remainder).
  Shield features (Deflect Shot, Brace Wall, Full Guard) and reference-only properties are W2-G08 / W2-G11.
- **General weapon rules (s512–s538) reviewed entry by entry.** Families, categories, handedness, the Versatile die step,
  Power scaling (1 + ⌊STR ÷ Power⌋, never below 2), movesets, Move AP, damage types and STATIC mechanical ranged damage
  are applied by the shipped catalog and the Release's own rules. The multi-die Versatile case is the GM's call (s517 b3;
  the preview fails closed). Ammo, Loading, Reload and Loud are stored, not tracked (W2-G11). Burst's –2 to Hit, Auto's
  weapon Saving Throw and Dual Wield sequences are authored and previewed but play cannot execute them (**W2-G13**). Range,
  Line of Sight and Cover are B5.
- **Martial (s353–s373) reviewed entry by entry** (`b2-skill-martial.json`: 2 Skill benefits, 7 Actions). Applied: Trained
  +5 HP and +1 To-Hit, Expert +1 To-Hit (Skill benefit version 2; the To-Hit bonus reaches play's Attack Roll), Maneuver
  and Unarmed access by Martial rank, each Action's AP / Counter Action cost. Held: the Martial chapter's Unarmed tables
  (**W2-C06**) and Duel-Wield rules (**W2-C07**) disagree with the Weapons chapter (the shipped content follows the Weapons
  chapter); whether Expert's "+10 HP" is in addition to Trained's (**W2-C08**). Gaps: chosen saves (W2-G05), Action effects
  (W2-G08), –1 Power Rating and +1 Signature Maneuver (**W2-G14**). The packet has no Master Martial section.
- **The ten remaining Skills (checkpoint 6)** — Arcana, Animal Handling, Awareness, Burglary, Crafting, Influence,
  Insight, Lore, Medicine and Pilot — are reviewed entry by entry (`b2-skill-*.json`: 22 Skill benefits, 60 Actions, two
  calculated values). Applied: Initiative and HP where the section states the amount (Animal Handling +1 / +5, totals +2 /
  +10; Awareness +1, total +2; Burglary +1, totals +2 / +3), Awareness Range (15 ft × PER + 5 / 10 / 15 ft) and Presence
  Bonus (+1, +2) as calculated values, Spell Creation and Casting-Condition capacity by Arcana rank, and every Action's AP
  or Counter Action cost. Open: chosen saves (W2-G05), Action effects (W2-G08), limited uses (W2-G07), Signature slots
  (W2-G14), MP / Mana Efficiency / Concentration / Attunement and situational bonuses (W2-G15), companions, mounts and
  vehicles (W2-G16), Healing Spell cost (W2-G17), information and permission passives (W2-G18). Canon questions: W2-C09
  (Arcana Expert MP), W2-C10 (an "Influence" save), W2-C11 (Analyze Magic's cost), W2-C12 (Crafting system undefined),
  W2-C13 (Aura Projection, Influence Range). Lines whose text hands the outcome to the GM are table judgment.
- **Affinity access and cost (s677–s687)** reviewed: applied by the shipped Affinity records, the Affinity rank rule, the
  weakness severities and the Ability Construction Rule (Emission = Evocation, M5-SC-001). Every B2 section is now reviewed.
- **B2 is not complete.** Every section is reviewed, but application gaps remain; `b2-capability-gaps.md` groups them by
  capability with what works, what does not, the owning order and the closing evidence. Checkpoint 7 applies Arcana
  Trained's +5 MP and +1 Mana Efficiency (bonus targets MAXIMUM_MP, MANA_EFFICIENCY).
- **Provisional (not owner-approved):** P-01 armor refused below its Strength Requirement; P-02 Martial Expert +1 To-Hit
  stacking. See the decision register §B4.

**Pack.** 425 Definitions (application 0.1.4 only; checkpoint 5 added the 9 Martial records, checkpoint 6 the 75 records
of the ten remaining Skills). Proofs: unchanged replay, independent install with an older Release,
restart and backup restore; the released 0.1.3 refuses the pack and writes nothing; after the upgrade the candidate
installs it and every earlier Release, Character, play state and encounter is unchanged.

## 12. Checkpoint 8 — B3 begins: Spell and Maneuver Targeting, construction policies

B2 stays **not complete** (`b2-capability-gaps.md`); its in-scope items are listed there and are not moved to RULES-WO3.

- **Targeting in the candidate.** The shipped M5-WO6 Targeting catalog (10 Spell, 9 Maneuver Targeting Types) enters the
  candidate with the two M5-WO7 current-canon amendments as governed revisions (`b3-targeting-amendments.json`):
  Projectile Base MP 3 (M5-SC-039) and Line 10 ft × PRO by 5 ft × ceil(PRO / 2) (M5-SC-040). The WO6 module stays the
  immutable historical fixture. Display names are in `presentation.json`.
- **W2-G19 — construction policies.** The candidate's Ability Construction Rule was the M5-WO5 version, without the
  Condition (WO9), Maneuver cost (WO11) and Effect Chain (WO12) policies, so Durations, Conditions, Maneuver costs and
  chains would fail closed. `b3-construction-revision.json` adds exactly those shipped policies; every WO5 field is
  unchanged. **Not added:** the WO13 active-magic policy (its Concentration capacity and Sustained upkeep are replaced
  by OV-01–OV-03, which it cannot express — B4) and the M6-WO8-A extension (W2-C15). Partly applied: it closes when a
  built Spell and Maneuver finalize from the installed candidate, which needs the Effect and Duration records.
- **Entry review** (`entry-reviews/b3.json`): s628–s632 and s750–s778 (Spell Targeting), s2001–s2004 and s2006 (Maneuver
  Targeting geometry). New: W2-G20 (targeting adjudication in play: area reach, Line of Sight / Effect, cover, willing
  targets, Zone triggers, Aura movement — RULES-WO3, touching M7-WO2), W2-C14 (Trigger / Glyph add-on cost and contract),
  W2-C15 (the M6-WO8-A extension without a Performance Skill).
- **Pack.** 444 Definitions (19 Targeting records; the construction rule and the two amendments are revisions).

`b3-spell-effect-contract-fit.md` compares the packet's Damage branch with the Effect contract (fits, and the bounded
changes or canon questions F1–F8 needed before the library is populated).

**Next in B3:** the Spell Effect library (s734–s749, s832–s1145) from the packet, with Durations (s656–s662), Casting
Conditions (s669–s676), Traits (s779–s831) and Metamagic (s688–s690); then the Maneuver Effects and Conditions
(s1978–s2119). The shipped representative Effects (`effects.ts`) are not packet content and are not copied.

## 13. Checkpoint 9 — the first complete Spell construction journey (Direct Damage)

- **SPELL_EFFECT version 2** (registered M5 change `RULES-WO2`; version 1 and every earlier Release read unchanged):
  a resolution chosen when the Spell is built (an Attack Roll, or a Saving Throw from the Effect's listed Saves — no
  default); a damage rule whose success / failure outcomes are derived, never authored twice (FULL / HALF / NO_DAMAGE from
  the shared Damage outcome vocabulary); a default Damage Type from the shared Damage Type vocabulary with its exact
  Keyword, converted only by a Damage Type Trait; Affinity access from a minimum rank, checked by M4. A version-2 Effect that
  uses none of these validates exactly like version 1, so new Spell Effects (authored as version 2) and unfinished drafts
  behave as before.
- **Authoring:** the Spell Effect editor offers "Chosen when the Spell is built", "Its damage" (dice, Damage Type and
  Keyword, the damage on each outcome) and a minimum rank on each Affinity access entry, in plain words.
- **Builder and review:** the Effect asks for Attack Roll or Saving Throw and, for a Save, which Save; the review shows
  the chosen Save, the calculated outcomes and the prerequisites, and says that play does not apply the damage (W2-G21).
- **Content:** Direct Damage (s842) and the Instant Duration (s657–s658) are in the candidate; with Single Target, Touch
  and Projectile Targeting they make complete Spells. Held: Area, Line and Cone Damage (W2-C16, area scaling) and Chain
  Damage (W2-C17, no Spell Chain Targeting); Ongoing Damage waits on the Rounds Duration. New questions W2-C18 (the
  "Direct Damage" Affinity Keyword) and W2-C19 (Native Access beside Strengths / Weaknesses); W2-C15 restated as a
  publication decision.
- **Pack transfer:** a pack Keyword whose canonical key the workspace already defines is that same Keyword (M1 identity):
  the workspace's record is kept unchanged and the pack's assignments attach to it, instead of a conflict. Every other
  identity still conflicts.
- **Proofs:** an Attack-based (2 dice, 11 MP) and a Save-based (3 dice, Agility, 15 MP) Direct Damage Spell are built and
  finalized through the real UI from an installed candidate pack and kept after reloads (`rules-wo2-spells.spec.ts`), and
  again in the pack proof's receiver workspace.
- **Pack.** 446 Definitions.
- **B2** stays not complete; chosen Saving Throw bonuses (W2-G05) are the next B2 deliverable (`b2-capability-gaps.md`).

## 14. Checkpoint 10 — shared Keywords mean the same thing; chosen Saving Throw bonuses (W2-G05)

- **Shared Keywords (commit `b2c2d96`).** A pack Keyword whose canonical key the workspace already defines is reused only
  when its protected meaning matches after Category-id mapping (canonical key + the Category's canonical key); the
  workspace's record is never modified. A different Category — including a Category on one side only — is a conflict,
  refused atomically. A re-exported Release whose pack differs from the original only in Keyword identity files is the
  installed Release ("Already installed"); any other difference keeps the "different pack receipt" conflict. Database
  integration: equivalent reuse with different ids, conflicting Categories, preview / failed install write nothing,
  idempotent repeats, onward transfer of the re-export in both orders.
- **Consequence (W2-C21, open).** The M6-WO12 world behind the installer's Demo sample pack defines `keyword.damage` and
  `keyword.instant_effect` uncategorized; the candidate defines them in Affinity Alignment. The candidate is therefore a
  Conflict in a workspace holding the Demo pack (proven: pack proof `conflict` stage), very likely the owner's live
  workspace, and the CI `windows-upgrade` proof is expected to fail until W2-C21 is decided. The pack and upgrade proofs
  now prepare the shared Keywords as the released Core module defines them.
- **W2-G05 applied.** SKILL_BENEFIT version 2 gains optional `savingThrowBonuses` ({ bonusKey, amount, stats }). 24
  curated benefits carry them (Arcana, Animal Handling Trained, Athletics, Awareness — fixed +1 Perception Save —,
  Burglary, Crafting, Influence, Insight, Lore, Martial, Medicine, Pilot); the v1 benefits among them move to version 2
  with no flat bonuses. Held: Animal Handling Expert ("Influence", W2-C10) and Survival (W2-C03). The Character records
  each choice once on the sheet; the sheet adds +1 to the chosen Save through the Release's SAVING_THROW procedure; a
  pending choice applies nothing; a Release without such bonuses reads byte-identically. One table and migration, one
  route, the editor field. New question **W2-C20** (may a recorded choice be changed?).
- **Ledger.** The 24 Saving Throw Bonus sections are POPULATED (37 entries); B2 now has 440 POPULATED and 648
  APPLICATION_GAP entries; 151 sections COMPLETE.
- **Spell prices** shown by the Direct Damage journey reflect the candidate's current Keyword choices; W2-C18 and W2-C19
  stay open and the prices are not settled across Affinities.
- **B2** stays not complete (`b2-capability-gaps.md`).

## 15. Checkpoint 11 — the released Demo upgrade path; the Saving Throw choices where the rules grant them

- **The real Demo upgrade path is proven** (`scripts/distribution/verify-rules-wo2-demo-upgrade.mjs`). The proof uses the
  released 0.1.3 build (its own production server) and its **unchanged** bundled Demo pack, read from the installed
  package. The pack's SHA-256, content digest and Release match the package identity. The sequence:
  1. Demo first run, then the installed-upgrade workspace: an authored Release, Characters, an encounter and one
     Character mid-turn. 0.1.3 refuses the Core pack.
  2. Recovery backup, then this build's migrations.
  3. Everything is preserved and play continues.
  4. The Core pack installs and an unchanged replay writes nothing. The Demo Keywords and the Demo receipt are unchanged.
     Spells cost 11 / 15 MP. A Saving Throw choice is recorded.
  5. Onward transfer of the re-export: to a fresh workspace, to a categorized workspace and to another Demo workspace.
  6. Restart, then restore.

  The same treatment is proven for a 0.1.0 workspace (Demo restored from its backup) and for the 0.1.2 Demo pack.
- **W2-C21 stays open.** The Demo's two uncategorized Keywords are incomplete metadata, not a different meaning (evidence
  in `w2-c21-demo-keywords.md`). Proposed treatment **P-03** is applied **provisionally**. It covers only the six released
  records, only against Affinity Alignment and only with their provenance; every other Category difference is still a
  conflict.
- **Equivalent-Keyword proofs are labelled as such.** The pack proof's receiver, the upgrade proof and the database
  sharing tests use constructed equivalent-Keyword workspaces. They are not the released Demo workspace.
- **W2-G05's user flow.**
  - The end of Core Creation and the end of an advancement now ask for any pending Saving Throw choice. They use the same
    guided control and validated route as the sheet.
  - A choice left for later stays visibly unapplied.
  - Changing a recorded choice is not offered. That is a temporary restriction while **W2-C20** is open, not canon. The
    benefits' rules text now says the bonus applies "once the Character records the choice".
- The checkpoint 10 verification record's attribution is corrected (which check ran on which tree).
- **B2** stays not complete; W2-C18 and W2-C19 stay open (the Spell prices reflect the candidate's current Keyword
  choices only).

## 16. Checkpoint 12 — P-03's future-update path

- **Provenance travels with a transfer.** A workspace exporting a Release that carries one of the six released Demo
  records adds a provenance statement to the pack manifest (`keywordProvenance`), but only when it verifiably holds that
  provenance itself.
  - A receiver refuses the whole pack if a statement does not name, exactly, a released record the pack carries as
    released.
  - An accepted statement stays with the receipt.
  - A workspace that received Core through a Demo workspace's re-export therefore recognises the same equivalence on
    later Core Releases, and its own exports state it again.
  - A record without a statement is never recognised on a later Release.
  - Nothing else changed: only the six records and only Affinity Alignment; every other Category difference still
    conflicts.
- **Proven** (`verify-rules-wo2-demo-upgrade.mjs`, Core R1 and R2 prepared in their own source database):
  1. The released Demo workspace installs Core R1.
  2. It exports R1 to a fresh workspace.
  3. That workspace installs the original, categorized R2.
  4. Its R1 Character is unchanged, and a new Character is created on R2.
  5. Replay, restart, backup / restore and further onward transfer (R1 and R2 re-exported, then the originals) all hold.

  The upgraded Demo workspace also installs R2. Negative tests cover a wrong Category, an unrecognized record, a missing
  statement and inconsistent statements.
- W2-C21 stays open; P-03 is still provisional.

## 17. Checkpoint 13 — P-03 accepted; Survival's chosen Resistance (W2-G06)

- **W2-C21 is decided.** The owner accepted P-03 as documented at checkpoint 12, including carrying validated
  legacy-Demo provenance through transfers. Hosted CI and the Windows jobs are still pending. The narrow restrictions and
  their conflict tests are unchanged. Acceptance does not authorize installing into the live workspace or merging.
- **W2-G06: sheet value and choice applied.** SKILL_BENEFIT version 2 gains optional `resistanceChoices`
  ({ choiceKey, amount, damageTypes }), using the governed Damage Type identities (Slashing, Piercing, Bludgeoning, Fire,
  Energy, Shock, Elemental). One listed type is fixed; several are a choice.
  - Survival Trained (s408 b2) and Survival Expert (s415 b2) each carry their own choice of Resistance 1 over all seven
    types. Each benefit's choice is recorded separately, so Expert may take the same type as Trained (it stacks to 2) or
    another (it diversifies), as the source states.
  - A pending choice contributes nothing. The sheet's **Resistances** panel shows the total per Damage Type with its
    sources, each benefit's Resistance, and, for a pending one, the choice control.
  - The choice is offered at the end of Core Creation and of an advancement (after any Saving Throw prompt) and on the
    sheet, all through one validated control. A choice left for later can be made on the sheet.
  - **Display only.** Play does not yet reduce damage by Resistance (the damage order is B5, s62–s67; applying it is
    RULES-WO3). The panel and the prompt say so; the benefits' rules text says so.
  - One insert-only table (`character_resistance_choices`) and migration, one route. A Release without Resistance reads
    as before (no `resistances` on its sheet).
  - New question **W2-C22**: may a recorded Resistance choice be changed? It cannot in this candidate. That is a
    temporary implementation restriction, not a ruling.
- **Evidence.** `rules-wo2-resistances.test.ts` (game and database), `rules-wo2-resistance-ui.test.tsx`, the pack proof
  (pending, refusals, stacking and diversifying through a real advancement to Expert Survival, then restart and
  restore), the upgrade proof (empty table after the upgrade; the older Character unchanged; a recorded choice survives a
  restart), the browser journeys (creation and advancement prompts, the sheet with reload), RULES-WO2 controls 50–59.
- **Ledger.** s408 b2 and s415 b2 stay APPLICATION_GAP (W2-G06) because play does not apply Resistance; their notes say
  what is applied. B2 counts are unchanged.
- **B2** stays not complete (`b2-capability-gaps.md`).

## 18. Checkpoint 14 — typed Signature capacity and –1 Power Rating (W2-G14)

- **Owner decision W2-C23.** Arcana Trained adds one Spell-only Signature slot, Martial Trained one Maneuver-only slot,
  and Lore Trained one flexible Spell-or-Maneuver slot (Lore Expert another, "total +2"). They are in addition to the
  Release's shared Signature capacity, which stays its own editable rule (SIGNATURE_ABILITY_SLOTS).
- **Allocation is automatic and never stored.** Each time the finalized list changes, the server places every finalized
  Ability: a slot restricted to its kind first, then a flexible slot, then a shared one. The whole set must fit.
  Creating a Spell before a Maneuver never makes a legal combination illegal. Players never assign slots.
  - The construction rule gains the candidate slot use `SKILL_SLOT`: it must be the exact benefit's slot for that Ability
    kind and uses no shared slot.
  - Both builders, the Ability cards and the Abilities panel use the one allocation. Finalization reads the other active
    Abilities under the Character lock, so simultaneous Spell and Maneuver finalization still resolves to one winner for
    a last slot.
  - The Abilities panel and both builders state the total, each slot's restriction and source, and what is free now. A
    refusal names the full slots ("No Signature slot is available for a Spell (Spell-only 1 of 1 used; …)").
- **Martial Expert –1 Power Rating (min 2)** applies to every Power-scaled Weapon Attack's damage preview, through the
  M4 Modifier engine, after any Dual Wield adjustment. The attack inspector names the benefit and keeps the weapon's own
  Power visible; the weapon record is unchanged. New question **W2-C24** records the order / floor reading (no shipped
  weapon is affected).
- A Release without these fields reads exactly as before (the same shared count, the same refusal text, no adjustment).
- **Evidence.** `rules-wo2-signature-slots.test.ts` (game: allocation, order independence, whole-set check, the Power
  floor; database: mixed builds, all-Spell and all-Maneuver limits, reversed creation order, concurrent finalization,
  retirement, the older Release), `rules-wo2-signature-capacity-ui.test.tsx`, the pack proof (the caster's Spell-only
  slot; a Martial Expert Human's Long Blade at Power − 1; restart and restore), the browser journey (the Abilities
  panel), RULES-WO2 controls 60–69.
- **Ledger.** s194, s341, s348, s357 b2 and s366 b3 are POPULATED. B2 has 445 POPULATED and 643 APPLICATION_GAP
  entries; 154 sections are COMPLETE.
- Still open: W2-G06's damage application, W2-C22, W2-C24 and the earlier questions. **B2** stays not complete
  (`b2-capability-gaps.md`).

## 19. Checkpoint 15 — B3 Healing Spells and Medicine's cost reduction

- **W2-C24 decided (owner ruling).** Martial Expert's −1 Power Rating applies after the Dual Wield adjustment; it cannot
  take Power below 2 and never increases a Power already below 2. That is the checkpoint-14 behaviour; nothing changed.
- **Healing Spell Branch (s914–s928).** Direct Healing (6 MP per Character Die; Single Target, Touch, Projectile),
  Stabilization (10 MP; Touch; 0 HP → 1 HP) and Self Healing (4 MP per Character Die; Self) are SPELL_EFFECT version-2
  records with ranked Native Affinity access, Instant, not Sustainable, dice capped at Prowess (s638). Authoring and
  calculation only: play does not change HP (**W2-G22**, RULES-WO3).
  - **Held:** Area Healing (its radius scaling is the area-pricing question W2-C16), Ongoing Healing (needs the Rounds /
    Combat / Scene / Mission Durations and per-round ticks) and Revival (needs a revival operation, its window and the
    Fatigued Condition).
  - **P-04 (provisional):** the two listed Access Requirements are read as both required — Arcana Expert and Medicine
    Trained (**W2-C25**).
  - **The Healing Keyword is held (W2-C26).** Every released Demo workspace carries `keyword.healing` without a Category;
    P-03 covers only `keyword.damage` and `keyword.instant_effect`, so adding it would make the candidate a Conflict in
    Demo workspaces again. Until the owner decides, Affinity Strengths and Weaknesses that name Healing do not apply.
    (Decided at checkpoint 15; applied at checkpoint 16 — section 20.)
- **W2-G17 — Medicine's base-MP reduction applied.** SKILL_BENEFIT version 2 gains optional `spellCostReductions`
  ({ reductionKey, effectFamily, amount }). Medicine Trained reduces the base MP of each Healing-family Effect use by 1;
  Expert by another 1 (−2 in total, as the section states). The reduction is its own "Skill benefit" row in the Spell's
  cost breakdown, subtracted before the net percentage. Still open: the Sustain-cost part (no Sustainable Healing Effect
  yet), the healing-die reroll (play rolls no healing) and whether Cleanse Effects count (**W2-C27**).
- Older Releases and Characters are unchanged: a Release without `spellCostReductions` compiles exactly the same cost plan.
- **Evidence.** `rules-wo2-healing.test.ts` (game), `rules-wo2-content.test.ts` (Healing and Medicine content),
  `rules-wo2-healing-ui.test.tsx`, the pack proof (three Healing Spells on the installed candidate, each with one −1 MP row;
  a caster without Medicine refused; restart and restore), the browser journey (Direct Healing at 14 MP, finalized and
  reloaded), RULES-WO2 controls 70–77.
- **B2 stays incomplete.** `b2-capability-gaps.md` now lists every outstanding item — Climb / Swim, Concentration,
  Attunement and the rest — with its planned batch and acceptance evidence.

## 20. Checkpoint 16 — the Medicine Expert fix; the Healing Keyword (W2-C26)

- **Fix (commit `63dc200`, separate from the decisions below).** Two distinct Skill benefits naming the same reduction key
  for the same Effect use (Medicine Trained and Expert, both `healing_base_mp`) were refused as a duplicate contribution.
  The cost-stage identity now names the exact originating Definition, and a Skill-benefit contribution key names its
  benefit and reduction key. The same contribution counted twice is still refused. An Arcana Expert / Medicine Expert
  Character builds Direct Healing (2 CD, Single Target) on the installed candidate at 3 + 12 − 1 − 1 = **13 MP** with two
  attributed rows, read back after reload, restart and restore. Older Releases compile unchanged. Control 78.
- **W2-C26 decided (owner, option (a)).** Direct Healing, Stabilization and Self Healing carry `keyword.healing`. P-03
  covers exactly the three released Demo `keyword.healing` records, with the same exact-record, Affinity Alignment and
  provenance checks (nine records in all). No other Keyword is covered; the Keywords expected to conflict in later
  batches are listed in `w2-c21-demo-keywords.md`. Control 79 guards against broadening.
- **Healing prices.** A Healing Spell that names its caster's owned Affinity is priced by that Affinity: base MP (listed
  costs, then Medicine's own −1 row per benefit) → one net percentage (Strength discount, or only the highest matching
  Weakness) → round half up once. Direct Healing (2 CD, Single Target; listed 15):

  | Affinity (Trained) | Medicine | Base MP | Net % | Unrounded | Final MP | If Medicine were taken after rounding |
  | --- | --- | --- | --- | --- | --- | --- |
  | Enhancement (Strength −10) | Trained | 14 | 90 | 12.6 | 13 | 13 |
  | Enhancement | Expert | 13 | 90 | 11.7 | 12 | 12 |
  | Evocation (Weakness +30) | Trained | 14 | 130 | 18.2 | 18 | 19 |
  | Evocation | Expert | 13 | 130 | 16.9 | 17 | 18 |
  | Conjuration (+30 Healing / Buff and +20 Instant: highest only) | Trained | 14 | 130 | 18.2 | 18 | 19 |
  | Divination (+30) | Trained | 14 | 130 | 18.2 | 18 | 19 |
  | Manipulation (+20) | Trained | 14 | 120 | 16.8 | 17 | 17 |

  Self Healing (listed 8) and Stabilization (listed 11) are proven the same way (for example Manipulation Self Healing:
  7 × 1.2 = 8.4 → 8, where taking Medicine after rounding would give 9). The last column is a comparison only, not a rule.
- **New gap W2-G23 (found, not changed).** Under Affinity Authority every component needs access through the governing
  Affinity. The Healing Effects list theirs, but the candidate's Single Target / Self / Touch Targeting and Instant
  Duration list none, so an Enhancement-Authority Healing Spell is INVALID and cannot be finalized (proven for Direct
  Healing with Single Target), although the source
  names "Enhancement Healing" as an Affinity Authority example (s682 b8). The prices above are proven under Arcane
  Authority.
- **Still open:** W2-C25 (Healing prerequisites, P-04 provisional) and W2-C27 (whether Cleanse counts for Medicine), with
  W2-C16–C20, C22, P-01 and P-02. B2 stays incomplete as listed in `b2-capability-gaps.md`.
- **Evidence.** `rules-wo2-spell-cost-reductions.test.ts` (the real cost compiler), `rules-wo2-keyword-sharing.test.ts`
  (the healing records and their rejections), `rules-wo2-content.test.ts`, the pack proof (prices, the Medicine Expert
  Character, the Affinity-Authority refusal, three conflicts in the WO12 world), the Demo upgrade proof (0.1.3, 0.1.0 and
  0.1.2 workspaces; re-export; later Release; restart and restore), the browser journey, RULES-WO2 controls 75, 78, 79.

## 21. Checkpoint 17 — Spell Durations and Casting Conditions; prepared decisions

- **Populated (B3, s656–s676).** Copied unchanged from the shipped M5-WO9 module, under the existing rulings M5-SC-021
  (one flat 30% Casting Condition cap, not the s676 rank table) and M5-SC-028 (one net percentage with the Affinity
  stages). File: `content/core-playtest/b3-durations-casting-conditions.json`.
  - **Timed Durations:** Rounds, Combat, Scene and Mission. They are executable with no listed cost, because s659 gives no
    general price and an Effect prices its own duration. No candidate Effect allows them yet: Direct Damage and the
    Healing Effects are Instant, and choosing Rounds for Direct Healing is refused.
  - **Casting Conditions:** Verbal −10% MP, Somatic −1 AP (minimum 1), Immobile −10%, Anchored −15%, Charge −10% MP and
    +1 AP per extra AP, and Limited Use −10% / −20% / −30% for Scene / Combat / Mission. Capacity follows Arcane Rank,
    under the shipped rule (Expert 2).
- **Proven on the installed pack** (Direct Healing, 2 CD, Single Target; Medicine Trained, base 14):

  | Affinity | Casting Conditions | Net % | Result |
  | --- | --- | --- | --- |
  | Enhancement | Verbal | 80 | 11.2 → 11 MP |
  | Enhancement | Limited Use (Mission) + Anchored (45% listed, 30% effective) | 60 | 8.4 → 8 MP |
  | Evocation | Limited Use (Mission) | 100 | 14 MP |
  | Evocation | Somatic | 130 | 18 MP; AP 2 → 1 |
  | Evocation | Charge, 2 extra AP | 110 | 15.4 → 15 MP; AP 2 → 4 |

  A third Casting Condition exceeds an Arcana Expert's capacity and is refused. In the browser, the Medicine Expert's
  Verbal Direct Healing is 13 × 90% = 11.7 → **12 MP** after reload.
- **Held:**
  - Sustained (s660–s662) and Mana Lock: their upkeep needs the active-magic policy, which waits on the owner's
    Concentration override (Q-01–Q-04) and M5-SC-052.
  - Permanent (M5-SC-045).
  - Material, Risk and Focus (M5-SC-044).
  - Delayed and Environmental: deferred in the shipped module; now listed under M5-SC-044.
- **New gap W2-G24.** Durations and Casting Conditions are priced and shown, not enforced in play. Play does not end a
  Timed Duration, count Limited Use, or check Silenced, Grappled, Restrained and similar states (RULES-WO3).
- **Prepared for the owner, not applied:**
  - `w2-g23-w2-c25-decision.md`: which basic Targeting and Duration components every Affinity can use; whether the
    Affinity rank replaces Healing's Arcana requirement under Affinity Authority; whether Medicine stays required. It
    cites the passages and gives four example Characters.
  - `demo-keyword-compatibility-proposal.md` (P-05): the 54 remaining released Demo Keyword records (26 Keywords),
    exact ids and creation times. It keeps the compatibility question separate from which Keywords an Effect carries,
    and lists which mappings are exact and which need confirming. P-03 is unchanged.
- **Still open:** W2-C25 (P-04 provisional), W2-C27 (separate), W2-G23, W2-C16–C20, W2-C22, P-01, P-02.
- **B2 stays incomplete.** `b2-capability-gaps.md` lists every item, including Climb / Swim, Concentration and Attunement.

## 22. Checkpoint 18 — owner decisions applied; Debuff and Control Effects

- **W2-G23 option 1a.** Every Spell Targeting record (s628), Duration and general Casting Condition lists all six
  Affinities as access. They are revisions of the shipped records; the eight module Targeting records go through new
  candidate overrides. Effect and Trait access, compatibility and capacity are unchanged.
- **W2-C25 options 2a and 3a.** SPELL_EFFECT version 2 gains Authority-scoped prerequisites. A prerequisite may name the
  Authorities it applies under; the construction rule skips it on other paths, and the builder's eligibility says
  "(Arcane Authority only)". This is a registered, version-gated M5 change, so earlier Releases read the same. On the
  Healing Effects, Arcana Expert applies only under Arcane Authority, and Medicine Trained on both.
  - Pack proof, Direct Healing (1 CD, Single Target):
    - Vessa (Arcana Expert), Corin (Arcana Trained) and Bram (no Arcana) build it through Enhancement at
      (6 + 3 − 1) × 90% = 7.2 → **7 MP**.
    - Ilse (no Medicine) is refused on both paths, and Corin is refused through Arcane Authority.
    - Corin's Enhancement build with **Verbal**: 8 × 80% = 6.4 → **6 MP**.
  - Bram cannot add Verbal, because the shipped rule takes Casting Condition capacity from Arcane Rank (new open question
    **W2-C28**). Whether 2a extends to Direct Damage, Debuff and Control is **W2-C29**.
- **P-05.** P-03 now covers all 63 released Demo Keyword records, each compared with the artifacts by a fixture read
  from them. Every safeguard is unchanged. The manifest's provenance statement admits up to 64 entries.
- **Delayed and Environmental (M5-SC-044, reconciled with RULES-WO1's exact instances).** Environmental — Darkness and
  Environmental — Light are populated: −15% MP each, mutually exclusive. Proven: Enhancement with Darkness is 14 × 75%
  = 10.5 → 11 MP.
  - Still missing: the specific terrain, weather and nearby material for the other Environmental instances, and for
    Delayed, the set time's unit and limits, or trigger semantics (M5-SC-049).
- **Debuff and Control Effects (s987–s994, s1086–s1092).** Ten Effects carry the governed `keyword.debuff` /
  `keyword.control` and new Keywords:
  - **Debuffs:** Encumbering Pressure, Weapon Tax, Mana Disruption, Combat Interference and Weaken.
  - **Control:** Stun, Paralyze, Root, Grasping Bind and Freeze.
  - Two bounded SPELL_EFFECT version-2 additions: `saveChoice` (the Save chosen when the Spell is built, s979 / s1080)
    and `durationRounds` (the Effect's per-round price reads the Spell's Rounds Duration count).
  - Proven on the pack:
    - Encumbering Pressure, 2 rounds, CON: 17 MP.
    - Combat Interference, Damage Rolls: 13 MP.
    - Stun naming Enhancement (Weakness Control +10): 21 × 110% = 23 MP.
    - Refused: a Save not chosen, rounds set on the Effect, Instant, and Arcana Master missing.
  - Proven in the browser: Encumbering Pressure at 17 MP after reload.
  - Play applies none of these (**W2-G26**, RULES-WO3).
- **Held, with reasons:**
  - Saving Throw Distortion (the chosen Save may not be the resisting one).
  - Poisoned State (the Poisoned Condition).
  - Armor Shear, Evasion Suppression and Expose (the qualifying Rank Value, **W2-G25**).
  - Corrode (Object targeting, start-of-turn ticks).
  - Vulnerable, Sleep, and the other Debuff and Control categories.
  - Every Buff, including Elemental Resistance (prices by the chosen Duration, **W2-G25**).
  - Illusory Control (a Control Trait).
- **Resistance and Illusion.** The Keywords are approved for compatibility, and they appear only on held Effects or
  Traits.
- **Still open:** W2-C27 (separate), W2-C28, W2-C29, W2-C16–C20, W2-C22, P-01, P-02. **B2 stays incomplete**, as listed
  in `b2-capability-gaps.md`.

## 23. Checkpoint 19 — W2-C28 and W2-C29 decided; W2-G25 applied; Buffs

- **W2-C28 (owner).** Casting Condition capacity follows the chosen Authority's rank — Arcane Rank under Arcane
  Authority, the governing Affinity's rank under Affinity Authority (Trained 1, Expert 2, Master 3). Ranks are never
  combined, and the higher rank of the other Authority is never used. The candidate's construction rule carries
  `castingConditions.capacitySource: AUTHORITY_RANK` (a new value of the registered vocabulary); older Releases keep
  `ARCANE_RANK` and read exactly as before. The Spell builder names the rank that set the capacity.
- **W2-C29 (owner).** For every Effect with explicit Native Affinity Access, that access replaces the Arcana requirement
  under Affinity Authority. The stated Affinity ranks and every independent Skill requirement (Medicine on the Healing
  Effects) still apply; Arcane Authority keeps Arcana. Applied to Direct Damage, the ten Debuff and Control Effects, and
  every new Effect of this checkpoint. A listed Affinity's stated rank now holds even when the Effect matches that
  Affinity's Strength or Weakness (ranked, version-2 access only); before, Enhancement Trained could build Haste Protocol
  (Enhancement Expert) through its Buff Strength.
- **Proven on the installed pack (both Authority paths):**
  - Bram (no Arcana, Enhancement Trained) adds Verbal under Affinity Authority: 8 × 80% = 6.4 → **6 MP**. Verbal with
    Immobile exceeds his capacity of 1 and is refused.
  - Vessa (Arcana Expert, Enhancement Trained): two Conditions are refused under Affinity Authority (capacity 1) and
    build under Arcane Authority (capacity 2): 8 × 70% = 5.6 → **6 MP**.
  - Root through Transmutation without Arcana: **15 MP**. An Evocation-Trained caster is refused (Root needs Emission
    Expert). Root through Arcane Authority without Arcana is refused.
  - Direct Damage through Evocation without Arcana: **7 MP**. Ilse (no Medicine) stays refused for Healing on both paths.
- **W2-G25 — the source settles the rank.** Rank Value is the caster's **current** rank on the chosen Authority, not the
  Effect's minimum access rank: "Use the Rank that qualified the spell" (s982, s1035); "reduce that creature's Armor by
  the caster's Arcana or Affinity Rank" (s896); "Tier 1 + Rank Value 3" for a Master summoner (s1253); every table reads
  "Rank Used". No question for the owner was needed.
- **W2-G25 — two bounded SPELL_EFFECT version-2 additions** (registered; earlier Effects read unchanged):
  - `durationTier`: a no-default list parameter offering exactly the Durations the Effect allows; the Spell's Duration
    sets it, and setting it on the Effect is refused. Prices use the existing per-selection cost.
  - `AUTHORITY_RANK` value tables (Trained / Expert / Master) for a parameter's maximum and for formula variables. A
    rank the table does not price, or a Maneuver path, fails closed.
  - A duration-tiered Effect priced per round under Rounds holds one unpriced round under its other Durations.
- **Buffs (s1029–s1053), with `keyword.buff` (and `keyword.resistance`, P-05):**
  - Stat Enhancement, Tactical Advantage, Perfect Execution, Armor Reinforcement, Elemental Resistance and Haste
    Protocol. Proven prices include: Armor Reinforcement 5 MP (Rank Value 1 under Enhancement Trained; **2** for an Arcana
    Expert under Arcane Authority, and still 1 for that caster under Affinity Authority), 3 rounds 11 MP, Combat 14 MP,
    Mission 22 MP; Stat Enhancement +1 Combat 21 MP, +2 refused at Trained, +2 Scene 32 MP at Arcana Expert; Tactical
    Advantage (Saving Throw, Mission) 28 MP; Elemental Resistance Combat 9 MP and two steps Scene 27 MP (Rounds refused);
    Haste Protocol refused for Enhancement Trained; Stat Enhancement refused for Transmutation Trained.
- **Rank-Value Debuffs:** Armor Shear (s996) and Expose (s999) are populated; Armor Shear by an Arcana Expert under Arcane
  Authority is −2 Armor at 11 MP.
- **Defect found and fixed: a fresh workspace could not price any Spell that names an Affinity.** The content pack carried
  only the Keywords on each Definition's own `keywords` list. An Affinity reads its Strength and Weakness Keywords by
  exact key (Enhancement: Reinforcement, Recovery, Summon …), so after a fresh install, every Spell naming an Affinity was
  "Cost unresolved". The earlier proofs ran in workspaces that already held those Keywords. A pack that carries an
  Affinity now carries those Keywords (`content-pack/graph.ts`; control 92). The link is not required, so a pack
  exported before this change (the released Demo packs) reads and installs exactly as before. Consequences, all proven: a constructed
  workspace with the WO12 world's uncategorized copies of them is now a Conflict on every one (the safeguard, unchanged);
  the released Demo workspaces stay Ready because P-05 already covers all of their records; the browser proof builds
  Armor Reinforcement through Enhancement in a fresh workspace.
- **New open question W2-C31:** an Affinity the Effect does not list still gains access through a Strength match (the
  shipped rule). Haste Protocol builds through Transmutation Trained for 16 MP while Enhancement Trained is refused.
- **Held, with reasons:** Evasive Surge and Evasion Suppression (their Keyword line says Evasion; canonical content names
  it Dodge — new open question **W2-C30**); Tactical Uplink (the Aura Keyword's mapping is open, and it is priced only by
  rounds or Sustain); the Sustained Duration for every Buff (the active-magic policy); a second roll category or Damage
  Type within one Effect; the Buff Traits.
- Play applies none of the Buffs (**W2-G26**, RULES-WO3).
- **Still open:** W2-C27 (separate), W2-C30, W2-C31, the ambiguous Keyword mappings, W2-C16–C20, W2-C22, P-01, P-02. **B2 stays
  incomplete**, as listed in `b2-capability-gaps.md`.

### Checkpoint 19 — verification follow-up

- **The Saving Throw browser test was diagnosed, not dismissed.** It failed twice in full runs and passed when run on its
  own. Each failure came from a sheet wait timing out at the 5 s default. It was not a wrong value: the sheet showed
  correct data whenever it loaded in time. Measured on the same journey: the sheet API takes 2.3 s per request on
  checkpoint 18 and 2.5–3.5 s on checkpoint 19, and the page appears 3.5–4.5 s after navigation (checkpoint 18: about
  3.4 s). A CPU profile puts about half of the server time in re-reading and re-validating the whole Release bundle for
  every Signature Spell evaluation. Classification: an **application performance limitation** (registered as
  **W2-G27**, not changed in RULES-WO2), which more content in checkpoint 19 pushed past a tight test timeout. It is not a
  wrong result or an environment fault. The test's three sheet waits now allow 20 s, and every assertion is unchanged.
- **A genuinely fresh workspace** (no Release, Keyword, Category or Demo) installs the candidate. It then holds all 29
  Affinity Strength and Weakness Keywords and prices Armor Reinforcement through Enhancement's Strength ((6 + 3 + 10)
  × 90% → 17 MP) and Stun with Enhancement's Weakness ((18 + 3) × 110% → 23 MP). This is the pack proof's `fresh` role.
- **Control 26** was updated (it could no longer bite after W2-C29). W2-C30 and W2-C31 are written up for the owner in
  `w2-c30-w2-c31-decision.md`.

## 24. Checkpoint 20 — W2-C30 and W2-C31 decided; W2-G27 reduced; more Debuffs

- **W2-C30 (owner).** The source's "Evasion" is the existing Dodge value (M5-SC-005): displayed as Dodge, keyed
  `keyword.dodge`, with Evasion kept as source provenance in each record's rules text. Evasive Surge (s1047) and Evasion
  Suppression (s997) both modify Dodge. Proven on the pack: Evasive Surge, Arcane Authority, +2, Combat → **23 MP**
  (not available at Trained); Evasion Suppression → **−2 Dodge, 9 MP**.
- **W2-C31 (owner, option (a), Weakness route included).** For an Effect with a Native Affinity Access table, the
  governing Affinity under Affinity Authority must be listed and meet its stated rank. Strength and Weakness then adjust
  the price; they never grant access. Arcane Authority, independent prerequisites, explicit grants and older Releases are
  unchanged (version-gated, SPELL_EFFECT v2). Haste Protocol through Transmutation (16 MP at checkpoint 19) and Stat
  Enhancement through Conjuration (Weakness) are now refused. Source exceptions are recorded for their records before the
  rule is applied to them: s1259 and s1295 (GM-permitted and Affinity-modified Summons), s1330 (Totems), s1427
  (Constructs), s1689 (Mana Echo). The Skill-based "off-lane access at GM approval" lines stay table judgment.
- **W2-G27 — sheet server time reduced, not closed.** One sheet read prepares the Character, its Release bundle and
  its equipped profile once and shares them (and the Keyword references) between the sheet, its Spells and its
  Maneuvers; nothing outlives the request. Interleaved A/B on the same journey (medians): 0 Spells unchanged
  (1,217 → 1,294 ms, noise); 1 Spell −24%; 3 Spells −23%; 6 Spells −14%. Every sheet, Ability, Spell and builder
  snapshot is identical; Saving Throw choices still show on the next read. A game-level "already validated" marker was
  tried and reverted because the game package forbids mutable module state. The remaining cost is M4's per-evaluation
  RulesetContext read and per-Spell compile re-validation. The browser test's 20 s allowance is a functional timeout,
  not performance evidence.
- **B3 Debuffs added:** Vulnerable (s1000: 6 MP for +1 Character Die, +6 MP per additional die, total dice up to the
  caster's Rank Value; exactly 1 round), Range Compression (s1002), Targeting Distortion (s1003) and Action Drain
  (s1005). The Keywords Range, Position, Targeting and Damage Window are defined under the names the source uses. They
  are not mapped onto any existing Keyword. Play applies none of them (W2-G26).
- **Still open:** W2-C27, the ambiguous Keyword mappings, W2-C16–C20, W2-C22, P-01, P-02, W2-G24 / G26 and the rest of
  W2-G27. **B2 stays incomplete**, as listed in `b2-capability-gaps.md`.

## 25. Checkpoint 21 — the remaining Debuff and Control Effects; Ongoing Damage; held groups named

- **Populated (11 Effects):**
  - Debuff and Control: Poisoned State (s993), Sleep (s1088, the Scene Duration, ends when disturbed in play), Force
    Push, Force Pull and Reposition (s1094–s1096; Instant, 5 ft × Prowess, half distance on a successful Save for Push
    and Pull), Shock (s1098; exactly 1 round; Chain delivery waits on W2-C17), Suppress (s1099), Spell Lock (s1102; the
    locked Affinity is chosen when the Spell is built), Seal (s1103; at most 2 rounds) and Jam (s1104).
  - Damage: Ongoing Damage (s847).
  - Every one is priced and access-checked (W2-C29 / W2-C31). Play applies none of them (W2-G21, W2-G26).
- **Branch rules reviewed:** the Debuff and Control branch rules, categories, summary tables and limits (s974–s1006,
  s1073–s1115). Each entry is marked populated, application gap, table judgment, duplicate or reference.
- **Held, each with a named dependency:**
  - Saving Throw Distortion, Corrode, Silence, Control Zone and Ongoing Healing (W2-G28: construction constraints the
    Effect contract cannot express; Silence also W2-C32).
  - The Cleanse Effects (W2-C27).
  - Spell Interference (W2-G30).
  - Every Spell Trait family (W2-G29). The Damage Conversion Traits also wait on W2-C33.
- **Keyword mappings** that would change a price are collected in `keyword-mapping-register.md` (KM-01–KM-06). New
  source Keywords are defined under their own names and match no Affinity Strength or Weakness.
- **W2-G27:** a bounded proposal for the remaining game / M4 re-validation is in `w2-g27-validation-proposal.md`. It is
  awaiting review, and nothing is implemented.
- **Correction to the checkpoint-20 record:** checkpoint 20 ran **22 selected browser tests**
  (`rules-wo2-spells.spec.ts` 11, plus `rules-wo2-armor`, `m6-signature-spell` and `m6-character-sheet` 11). That is
  not the complete browser suite.

## 26. Checkpoint 22 — W2-C15 applied; the Maneuver catalogue; W2-G28 (a, b, c, e); W2-G27 option A prototype

- **Owner decisions applied (candidate only; no published Release and no live workspace changed):**
  - **W2-C15:** the candidate's Maneuver cost policy carries the already-approved M6-WO8-A extension
    (`extension: {version: "M6-WO8-A", floor: "COMMITTED_ACTION_AP"}`). No Performance Skill and no Performance
    Condition is added; a content test checks that no curated source names one.
  - **Cone Attack Conversion:** `5 * martial_rank` is replaced by `5 * martialRankValue`. The formula, the Martial
    Expert prerequisite and every other mechanic are unchanged. The Cone is no longer excluded from the candidate.
- **Populated:**
  - **Maneuver chapter (`b3-maneuver.json`, 84 Definitions):** the four foundations (Move, Run, Sprint, Block), the
    shipped Maneuver Durations, executable Maneuver Conditions and Attack Conversions (Sweep, Cleave, Chain, Zone Carve,
    and the corrected Cone), and 65 catalogue Effects (s2024–s2061). Each is priced in AP / MP, has its Martial rank
    prerequisite, and names its resolution (Attack Roll, automatic, or a Martial Control Saving Throw).
  - **W2-G28 Spell Effects:** Saving Throw Distortion (s992, the affected Save must differ from the resisting Save),
    Corrode (s998, at least 3 rounds), Control Zone (s1106, the Save depends on the chosen mode; Rounds only) and
    Ongoing Healing (s923, Duration tiers that require Prowess 4 / 5 / 7).
- **Proved through the real UI from an installed candidate pack:** a Martial Expert builds a Signature Maneuver (a
  Weapon Attack with Impact Driver), saves it, reviews its cost and finalizes it
  (`rules-wo2-spells.spec.ts`, W2-C15 test). The pack proof also finalizes Rending Drive (2 + 1 + 1 AP, Signature −1,
  final 3 AP, cost policy M6-WO8-A) and the Cone (final 3 AP), and refuses Chain Attack at Martial Expert.
- **Branch rules reviewed:** the Buff branch rules (categories, limits, summary tables) and the Maneuver chapter rules
  (s1980–s2062). Each entry is marked populated, application gap, table judgment, unresolved canon or reference.
- **Held, each with a named dependency:**
  - Line and Radius Attack Conversion, the Range / Reach Effects (s2032–s2037) and the Martial Condition Effects
    (s2043–s2055): **W2-G31** (requirements that name weapon properties or alternatives).
  - Elemental conversion (M5-SC-048), Hybrid Split (W2-C33), Armor-Piercing Load and Suppressive Pattern (A-01), and
    the Affinity Maneuver Effects (s2062, **W2-C34**).
  - Silence (W2-G28 (d), after **W2-C32**); the Cleanse Effects (W2-C27); the Spell Traits (W2-G29); Spell
    Interference (W2-G30).
  - Maneuver outcomes are calculated, not applied, in play (**W2-G32**, RULES-WO3). That is not a reason to defer their
    authoring.
- **Contract plan:** `w2-g28-g31-contract-plan.md` separates settled implementation from unresolved decisions for
  W2-G28 – W2-G31.
- **W2-G27 option A** (bounded prototype): see `w2-g27-validation-proposal.md` §7 for the design, the equivalence
  evidence and the measurement. Option B stays contingent on those findings; option C is not approved.

## 27. Checkpoint 23 — W2-G31 and W2-G29 items 1–4; Range / Reach and Martial Condition Effects; eleven Spell Traits

- **W2-G31 implemented (MANEUVER_EFFECT version 2):** `rules.construction.alternatives` holds requirement groups; each
  group is satisfied by any one of its alternatives — a property of the weapon (category, damage type, range class,
  weapon trait, equipment role, profile kind, family), a Skill rank, an Affinity rank or a Stat minimum. The group is
  evaluated once **per attached Action**, against that Action's own weapon and selected damage profile, so a second
  weapon or a second Action cannot satisfy it. Version 1 Effects read exactly as before. Controls 103–105 and 110.
- **W2-G29 items 1–4 implemented:** SPELL_EFFECT version 2 `effectCategory` (37 Debuff, Buff and Control Effects carry
  it); SPELL_TRAIT version 2 `traitCategory {key, limit}`, `constraints` and five modification kinds. The modifications
  are priced and validated at construction and deferred in play (VALID_WITH_RUNTIME_DEFERRED). Controls 106–108; control 109 guards the Radius formula (M5-SC-018).
- **Populated:** Line (both lengths shown; W2-C38) and Radius (Martial Rank Base × STR, M5-SC-018) Attack Conversion,
  Thrown Form, Returning Strike and ten Martial Condition Effects (`b3-maneuver.json`, 98 Definitions, 84 Maneuver
  Effects); eleven Spell Traits (`b3-spell-traits.json`).
- **Registered, not guessed:** W2-C35 (Force Thrust rank), W2-C36 (Chain / Whip-like weapons), W2-C37 (Ghost Reach
  grouping), W2-C38 (Line length), W2-C40 (Trait categories the Effect categories do not define), W2-G33 (Commitment
  Die / Damage Die Step tables). `weapon-term-mapping-register.md` lists every weapon term and its governed match.
- **Maneuver sections reviewed:** AoE (s1998–s2000) populated through the Conversion Effects; Radius origin
  (s2007–s2008) is chosen in play (W2-G20); Commitment Scaling (s2009–s2011) is **missing authoring** (W2-G33);
  Called Shot options (s2060) are on Called Shot's operation, applied in play (W2-G32); the Conditions catalogue
  (s2098–s2110): six shipped Conditions populated, three need rulings (M5-SC-043, M5-SC-044), the rest are **missing
  authoring** with the existing M5-WO9 Condition contract and are not blocked.
