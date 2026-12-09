> **SUPERSEDED by `docs/reports/dev-wo1-acceptance.md`.** Kept as delivered in `dev-wo1-f7ce8df` (that package is
> unchanged). Known errors, corrected there (§6): its DEV01–DEV16 numbering was reconstructed and does not match the
> work order (`docs/work-registry/DEV-WO1-work-order.md`); it attributed the invalid pass to the *demo upgrade* proof —
> the invalid passes were the **upgrade** proof's, in runs `30c877` and `36891f` (now recorded as superseded); and it
> left the five stale control scripts unrepaired.

# DEV-WO1 — Development automation: verification report

**Status: delivered locally, not complete.** The four stages (A–D) are built and their own checks pass. The full-local
acceptance run on the final code commit has **5 failures**. All five are negative-control scripts from earlier
milestones whose mutation anchors went stale during RULES-WO2. The failures existed before DEV-WO1 and are handed to
RULES-WO2. Hosted CI and Windows have not run. Nothing was merged, and RULES-WO2 was not resumed.

## 1. Identity

| | |
|---|---|
| RULES-WO2 pause point | checkpoint 23, head `79ef75e15da5ee085e5466f8552a68be61ea841c` (tree `6ab34dbf…`); preserved base `46ec828b582ff08c408be47c287b9ac978635224` (ancestor verified); cp23 bundle and pack checksums re-verified; no later checkpoint exists |
| DEV-WO1 branch | `dev-wo1-automation`, a separate worktree based on `79ef75e` |
| **Dependency** | The branch is based on the **unpublished** RULES-WO2 branch, not on main. A pull request to main would also carry all of unfinished RULES-WO2 (see `docs/work-registry/work-orders.json`). |
| Final code commit | `ce47aeb4fa335782871f032cc32f573ee47ce163`, tree `47aa42aaf30bdf370cbe3428103f2831a4d8c98f` |
| Delivery commit | This report plus the registry updates. Documentation only, after `ce47aeb`; the package lists them as not executed. |
| Acceptance run | `run-20261208T053617Z-5ea933`: full-local, 120 checks selected, 4 h 13 min wall time |
| Recipes | `scripts/devtools/recipes.json` v1, sha256 `4189165f…`; `gates.json` `c49bdafe…` |
| Environment | Linux x64, Node 22.23.5, pnpm 9.15.9, PostgreSQL 16; adaptation `offline-schema-engine` (see §4) |

## 2. What is automated, and the commands

```sh
pnpm devtools doctor                                   # machine capabilities; installs and changes nothing
pnpm devtools status --work-order RULES-WO2            # progress from tracked records; runs no tests
pnpm devtools registry validate                        # duplicates, dangling references, missing files, cycles
pnpm devtools plan   --work-order <WO> --profile focused|full-local
pnpm devtools verify --work-order <WO> --profile focused|full-local [--reuse-from <run>] [--check a,b]
pnpm devtools resume --run <run> [--terminate-orphans] [--restore-snapshot]
pnpm devtools runs | report --run <run> | unlock --stale
pnpm devtools content check|generate --batch <reviewed.json> [--out <staging>]
pnpm devtools package --run <run> --out <dir> [--base <rev>] [--pack <file> --pack-origin "<how>"]
```

Exit codes: 0 passed · 1 failed · 2 refused or usage error · 3 incomplete · 130 interrupted. Every command accepts `--json`.

**Each command replaces these manual steps:**

| Command | Manual steps it replaces |
|---|---|
| `doctor` | Ad-hoc checks of the toolchain, database and inputs |
| `status` | Hand-maintained accounting in each checkpoint report |
| `plan` / `verify` | Session-local shell scripts and selected command lists |
| `resume` | Re-running everything after an interruption, or trusting partial logs |
| `package` | Hand-assembled bundle, checksums and recovery notes |
| `content` | The pilot only: generating stored Definitions from reviewed records |

The checks come from what already exists. All 9 suites, 49 gates and 31 control scripts are **derived** from
`scripts/ci/gates.json`. About 24 hand-written recipes wrap the existing proofs, browser tests and guarded database
checks. Every `ci.yml` command is mapped (0 unmapped, enforced by a test). See `docs/devtools/README.md` and
`docs/devtools/automation-inventory.md`.

