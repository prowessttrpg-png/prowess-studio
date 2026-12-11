# DEV-WO1 — negative-control maintenance (five stale scripts)

The first complete local control run (`run-20261208T053617Z-5ea933`, code `ce47aeb`) stopped five earlier-milestone
control scripts at a mutation anchor that approved RULES-WO2 changes had moved. This is verification maintenance needed
to close the DEV-WO1 handoff. No game rule, assertion or required check changed, and no RULES-WO2 content was
populated.

## How the repair was checked

`PROWESS_CONTROLS_ANCHOR_AUDIT=1 node scripts/<script>.mjs` is a new dry mode in `scripts/lib/control-harness.mjs`:

- It applies every mutation of a script in memory and reports **every** mutation that cannot be applied or changes
  nothing, not only the first.
- It writes nothing and runs no guard.
- Self-test: `scripts/devtools/test/controls.test.mjs`.

**Before the repair**, each of the five scripts had exactly one stale mutation:

| Script | Mutations that applied |
|---|---|
| M5-WO5 | 28 / 29 |
| M6-WO4 | 36 / 37 |
| M6-WO5 | 32 / 33 |
| M6-WO7 | 67 / 68 |
| M6-WO8 | 35 / 36 |

**After the repair**, every mutation applies. Every repaired script was then run in full through the normal harness:

- each mutation is written to disk;
- its guard must fail for the control's own behavioural reason;
- the file is restored byte for byte;
- the whole tree is checked at the end.

Results:

- Runner run `run-20261209T001032Z-fbd234` (the five repaired scripts) passed 20/20 checks.
- The final full-local run `run-20261209T073556Z-c93ce5` on `4bbf8f1` passed all 31 control scripts: M5-WO5 31/31,
  M6-WO4 37/37, M6-WO5 34/34, M6-WO7 68/68 and M6-WO8 36/36 caught and restored.
- Full report: `docs/reports/dev-wo1-acceptance.md`.

## The five controls

### M5-WO5 §152 — Casting Condition capacity granted by Affinity rank under Affinity Authority

- **Original purpose.** M5-I157: Casting Condition capacity comes from Arcane Rank only (Untrained 0, Trained 1,
  Expert 2, Master 3), under either Authority. The mutation lets an Affinity Authority spell add the Affinity's Effect
  capacity to it. Guard: golden §74, where Arcana UNTRAINED with Evocation MASTER must have capacity 0.
- **Invalidating change.** **W2-C28** (owner decision, checkpoint 19, `7f96da9`). The construction rule gained
  `castingConditions.capacitySource: AUTHORITY_RANK`, under which capacity follows the chosen Authority's rank. The
  ARCANE_RANK branch is now the inner arm of a conditional, so its text ends `.capacity)` rather than `.capacity`.
  The shipped M5 content (`core-playtest-v0.1`) keeps `ARCANE_RANK`; the RULES-WO2 candidate uses `AUTHORITY_RANK`
  (registered; older Releases keep `ARCANE_RANK`).
- **Equivalent protection.** Under an ARCANE_RANK rule an Affinity rank still grants no capacity. The mutation is the
  same, placed inside the ARCANE_RANK arm, with the same guard.
- **Superseded in part.** M5-I157 says "under either Authority". For AUTHORITY_RANK rules W2-C28 supersedes that.
  The replacement requirement had no unit test or control; only the RULES-WO2 pack proof covered it. Added:
  - `packages/prowess-db/tests/unit/rules-wo2-condition-capacity.test.ts`:
    - Affinity Authority reads the governing Affinity's rank.
    - The ranks are never combined, and the other Authority's rank is never used. Example: Arcana EXPERT with
      Evocation TRAINED gives 1 under Affinity Authority and 2 under Arcane Authority.
    - Trained 1 / Expert 2 / Master 3, whatever the Arcane Rank.
  - **§152c**: the Affinity Authority path reads Arcane Rank (the pre-W2-C28 behaviour).
  - **§152d**: the Affinity and Arcane capacities are combined.
- **Count.** 29 → **31** (gates.json, ci.yml, gate-inventory test).

### M6-WO4 34 — unmet requirement reported as eligible

