# DEV-WO1 — acceptance matrix and verification report (cleanup delivery)

**Status: locally accepted on the final code commit; not fully complete (hosted CI and Windows pending).**

- **Local acceptance.** Full-local run `run-20261209T073556Z-c93ce5` on `4bbf8f1`: all 115 runnable checks passed and none failed. The runner's overall result is INCOMPLETE by design, because 2 checks are UNAVAILABLE and 3 are PENDING_WINDOWS.
- **Still pending.** Hosted CI and Windows. Two schema-engine checks stay UNAVAILABLE.
- **Therefore not fully complete.** DEV-WO1 is not marked fully complete (work order §12).
- **Stopped as required.** Nothing was merged; RULES-WO2 was not resumed; no checkpoint 24 content work.

This report **supersedes** `docs/reports/dev-wo1-verification.md` (delivery `dev-wo1-f7ce8df`). That delivery is
preserved unchanged. §6 lists what in it was wrong.

## 1. Acceptance criteria and identities

**Acceptance criteria.** The owner's work order is saved verbatim as `docs/work-registry/DEV-WO1-work-order.md`
(SHA-256 `56536e870994f9120009d7ad85cc5c464683be9398bcef54a2d7aa578bfdbffc`). It is registered in
`work-orders.json`. The matrix in §3 uses its exact DEV01–DEV16 IDs and wording. The earlier delivery numbered its
criteria from a reconstruction, which did not match.

| | |
|---|---|
| RULES-WO2 pause point | `79ef75e15da5ee085e5466f8552a68be61ea841c` (tree `6ab34dbf…`). Branch unchanged. The cp23 bundle (`5a3b495c…d3e`) re-verified: restored onto base `46ec828` in a fresh repository, commit and tree match, `fsck` clean. cp23 pack `7acf9f0f…bb21` unchanged. |
| Branch | `dev-wo1-automation`, a worktree based on `79ef75e`. **It depends on the unpublished RULES-WO2 branch**; a PR to main would carry RULES-WO2 (`work-orders.json` `dependencyNote`). |
| Final code commit | `4bbf8f1042bdab0c5274e2734485cdc313906dfe`, tree `8918d03d295febb88375e135cb1aba76919344be` |
| Delivery commit | Documentation and registry only, after `4bbf8f1`: this report, the saved work order, the registry updates and the superseded notice on the earlier report. The package lists these files as not executed. |
| Final acceptance run | `run-20261209T073556Z-c93ce5`, full-local, 120 selected: 115 passed, 2 unavailable, 3 pending Windows. 4.1 h of check time; the wall clock includes environment downtime. |
| Environment | Linux x64, Node 22.23.5, pnpm 9.15.9, PostgreSQL 16.15. Adaptation `offline-schema-engine`: the Prisma schema engine cannot be downloaded here (HTTP 403). |

## 2. What changed in this cleanup

**1. The original acceptance criteria are restored.** The work order (above) was found in the owner's Downloads folder.
ChatGPT was signed out in the browser, so the library link could not be opened.

**2. The five stale negative-control scripts are repaired** (`docs/devtools/control-maintenance-dev-wo1.md`). For each
control the record gives its original purpose, the approved WO2 change that moved its target, and the equivalent
protection now required. No assertion was weakened and no check removed. No game rule changed.

| Script | Approved WO2 change | Repair | Controls |
|---|---|---|---|
| M5-WO5 §152 | W2-C28 (cp19, `7f96da9`) | Same mutation inside the ARCANE_RANK arm. **M5-I157 is superseded for AUTHORITY_RANK rules**: replacement requirement tested by a new unit test plus controls §152c / §152d | 29 → 31 |
| M6-WO4 34 | W2-C25 2a (cp18, `8a282f2`) | Same defect at `metOnSomePath` | 37 |
| M6-WO5 14 | W2-G27 (cp20, `6511b78`) | Two exact-Release reads now exist: 14 (prepared request) + 14b (service fallback) | 33 → 34 |
| M6-WO7 43 | W2-G14 (cp14, `c3737e5`) | ACTIVE filter dropped from the typed-roster query | 68 |
| M6-WO8 14 | W2-G14 (`c3737e5`) | Typed roster `others` emptied | 36 |

- **Inventory.** 869 → **872** controls: `gates.json`, `ci.yml` `PROWESS_EXPECT_CONTROLS`, and
  `ci-gate-inventory.test.ts`.
- **Anchor audit.** A new dry mode, `PROWESS_CONTROLS_ANCHOR_AUDIT=1`, applies every mutation in memory. It showed
  exactly one stale mutation per script before the repair, and none after.
