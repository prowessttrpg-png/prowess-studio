# W2-G27 — bounded proposal: reduce repeated game / M4 validation within one request

**Status: proposal for the owner's review (checkpoint 21). Nothing here is implemented.** W2-G27 stays open. The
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
