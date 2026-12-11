# Prowess development workflow (DEV-WO1)

One command line for planning work, verifying it, resuming after an interruption and handing it off. It reuses the
repository's own gates (`scripts/ci/gates.json`), proofs and controls; it adds no rules engine and decides no game
rule. Everything below runs from a checkout with `pnpm install` done. Nothing depends on session state outside the
repository: configuration comes from the recipes, inputs are named environment variables, and run state lives in
one documented directory.

```sh
pnpm devtools doctor                                   # what this machine can run (installs / changes nothing)
pnpm devtools status --work-order RULES-WO2            # progress from the project records (runs no tests)
pnpm devtools registry validate                        # duplicate IDs, dangling references, missing files, cycles
pnpm devtools plan   --work-order DEV-WO1 --profile focused      # what would run, why, with which effects
pnpm devtools verify --work-order DEV-WO1 --profile focused      # run it; prints the run id
pnpm devtools verify --profile full-local                        # every applicable local acceptance check
pnpm devtools resume --run <run-id>                    # continue an interrupted / failed run conservatively
pnpm devtools runs | pnpm devtools report --run <run-id>
pnpm devtools pack compare <a.prowesspack> <b.prowesspack>   # archive checksums + normalized content equivalence
pnpm devtools supersede --run <run-id> --check <id> --by <run-id> --reason "<why>"   # mark invalid evidence
pnpm devtools content check    --batch <reviewed-batch.json>
pnpm devtools content generate --batch <reviewed-batch.json> --out <staging-dir>
pnpm devtools package --run <run-id> --out <delivery-dir> [--pack <file> --pack-origin "<how>"]
```

Exit codes: `0` passed · `1` failed · `2` usage error or refused · `3` incomplete (a required check could not run on
this machine) · `130` interrupted. Every command accepts `--json`.

## Concepts

**Recipes** (`scripts/devtools/recipes.json`, version 1). A check is data: id, explicit argument vectors (`steps[].argv`,
never a shell string), working directory, dependencies (`needs`), required tools and platforms, `effect`
(read-only / mutating), owned `resources`, `concurrency`, timeout, expected artifacts, external `inputs`, `profiles`
and `impact` globs. The only substitutions are `{reportsDir} {artifactsDir} {runDir} {snapshot} {migrateScript}
{commit} {input:NAME}`. Every suite, gate, control script and non-vitest check in `scripts/ci/gates.json` is **derived**
automatically (`scripts/devtools/lib/recipes.mjs`), so local verification checks exactly the gates CI checks; a test
fails if a `ci.yml` command is not represented.

**Profiles.**
- `focused` — the checks whose impact globs match the work order's changes (`verificationBase` in
  `docs/work-registry/work-orders.json`, or `--since <rev>`) plus their dependencies. A changed file no check claims is
  **unknown impact**: it is reported and the selection broadens to every suite and gate. Focused is advisory; it never
  replaces acceptance.
- `full-local` — every applicable local acceptance check: build, lint, architecture, typecheck, all 9 suites with
  their authoritative reports, all 49 gates and all 31 control scripts, the proofs, the guarded database checks and the
  **complete** Playwright suite. Windows jobs are `PENDING_WINDOWS`; nothing is inferred for hosted CI.

**Runs.** `verify` never runs in your checkout. It checks out the commit (HEAD unless `--commit`) into a snapshot
worktree, `<state>/snapshots/<commit>/src`, resolves dependencies and builds there (ignored paths only), and records
the tracked tree before and after every check. A check that leaves the snapshot changed fails and the snapshot is
restored; uncommitted changes in your checkout are reported and **not** verified.

**State directory.** `$PROWESS_DEVTOOLS_HOME`, else `~/.local/state/prowess-devtools/<repo>-<id>` (Windows:
`%LOCALAPPDATA%\prowess-devtools\…`). It holds `runs/<run-id>/` (`run.json`, `report.md`, `logs/<check>/attempt-N.log`,
`reports/`, `artifacts/`), `snapshots/` and `locks/`. It is outside every worktree (TypeScript cannot build a workspace
under `.git/`).

