# W2-G27 — bounded proposal: reduce repeated game / M4 validation within one request

**Status: proposal reviewed (checkpoint 21). At checkpoint 22 the owner authorized a bounded prototype of option A only; see §7. Option B stays contingent on §7's findings, and option C is not approved.** W2-G27 stays open. The
request-scoped sharing applied at checkpoint 20 (`character/sheet-request.ts`) stays as it is.

## 1. What still costs time

After checkpoint 20, a sheet read with N finalized Signature Spells still does the following:

| Repeated work | Where | How many times per sheet read | Evidence |
| --- | --- | --- | --- |
| The whole Release bundle is read and validated again: every Definition envelope, the plain-data walks and the legacy-term scan | every public `@prowess/game` entry point (`readEnvelope`, `hasUnsafeDataProperties`, `legacyTermUses`) | once for the sheet, then once per Spell evaluation, once per Spell compile and once per Maneuver | checkpoint-19 CPU profile: about half the server time |
| The RulesetContext (about 485 resolved rule references) is read again | M4 `readRulesetContext`, called for **every** formula and requirement step of an `orchestrateRulesEvaluation` plan | once per step (dozens per Spell) | checkpoint-20 profile, after the db-level sharing |
| Each Spell is compiled with its own bundle read | `effect/compile.ts`, `construction/legality.ts`, `ability/spell-cost.ts` | once per Spell | checkpoint-20 profile |

Measured cost (checkpoint 20, interleaved A/B, in-process medians): 1,294 ms with no Spells and 4,502 ms with 6 Spells.
The extra time is roughly linear in the number of Spells.

At checkpoint 20 a game-level "already validated" registry (a module-level `WeakSet`) was tried. Measured in a
separate run, it lowered the medians a further 42–46% (0 / 1 / 3 / 6 Spells: 694 / 1,030 / 1,587 / 2,475 ms), with all 21 snapshots identical. It was reverted because the M5-WO1 audit forbids
mutable module state in the game package. That rule is respected below.

## 2. Constraints this proposal keeps

- No validation is skipped for data that has not passed the same validation in the same call chain. Copies,
  reconstructions and anything read from the database or a pack are always validated in full.
- No persistent cache and no module-level mutable state (`let`, `Map`, `Set`, `WeakMap`, `WeakSet` at module scope),
  in any package. Every shared object lives only as long as the request that created it.
- No stale Character state: Character data is read once per request, as at checkpoint 20, and never reused across
  requests.
- The frozen M4 package changes only with your explicit approval (change C below).
- Older Releases and Characters read byte-identically.

## 3. Proposed changes (each independently reviewable)

### A. A validated Release view, branded without state (game package)

- **Change:** a new public function `prepareReleaseView(input)` runs exactly today's validation (envelopes, plain
  data, legacy terms, RulesetContext). It returns a deep-frozen `ReleaseView`, an instance of a class with an ES private
  field. Public entry points accept a `ReleaseView` wherever they accept a bundle today. They recognize it with the
  private-field brand check (`#brand in value`), which cannot be forged and needs no registry.
  - Anything else, including a structurally identical copy, takes today's full validation path.
  - The class holds no state beyond each instance's own frozen fields, so the audit's module-state rule is met in
    letter and in spirit.
- **db side:** `SheetRequest` (checkpoint 20) holds one `ReleaseView` for the request instead of the raw bundle. It is
  dropped when the request ends.
- **Governance:** one registered M5 change (a new public type and function, no change to any existing result). A new
  audit rule records that `ReleaseView` is the only branded type, and that it may hold only frozen validated data.

### B. Batch evaluation of a Character's Signature Spells (game + db)

- **Change:** a new public function `evaluateSignatureSpells(view, character, spells[])` compiles and prices every Spell
  of one sheet in a single call. It uses one `ReleaseView` and returns exactly the per-Spell results that today's
  per-Spell calls return, in the same order.
- **db side:** `signatureSpellsForSheet` calls it once instead of once per Spell. Builders and single-Spell views keep
  the single-Spell call.
- **Governance:** registered M5 change. The per-Spell function is kept unchanged as the reference implementation.