- **Where the W2-C28 test lives.** It sits in `packages/prowess-db/tests/unit`. A first placement under
  `packages/prowess-game/src` was refused by the M6-WO1 / M6-WO2 frozen-source gates (run `0e8548`, studio-unit,
  preserved).
- **Recorded, not closed here.** W2-C25's Authority-scoped path rule has no code-level mutation control; it belongs
  with RULES-WO2.

**3. Missing evidence is completed.**

- *Resource isolation (DEV06).* Locks lived in the per-checkout state home. Two clones or worktrees could therefore
  use `prowess_studio_test` or port 3100 at the same time. `db:*` and `port:*` locks now live in one machine-wide
  directory. A self-test with two checkouts and different state homes proves the exclusion; it fails under the
  previous behaviour. `doctor` shows each lock's scope.
- *Spaces / Unicode (DEV15).* A clone of the real repository at `/tmp/dépôt vérifié ✓/prowess studio`, with state
  home `état devtools` and machine locks `verrous machine`, ran run `ea67cb` on `5902f93`: install, generate, build,
  devtools self-tests, gate inventory, model-unit and guard refusal all PASSED, with the snapshot under the Unicode
  path. `package` wrote and verified a delivery in `/tmp/livraison ✓ essai/`. The fixtures already used such paths
  throughout.
- *Superseded evidence (DEV07).* `devtools supersede` records invalid evidence append-only beside the run, names the
  valid replacement, reports it, and never reuses it.
- *Packs.* `devtools pack compare` keeps archive SHA-256 values as file-integrity identities and compares normalized
  content separately.
- *Scope.* Every run report states whether the run was full-local or SELECTED ("NOT the acceptance profile").

## 3. Acceptance matrix (DEV01–DEV16, exact wording)

"Self-tests" means `scripts/devtools/test/*.test.mjs` (37 tests). CI runs them in the static job, and the
acceptance run ran them fresh. Hosted CI and Windows are **not** evidence for any row below; they are listed
separately in §4.

