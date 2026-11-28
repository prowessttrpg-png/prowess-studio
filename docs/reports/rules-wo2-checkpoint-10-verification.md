# RULES-WO2 checkpoint 10 — verification record

Every result is recorded against the exact commit or tree it ran on. Nothing here is hosted CI: GitHub access is still not
enabled for this session, so no hosted run and no Windows job (`windows-package`, `windows-installed`, `windows-upgrade`)
has run for this branch. Earlier results stay attributed to their own commits (`…-checkpoint-9-verification.md` and
earlier).

## Commits since checkpoint 9 (`9227c82`)

| Commit | Tree | Signed | What it is |
| --- | --- | --- | --- |
| `b2c2d96` | — | yes | Shared Keywords must mean the same thing (canonical key + mapped Category); a re-exported Release is the installed one only when Keyword identity is all that differs; database integration and onward-transfer tests; RULES-WO2 controls 29–32 |
| `52930ff` | `ed1d766e8f5e915703cec6ef7b9a863f7a8c1b23` | yes | W2-G05 chosen Saving Throw bonuses; the Keyword Category conflict proven on the real pack; W2-C20, W2-C21; controls 33–41 |
| `ac60ca7` | `9dc70ed775eeddf20aab7eabab2cbd65c718f923` | yes | The M6-WO5 control "Action Notes alter mechanics" re-anchored on the registered sheet signature (found by the control run below) — **the verified candidate** |
| this commit | | | This record and the recovery note (documentation only) |

**Signing.** The signing helper works again in this session (`/tmp/code-sign`); the three commits above are signed (SSH
signatures; this container has no allowed-signers file, so `git log --show-signature` cannot verify them here). The two
checkpoint-9 commits `652a64f` and `9227c82` stay **unsigned**. They were not re-signed: re-signing them would rewrite
them and every later commit, giving new identities to commits that the checkpoint-9 record and bundle name. If signed
history is required, re-sign or squash on your side when you publish, keep `rules-wo2-9227c82.bundle` and this bundle as
the record of the original identities, and note the new identities next to these.

## Findings of the runs (not counted as passes)

- **The stricter Keyword rule refuses the real candidate in a Demo workspace (W2-C21, open).** The first pack-proof run
  after `b2c2d96` failed in the receiver: the older workspace is the M6-WO12 world, whose `keyword.damage` and
  `keyword.instant_effect` are uncategorized, while the candidate defines them in Affinity Alignment. The upgrade proof
  failed the same way. This is the behaviour the repair asked for, but it reaches further than the tests did: the
  installer's **Demo sample pack** comes from the same world, so the candidate is a Conflict in any workspace that
  installed it — very likely your live workspace — and the CI `windows-upgrade` job (its baseline installs the Demo pack,
  then the candidate) is expected to fail. Nothing was weakened. The pack proof now has a `conflict` stage proving the
  atomic refusal on the real pack, and the receiver and upgrade workspaces define the two Keywords as the released Core
  module does. W2-C21 records the options.
- The first full DB integration run (on the `52930ff` tree before it was committed) had 3 failures: the lifecycle test's
  public-operation list lacked the two new Saving Throw operations (**fixed** in `52930ff`), a Character left in the shared
  test database by a local browser run (environment), and a missing local development database (environment).
- The first run of every control script on `52930ff`: the M6-WO5 script stopped at its control 20, whose mutation anchor
  was the old sheet signature. **Fixed** in `ac60ca7`; all 33 then caught and restored.

## Corrected attribution (added at checkpoint 11)

The "Results" section below, as written at `22a9652`, grouped checks that ran on different trees under two headings
("the working tree that became `52930ff`" and "`ac60ca7`"). It is kept unchanged as the original record; this table
replaces its attribution. Trees: **T1** = the tree of `52930ff` (`ed1d766e…`) except `packages/prowess-db/tests/integration/entity-version-lifecycle.test.ts`
(its two new operations were added afterwards); **T2** = exactly the tree of `52930ff`, before it was committed; **T3** =
exactly the tree of `ac60ca7` (`9dc70ed7…`), before it was committed.

| Check | Ran on | Result |
| --- | --- | --- |
| `pnpm lint`, architecture check, `pnpm typecheck` | T1 | pass (the later lifecycle-test change was not linted or type-checked in this run) |
| `@prowess/model` / `rules` / `import` / `ui` unit; `@prowess/db` unit | T1 | 513 / 659 / 128 / 21; 252 passed |
| Studio unit (incl. every static gate); `@prowess/game` | T1 | 4,024; 1,985 passed |
| Desktop and distribution node tests | T1 | 19 passed |
| `@prowess/db` integration, first run | T1 | 671 passed, 3 failed (the lifecycle list — fixed in T2 — and two environment failures); not counted |
| `@prowess/db` integration, the three affected files | T2 | 27 passed |
| Studio API integration | T2 | 247 passed |
| Playwright end-to-end, every spec | T2 | 122 passed |
| DIST-WO2 and RULES-WO1 transfer proofs | T2 | pass |
| Control scripts: RULES-WO2 41, RULES-WO1, DIST-WO2, M6-WO1, M6-WO3, M6-WO4, M6-WO6, M6-WO8, M6-WO10, M6-WO11, M6-WO12, PRE-M7-WO1, M5-WO1, M5-WO2, M5-WO5, M5-WO8, M5-WO9, M5-WO12 | committed `52930ff` | all caught and restored |
| Control script M6-WO5 | committed `52930ff` | **stopped at control 20** (stale anchor) — the finding fixed in `ac60ca7` |
| Control scripts M6-WO5 (33), M6-WO2 (18), M6-WO7 (68), M6-WO9 (46), M7-WO1 (10) | T3 | all caught and restored |
| `next build` (production) | a tree from earlier in the W2-G05 work (before T1) | pass. The Playwright run on T2 used this build; it was not rebuilt for T2, and the bundled sources were not compared with T2 at the time |
| RULES-WO2 pack proof, upgrade proof (equivalent-Keyword workspaces) | committed `ac60ca7` | pass |
| `@prowess/db` integration, full | committed `ac60ca7` | 674 passed |

