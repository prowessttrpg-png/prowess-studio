# RULES-WO2 checkpoint 22 — verification record (W2-C15; the Cone correction; the Maneuver catalogue; Buff branch rules; W2-G28 (a, b, c, e); W2-G27 option A prototype)

Every result names the commit it ran on. All runs were local, on a clean working tree unless stated. They are **not
hosted CI**, and **no Windows job has run**. Checkpoint 21 (`3c8df81`) is preserved unchanged beneath these commits.
No published Release and no live workspace was changed.

## Commits

| Commit | Tree | What it is |
| --- | --- | --- |
| `9bee4eb` | `2f8ec117…` | W2-C15 (cost extension, no Performance Skill or Condition); Cone correction (`martialRankValue`); the Maneuver catalogue (84 Definitions); Buff branch and Maneuver chapter reviews; W2-G28 (a, b, c, e) with Saving Throw Distortion, Corrode, Control Zone and Ongoing Healing; W2-G27 option A prototype; contract plan; W2-C34, W2-G31, W2-G32 registered |
| `e434794` | `9244b461…` | Pack proof: the Control Zone refusal message names its requirements |
| `a959925` | `6999b749…` | W2-G27 proposal §7 (results); README section 26 |
| `fb4ba28` | `382ff086…` | Lint and gate corrections for option A (see below). The full run below ran on this commit |
| `7f150f6` | `61ff82d0…` | Verification corrections: the Maneuver browser test's limitation assertion; the anchor of control 06 (it depended on the removed Cone exclusion) |
| `1067e2a` | `c5ed730c…` | Maneuver browser test: the Effect attachment label (`effects1`) and the API payload (`data`). **The verified candidate** |
| this commit | | Documentation only: this record, and the W2-G27 confirmation round in proposal §7 |

**Found and fixed during verification (fb4ba28).** The first full run on `a959925` stopped at lint: five boundaries
kept an unused `checkPlainData` import, and `checkRequestPlainData` had an unused destructured binding. The studio
static gates then showed:
- the M5-WO11 audit pins `checkPlainData(request, [], p, K.INVALID_REQUEST)` in `maneuver-cost.ts`. The boundary now
  calls exactly that for every ordinary request, and uses the view path only when the request carries a Release view;
- the RULES-WO2 gate's exact file list lacked the six option A boundary files, `release-view.ts` and the two new game
  tests. They were added with their reasons, and the M5 change registry was regenerated (38 changed, 22 added).
`checkRequestPlainData` now copies the remaining property descriptors rather than their values, so an accessor anywhere
else in a request is still seen, and refused, by the plain-data walk. The run below started again from `fb4ba28`.

## Checks

Only test files and a control anchor changed after `fb4ba28` (no product code, content or game source), so each check
is reported on the commit it ran on.

| Check | Commit | Result |
| --- | --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | `fb4ba28` | pass |
| `@prowess/game` unit (adds `rules-wo2-release-view.test.ts` 24 and `rules-wo2-g28.test.ts` 17) | `fb4ba28` | 2,078 passed |
| `@prowess/db` unit (Maneuver chapter, W2-C15, Cone, W2-G28 Effects, Ongoing Healing, table-judgment list) | `fb4ba28` | 334 passed |
| Studio unit (static gates; gate inventory 861) | `fb4ba28` | 4,083 passed |
| `@prowess/db` integration | `fb4ba28` | 694 passed |
| Studio API integration | `fb4ba28` | 247 passed |
| RULES-WO2 pack proof (export, receiver, conflict, fresh, resume, backup, restore) | `fb4ba28` | pass. Pack 1,318,048 bytes, SHA-256 `7c734ae9a01244d844d6f03011a1617c5546ea379676b61473adece683065cc7` |
| RULES-WO2 upgrade proof | `fb4ba28` | pass |
| Released Demo upgrade proof (0.1.0 backup, 0.1.2 and 0.1.3 packs, onward, restart, restore) | `fb4ba28` | pass |
| DIST-WO2 transfer proof | `fb4ba28` | pass |
| DIST-WO2 controls (4) | `fb4ba28` | all caught and restored |
| RULES-WO2 controls (102) | `7f150f6` | all caught and restored. On `fb4ba28` the run stopped at control 06, whose anchor no longer existed; nothing was mutated |
| Playwright, **23 selected tests**: `rules-wo2-spells.spec.ts` 12 (including the new Signature Maneuver test); `rules-wo2-armor`, `m6-signature-spell`, `m6-character-sheet` 11 | `1067e2a` | 23 passed. **The complete browser suite was not run** |

**Browser history, recorded exactly.** On `fb4ba28` the new Maneuver test failed (11 of 12 passed): it expected no
"Release limitations" region, but the builder correctly still lists the missing Performance Condition (W2-C15 adds
none). On `7f150f6` it failed again at the Effect attachment control (the builder names it `effects1`). A single-test
run then failed only at the API assertion (the response is wrapped in `data`), after the UI had already finalized the
Maneuver. All three were test mistakes; no product code changed. The 23 tests above all passed on `1067e2a`.

## Proven through the real UI from the installed candidate pack (`1067e2a`)

