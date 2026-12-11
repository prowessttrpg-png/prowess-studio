# DEV-WO1 — Prowess Development Automation and Verification

Status: implementation assignment for Claude. Pause RULES-WO2 content development while completing this work order.

## 1. Outcome

Give Prowess one reusable workflow for planning work, generating repetitive content, running checks, recording evidence and delivering recovery packages. It must support current and future work orders across the application, game packages, Compendium, distribution and content packs.

Build on the existing scripts. Do not create a second rules engine, a new application or an autonomous system that decides game rules. The first delivery is a command-line workflow with readable reports; a dashboard is unnecessary.

Completion means a developer can discover the next unblocked work, run the appropriate checks, recover from an interruption and produce a verifiable handoff using documented commands. Prove that workflow against existing checkpoint-23 content without advancing RULES-WO2.

## 2. Starting point and preservation

Known local checkpoint:

| Item | Identity |
|---|---|
| Repository | `prowessttrpg-png/prowess-studio` |
| RULES-WO2 delivery head | `79ef75e15da5ee085e5466f8552a68be61ea841c` |
| Incremental bundle | `rules-wo2-79ef75e.bundle` |
| Required bundle baseline | `46ec828b582ff08c408be47c287b9ac978635224` |
| Bundle SHA-256 | `5a3b495c190e9487bfb1d88417316c46496b1c714a97ec983bde334735a63d3e` |
| Candidate pack | `prowess-core-candidate-cp23-4e40945.prowesspack` |
| Pack SHA-256 | `7acf9f0f5a55477b8ed3d3e28e4c503a926868eda09bac8d84e2e46a58b5bb21` |

Verify these identities before implementation. Preserve the checkpoint and all previous deliveries. If a newer local checkpoint exists, inspect and document it before choosing a base; do not reset or discard it.

Create `dev-wo1-automation` from the verified checkpoint in a separate worktree. Record its base and dependency on the unpublished RULES-WO2 branch. This is not a standalone branch based on released main: do not accidentally merge the entire unfinished WO2 branch through an automation PR. A future publication plan must identify that dependency explicitly.

Read applicable repository instructions, architecture constraints and existing work-order documents. Record the toolchain actually required by the repository; do not guess versions.

Do not retry unchanged GitHub authorization. Local implementation, testing and recovery delivery can proceed without it. If access is subsequently granted, push/open a draft PR only within the owner's authorization. Stop before merge.

## 3. Scope and exclusions

Required:

- Inventory and reuse existing automation.
- Shared verification recipes and evidence records.
- Safe interruption handling and conservative resume behavior.
- A minimal work registry and generated capability/progress reports.
- A deterministic content-generation pilot using existing reviewed records.
- Automated handoff packaging and recovery verification.
- Documentation that allows another session or developer to continue.

Not part of this work order:

- New canon, new WO2 catalogue entries, or resolution of open rulings.
- RULES-WO3 or M7-WO2 implementation.
- Changes to frozen M4 behavior or expansion of W2-G27 beyond option A.
- New gameplay execution, production database schemas, or installed-app UX.
- A hosted orchestration service, agent platform, dashboard, general-purpose code generator or new database for project tracking.
- Unattended publication, installs, migrations or modifications of the live workspace.

The workflow must be extensible to future UI, performance and release checks through recipes. Building every future audit or generator is not required to finish DEV-WO1.

## 4. Existing automation to inspect first

Confirm these paths against the recovered repository:

- Root/package `package.json` scripts and CI workflows.
- `scripts/content/prepare-core-playtest.ts`.
- `scripts/content/rules-wo2-entries.mjs` and `rules-wo2-ledger.mjs`.
- `scripts/content/rules-wo2-existing.ts` and `rules-wo2-weapons.mjs`.
- `scripts/distribution/verify-rules-wo2-pack.mjs`.
- `scripts/distribution/verify-rules-wo2-upgrade.mjs` and `verify-rules-wo2-demo-upgrade.mjs`.
- DIST-WO2 transfer checks, RULES-WO1 transfer checks, negative-control scripts and Windows workflows.
- Source ledgers, entry reviews, capability gaps, decision registers and recovery conventions.

Produce a short inventory: purpose, inputs, outputs, side effects, platform, dependencies, parallel-safety and reuse plan. Fix concrete integration defects as needed; avoid rewriting working scripts just to make their style uniform.

The existing candidate-preparation script can approve and publish candidate Releases in a disposable test database. Treat that as a mutation, not a read-only validator. Dry-run planning and validation must not silently invoke it.

## 5. Shared command interface

Provide a small documented CLI through repository package scripts. The following names describe the required behavior; adapt names to existing conventions and document the final equivalents:

```text
pnpm devtools doctor
pnpm devtools status --work-order RULES-WO2
pnpm devtools plan --work-order DEV-WO1 --profile focused
pnpm devtools verify --work-order DEV-WO1 --profile focused
pnpm devtools verify --work-order DEV-WO1 --profile full-local
pnpm devtools resume --run <run-id>
pnpm devtools content check --batch <reviewed-input>
pnpm devtools content generate --batch <reviewed-input> --out <staging-directory>
pnpm devtools package --run <run-id> --out <delivery-directory>
```