| ID | Required evidence (work order §11) | Result | Evidence |
|---|---|---|---|
| DEV01 | Checkpoint 23 remains recoverable; the automation branch's base and WO2 dependency are explicit. | **Met** | §1: cp23 bundle restored and verified on the base; pack checksum unchanged; `work-orders.json` `base` `79ef75e` and `dependencyNote`. |
| DEV02 | One documented CLI can plan, verify, report, resume and package using reused scripts. | **Met** | `pnpm devtools` (README). The checks are derived from `scripts/ci/gates.json`; the proofs and controls are the existing scripts; every `ci.yml` command is mapped (self-test). Real use this delivery: `plan`, `verify` (9 runs), `resume` (`fbd234` after an environment restart), `report`, `package`. |
| DEV03 | Failed child commands fail the run; all attempts and logs remain visible. | **Met** | Self-tests: failing child exits 1, its dependant is SKIPPED, the log is kept; a retry is a new attempt and the failure stays. Real: `0e8548` (studio-unit FAILED, kept); `5ea933` (5 control scripts FAILED, kept); `36891f` (demo upgrade + studio-unit FAILED, kept). |
| DEV04 | Interrupted checks are never reported as passed; cleanup/resume is demonstrated. | **Met** | Self-tests: SIGTERM of the whole tree → INTERRUPTED; crash with an orphan → resume refuses, then `--terminate-orphans`; the control harness restores on signal (exit 130). Real: during this delivery there were multiple environment restarts (the exact count is not established by the logs; three are recorded as resumes in run records `fbd234`, `822608` and `c93ce5`). Run `fbd234` was left RUNNING and resumed: the attempt became INTERRUPTED (cleanup uncertain), stale locks were released, the suite re-ran, 20/20 passed. Final run `c93ce5`: `controls:M6-WO10` attempt 1 INTERRUPTED by a restart mid-mutation, resumed, attempt 2 PASSED. A crash-resume of `822608` exposed retried attempts colliding with earlier evidence; this is fixed, preserved under `_attempts/` and self-tested. |
| DEV05 | Changed source/input/recipe identity or missing evidence prevents stale result reuse. | **Met** | Self-tests: stale input, changed recipe, missing or altered log, new commit, superseded evidence each refuse reuse. Real: run `b24cd1` (`--commit 4bbf8f1`, abbreviated, recorded as the full SHA) reused 5 checks from `c93ce5`; prep was refused ("build output belongs to another run"). The reuse attempt `4a371b` exposed the abbreviated-commit defect, which was fixed in `4bbf8f1`. |
| DEV06 | Negative controls and database checks cannot corrupt or race the developer checkout/shared test resources. | **Met (local)** | Controls run only in the snapshot; the developer checkout is never mutated (self-test); a dirty snapshot fails and is restored (self-test). Database checks lock `db:prowess_studio_test` machine-wide (new; two-checkout self-test) or use their own `*_test` databases through the existing guard (`db:guard-refusal` passes). Real: a second run on a held snapshot was refused with the holder named. A restart killed a control mid-mutation: the mutation stayed in the **snapshot**, the developer checkout was clean, resume refused the dirty snapshot, and `--restore-snapshot` restored it (recorded in `c93ce5`). |
| DEV07 | Evidence names exact commits, environments and selected/full test scope without misattribution. | **Met** | `run.json` records commit, tree, recipes, inputs, toolchain, PostgreSQL and adaptations; every report has a Scope line. The earlier misattribution is corrected (§6) and recorded with `supersede` on runs `30c877` and `36891f`. |
| DEV08 | Existing required gates remain mandatory; hosted/Windows requirements stay pending until actually run. | **Met (local); hosted and Windows pending** | Full-local includes all 49 gates, all 31 control scripts (872 controls), 9 suites (10 shards), proofs and the complete Playwright suite. Windows jobs are PENDING_WINDOWS, hosted CI is pending, and the two schema-engine checks are UNAVAILABLE; none is replaced by an offline substitute (§4). |
| DEV09 | Generated WO2 accounting reproduces checkpoint-23 totals and keeps all unresolved categories distinct. | **Met** | `status --work-order RULES-WO2`: B3 2,122 resolved of 5,196. POPULATED 1281 · REFERENCE_ONLY 739 · DUPLICATE 55 · RULED 31 · TABLE_JUDGMENT 16 · UNIMPLEMENTED 2173 · UNRESOLVED_CANON 425 · APPLICATION_GAP 292 · PROVISIONAL_REFERENCE_ONLY 124 · PROVISIONAL_DUPLICATE 47 · UNIMPLEMENTED_LATER_BATCH 13. Every batch and category agrees with `entry-summary.json`; also reproduced on a fresh clone. |
| DEV10 | Registry validation catches duplicate IDs, missing dependencies and cycles. | **Met** | Self-tests seed each defect, plus dangling decisions and entries, missing files and unknown checks. Real registry: valid. |
| DEV11 | Pilot generation is deterministic, uses existing contracts and rejects unresolved/invalid input. | **Met** | Self-tests: identical bytes for any record order; validation through the existing stored-definition reader; refusals for duplicate keys, unsupported fields, missing or excessive discounts, UNRESOLVED records without a decision, conflicting identifiers, output inside `content/`, and overwriting. |
| DEV12 | Independently specified scenarios confirm existing pilot mechanics and refusal behavior. | **Met** | The source values are written in the test independently of the generator and must hold for both the shipped and the generated records; "Cannot Move This Turn" stays held on M5-SC-043. |
| DEV13 | No new rule content, gameplay ruling, published Release or live-workspace state changes. | **Met** | `git diff 79ef75e 4bbf8f1`: no change under `content/`, `docs/content/`, any package or app source, the Prisma schema or migrations. The only package changes are three test files. Proof databases are disposable `*_test`. The live workspace was never written. |
| DEV14 | Delivery files are uniquely named, checksummed and recoverable at the reported commit/tree. | **Met** | Package `dev-wo1-<delivery head>` (§5): `SHA256SUMS`, `manifest.json`, recovery verified automatically. The earlier delivery `dev-wo1-f7ce8df` is untouched and the package refuses to overwrite a different delivery. |
| DEV15 | Paths with spaces/Unicode work in tests; actual platform coverage and limitations are stated. | **Met (Linux)** | Fixtures use `dépôt avec espaces`, `état devtools`, `contrôles`, `verrous partagés ü`; the real-repository run and package used Unicode paths (§2). **Platform:** Linux only. The code uses argument vectors and `taskkill /T` on Windows, but Windows was **not executed**. |
| DEV16 | A developer following the README can run the workflow without hidden session state. | **Met** | A fresh repository holding only the base plus this delivery's bundle ran `pnpm install`, `doctor`, `status` and `registry validate` under `env -i` (HOME/PATH only) with a fresh state home: the result is delivered beside the package as `fresh-clone-<delivery head>.md`. It is run after the delivery commit because it uses that commit's bundle. |

## 4. Pending and unavailable (not counted above)

