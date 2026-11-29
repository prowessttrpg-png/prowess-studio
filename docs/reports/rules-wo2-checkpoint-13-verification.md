# RULES-WO2 checkpoint 13 — verification record (P-03 accepted; Survival's chosen Resistance, W2-G06)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run.

## Commit

| Commit | Tree | Signed | What it is |
| --- | --- | --- | --- |
| `53ad0df` | `fefa12d8…` | yes | W2-C21 recorded as decided (P-03 accepted); W2-G06 (SKILL_BENEFIT v2 `resistanceChoices`, Survival Trained / Expert, one table, one route, prompts, the sheet's Resistances panel); W2-C22 opened; controls 50–59 — **the verified candidate** |
| this commit | | | This record (documentation only) |

## Checks run on `53ad0df`

The change touches the game package (a new reader and the payload contract), the database (a migration, services,
fixtures), Studio (route, client, components, wizards), content, the gates and the proofs, so the broad set was run.

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit (incl. `rules-wo2-resistances.test.ts`) | 1,992 passed |
| `@prowess/db` unit (incl. the Survival content checks) | 261 passed |
| Studio unit (every static gate; `rules-wo2-resistance-ui.test.tsx`; gate inventory 49 gates, **818** controls) | 4,054 passed |
| `@prowess/db` integration (fresh migrated database), incl. `rules-wo2-resistances.test.ts` | 686 passed |
| Studio API integration | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` (Spell journeys; Saving Throw sheet; creation prompt now followed by the Resistance prompt, Fire recorded, sheet after reload; advancement prompt, Resistance left for later, then recorded on the sheet as Shock, reload, second POST refused 422) | 5 passed |
| RULES-WO2 pack proof (equivalent-Keyword receiver) | pass — pack 796,771 bytes, SHA-256 `504f329fcdb36d287f759adc3aabcf04ef00b42d71c1c1621f020c61c7677fe3`; Resistance below; restart and restore read identically; `conflict` stage refused, nothing written |
| RULES-WO2 upgrade proof | pass — the upgrade adds an empty `character_resistance_choices`; the older Character has no Resistance and no `resistances` on its sheet; the Dwarf records Fire (Resistance 1, mechanics unchanged); identical after a restart |
| Released Demo upgrade proof (0.1.3 + Demo, 0.1.0, 0.1.2) | pass (unchanged path; the new migration applies and nothing else changes) |
| DIST-WO2 transfer proof | pass |
| Control scripts RULES-WO2 (**59**), DIST-WO2 (4) | all caught and restored, working tree unchanged |

Not rerun: the other Playwright specs and the other 21 control scripts. An earlier local RULES-WO2 control run on the
uncommitted tree caught all 59 but failed its residue check because a documentation file was edited during the run; it
is not counted.

## W2-G06 on the installed pack (pack proof)

| Character | Recorded | Totals (sources) |
| --- | --- | --- |
| Human (Survival Trained) | pending: no total; refused: an ungoverned type, a benefit not held (Expert), a total instead of a choice — nothing written; then Fire; a second choice refused (W2-C22) | Fire 1 (Survival Trained); sheet mechanics unchanged |
| Dwarf | Shock | Shock 1 |
| Stacker (advanced to Level 3, Survival Expert) | Trained Fire; Expert pending (adds nothing); Expert Fire | **Fire 2** (Trained + Expert) |
| Diversifier (same advancement) | Trained Fire; Expert Elemental | Fire 1, **Elemental 1** |
| Older Release's Character | — | none; no `resistances` on the sheet |

`appliedInPlay` is false throughout: play does not reduce damage by Resistance.

## Still open

W2-G06's damage application (RULES-WO3 with the B5 damage order); **W2-C22** (changing a recorded Resistance choice —
a temporary restriction, not a ruling); W2-C20, W2-C18, W2-C19, P-01, P-02. W2-C21 is decided (P-03 accepted); hosted CI
and the Windows jobs remain pending.