`doctor` reports prerequisites and unavailable capabilities without installing software or changing configuration. `plan` shows commands, required resources and effects before execution. `status` reads project records and evidence without running tests.

Use explicit process arguments and allowlisted recipes; do not turn source text or registry fields into arbitrary shell commands. Keep the implementation compatible with the repository's toolchain and Windows/Linux path conventions, including spaces and Unicode. Do not claim native Windows support from Linux-only tests.

## 6. Verification recipes and runner

Use a lightweight versioned recipe format. Each check declares:

- Stable ID, description, command and working directory.
- Dependencies and required tools/platform.
- Read-only or mutating behavior; database and filesystem resources it owns.
- Expected artifacts and how results are interpreted.
- Timeout and interruption handling.
- Whether it can run concurrently with another check.

Start with two profiles:

**Focused:** checks justified by the declared changes and known dependencies. Unknown impact must broaden verification or be reported explicitly; it must not silently exclude tests.

**Full-local:** the repository's complete applicable local acceptance commands, including the complete browser suite where required. Discover the commands from existing gates. Keep hosted and Windows requirements separately visible if this environment cannot execute them.

Do not replace the full acceptance profile with selective tests. Change-impact mapping is advisory and conservative, not proof that an omitted check is irrelevant.

Reuse the same check definitions locally and in CI where practical. Preserve existing required checks and failure behavior. If modifying workflows, validate them and explain the changes; local orchestration does not prove hosted execution.

### Isolation and failures

Run verification against a clean, fixed source snapshot in an isolated worktree. Resolve dependencies and generated build outputs without modifying tracked source. Read and record the identity before and after checks.

Give mutating database checks disposable databases using existing safeguards. Serialize incompatible checks or give them separate resources. Negative controls must run in isolation from normal suites and restore their files even on failure or interruption. Never leave a mutation running against the development checkout.

A failing command must produce a failed result and a nonzero overall exit. Preserve its logs. A later retry gets a separate attempt record; it never erases the original failure. Distinguish failures, interruptions, unavailable prerequisites, skips and passes.

On interruption, terminate child processes where possible and record unfinished work. On resume, check for orphaned processes and dirty resources before continuing. Report uncertain cleanup rather than declaring success.

### Evidence and resume

Record at least: run/check IDs, commit and tree, recipe version/hash, relevant input fingerprints, lockfile/tool versions, platform, start/end times, exit code, attempt history, output paths and hashes. Record database schema/fixture identity without credentials. Do not include secrets or private rulebook text in public reports.

A cached result is reusable only when its recorded identity, inputs, environment requirements and retained evidence still match. Missing logs or uncertain database state invalidate reuse. The initial implementation may conservatively rerun all checks when the source commit changes.

Reports must distinguish freshly executed checks from reused evidence and results from earlier commits. Documentation-only changes may be explained with an explicit diff; do not label the new head fully tested when only its ancestor ran.

## 7. Work registry, dependencies and progress

Introduce a minimal shared format for work items and relationships, backed by files already tracked in Git. Reuse existing entry ledgers and review files as authoritative sources where possible; do not duplicate all 16,129 entries into a competing registry.

A work item can link:

- Stable ID and owning work order/batch.
- Source entry IDs/fingerprints and approved decision references.
- Content/contract/editor/calculation/runtime/test locations.
- Dependencies, proposed owner, blocker and evidence required for closure.
- Separate authoring, validation, calculation/preview, live-play and distribution statuses.

Generate human-readable reports from those records. Preserve historical reports as immutable evidence. Free-text source interpretation and rulings remain authored inputs, not generated decisions.

Prove reporting with RULES-WO2 plus DEV-WO1 and a small mapping of existing distribution requirements. Do not retrospectively convert every milestone.

Reports must identify unblocked work, unresolved decisions, contract dependencies and runtime gaps. Missing files, duplicate IDs, dangling references and dependency cycles must be visible. Proposed ownership is not accepted reassignment.

Preserve current counting rules: unresolved and provisional entries do not become complete; application gaps remain visible; table judgment requires source support. On checkpoint-23 inputs, reproduce B3's 2,122 resolved of 5,196 entries and all category totals. Do not advertise this as an overall project completion percentage.

## 8. Content-generation pilot

Build one reusable template adapter for an existing content kind, preferably Maneuver Conditions. Use a small, representative set of already populated and reviewed checkpoint-23 records. This pilot must not populate the 108 pending rows or invent new content.

Inputs are reviewed structured data with source references, exact costs, prerequisites, restrictions and approved identifiers. Outputs are staged candidate files that pass the existing readers. Deterministic means identical inputs give identical output bytes and hashes.

Require:

