# RULES-WO2 checkpoint 15 — verification record (B3 Healing Spells; Medicine's cost reduction, W2-G17)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run.

## Commit

| Commit | Tree | Signed | What it is |
| --- | --- | --- | --- |
| `d5010a3` | `19ee56f8…` | yes | W2-C24 recorded as the owner's ruling; Healing Effects (Direct Healing, Stabilization, Self Healing); SKILL_BENEFIT v2 `spellCostReductions` and Medicine's −1 / −1 (W2-G17); P-04, W2-C25–C27, W2-G22; the B2 outstanding-item table; controls 70–77 — **the verified candidate** |
| this commit | | | This record (documentation only) |

## Checks run on `d5010a3`

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit (incl. `rules-wo2-healing.test.ts`; every byte-identical M5 / M6 cost baseline — a Release without reductions compiles the same cost plan) | 2,005 passed |
| `@prowess/db` unit (incl. Healing and Medicine content checks) | 266 passed |
| Studio unit (every static gate; `rules-wo2-healing-ui.test.tsx`; gate inventory 49 gates, **836** controls) | 4,079 passed |
| `@prowess/db` integration (fresh migrated database) | 694 passed |
| Studio API integration | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` (incl. Direct Healing at 14 MP with the "−1 MP" Medicine row, finalized, reloaded) | 7 passed |
| Playwright `m6-signature-spell.spec.ts`, `m6-playtest.spec.ts` (older worlds; the cost breakdown) | 7 passed |
| RULES-WO2 pack proof | pass — pack 812,485 bytes, SHA-256 `3026b3fa081d58ab33e213efcad15cfc56d2df1f14fb122dc7131616fda9fb4a`; below; restart and restore read identically (incl. the healer); `conflict` stage refused, nothing written |
| RULES-WO2 upgrade proof | pass |
| **Released Demo upgrade proof** (0.1.3 + Demo, 0.1.0, 0.1.2) | pass — the candidate installs in Demo workspaces; it carries no `keyword.healing` (W2-C26) |
| DIST-WO2 transfer proof | pass |
| Control scripts RULES-WO2 (**77**), DIST-WO2 (4) | all caught and restored, working tree unchanged |

Not rerun: the other Playwright specs and the other 21 control scripts.

## Healing on the installed pack (pack proof)

| Spell (healer: Arcana Expert, Medicine Trained, Arcane Authority) | Cost rows | Final MP |
| --- | --- | --- |
| Direct Healing, 2 CD, Single Target | Targeting 3 (+0), Effect 12, Skill benefit −1 (Medicine — Trained) | 14 |
| Self Healing, 2 CD, Self | Targeting 0, Effect 8, Skill benefit −1 | 7 |
| Stabilization, Touch | Targeting 1, Effect 10, Skill benefit −1 | 10 |

An Arcana-Trained caster without Medicine cannot finalize Direct Healing (P-04). Each Effect is HEALING with an AUTOMATIC
resolution; play changes no HP (W2-G22).

During development the pack proof's Resistance assertion failed once on the order of a total's sources (which follows
random entity ids); the assertion now sorts them. A first candidate with `keyword.healing` was a Conflict in the
equivalent-Keyword receiver, which exposed W2-C26; the Keyword is held.

## Still open

P-04 / W2-C25, W2-C26, W2-C27, W2-G17's Sustain part and reroll, W2-G22; W2-G06's damage application; W2-C22, W2-C20,
W2-C18, W2-C19, P-01, P-02. B2 stays incomplete (`b2-capability-gaps.md`). Hosted CI and the Windows jobs are pending.