| Item | State | Why |
|---|---|---|
| Hosted CI on `4bbf8f1` | **PENDING_HOSTED** | GitHub authorization was not retried (owner instruction). No hosted run exists for this branch. |
| `windows:package`, `windows:installed`, `windows:upgrade` | **PENDING_WINDOWS** | Needs a Windows runner. Nothing was inferred from Linux. |
| devtools on native Windows | **not executed** | Self-tests have only run on Linux. |
| `db:schema-drift`, `db:guard-reset` | **UNAVAILABLE** | Need the Prisma schema engine (download refused here). The offline migration stand-in is **not** counted as either check. |

## 5. Final acceptance run and package

| Group | Checks | Result | Check time |
|---|---|---|---|
| prep (install, prisma generate, build) | 3 | 3 passed | 0.5 min |
| devtools self-tests (37) | 1 | passed | 0.9 min |
| database (validate, migrate, guard refusal / reset, schema drift) | 5 | 3 passed, **2 UNAVAILABLE** | 0.2 min |
| static (lint, architecture, typecheck, gate inventory, harness self-test, desktop tests / controls) | 7 | 7 passed | 1.8 min |
| proofs (DIST-WO2, PRE-M7-WO1, M7-WO1, RULES-WO1 transfer; RULES-WO2 pack, upgrade, demo upgrade) | 7 | 7 passed | 49.1 min |
| browser: production build, DIST-WO2 journey, **complete** Playwright suite (133 passed), M6-WO12 evidence | 4 | 4 passed | 31.5 min |
| suites (7 unit, db-integration ×2, studio integration) | 10 | 10 passed | 47.8 min |
| gates | 49 | 49 passed | — |
| control scripts (872 controls, counts enforced) | 31 | 31 passed | 113.3 min |
| Windows package / installed / upgrade | 3 | **PENDING_WINDOWS** | — |

- **Fresh vs. reused.** Every check in `c93ce5` was executed fresh on `4bbf8f1`; none was reused.
- **Attempt history.** `controls:M6-WO10` has two attempts:
  - Attempt 1 is INTERRUPTED with cleanup uncertain: the environment restarted mid-mutation.
  - On resume, the runner refused the dirty snapshot (`PlayWorkspace.tsx` left mutated, in the snapshot only).
  - It was resumed with `--restore-snapshot` (recorded), and attempt 2 PASSED (52/52 caught and restored).
- **Repaired scripts.** M5-WO5 31/31, M6-WO4 37/37, M6-WO5 34/34, M6-WO7 68/68, M6-WO8 36/36.

**Runs in this cleanup (all preserved).**