**Evidence** (`run.json`, schema `prowess-devtools-run/1`): run and check ids, commit and tree, recipe file hash and
`gates.json` hash, each check's definition hash, input fingerprints, lockfile / Node / pnpm / platform, PostgreSQL
version and migrations hash (no credentials), adaptations, the environment variables scrubbed from your shell, and per
attempt: start / end, exit codes per step, process groups, snapshot identity before and after, restored files, log path
and SHA-256, artifact hashes. Attempts are append-only: a retry never erases a failure.

**Statuses.** `PASSED`, `REUSED` (earlier evidence still valid), `FAILED`, `SKIPPED` (a dependency failed),
`INTERRUPTED`, `NOT_RUN`, `UNAVAILABLE` (a prerequisite is missing here), `BLOCKED` (depends on something unavailable),
`PENDING_WINDOWS`, `PENDING_HOSTED`.

**Reuse** (`verify --reuse-from <run>`, and within `resume`). A passing attempt is reused only if its commit and tree,
the check's definition, its input fingerprints, the environment requirements, its log (present, same hash) and its
artifacts all still match. Checks on the shared test database or on build output are never reused across runs. A new
commit is never covered by its ancestor's evidence; `package` states any change after the verified commit and flags
executable files as not covered.

**Isolation.** Shared resources are locked (`<resource>.lock`, holder run / pid / check / host), also across concurrent
runs. **Machine-wide** resources — the shared test database `db:prowess_studio_test` and `port:3100` — are locked in
ONE directory per machine user (`$PROWESS_DEVTOOLS_MACHINE_LOCKS`, else `<state base>/prowess-devtools/machine-locks`),
so runs from different clones, worktrees or state homes exclude each other; the snapshot, `fs:build-output` and
`fs:source-mutation` are locked in the run's state home. A check that cannot take a lock (and `--lock-wait` has
expired) ends the run INCOMPLETE (exit 3) naming the holder; a run whose snapshot is held is refused (exit 2).
`doctor` lists every lock with its scope. Mutating database checks reset
`prowess_studio_test` first (through the existing guard) or use their own disposable `*_test` databases. Controls run
only in the snapshot; the control harness restores its files on SIGINT/SIGTERM/SIGHUP, and the runner restores the
snapshot if anything is left. `--jobs N` runs only `parallel-safe` checks with disjoint resources together (default 1).

**Interruption and resume.** A handled Ctrl-C (or POSIX SIGTERM) terminates every running process tree, records the
attempts as `INTERRUPTED`, restores the snapshot, releases locks and exits 130. POSIX sends TERM then KILL after a
grace period. Windows stops the check tree with `taskkill /T /F`; a hard-stopped control cannot restore itself, so the
runner performs and records that restoration. A supervisor that starts the CLI with a Node IPC channel may send
exactly `{ "type": "prowess-devtools:interrupt" }` to request the same cleanup. No socket or arbitrary command is
accepted. The Windows self-tests use this supervisor request, not an emulated POSIX signal. Sending
`process.kill(pid, "SIGTERM")` on Windows kills the runner unconditionally: that is a crash, handled by conservative
resume, not graceful interruption. `resume --run <id>` refuses while the
runner or any recorded process group is alive (`--terminate-orphans` stops them and records it), marks attempts a
crashed runner left running as `INTERRUPTED` with **uncertain cleanup**, refuses a dirty snapshot unless
`--restore-snapshot`, re-runs every check that is not provably reusable (and every database check if the test database
may have been left mid-change), and keeps every earlier attempt.

**Corrections.** Evidence found invalid after the fact is never edited out: `supersede` appends to
`runs/<run-id>/supersessions.json` (beside the untouched `run.json`) the check, its recorded status, the reason and the
PASSED attempt of another run that replaces it. Reports mark it **SUPERSEDED**, and a superseded result is never reused.

**Packs.** A `.prowesspack` archive's SHA-256 is its FILE-INTEGRITY identity and is always kept as is. Two exports of
the same content from different databases are different files (generated UUIDs, times and the hashes over them), so
equivalence is checked separately: `pack compare` reads both with the repository's reader (integrity verified), replaces
each UUID with what it refers to, masks times and hash-named fields (listed in the output), sorts records, and compares
the canonical result. Exit 0 only when the content is equivalent.

**Control maintenance.** `PROWESS_CONTROLS_ANCHOR_AUDIT=1 node scripts/<wo>-negative-controls.mjs` applies every
mutation of a control script in memory and lists every stale or no-op one (nothing written, no guard run); a normal
run is still what proves each mutation is caught. See `control-maintenance-dev-wo1.md`.