- **Original purpose.** M6-I040 / M6-I041: a component is ELIGIBLE only when every structured prerequisite holds. The
  mutation makes the status unconditionally `"ELIGIBLE"`. Guard: the game eligibility tests.
- **Invalidating change.** **W2-C25 option 2a** (owner decision, checkpoint 18, `8a282f2`): Authority-scoped
  prerequisites on SPELL_EFFECT v2. "Every requirement holds" moved into `metOnSomePath(requirements)`: every
  unscoped requirement holds, and, for some Authority, every requirement scoped to it holds. With no scoped
  requirement this is exactly the old rule.
- **Equivalent protection.** The same defect: the status becomes `"ELIGIBLE"` in place of
  `metOnSomePath(requirements) ? "ELIGIBLE" : "INELIGIBLE"`. Same guard. Not superseded.
- **Remaining gap (RULES-WO2).** W2-C25's new path rule ("all on one Authority, never mixed across Authorities") is
  covered:
  - by content and parse controls (RULES-WO2 82, 85, 87);
  - end to end by the pack proof (Vessa / Corin / Bram / Ilse).

  It has no code-level mutation control. That belongs with W2-C25, not with this M6 control, and is recorded in the
  work registry.
- **Count.** 37, unchanged.

### M6-WO5 14 — the sheet uses the latest Release

- **Original purpose.** M6-I045 / M6-I052: the sheet is built from the Character's exact Release through the one
  profile read. Since M6-WO6 that read is `loadEquippedCharacter(id)`. The mutation substitutes a "latest Release"
  read. Guard: the M6-WO5 static test.
- **Invalidating change.** **W2-G27** (checkpoint 20, `6511b78`; earlier edits in `8bdab90` / `52930ff`).
  - Every sheet view now prepares its state once, in `sheet-request.ts` (`prepareSheetRequest`).
  - `sheet-service.ts` uses `request?.equipped ?? (await loadEquippedCharacter(id))`. Its own read remains only as the
    fallback for writes, such as play-state updates.
  - The M6-WO5 static test was updated in RULES-WO2 to pin both reads.
- **Equivalent protection.** Two exact-Release reads now exist, so the one control became two:
  - **14** mutates the prepared read every sheet view uses;
  - **14b** mutates the service's fallback read.

  Same guard. RULES-WO2 control 95 separately guards that a prepared request is not reused for another Character.
- **Count.** 33 → **34**.

### M6-WO7 43 — a Draft consumes a Signature slot

- **Original purpose.** M6-I089 / M6-I090: only ACTIVE finalized abilities count against Signature capacity. The
  mutation drops the `status: "ACTIVE"` filter from the finalize-time count. Guard: M6-WO7 static test and UI test.
- **Invalidating change.** **W2-G14** typed Signature capacity (owner decision, checkpoint 14, `c3737e5`). Finalize
  now reads the other ACTIVE abilities with their kind (`findMany … select: { id, abilityKind }`) instead of counting
  them, so a restricted slot can check the kind. The static test was updated to pin the new query.
- **Equivalent protection.** The same filter is dropped from the new query, so a DRAFT counts again. Same guard.
  Typed-slot behaviour is guarded separately by RULES-WO2 controls 60 onward.
- **Count.** 68, unchanged.

### M6-WO8 14 — shared Spell and Maneuver capacity bypassed

- **Original purpose.** M6-I090 / M6-WO8: Spells and Maneuvers share one Signature capacity. The mutation sets the
  finalize-time `usedSlots` to `0`. Guard: the database lifecycle contract
  (`OTHER ACTIVE roster | shared capacity exhaustion`).
- **Invalidating change.** **W2-G14** (`c3737e5`, after `ea2ac12`). `usedSlots` became the typed roster `others`;
  `others.length` is the used-slot count passed to `decide`.
- **Equivalent protection.** The `others` initializer becomes `[]`. Both the count and the roster are empty, so the
  shared capacity is bypassed exactly as `0` did. Same guard and pattern.
- **Count.** 36, unchanged.

## Inventory

- Total controls: 869 → **872** (gates.json, `ci.yml` `PROWESS_EXPECT_CONTROLS`, `ci-gate-inventory.test.ts`).
- `node scripts/ci/gate-inventory.mjs`: consistent.