| Run | Commit | Profile | Outcome |
|---|---|---|---|
| `0e8548` | `6e57c3d` | selected (5 controls) | INTERRUPTED after studio-unit FAILED: test file in the frozen M5 set |
| `fbd234` | `0efa286` | selected (5 controls) | PASSED 20/20, after a crash and resume (game-unit attempt 1 INTERRUPTED) |
| `822608` | `13e41cd` | full-local | INTERRUPTED: crash during the pack proof; on resume, attempt 2 FAILED (EEXIST on attempt 1's evidence), fixed in `017750f` |
| `00dd75` | `017750f` | full-local | INTERRUPTED: started before PostgreSQL was back, so 15 checks UNAVAILABLE and 56 BLOCKED; never acceptance |
| `e381f4` | `017750f` | full-local | 115 passed, INCOMPLETE (2 unavailable, 3 Windows). Superseded as acceptance by `c93ce5` after a further code fix |
| `4a371b` | `017750f` | selected | INTERRUPTED; exposed the abbreviated-commit defect, fixed in `4bbf8f1` |
| **`c93ce5`** | **`4bbf8f1`** | **full-local** | **115 passed, 0 failed; INCOMPLETE (2 unavailable, 3 Windows). The acceptance run** |
| `b24cd1` | `4bbf8f1` | selected | PASSED; 5 REUSED from `c93ce5` |

The Unicode-path run `ea67cb` used a separate clone and state home and PASSED. Its record is kept with the delivery evidence.

**Package.** `dev-wo1-<delivery head>`: bundle `46ec828..dev-wo1-automation`, which includes the RULES-WO2 history so it restores
from main alone. The recovery results are in the package's `recovery.md`, `SHA256SUMS` and `manifest.json`, created after this commit. The earlier delivery `dev-wo1-f7ce8df` is unchanged.

**Packs.** The cp23 candidate pack and this run's pack are different files with equivalent content:

```
A: <cp23 evidence>/prowess-core-candidate.prowesspack
   archive sha256 7acf9f0f5a55477b8ed3d3e28e4c503a926868eda09bac8d84e2e46a58b5bb21 (file integrity) · members 11 · normalized content df126a4792650503c4349511aee00d0b060e30cf606d9c51f1db92595a60fd46
B: <state>/runs/run-20261209T073556Z-c93ce5/artifacts/rules-wo2-pack/prowess-core-candidate.prowesspack
   archive sha256 f151a6a1164fec7116fdc3f498f5ffaf26d06e9da6099ae777a98f6c0809ebc6 (file integrity) · members 11 · normalized content df126a4792650503c4349511aee00d0b060e30cf606d9c51f1db92595a60fd46
Archives: different files · content: EQUIVALENT (same records, values and references up to generated IDs, times and derived hashes)
Masked: createdAt=<time>, manifestHash=<hash>, publishedAt=<time>, updatedAt=<time>
```

## 6. Corrections to delivery `dev-wo1-f7ce8df` (preserved unchanged)

- **DEV numbering.** Its DEV01–DEV16 were reconstructed and do not match the work order. Use §3.
- **Wrong attribution.** It said the *demo upgrade* proof "passed" in run `36891f` on the wrong migration chain. That
  is wrong. The **upgrade** proof (`proof:rules-wo2-upgrade`) passed invalidly, in runs `30c877` and `36891f`: the
  migration stand-in ignored its checkout argument, so the released-build database got the current chain. The demo
  upgrade *failed* in both runs, which is how the defect was found.
  - Both upgrade passes are recorded as **SUPERSEDED** (`supersessions.json` beside each run).
  - Valid replacement: run `5ea933` on `ce47aeb`, after the stand-in was fixed, and again in `run-20261209T073556Z-c93ce5`.
  - cp23's own manual upgrade proof used a stand-in that honoured the checkout, so it is unaffected.
- **Pack checksums.** It said the pack proof is "not byte-reproducible; compare the content digest". Archive
  checksums remain file-integrity identities. Equivalence is now a separate normalized comparison (`pack compare`,
  §5). The manifest's own `contentDigest` also changes between databases, so it is not an equivalence measure either.
- **Controls.** It left the five stale control scripts unrepaired. They are repaired here (§2).

## 7. Old and new workflow

- **Manual steps removed.** The session-local helper scripts are replaced by recipes and named inputs.
- **Repeated work avoided.**
  - Valid evidence is reused, and invalid evidence never is.
  - An interrupted run resumes rather than restarting.
  - An anchor audit finds every stale control mutation in seconds, where previously each defect surfaced one per
    full run.
- **Measured.** cp23's manual selection took 1 h 47 min and covered 2 of 31 control scripts. This delivery's
  full-local run took 4.1 h of check time and covered all of them. No percentage is claimed.

## 8. Optional improvements (outside DEV-WO1)

- Run control scripts in parallel, each in its own snapshot copy.
- Commit-scope the `fs:build-output` lock. It is per state home and serializes builds of different snapshots.
- Write suite reports outside the snapshot so suites can be reused across runs.
- Add a Windows devtools self-test job in CI.
- Cache the schema engine for offline drift and reset checks.
- Add a W2-C25 code-level control (recorded for RULES-WO2).

## 9. RULES-WO2 resume point

- **Resume from.** Branch `rules-wo2-content-population` at `79ef75e` (checkpoint 23).
- **Bringing in DEV-WO1.** After the owner accepts this handoff, fast-forward to `dev-wo1-automation`, which descends
  from `79ef75e` and includes the control repairs that full-local needs.
- **Checkpoint 24 scope (registry proposal).** `RW2-B3-MANEUVER-CONDITIONS`, `RW2-W2-G33-CONTRACT` and
  `RW2-W2-G29-NEXT-KINDS`. `RW2-STALE-CONTROL-ANCHORS` is closed by this delivery.

```sh
pnpm devtools doctor
pnpm devtools status --work-order RULES-WO2
pnpm devtools registry validate
pnpm devtools plan   --work-order RULES-WO2 --profile focused
pnpm devtools verify --work-order RULES-WO2 --profile focused         # while working (SELECTED scope)
pnpm devtools verify --work-order RULES-WO2 --profile full-local      # before delivery
pnpm devtools resume --run <run-id>                                    # after any interruption
pnpm devtools package --run <run-id> --out <delivery-dir> --pack <pack> --pack-origin "<how>"
pnpm devtools pack compare <previous.prowesspack> <new.prowesspack>
```
