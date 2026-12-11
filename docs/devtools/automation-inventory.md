# DEV-WO1 — Inventory of existing automation (stage A)

Base: RULES-WO2 checkpoint 23, delivery head `79ef75e15da5ee085e5466f8552a68be61ea841c` (tree `6ab34dbf…`), on top of
released `46ec828b582ff08c408be47c287b9ac978635224`. Verified before work began: the head and baseline exist, the
baseline is an ancestor of the head; `rules-wo2-79ef75e.bundle` SHA-256 `5a3b495c…d3e` and the candidate pack
`prowess-core-candidate-cp23-4e40945.prowesspack` SHA-256 `7acf9f0f…bb21` match their recorded checksums. No newer local
checkpoint existed (no commits after `79ef75e` on any local branch).

## Toolchain actually required (from the repository)

| Item | Requirement | Source |
|---|---|---|
| Node.js | `>=20.0.0` (`engine-strict=true`); CI and local runs use Node 22 | `package.json` `engines`, `.npmrc`, `ci.yml` `node-version: "22"` |
| pnpm | exactly `9.15.9` | `package.json` `packageManager` |
| PostgreSQL | 16, local `prowess_studio_test` (and `prowess_studio_dev` for development) | `README.md`, `ci.yml` services |
| Prisma | 7.10.0 (`prisma` CLI + generated client in `packages/prowess-db/generated/`) | `packages/prowess-db` |
| Playwright | `@playwright/test` 1.63.0 with Chromium | `apps/studio` |
| Windows | `pwsh`, NSIS 3.12.0 (CI `windows-*` jobs only) | `ci.yml` |

## Scripts

Legend — **Effect**: R read-only, M mutating. **Parallel**: whether two copies (or a copy and another suite) can run at
the same time safely.

| Script | Purpose | Inputs | Outputs / side effects | Platform | Parallel | Reuse in DEV-WO1 |
|---|---|---|---|---|---|---|
| root `package.json` scripts (`build`, `lint`, `typecheck`, `test:*`, `db:*`) | workspace commands | — | build output (ignored paths); `db:*` touch the database named by `.env.*` | all | build/lint/typecheck yes; `db:*` no | recipe steps (`prep:*`, `static:*`, `db:*`) |
| `scripts/ci/gates.json` + `gate-inventory.mjs` | permanent gate inventory (49 gates, 9 suites, 20 checks) and its machine check against `ci.yml` | — | R | all | yes | **source of derived recipes**: every suite, gate, control script and non-vitest check |
| `scripts/ci/collect-reports.mjs` | moves a suite's vitest JSON report out of the tree into `$PROWESS_REPORTS_DIR` with its commit | report in the package dir | M (moves the report) | all | per suite | second step of every `suite:*` recipe, reports dir per run |
| `scripts/ci/verify-gate.mjs` | verifies a gate from the authoritative suite reports | `$PROWESS_REPORTS_DIR` | R | all | yes | `gate:*` recipes |
| `scripts/ci/verify-browser-evidence.mjs` | M6-WO12 browser evidence from the Playwright JSON report | `playwright-report/results.json` | R | all | yes | `e2e:m6-wo12-browser-evidence` |
| `scripts/lib/control-harness.mjs` (+ `.selftest.mjs`) | shared negative / mutation control harness | control definitions | **M: edits real source**, restores in `finally`, whole-tree check | all | **no** | `controls:*` run only in a run's snapshot. **Fixed:** it now restores on SIGINT/SIGTERM/SIGHUP and exits 130 (before, a termination left the mutation on disk) |
| `scripts/*-negative-controls.mjs` (31 scripts, one per gate with controls) | each gate's controls | — | M (source) | all | no | `controls:<GATE>` with `PROWESS_EXPECT_CONTROLS` = inventory count |
| `scripts/content/prepare-core-playtest.ts` | prepares **and publishes** the candidate Release through the services | `content/core-playtest/candidate.json`, a `*_test` `DATABASE_URL` | **M: approves and publishes a Release** in that database | all | no (per DB) | only inside `proof:rules-wo2-pack` / the e2e world (disposable DBs). `plan`, `status`, `content check` never call it |
| `scripts/content/rules-wo2-entries.mjs` | entry-level ledger from the parsed source + entry reviews | `structure.json` (private, never committed), reviews | writes `entry-ledger.csv`, `entry-summary.json`, `section-status.csv` | all | yes | not run by devtools (needs the private source); its committed outputs are the authority `status` reads |
| `scripts/content/rules-wo2-ledger.mjs` | first-pass section ledger | `structure.json`, existing list | writes the source ledger | all | yes | authority for section dispositions (read only) |
| `scripts/content/rules-wo2-existing.ts` | lists shipped Definitions with source locators | built packages | writes one JSON | all | yes | input of the ledger (not run) |
| `scripts/content/rules-wo2-weapons.mjs` | weapon reconciliation report | `structure.json` | writes one JSON | all | yes | not run (private source) |
| `scripts/distribution/verify-rules-wo2-pack.mjs` | candidate pack: prepare, replay, export, install, refusal, restart, backup/restore | disposable DBs from `DATABASE_URL`; optional `PROWESS_MIGRATE_SCRIPT` | M (creates/drops its own `*_test` DBs); writes the pack + evidence to `PROWESS_RW2_EVIDENCE_DIR` | Linux/macOS (bash hook) | DB names are unique per run | `proof:rules-wo2-pack` (pack is an artifact) |
| `scripts/distribution/verify-rules-wo2-upgrade.mjs`, `verify-rules-wo2-demo-upgrade.mjs` | upgrade from the released build / released Demo | prepared released checkouts and files (`PROWESS_PREVIOUS_BUILD_DIR`, Demo files) | M (disposable DBs, servers on ports) | Linux | no | `proof:rules-wo2-upgrade`, `proof:rules-wo2-demo-upgrade` — UNAVAILABLE unless the inputs are provided |
| `scripts/distribution/verify-dist-wo2-transfer.mjs`, `verify-pre-m7-wo1-transfer.mjs`, `verify-m7-wo1-encounter-restore.mjs`, `verify-rules-wo1-transfer.mjs` | transfer / restart / restore proofs | disposable DBs | M (own `*_test` DBs) | Linux/macOS | unique names | `proof:*`. **Fixed:** none of the four honoured `PROWESS_MIGRATE_SCRIPT` (earlier checkpoints ran patched copies of one and skipped the others locally); they now accept the same optional hook as the RULES-WO2 proofs |
| `scripts/distribution/rules-wo2-e2e-world.mjs` | workspace behind `rules-wo2-spells.spec.ts` | disposable DBs | M | Linux/macOS | no | used by the Playwright suite |
| `scripts/distribution/desktop/*` (+ `negative-controls.mjs`) | desktop boundary tests and controls | — | M (controls) | all | no | `static:desktop-tests`, `static:desktop-controls` |
| `scripts/distribution/*.ps1`, `build-windows-installer.ps1` | Windows packaging, installed and upgrade proofs | Windows runner | M | **Windows only** | — | `windows:*` — always PENDING off Windows |
| `packages/prowess-db/scripts/reset-test-db.mjs` (`pnpm db:reset:test`) | the only vetted reset; safety guard (loopback host, `_test` name, explicit permission) | `.env.test` | M (resets `prowess_studio_test`) | all | no | `db:guard-reset`; the guard module is reused by `scripts/devtools/migrate-test-db.mjs` |
| `.github/workflows/ci.yml` | hosted Tier 1–3 jobs | — | hosted | Linux + Windows | — | every `run:` command is mapped to a recipe or listed as CI setup (`ciCoverage` test) |