## 3. Acceptance run on `ce47aeb`

| Group | Checks | Result | Time |
|---|---|---|---|
| prep (install, prisma generate, package build) | 3 | 3 passed | 29 s |
| devtools self-tests (29 tests) | 1 | passed | 48 s |
| database (validate, migrate test DB, guard refusal / reset, schema drift) | 5 | 3 passed, **2 unavailable** | 18 s |
| static (lint, architecture, typecheck, gate inventory, control-harness self-test, desktop tests / controls) | 7 | 7 passed | 149 s |
| proofs (DIST-WO2, PRE-M7-WO1, M7-WO1, RULES-WO1 transfer; RULES-WO2 pack, upgrade, demo upgrade) | 7 | 7 passed | 50 min |
| browser: production build, DIST-WO2 journey, **complete** Playwright suite (133 tests), M6-WO12 evidence | 4 | 4 passed | 32 min |
| suites (model, ui, import, rules, db, game, studio unit; db-integration ×2; studio integration) | 10 | 10 passed | 52 min |
| gates | 49 | 49 passed | — |
| control scripts | 31 | 26 passed, **5 failed** | 1 h 55 min |
| Windows package / installed / upgrade | 3 | **pending (Windows)** | — |

**The 5 failures are pre-existing.** These control scripts stop at their first mutation anchor that no longer matches
the code:

| Control script | Stale anchor (abridged) | Anchor changed by |
|---|---|---|
| M5-WO5 | `.capacity : martialRow.conditionCapacity;` in `construction/legality.ts` | `7f96da9` (RULES-WO2 cp19) |
| M6-WO4 | `requirements.every((r) => r.satisfied === true) ? "ELIGIBLE" : "INELIGIBLE"` | `8a282f2` (cp18) |
| M6-WO5 | `const state = await loadEquippedCharacter(id);` | `8bdab90` / `52930ff` |
| M6-WO7 | `count({ where: { characterId, status: "ACTIVE", id: { not: abilityId } } })` | `c3737e5` (cp14) |
| M6-WO8 | scoped site `finalizeSignatureSpell: usedSlots` | `ea2ac12` / `c3737e5` |

- **Not caused by DEV-WO1.** DEV-WO1 changed no file these anchors read. Its only change under `packages/` and `apps/`
  is one unit-test mock.
- **Never noticed before.** Checkpoints 14–23 ran only selected control scripts, and the branch has never had hosted
  CI.
- **Not fixed here, by design.** Retargeting a control means judging what each RULES-WO2 change meant. I tried and
  reverted one retarget so as not to make that judgement inside DEV-WO1.
- **Handed to RULES-WO2.** They are registered as `RW2-STALE-CONTROL-ANCHORS`, the first task proposed for
  checkpoint 24.
- **More may be stale.** Each script stops at its first stale anchor, so later anchors in the same five scripts have
  not been checked.

**Unavailable checks.** `db:schema-drift` and `db:guard-reset` need the Prisma schema engine. This environment cannot
download it (HTTP 403 from the proxy).

## 4. Requirement evidence (DEV01–DEV16)

The numbering follows the order of the work order's requirements. "Self-test" means
`scripts/devtools/test/*.test.mjs` (29 tests). CI runs them in the static job, and the acceptance run ran them too.