Not run on `ac60ca7` or `22a9652` themselves: lint, typecheck, the unit suites, Studio API integration, Playwright and the
transfer proofs (their trees differ from `ac60ca7` only in `scripts/m6-wo5-negative-controls.mjs` for T2, and in that
file and the lifecycle test for T1). The checkpoint 11 record runs the required checks on its own final candidate.

## Results (as recorded at `22a9652`; attribution corrected above)

Runs on the working tree that became `52930ff` (identical to it, except where noted), 27–28 Nov 2026:

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, architecture check, `next build`, gate inventory (49 gates, **800** controls) | pass |
| Studio unit (incl. every static gate; the new W2-G05 RULES-WO2 gate) | 4,024 passed |
| `@prowess/game` (incl. `rules-wo2-saving-throws.test.ts`, 7 tests) | 1,985 passed |
| `@prowess/db` unit (incl. the W2-G05 content tests) | 252 passed |
| `@prowess/model` / `rules` / `import` / `ui` | 513 / 659 / 128 / 21 passed |
| Studio API integration (after the lifecycle fix) | 247 passed |
| Playwright end-to-end, every spec (after the lifecycle fix) — incl. the new journey in `rules-wo2-spells.spec.ts`: on a workspace that installed the candidate pack, the sheet shows Awareness's fixed +1 PER Save applied and three choices pending; the guided control lists only STR / AGI / CON; recording AGI changes only the AGI Save, by +1, matching the server; after a reload the choice is shown recorded and the form is gone; a second choice is refused (422). The Direct Damage and worn-armor journeys pass unchanged | **122 passed** |
| Desktop and distribution node tests | 19 passed |
| DIST-WO2 transfer proof, RULES-WO1 transfer proof | pass |

Runs on `ac60ca7`:

| Check | Result |
| --- | --- |
| Control scripts (23) — all caught and restored, working tree unchanged | RULES-WO2 **41**, RULES-WO1 13, DIST-WO2 4, M6-WO1 18, M6-WO2 18, M6-WO3 28, M6-WO4 37, M6-WO5 33 (after the fix), M6-WO6 53, M6-WO7 68, M6-WO8 36, M6-WO9 46, M6-WO10 52, M6-WO11 25, M6-WO12 25, M7-WO1 10, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18, M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 (all but M6-WO5 ran on `52930ff`, whose tree differs from `ac60ca7` only in the M6-WO5 script) |
| RULES-WO2 pack proof | pass — **446 Definitions**; pack 796,251 bytes, SHA-256 `3237066956ecd66ecbe48d37e3b56377091570e4a5d839054d4c0603d0d2259f`; governed revision, unchanged replay; receiver with equivalent shared Keywords: preview / tamper / install / replay; Human and Dwarf (Stone Build +2, shield, Heavy Tactical Plate) unchanged; **Saving Throws**: Human pending STR 5 / AGI 4 / CON 6 / PER 4 (Awareness +1 already applied) / RES 3 / PRO 3 → after recording Athletics AGI and Martial STR: STR 6, AGI 5, rest unchanged; Dwarf after Athletics CON and Crafting PER: CON 7, PER 4, rest unchanged, Martial still pending; refused: an unlisted Save, a fixed bonus, a benefit not held, a body with a total, a second choice — none wrote a row; the older Release's Character has no bonus and is unchanged; Spells 11 MP / 1 AP and 15 MP / 2 AP (PRO 6); **conflict stage**: the WO12-world workspace previews the same pack as Conflict (2 Keyword Category conflicts), install refused, nothing written, its Keywords untouched; restart and backup restore (71 tables) identical |
| RULES-WO2 upgrade proof (released `46ec828` / 0.1.3 → 0.1.4) | pass — 0.1.3 refused the pack; the upgrade applied both RULES-WO2 migrations (empty worn-armor and Saving Throw choice tables); the older Character unchanged and without bonuses; the pack installed; the Dwarf's recorded Athletics choice (CON) changed CON Save 6 → 7 only; restart identical |
| `@prowess/db` integration (one run, fresh migrated database) | 674 passed (69 files) |

Local migrations used an offline stand-in for `prisma migrate deploy` (the schema engine download is refused here); the
two transfer proofs were run from temporary copies whose only change was that stand-in.

## What is applied and what is not

- **Applied:** the 24 benefits' fixed or recorded +1 Saves, through the Release's own SAVING_THROW procedure, on the sheet
  and wherever the sheet's Save is read. **Not applied:** a pending choice; Animal Handling Expert (W2-C10) and Survival
  (W2-C03), whose lists are held. Play does not roll the Character's own Saves (a defender's Save is entered by the GM),
  so play is unchanged. The creation and advancement screens do not prompt for the choice; the sheet does.
- **Open:** W2-C20 (may a choice be changed?) and W2-C21 (Category on one side only). W2-C18 and W2-C19 stay open: the
  Spell prices shown reflect the candidate's current Keyword choices, not settled prices across Affinities. P-01 and P-02
  remain provisional, not approved.