A Martial Expert Human (Long Blade) opens the Signature Maneuver builder, adds a Weapon Attack, selects Impact Driver
(s2038) and attaches it to the Attack, chooses the Instant Duration, saves, reviews the server's cost inspector and
finalizes. The history shows "Revision 1 (current)" with Impact Driver, and the abilities API lists the one Maneuver.
The limitation panel no longer reports the missing M6-WO8-A policy or missing Movement / Defense foundations.

## Proven on the installed pack (`fb4ba28`)

| Proof | Result |
| --- | --- |
| Rending Drive (Weapon Attack + Impact Driver + Armor Rend), Martial Expert | finalized; base 4 AP (2 + 1 + 1), Signature −1, **final 3 AP**, cost policy `M6-WO8-A` |
| Cone Attack Conversion (corrected to `5 * martialRankValue`) | finalized; **final 3 AP** |
| Chain Attack at Martial Expert | refused (`CHARACTER.SIGNATURE_MANEUVER_NOT_FINALIZABLE`) |
| Saving Throw Distortion, affected Save equal to the resisting Save | refused |
| Saving Throw Distortion, different Saves | **9 MP** |
| Corrode, 2 rounds / 3 rounds | refused / **11 MP** |
| Control Zone for Vessa (Arcana Expert) | refused (needs Arcana Master and the Zone Targeting) |

Every checkpoint-19 to checkpoint-21 proof still holds.

## W2-G27 option A

See `w2-g27-validation-proposal.md` §7. Summary: no externally reachable way to create an accepted view; frozen;
request-scoped; Release identity checked; ordinary inputs fully validated. All 21 bench snapshots byte-identical to the
base in four rounds. Sheet medians fell 12% / 15% / 28% / 37% for 0 / 1 / 3 / 6 Spells (three rounds on `9bee4eb` +
`e434794`), and 30% / 42% for 3 / 6 Spells in a confirmation round on `1067e2a`. The Saving Throw choice is reflected
on the next sheet read. Option B stays contingent; option C is not approved; no M4 code changed.

## Catalogue status after checkpoint 22

Batch B3 has 1,772 of 5,196 entries resolved (1,302 at checkpoint 21).

- **Complete sections** (every entry resolved), added at this checkpoint:
  - Buff branch rules: s1031, s1034, s1035, s1037, s1038, s1044, s1048.
  - Maneuver chapter rules and catalogue: s1978–s1981, s1983–s1985, s1988–s1996, s2001–s2004, s2006, s2019, s2021–s2023,
    s2025, s2026, s2029, s2038–s2041, s2056–s2058, s2061, s2065–s2070, s2072–s2093.
- **Populated; the remaining entries are application gaps** (play does not apply the outcome: W2-G21, W2-G26, W2-G32) or
  play rules: the Buff Effects s1040–s1049, s1032, s1039, s1041, s1050, and the partial Maneuver sections s1986, s1997,
  s2020, s2024, s2027, s2059, s2062.
- **Blocked by a ruling:** W2-C27 (Cleanse), W2-C32 (Silence), W2-C33 (Damage Conversion Traits, Hybrid Split), W2-C34
  (Affinity Maneuver Effects s2062, Weapon Morph s2063), W2-C16 / C17 (Area, Line, Cone and Chain Spell damage; Shock's
  Chain), M5-SC-043 / 044 (s2020 Once per Turn / Combat), M5-SC-048 (Elemental Damage Conversion s2012–s2016), A-01
  (Armor-Piercing Load, Suppressive Pattern), KM-02 (Tactical Uplink s1051).
- **Blocked by a contract dependency:** W2-G28 (d) after W2-C32; W2-G29 (Spell Traits); W2-G30 (Spell Interference);
  W2-G31 (Line / Radius Conversion s2005 / s2028 / s2030, Range / Reach s2032–s2037, Martial Condition Effects
  s2042–s2055).
- **Not yet reviewed:** AoE Maneuvers s1998–s2000, Radius Origin s2007–s2008, Commitment Scaling s2009–s2011, Called
  Shot Options s2060, and the Maneuver Conditions catalogue s2094–s2110.

## Next group that can proceed without the owner

1. W2-G31 (weapon-property requirement groups), then Line / Radius Conversion, Range / Reach and the Martial Condition
   Effects. Unmatched weapon words go to the register, not into the content.
2. Review AoE Maneuvers, Radius Origin, Commitment Scaling and Called Shot Options; then the Maneuver Conditions catalogue
   s2094–s2110 (s2099 stays unresolved canon).
3. W2-G29 items 1–4 (Effect category, per-category limits, compatibility, the settled modification kinds).

## Still open

- W2-C27, W2-C32, W2-C33, W2-C34, W2-C16–C20, W2-C22, P-01, P-02.
- The Keyword mappings KM-01–KM-06. No damage-type equivalence was invented, and who chooses a Save was not changed.
- W2-G24, W2-G26, W2-G27 (option A prototype only), W2-G28 (d), W2-G29, W2-G30, W2-G31, W2-G32.
- The source-specific access exceptions (s1259, s1295, s1330, s1427, s1689).
- **B2 stays incomplete**, as listed in `b2-capability-gaps.md`.
- Hosted CI and Windows verification are **pending**.

Nothing was merged or installed into the live workspace. No published Release was changed. The unchanged GitHub
authorization was not retried. No later work order was started.