## Findings fixed while integrating (concrete defects only)

1. **Control interruption left mutations behind.** `control-harness.mjs` had no signal handling. Fixed (restores, exits 130); proven by `scripts/devtools/test/controls.test.mjs`.
2. **Four proof scripts ignored `PROWESS_MIGRATE_SCRIPT`** (DIST-WO2, PRE-M7-WO1, M7-WO1, RULES-WO1 transfer). Fixed with the identical optional branch the RULES-WO2 proofs use; CI behaviour unchanged (the variable is unset there). The RULES-WO1 one was found by the first full-local run (it failed fast on the stand-in schema engine instead of hanging). Not changed: `prepare-desktop-demo.mjs`, `verify-rules-wo1-previous-build-restore.mjs`, `verify-windows-prototype.mjs` (not in any local recipe).
3. **A db unit test needed `DATABASE_URL`** (`packages/prowess-db/tests/unit/rules-wo2-sheet-request.test.ts`, RULES-WO2 checkpoint 20). CI's unit job sets no `DATABASE_URL`, so hosted CI would fail; earlier local runs passed only because the session exported it. Found by the first clean-environment run; fixed by mocking the client module, as `m6-wo8-lifecycle-contract.test.ts` already does.
4. **Hidden session state.** Earlier checkpoints relied on helper scripts outside the repository (a session-local `pm7-env.sh`, `apply-all.sh`, `rw2final*.sh`). Their roles are now repository commands: environment comes from recipes (`environment: ci-job`) and the developer's shell is scrubbed of project variables; the offline migration stand-in is `scripts/devtools/migrate-test-db.mjs` (guarded, recorded as an adaptation).

5. **The offline migration stand-in ignored the checkout argument.** The upgrade proofs call `PROWESS_MIGRATE_SCRIPT <db> <checkout>` to migrate a database with the RELEASED build's chain. The first version applied this checkout's chain instead, so a local upgrade proof could pass against the wrong schema. Found by the Demo upgrade proof's own migration assertion in the second full-local run (`run-20261208T032113Z-36891f`); fixed (the chain of the given checkout; `--print-plan` shows it) and tested (`scripts/devtools/test/migrate.test.mjs`). Results of the upgrade proof from that run are void.

## Environment limitation found here

The Prisma schema engine cannot be downloaded in this environment. `prisma generate` does not need it and runs with the
`offline-schema-engine` adaptation; commands that need it (schema drift, `prisma migrate reset`) are **UNAVAILABLE**, never
reported as passed. `pnpm devtools doctor` reports this; a machine with the engine runs those checks normally.
