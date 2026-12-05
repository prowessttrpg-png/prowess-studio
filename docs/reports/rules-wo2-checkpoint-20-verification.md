# RULES-WO2 checkpoint 20 — verification record (W2-C30 / W2-C31 decided; W2-G27 reduced; four Debuffs)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are **not hosted CI**, and **no Windows job has run**. Checkpoints 16–19 are preserved unchanged beneath these commits.

## Commits

| Commit | Tree | What it is |
| --- | --- | --- |
| `1034ef5` | `9993ed44…` | W2-C30 (Dodge, `keyword.dodge`, Evasion kept as provenance) and W2-C31 option (a) applied; Evasive Surge, Evasion Suppression; controls 93–94 |
| `6511b78` | `e3bfd2fd…` | W2-G27: one sheet read prepares its Character state once (`character/sheet-request.ts`); control 95 |
| `2d055aa` | `73c4c2a7…` | B3: Vulnerable, Range Compression, Targeting Distortion, Action Drain; README section 24. **The verified candidate** (also the partial recovery bundle) |
| this commit | | Documentation only: this record |

## Checks (one full run, all on `2d055aa`)

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit (incl. the W2-C31 test: an unlisted Affinity gains no access through a Strength match) | 2,037 passed |
| `@prowess/db` unit (new Debuffs and Evasion / Dodge records against the source; the sheet-request tests) | 321 passed |
| Studio unit (static gates; gate inventory **854**) | 4,079 passed |
| `@prowess/db` integration | 694 passed |
| Studio API integration | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` (incl. both Saving Throw journeys) | **11 passed**, first attempt |
| Playwright `rules-wo2-armor`, `m6-signature-spell`, `m6-character-sheet` | 11 passed |
| RULES-WO2 pack proof (export, receiver, conflict, **fresh**, resume, backup, restore) | pass. Pack 996,757 bytes, SHA-256 `ec97341273f06b75155de944a158d1641e6c388fe711dc8e4c03cc53ee1f6dcf` |
| RULES-WO2 upgrade proof (older build → candidate; replay unchanged) | pass |
| Released Demo upgrade proof (0.1.0 backup, 0.1.2 and 0.1.3 packs, onward, restart, restore identical) | pass |
| DIST-WO2 transfer proof | pass |
| RULES-WO2 controls (**95**) | all caught and restored |
| DIST-WO2 controls (4) | all caught and restored |

The run started and ended with a clean working tree at `2d055aa`.

## Owner decisions, proven on the installed pack (`2d055aa`)

- **W2-C30.** Evasive Surge (Arcane Authority, +2 Dodge, Combat) **23 MP**; refused at Trained ("not available").
  Evasion Suppression **−2 Dodge, 9 MP**. Both target the existing Dodge value; each record's rules text keeps the
  source Keyword line with "Evasion".
- **W2-C31 (option (a), Weakness route included).** Under Affinity Authority, an unlisted Affinity is refused for an
  Effect with a Native Affinity Access table:
  - Haste Protocol through Transmutation (Buff Strength) is refused (16 MP at checkpoint 19).
  - Stat Enhancement through Conjuration (Buff Weakness) is refused.
  - Targeting Distortion through Enhancement is refused. The same Character builds Vulnerable through Enhancement
    (listed), so the refusal comes from access.
  - Arcane Authority, independent prerequisites (Medicine on Healing), explicit grants and older Releases are
    unchanged. Source exceptions recorded and not yet applied to any record: s1259, s1295 (Summons), s1330 (Totems),
    s1427 (Constructs), s1689 (Mana Echo).
- **Fresh workspace** (no Release, Keyword, Category or Demo): installs the candidate and holds all 29 Affinity
  Keywords. Strength price (6 + 3 + 10) × 90% → **17 MP**; Weakness price (18 + 3) × 110% → **23 MP**.

## W2-G27 — sheet performance (bounded task)

**Change.** `getCharacterSheet` prepares one request object holding the Character, its exact Release bundle and
equipped profile, plus the Keyword references prepared on first use. The sheet, its Signature Spells and its Signature
Maneuvers share it. Nothing outlives the request; there is no persistent cache. A prepared request refuses another
Character (control 95). Every validation still runs.

**Measurement.** Same in-process journey (`getCharacterSheet`), interleaved A/B: base `1034ef5` (a separate worktree)
against the candidate, three rounds of five reads each, on one database. Characters with 0, 1, 3 and 6 finalized
Spells. Values are the median of round medians:

| Finalized Spells | Base (ms) | Candidate (ms) | Change |
| --- | --- | --- | --- |
| 0 | 1,217 | 1,294 | none (within noise; round medians overlap) |
| 1 | 2,389 | 1,825 | −24% |
| 3 | 3,564 | 2,728 | −23% |
| 6 | 5,252 | 4,502 | −14% |

- **Unchanged output.** All 21 snapshots (sheets, Ability views, Spell views, builder catalogs: costs, eligibility,
  issues) are byte-identical between base and candidate in every round.
- **Immediate updates.** After recording a Saving Throw choice, the next sheet read shows it (PER 5 → 6, then CON
  5 → 6), measured on both base and candidate. The full browser run passed both Saving Throw journeys.
- **Not done, and why.** A game-level "already validated" marker for bundle envelopes cut times by about half. It was
  reverted because the game package forbids mutable module state (M5-WO1 audit). The audit was not bypassed.
- **Remaining cost:** M4's RulesetContext re-read on every formula and requirement evaluation (`readRulesetContext`,
  frozen M4 package) and per-Spell M5 compile re-validation. Reducing either needs a game or M4 change, which is beyond
  this task.
- **Timeouts.** The browser test's 20 s sheet allowance (checkpoint 19) is a functional allowance. It is not
  performance evidence and was not used as such.

## B3 content added (`2d055aa`)

| Effect | Source | Price | Proven on the pack |
| --- | --- | --- | --- |
| Vulnerable | s1000 | 6 MP for +1 Character Die; +6 MP per additional die; total dice ≤ Rank Value; exactly 1 round | Arcane, Arcana Expert, 2 dice **15 MP**; third die refused; 2 rounds refused; Enhancement Trained (Affinity) 1 die **9 MP** |
| Range Compression | s1002 | 10 MP, +4 per extra round | Arcane **13 MP** |
| Targeting Distortion | s1003 | 8 MP, +4 per extra round | through unlisted Enhancement: refused (W2-C31) |
| Action Drain | s1005 | 14 MP, +5 per extra round | Arcane, 2 rounds **22 MP** |

- **Keywords.** Range, Position, Targeting and Damage Window are defined under the names the source uses. None is
  mapped onto an existing Keyword; the ambiguous mappings stay open.
- **Table judgment.** Vulnerable's "Martial Trained or Insight Trained may qualify off-lane access at GM approval"
  stays a GM matter.
- **Play.** Play applies none of these Effects (W2-G26).
- **Ledger.** B3 now has 899 of 5,196 entries resolved (834 before) and 174 application gaps.

## Still open

- W2-C27.
- The ambiguous Keyword mappings.
- W2-C16–C20 and W2-C22.
- P-01 and P-02.
- W2-G24, W2-G26 and the rest of W2-G27.
- **B2 stays incomplete**, as listed in `b2-capability-gaps.md`.
- Hosted CI and Windows verification are **pending**.

Nothing was merged or installed into the live workspace. The unchanged GitHub authorization was not retried. No later
work order was started.