| # | Requirement | Status | Evidence |
|---|---|---|---|
| DEV01 | Checkpoint identities verified; worktree created; base and unpublished-branch dependency recorded | **Met** | §1; `work-orders.json` (`base`, `dependencyNote`) |
| DEV02 | Inventory of the existing automation | **Met** | `docs/devtools/automation-inventory.md`: every script, gate, proof, control and CI job, with 5 findings (all fixed) |
| DEV03 | `doctor` | **Met** | Reports platform, repository identity, toolchain, PostgreSQL (version, sessions, test databases), schema engine, browsers, Windows tooling, inputs, locks, disk and adaptations. Run as the first step of every snapshot. |
| DEV04 | `status` | **Met** | Recomputed from the ledger. Explicit-marker classification of the decision registers; unblocked work listed. |
| DEV05 | `plan` (focused / full-local) | **Met** | Impact globs, plus unknown impact broadening to every suite and gate (self-test). Unavailable, blocked and pending checks are labelled before anything runs. |
| DEV06 | `verify` with recipes that reuse the existing automation | **Met (local)** | Derived from `gates.json` and `ci.yml`, with a coverage test. Acceptance run in §3. |
| DEV07 | Versioned recipes; isolated fixed-snapshot runner | **Met** | Recipes v1, validated: unknown fields or placeholders, dangling needs, cycles and exclusivity are refused. Every run uses a git worktree at the commit; the tree is recorded before and after each check; a dirty snapshot fails and is restored; the developer checkout is untouched (self-tests). |
| DEV08 | Evidence records | **Met** | `run.json` (`prowess-devtools-run/1`): fingerprints, steps, process groups, hashed logs and artifacts, scrubbed variable names. Attempts are append-only. |
| DEV09 | Failure and interruption handling | **Met** | Self-tests: failing child, retry, SIGTERM of the whole tree, and control-harness restoration on signal (exit 130). Real runs: the shell timeout interrupted `run-20261208T095148Z-70f11b` and an earlier full run (`f77a04`); both were recorded as INTERRUPTED, never PASSED. |
| DEV10 | Conservative resume; stale reuse prevented | **Met** | Self-tests: orphan refusal and then `--terminate-orphans`; stale inputs, recipe change, missing or altered log, and a new commit all refuse reuse. Real reuse in `run-…70f11b`: 3 checks were reused from the acceptance run, and the suites re-ran because they write build output. |
| DEV11 | Work registry with validation | **Met** | `registry validate`: duplicates, dangling items / decisions / entries, missing files, unknown checks, cycles (self-tests seed each one). Real registry: valid. |
| DEV12 | Reproduce B3 2,122 of 5,196 and every category total | **Met** | POPULATED 1281, REFERENCE_ONLY 739, DUPLICATE 55, RULED 31, TABLE_JUDGMENT 16, UNIMPLEMENTED 2173, UNRESOLVED_CANON 425, APPLICATION_GAP 292, PROVISIONAL_REFERENCE_ONLY 124, PROVISIONAL_DUPLICATE 47, LATER 13. Every batch agrees with `entry-summary.json`. |
| DEV13 | Deterministic Maneuver Condition pilot; existing records only; independent scenarios | **Met** | 4 shipped Conditions regenerated identically; "Cannot Move This Turn" held on M5-SC-043. Byte-identical output for any record order. Refusals, stored-definition reader validation and independent source-value scenarios are covered by self-tests. No content file changed. |
| DEV14 | Handoff package with bundle and verified recovery | **Met** | `package` output, delivered with this report (§7). An empty repository refuses the bundle. A base-only repository verifies, fetches, matches commit and tree, and passes `fsck`. A different earlier delivery is never overwritten. |
| DEV15 | README; no hidden state | **Met** | `docs/devtools/README.md`. Session helper scripts are replaced by recipes; the developer's environment is scrubbed. Demonstrated on a fresh clone from the bundle (§7). |
| DEV16 | Affected checks and full-local on the final code commit | **Not met (5 pre-existing failures)** | §3. Hosted CI: **pending** (DEV-HOSTED-CI; GitHub authorization was not retried). Windows: **pending** (DEV-WINDOWS). The Windows jobs are PENDING_WINDOWS, and the devtools code has not been run on Windows. |

## 5. Defects found while proving the workflow

- **db-unit failure in a clean environment.** `rules-wo2-sheet-request.test.ts` imported a client that needs
  `DATABASE_URL`, which the CI unit job does not set. Fixed with a module mock. cp23's manual run also recorded
  `unit-db` exit 1.
- **Proof scripts ignored the migration hook.** Four proof scripts ignored `PROWESS_MIGRATE_SCRIPT`. Fixed with the
  same optional branch the RULES-WO2 proofs use.
- **Demo upgrade proof migrated the wrong chain.** It needs the commit's production build first (now a recipe
  dependency). The offline migration stand-in also applied the current chain to the 0.1.0 checkout, so that proof
  "passed" in run `36891f` on the wrong chain; it is void. Fixed and tested in `ce47aeb`. Passed in the acceptance run.
- **Production build environment.** The build lacked the e2e job's environment; it now has it.
- **Private path in documentation.** The existing M3-I19 guard caught a private absolute path in the inventory doc.
  Removed.
