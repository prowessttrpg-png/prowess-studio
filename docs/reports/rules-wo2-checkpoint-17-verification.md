# RULES-WO2 checkpoint 17 — verification record (Spell Durations and Casting Conditions; prepared decisions)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run. Checkpoint 16 (`63dc200`, `b9500d7`, `4bc0abf`) is preserved unchanged
beneath this commit.

## Commit

| Commit | Tree | What it is |
| --- | --- | --- |
| `1d5cd6a` | `0c45a9d5…` | Timed Spell Durations and six Casting Conditions (s656–s676, copied from the shipped M5-WO9 module); entry reviews s657–s676; gap W2-G24; M5-SC-044 scope note; the W2-G23 / W2-C25 decision table and proposal P-05 (documents only, not applied); controls 80–81 — **the verified candidate** |
| this commit | | This record (documentation only) |

## Checks run on `1d5cd6a`

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit (every byte-identical M5 / M6 baseline; no game source changed) | 2,008 passed |
| `@prowess/db` unit (incl. the Durations and Casting Conditions content checks against the source values) | 273 passed |
| Studio unit (every static gate; gate inventory **840** controls) | 4,079 passed |
| `@prowess/db` integration (fresh migrated database) | 694 passed |
| Studio API integration | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` (incl. Verbal Direct Healing at 12 MP after reload; Rounds offered) | 9 passed |
| Playwright `rules-wo2-armor.spec.ts`, `m6-signature-spell.spec.ts`, `m6-character-sheet.spec.ts` | 11 passed |
| RULES-WO2 pack proof | pass — pack 835,453 bytes, SHA-256 `8e8ea90e9ebbd3a9c930bcbe1bfa41f208e1bbb71ac9742723d579375fae7d84`; 459 Definitions (SPELL_DURATION 5, SPELL_CASTING_CONDITION 6); results below; the WO12 world is still a Conflict (3), nothing written; restart and restore identical |
| RULES-WO2 upgrade proof | pass |
| Released Demo upgrade proof (0.1.3, 0.1.0, 0.1.2) | pass — preview Ready (1,362 added, 3 Keywords reused); P-03 unchanged |
| DIST-WO2 transfer proof | pass |
| Control scripts RULES-WO2 (**81**), DIST-WO2 (4) | all caught and restored, working tree unchanged |

Not rerun: the other Playwright specs and the other 21 control scripts.

## Durations and Casting Conditions on the installed pack

The Spell is Direct Healing, 2 CD, Single Target. The caster is an Arcana Expert with Medicine Trained (base 14 MP)
whose primary Affinity is the one named, under Arcane Authority. Every result was read back identically.

| Affinity | Casting Conditions | Listed % → effective % | Net % | Final MP | AP (base → final) |
| --- | --- | --- | --- | --- | --- |
| Enhancement | Verbal | 10 → 10 | 80 | 11.2 → 11 | — |
| Enhancement | Limited Use (Mission) + Anchored | 45 → **30** (flat cap) | 60 | 8.4 → 8 | — |
| Evocation | Limited Use (Mission) | 30 → 30 | 100 | 14 | — |
| Evocation | Somatic | — | 130 | 18 | 2 → 1 |
| Evocation | Charge (2 extra AP) | 20 → 20 | 110 | 15.4 → 15 | 2 → 4 |

Refusals:

- Three Casting Conditions are refused for an Arcana Expert, whose capacity under the shipped rule is 2.
- Direct Healing with the Rounds Duration is refused, because the Effect allows only Instant (s920 b9).

Held records are not in the Release: Sustained, Mana Lock, Permanent, Material, Delayed, Environmental, Risk and Focus.

## During development

The first pack-proof run used three Casting Conditions in the cap case. It was refused for capacity, which exposed the
Arcane-Rank capacity: the shipped rule gives an Expert 2. The cap case now uses two Conditions, and the three-Condition
case is asserted as a refusal.

## Still open

- W2-C25 (P-04 provisional) and W2-G23: decision table prepared, nothing changed.
- W2-C27: separate.
- P-05: proposed, P-03 unchanged.
- W2-G24 (new), W2-G22, W2-G17's Sustain part and reroll.
- W2-C16–C20, W2-C22, P-01, P-02.

B2 stays incomplete (`b2-capability-gaps.md`). Hosted CI and the Windows jobs are pending. Nothing was merged or
installed into the live workspace.