### C. Read the RulesetContext once per evaluation plan (M4; needs your approval)

- **Change:** `orchestrateRulesEvaluation` reads and freezes the plan's RulesetContext once. It then evaluates every
  step against that frozen object, instead of re-reading the same plain data for each step. The read is local to the
  call, so nothing outlives it. The public `evaluate` / `evaluateRequirement` entry points are unchanged.
  - A step that supplies a different context is refused, exactly as today.
- **Governance:** a change to the frozen M4 package. It is listed separately so you can approve A and B without it.

## 4. Correctness evidence required before any of these is accepted

1. **Differential equality.** For every fixture in the M4 / M5 / M6 baselines and every Character in the RULES-WO2 pack
   proof, the new path and today's path give byte-identical results, traces, issues and provenance. Old and new run
   side by side in one test.
2. **Snapshot equality.** The checkpoint-20 bench's 21 snapshots (sheets, Ability views, Spell views, builder catalogs)
   are identical before and after, for Characters with 0, 1, 3 and 6 finalized Abilities.
3. **Negative controls**, each mutating the implementation and expecting a failing test:
   - a copied or JSON-round-tripped view is accepted without validation;
   - a view from another Release is accepted;
   - a mutated view is accepted (it must be frozen);
   - a batch result is returned out of order;
   - an M4 step with a different context is accepted.
4. **Immediate updates.** After recording a Saving Throw choice, the next sheet read shows it, through the API and the
   two browser journeys.
5. **Audit.** The M5-WO1 static audit passes unchanged (no exemption). A new static test pins the single branded class.
6. **Measurement.** The same interleaved A/B as checkpoint 20, reported separately from any functional timeout.

## 5. Expected effect and risk

- **Expected effect:** A and B together should reach roughly what the reverted experiment showed (about 42–46% below
  checkpoint 20 for Characters with Spells), because they remove the same repeated reads. C removes the per-step M4
  re-read, which is the largest remaining item. It is estimated, not measured.
- **Risk:** a branded value outliving its request. This is mitigated by holding it only in `SheetRequest`, by
  constructing it inside `getCharacterSheet`, and by a static test that forbids storing a `ReleaseView` in any
  module-level binding or persisted structure.

## 6. Recommendation and order

A, then B, each with its own evidence, then C only if you approve an M4 change. Until you review this, content work
continues and the 20 s browser allowance stays a functional timeout only.

## 7. Checkpoint 22 — option A prototype: design, evidence and measurement

### 7.1 What was built

- `packages/prowess-game/src/bundle/release-view.ts`:
  - A **module-private class** with an ES private field (`#token`). The class is not exported. Its constructor demands
    a module-private Symbol and throws otherwise, so nothing outside the module can construct a view.
  - `prepareReleaseView(input)` is the **only** way to get one. It runs the full `createProwessDefinitionBundle`
    validation and `createRulesetContext`, exactly as before, then builds a deep-frozen view.
  - `isReleaseView(value)` is the private-field brand check (`#token in value`). A structurally identical copy, a JSON
    round trip, an object with a forged `__releaseView` key or a getter does not pass it.
  - There is no module-level mutable state: no `let`, `Map`, `Set`, `WeakMap` or `WeakSet` at module scope. The M5-WO1
    static audit passes without an exemption.
- At each of the nine public boundaries that take a bundle (legality, targeting, affinity, effect compile, core compile,
  compilation compile, active magic, Maneuver cost, effect execution):
  - a view skips only the re-walk of `definitions` it has already passed;
  - `bundleOfReleaseView` checks **Release identity** against the request's RulesetContext — ruleset, manifest, manifest
    hash, Release and the exact pinned rules in order — and refuses a view prepared for any other Release;
  - the rest of the request (Character data, choices, parameters) is still checked as plain data;
  - anything that is not a view takes the unchanged full validation path.
- db: `SheetRequest.release()` prepares one view lazily, the first time a request needs it, and holds it only for that
  request. `SignatureContext.release` passes it to the Spell evaluation. Nothing is persisted or shared across requests.
- Governance: registered in `docs/architecture/m6-approved-m5-changes.json` as a new public type and function, with no
  change to any existing result.

