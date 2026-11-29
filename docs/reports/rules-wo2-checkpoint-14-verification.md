# RULES-WO2 checkpoint 14 — verification record (typed Signature capacity; –1 Power Rating, W2-G14)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run.

## Commit

| Commit | Tree | Signed | What it is |
| --- | --- | --- | --- |
| `c3737e5` | `a5033fa8…` | yes | W2-G14 per owner decision W2-C23: SKILL_BENEFIT v2 `signatureSlots` / `powerAdjustments`; automatic allocation (game); construction `SKILL_SLOT`; one server allocation for both builders, cards and the Abilities panel; plain-language capacity UI; –1 Power Rating on the weapon preview with its source; W2-C24 opened; ledger; controls 60–69 — **the verified candidate** |
| this commit | | | This record (documentation only) |

## Checks run on `c3737e5`

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit (incl. `rules-wo2-signature-slots.test.ts`; every byte-identical M5 / M6 baseline) | 2,002 passed |
| `@prowess/db` unit (incl. the W2-G14 content checks and the WO8 lifecycle contract) | 263 passed |
| Studio unit (every static gate incl. the annotated M6-WO7 / WO8 gates; `rules-wo2-signature-capacity-ui.test.tsx`; gate inventory 49 gates, **828** controls) | 4,073 passed |
| `@prowess/db` integration (fresh migrated database), incl. `rules-wo2-signature-slots.test.ts`: capacity view; all-Spell and all-Maneuver limits (C + 2); mixed builds to C + 3 in both creation orders; plain refusals with nothing written; release by retirement; ONE lock for simultaneous Spell / Maneuver finalization (last slot: one winner; both fit: both succeed); Martial Expert Power − 1 with source and the weapon record unchanged; a Release without the fields unchanged (same refusal text) | 694 passed |
| Studio API integration | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` (incl. the Abilities panel's Signature capacity: Arcana's Spell-only slot, totals, what is free) | 6 passed |
| Playwright `m6-signature-spell.spec.ts`, `m6-signature-maneuver.spec.ts` (older worlds: the unchanged display and finalization) | 11 passed |
| RULES-WO2 pack proof | pass — pack 797,930 bytes, SHA-256 `7cf4bda24b93400e524e82ca9a3ec1fade54907a5b252cde9f8804ca996c851a`; below; restart and restore read identically (incl. the new Martial Expert Character); `conflict` stage refused, nothing written |
| RULES-WO2 upgrade proof | pass (the older Character unchanged) |
| Released Demo upgrade proof (0.1.3 + Demo, 0.1.0, 0.1.2) | pass |
| DIST-WO2 transfer proof | pass |
| Control scripts RULES-WO2 (**69**), DIST-WO2 (4) | all caught and restored, working tree unchanged |

An earlier local RULES-WO2 control run on the uncommitted tree stopped at control 61 (not caught: the test's ids happened
to sort the Maneuver first). The game test gained a case with the Spell placed first; that run is not counted. Not
rerun: the other Playwright specs and the other 21 control scripts.

## W2-G14 on the installed pack (pack proof)

| Character | Result |
| --- | --- |
| Arcana- and Martial-Trained caster, two finalized Spells | shared capacity 6 (the Release's own rule) + Spell-only (Arcana — Trained) + Maneuver-only (Martial — Trained) = 8; used 2; the Spell-only slot is taken; nothing over capacity |
| Dwarf, Martial Trained, Long Blade | Power 6 (authored), no adjustment |
| Human advanced to Martial Expert, Long Blade | Power 6 → 5, source `benefit.martial.expert` (−1, minimum 2); the Long Blade record still states Power 6 |

## Still open

W2-C24 (the –1 Power Rating order / floor reading; no shipped weapon affected); W2-G06's damage application; W2-C22;
W2-C20, W2-C18, W2-C19, P-01, P-02. Hosted CI and the Windows jobs remain pending.