- **Controls interrupted mid-mutation.** The control harness did not restore files when interrupted. It now restores
  them and exits 130.
- **Stale control anchors.** The five pre-existing RULES-WO2 anchor failures in §3, not fixed.
- **Pack proof is not byte-reproducible.** It produces a different archive digest each run for the same content
  (cp23 `7acf9f0f…`; local runs differ). Compare pack contents, not archive checksums. Not changed.

## 6. Old and new workflow

No percentage is claimed. The measurements are:

**Before: checkpoint 23 (manual).**

- **How it ran.** One session-local script ran a chosen list: build, lint, typecheck, three unit suites, both
  integration suites, two browser groups (selected), three proofs, one transfer and two control scripts.
- **Time.** 1 h 47 min.
- **Result.** Its log records `unit-db` exit 1 and `ctl-rules-wo2` exit 1. It did not run the other 29 control scripts, the 49 gates against complete reports, or the complete Playwright suite.
- **Recovery.** Re-run by hand.

**After: one command.**

- **How it runs.** `pnpm devtools verify --profile full-local` runs every applicable local check, in an isolated
  snapshot, with evidence.
- **Time.** 4 h 13 min.
- **Scope.** It covers all 31 control scripts, all 49 gates and the complete browser suite. That added coverage is
  why it found the five stale anchors.
- **Recovery.** An interrupted run is recorded and can be resumed without trusting stale results. Unchanged evidence
  is reused; the reuse demo ran its 3 reused checks in seconds.

**Where the time goes.** The long steps are the same as before: the pack proof (41 min), the Playwright suite
(27 min), db-integration (29 min) and the control scripts (1 h 55 min, run one at a time because each mutates the
snapshot). The new workflow also adds about 1 min of setup per run. For day-to-day work, `focused` selects by impact;
`full-local` is for acceptance.

## 7. Package and recovery

`pnpm devtools package --run run-20261208T053617Z-5ea933 --base 46ec828b582f… --branch dev-wo1-automation`.

- **Contents.** `verification-report.md`, `run-manifest.json`, `capability-summary.md`, `changes.md`,
  `evidence.tar.gz` and a bundle `46ec828..dev-wo1-automation`. The bundle holds RULES-WO2 cp1–23 too, so it can be
  restored from main alone.
- **Recovery.** `recovery.md`, `SHA256SUMS` and `manifest.json`. Recovery was verified automatically. A fresh clone
  from the bundle ran `pnpm install`, `pnpm devtools doctor` and `pnpm devtools status --work-order RULES-WO2`, with
  no session state, and reproduced B3 2,122 / 5,196.
- **No pack.** No content changed.

## 8. Optional improvements (outside this work order)

- Run independent control scripts in parallel, each in its own snapshot copy (the largest time saving).
- Make the pack proof byte-reproducible (fixed archive timestamps and order) so archive checksums can be compared.
- Let suites write reports outside the snapshot so they can be reused across runs.
- A Windows self-test job in CI for the devtools code.
- Have each control script report all of its stale anchors, not just the first.
- A schema-engine cache so drift and reset checks can run offline.

## 9. RULES-WO2 resume point

- **Resume from.** Branch `rules-wo2-content-population` at `79ef75e` (checkpoint 23), unchanged by DEV-WO1. Bring in
  the DEV-WO1 commits (fast-forward from `79ef75e`, since `dev-wo1-automation` descends from it) only after the owner
  accepts them.
- **Checkpoint 24 scope (proposed in the registry).**
  - `RW2-STALE-CONTROL-ANCHORS` first.
  - Then `RW2-B3-MANEUVER-CONDITIONS`, `RW2-W2-G33-CONTRACT` and `RW2-W2-G29-NEXT-KINDS`.

```sh
pnpm devtools doctor
pnpm devtools status --work-order RULES-WO2
pnpm devtools registry validate
pnpm devtools plan   --work-order RULES-WO2 --profile focused
pnpm devtools verify --work-order RULES-WO2 --profile focused        # while working
pnpm devtools verify --work-order RULES-WO2 --profile full-local     # before the checkpoint delivery
pnpm devtools package --run <run> --out <delivery-dir> --pack <pack> --pack-origin "<how>"
```

Not done: merge, publication, a RULES-WO2 resume, RULES-WO3, M7-WO2, or any change to frozen M4.