### 7.2 Correctness evidence

| Requirement | Evidence | Result |
| --- | --- | --- |
| No externally accessible way to create an accepted view from unvalidated data | `rules-wo2-release-view.test.ts` ("no accepted view can be created from unvalidated data": the reachable constructor called with a look-alike or missing token, a prototype-spoofed object, a spread copy, a JSON round trip, the plain bundle and its JSON copy); control 100 (the brand check widened to accept any bundle-shaped object) is caught | passes; control caught |
| Immutable | the same test file: every level of a view is frozen; mutation attempts throw and change nothing | passes |
| A forged object is fully validated, not trusted | the same test: the prototype-spoofed object is read as an ordinary bundle and refused | passes |
| Request-scoped | the view lives only in `SheetRequest`; the static audit forbids module-level mutable bindings | audit passes |
| Release identity validated | test "refused for another exact Release"; control 101 (identity check disabled) is caught | passes; control caught |
| Ordinary inputs keep full validation | tests "invalid input is refused exactly as createProwessDefinitionBundle refuses it", "an unpinned injected Definition is still refused" and "the rest of a request carrying a view is still checked as plain data" | passes |
| Output equivalence (game) | the same test file runs `validateEffectUse` for every Spell and Maneuver Effect of the fixture Release through the plain bundle and through a view, and compares the results value for value | identical |
| Output equivalence (db) | the bench's 21 snapshots (4 sheets, 4 Ability views, 10 Spell views, 3 builder catalogs) for Characters with 0, 1, 3 and 6 finalized Spells; base `3c8df81` against the candidate, 3 interleaved rounds each | all 21 files byte-identical in every round |
| Immediate update | candidate path: recording a Saving Throw choice (STR) and reading the sheet again shows STR 4 → 5, the choice applied, and every other Save unchanged | passes |

### 7.3 Measurement

Interleaved A/B, in-process `getCharacterSheet` medians, 5 timed runs per phase after 2 warm-ups, 3 rounds each. Base is
`3c8df81` (checkpoint 21, with the checkpoint-20 request sharing). Candidate is option A. Same database and Release.

| Finalized Spells | Base medians (3 rounds), ms | Candidate medians (3 rounds), ms | Median of medians, base → candidate | Reduction |
| --- | --- | --- | --- | --- |
| 0 | 1,459 / 1,508 / 1,406 | 1,207 / 1,314 / 1,290 | 1,459 → 1,290 | 12% |
| 1 | 2,580 / 2,058 / 1,916 | 1,524 / 1,800 / 1,746 | 2,058 → 1,746 | 15% |
| 3 | 3,103 / 3,356 / 3,426 | 2,400 / 2,343 / 2,808 | 3,356 → 2,400 | 28% |
| 6 | 4,644 / 5,282 / 5,331 | 3,388 / 3,309 / 3,301 | 5,282 → 3,309 | 37% |

**Confirmation round on the final code (`1067e2a`, after the lint and gate corrections).** One more interleaved round:
base 1,292 / 1,868 / 2,974 / 4,753 ms and candidate 1,363 / 1,741 / 2,070 / 2,740 ms for 0 / 1 / 3 / 6 Spells. With no
Spells the two are within run-to-run noise (the candidate was 5% slower in this round); with 3 and 6 Spells the
candidate was 30% and 42% faster. All 21 snapshots were again byte-identical to the base.

The saving grows with the number of Spells, because each Spell evaluation no longer re-walks the Release. It is short
of the 42–46% the reverted registry showed, because the per-step M4 RulesetContext re-read (option C) remains: it was
about 25% of the six-Spell profile before option A.

### 7.4 Findings and what follows

- Option A meets every constraint and removes most of the repeated Release validation. The remaining cost is still
  roughly linear in the number of Spells.
- **Option B (batch evaluation)** would remove the per-Spell call overhead that remains. It is still **contingent**: it
  is not started. Its expected extra saving is modest, because option A already shares the Release.
- **Option C (M4)** is the largest remaining item, and it is **not approved**. Nothing in the M4 package was changed.
- The 20 s browser allowance stays a functional timeout only.