**Adaptations** are explicit environment substitutions recorded in the run. `offline-schema-engine`: where the Prisma
schema engine cannot be downloaded, generation runs without it, migrations of disposable `*_test` databases use
`scripts/devtools/migrate-test-db.mjs` (guarded; records `_prisma_migrations` exactly as Prisma does), and checks that
need the engine (schema drift, `prisma migrate reset`) are `UNAVAILABLE`.

**External inputs** for local-only proofs (named variables, fingerprinted): `PROWESS_PREVIOUS_BUILD_DIR`,
`PROWESS_DEMO_010_BACKUP`, `PROWESS_DEMO_010_DIR`, `PROWESS_DEMO_012_PACK`, `PROWESS_PREVIOUS_PACKAGE_MANIFEST`,
`PROWESS_DEMO_PACK`, `PROWESS_WINDOWS_ARTIFACT`. Without them those checks are `UNAVAILABLE` and the profile is incomplete.

## Work registry and status

`docs/work-registry/work-orders.json` lists work orders (branch, base, dependencies, authoritative records) and their
item files (`*.items.json`). An item links source entries / sections, register decisions, locations (content,
contract, editor, calculation, runtime, tests), recipe checks, dependencies, a blocker and closure evidence, with five
separate statuses: authoring, validation, calculation / preview, live play, distribution. Items **link** the existing
records; the 16,129 entries stay in `docs/content/rules-wo2/entry-ledger.csv`. `status` recomputes the RULES-WO2
accounting from that ledger and requires it to agree with `entry-summary.json` category by category (B3 at checkpoint
23: 2,122 of 5,196 resolved). Decision-register statuses are authored prose; `status` classifies only explicit
leading markers and lists the rest as written. Proposed owners are proposals. `registry validate` reports duplicate
IDs, dangling item / decision / entry references, missing files, unknown recipe checks and dependency cycles. Write a
report to a file with `status --out <file>`; an existing different report is never overwritten.

## Content generation (developer tool)

`content check|generate --batch <file>` turns REVIEWED structured records into stored Definitions through an adapter
(`scripts/devtools/content/adapters/`; the pilot is `maneuver-condition`), validates them with the existing
stored-definition reader, and stages `<kind>.generated.json`, a readable diff against existing content, the held
(UNRESOLVED) records and a manifest. Identical input gives identical bytes. It refuses duplicate or conflicting
identifiers, unsupported fields, missing mechanical values, discounts beyond the source's limit, UNRESOLVED records
without a named decision, output inside `content/`, and overwriting a different file. The pilot batch
(`docs/work-registry/content/maneuver-conditions-pilot.batch.json`) reproduces four shipped Conditions byte-for-byte in
mechanics and holds "Cannot Move This Turn" on M5-SC-043. To add a kind: an adapter module exporting
`{ kind, definitionKind, check, generate, validate }`.

## Handoff

`package --run <id> --out <dir>` writes `<dir>/<work-order>-<head7>/`: `verification-report.md`, `run-manifest.json`,
`capability-summary.md`, `changes.md`, `evidence.tar.gz`, an incremental `<name>.bundle` (base..branch, the delivery head
as an explicit ref), `recovery.md`, the candidate pack only when given (`--pack`, unchanged, with `--pack-origin`),
`SHA256SUMS` and `manifest.json`. Recovery is verified automatically: an empty repository must refuse the bundle; a
fresh repository holding only the base history must verify it, fetch the ref, match commit and tree, and pass
`git fsck --full`. It never overwrites a different earlier delivery, and needs no GitHub access.

## Platform coverage

Tested on Linux (Node 22, pnpm 9.15.9, PostgreSQL 16), with fixture repositories, state directories and outputs whose
paths contain spaces and non-ASCII characters. The code uses argument vectors, `path` APIs and `taskkill /T` on Windows,
but **Windows acceptance has not passed yet**; real hosted runs exposed platform defects now under repair.
See `docs/reports/dev-wo1-hosted-verification.md`. Windows support remains unverified until all required checks pass.

## Adding checks

Add a hand-written check to `recipes.json` (it is validated; unknown fields and placeholders are refused), or add a gate
to `scripts/ci/gates.json` — it is picked up automatically. Future UI, performance or release checks are new recipes.