- Stable canonical keys and explicit dependency references.
- Rejection of duplicate/conflicting identifiers, unsupported fields and missing mechanical values.
- Explicit unresolved markers that cannot become publishable records.
- A readable diff against existing content; no overwrites of published records.
- Existing validation services rather than duplicated validation logic.
- Reproduction of the chosen existing records without changing their mechanics.

Write or select expected examples independently of the generator's output. Include both accepted and refused cases. A generated record agreeing with a test generated from itself is not adequate correctness evidence.

The adapter structure must allow another kind to be added later, but only this pilot is required now. Keep generators out of normal end-user authoring flows.

## 9. Delivery and recovery automation

Create a single handoff operation that packages:

- Machine-readable run manifest and concise verification report.
- Capability summary and unresolved items.
- Exact source identity, changes since the preserved base and relevant environment limitations.
- Logs/evidence or explicit links to retained artifacts.
- A uniquely named Git bundle and recovery instructions.
- An existing candidate pack only when relevant, preserving its own build identity and checksum.

Never overwrite an earlier checkpoint. Check filenames and content hashes before writing. Include the delivery head explicitly in the bundle refs.

For incremental bundles, list prerequisites prominently and verify recovery in a repository containing only the required baseline/history. For full bundles, verify a fresh clone. Run bundle verification inside a repository and check recovered commit/tree and repository integrity.

Do not manufacture an installer or download link when Windows CI has not produced one. Reporting and recovery packaging must still work when GitHub is unavailable.

## 10. Fixed implementation sequence

**A — Inventory and command plan.** Confirm base, preserve recovery, inventory existing scripts, define check recipes and evidence schema. Implement enough planning/doctor output to expose unavailable prerequisites.

**B — Runner and evidence.** Implement fixed-snapshot execution, failure/interruption handling, conservative resume and reports. Prove it with a small real recipe and controlled failure cases.

**C — Status and generation pilot.** Add registry adapters, reproduce current coverage, and round-trip representative existing Condition records without adding WO2 content.

**D — Packaging and acceptance.** Automate delivery/recovery, run affected checks and the final applicable local acceptance profile on the final code commit, document the exact result and hand off.

Proceed through A–D within this authorization. Do not add new phases to absorb optional features. Record optional improvements for a later DEV work order and finish the agreed scope.

## 11. Acceptance criteria

| ID | Required evidence |
|---|---|
| DEV01 | Checkpoint 23 remains recoverable; the automation branch's base and WO2 dependency are explicit. |
| DEV02 | One documented CLI can plan, verify, report, resume and package using reused scripts. |
| DEV03 | Failed child commands fail the run; all attempts and logs remain visible. |
| DEV04 | Interrupted checks are never reported as passed; cleanup/resume is demonstrated. |
| DEV05 | Changed source/input/recipe identity or missing evidence prevents stale result reuse. |
| DEV06 | Negative controls and database checks cannot corrupt or race the developer checkout/shared test resources. |
| DEV07 | Evidence names exact commits, environments and selected/full test scope without misattribution. |
| DEV08 | Existing required gates remain mandatory; hosted/Windows requirements stay pending until actually run. |
| DEV09 | Generated WO2 accounting reproduces checkpoint-23 totals and keeps all unresolved categories distinct. |
| DEV10 | Registry validation catches duplicate IDs, missing dependencies and cycles. |
| DEV11 | Pilot generation is deterministic, uses existing contracts and rejects unresolved/invalid input. |
| DEV12 | Independently specified scenarios confirm existing pilot mechanics and refusal behavior. |
| DEV13 | No new rule content, gameplay ruling, published Release or live-workspace state changes. |
| DEV14 | Delivery files are uniquely named, checksummed and recoverable at the reported commit/tree. |
| DEV15 | Paths with spaces/Unicode work in tests; actual platform coverage and limitations are stated. |
| DEV16 | A developer following the README can run the workflow without hidden session state. |

Use meaningful fault tests for the runner: a deliberately failing child, interruption, stale inputs, missing logs and a dirty control worktree. These test automation correctness, not the Prowess game rules. Keep fault fixtures isolated from production recipes.

## 12. Completion report and return to RULES-WO2

Return:

1. What repetitive work is now automated and the commands to use.
2. Final code and delivery commits, tree, validation results and recovery checksums.
3. Evidence for DEV01–DEV16, with pending hosted/Windows checks clearly separate.
4. A short comparison of the former and new workflow: manual steps removed, repeated work avoided and any measured runtime change. Do not promise an unsupported percentage speedup.
5. Remaining optional improvements, explicitly outside this work order.
6. The exact proposed resume point for RULES-WO2 and the command sequence for checkpoint 24.

Do not mark DEV-WO1 fully complete while required acceptance evidence remains pending. An honest locally verified handoff is acceptable if external access blocks remaining checks.

Stop before merge and before populating new RULES-WO2 content. The owner will review this handoff before resuming checkpoint 24. No later game work order begins as part of DEV-WO1.
