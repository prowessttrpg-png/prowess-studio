# RULES-WO2 checkpoint 18 — verification record (owner decisions applied; Debuff and Control Effects)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run. Checkpoints 16 and 17 are preserved unchanged beneath these commits.

## Commits

| Commit | Tree | What it is |
| --- | --- | --- |
| `8a282f2` | `606fde87…` | Applies W2-G23 (1a), W2-C25 (2a + 3a) and P-05. Adds the Environmental Darkness / Light instances, ten Debuff and Control Effects, and SPELL_EFFECT v2 `saveChoice` / `durationRounds`. Registers W2-C28, W2-C29, W2-G25 and W2-G26. Controls 82–85 |
| `51d65e5` | `e65d9579…` | Control 74's anchor follows the Arcana prerequisite's new `authorities` line (a control-script fix only) — **the verified candidate** |
| this commit | | This record (documentation only) |

## Checks

| Check | Commit | Result |
| --- | --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | `8a282f2` | pass |
| `@prowess/game` unit: Authority-scoped prerequisites, `saveChoice`, `durationRounds`; every byte-identical M5 / M6 baseline | `8a282f2` | 2,025 passed |
| `@prowess/db` unit: 63 P-05 records against the artifact fixture, Debuff / Control content against the source | `8a282f2` | 297 passed |
| Studio unit: static gates; gate inventory **844** controls | `8a282f2` | 4,079 passed |
| `@prowess/db` integration | `8a282f2` | 694 passed |
| Studio API integration | `8a282f2` | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` (incl. Encumbering Pressure at 17 MP after reload) | `8a282f2` | 10 passed |
| Playwright `rules-wo2-armor`, `m6-signature-spell`, `m6-character-sheet` | `8a282f2` | 11 passed |
| RULES-WO2 pack proof | `8a282f2` | pass. Pack 920,081 bytes, SHA-256 `749618a45aebb419c802efdca8e6fc308310be7b7120cebcfbcaa58b311cc3fa`. Results below. The WO12 world is a Conflict with **5** conflicts (control, damage, debuff, healing, instant_effect), refused, nothing written |
| RULES-WO2 upgrade proof | `8a282f2` | pass |
| Released Demo upgrade proof | `8a282f2` | pass, details below |
| DIST-WO2 transfer proof | `8a282f2` | pass |
| DIST-WO2 controls (4) | `8a282f2` | all caught and restored |
| RULES-WO2 controls on `8a282f2` | `8a282f2` | **failed to start control 74**: its anchor still had the old Arcana prerequisite. The script stopped at the anchor check; nothing was mutated |
| RULES-WO2 controls (**85**) | `51d65e5` | all caught and restored; working tree unchanged |

Not rerun: the other Playwright specs and the other 21 control scripts. The product code is identical in `8a282f2` and
`51d65e5`; only the control script differs.

### Demo upgrade proof (`8a282f2`)

- **Candidate:** installs in the upgraded 0.1.3 Demo workspace; preview Ready (1,413 added, **5** Keywords reused).
- **Keywords:** Demo `keyword.control` and `keyword.debuff` are kept uncategorized beside damage, healing and
  instant_effect.
- **Onward:** the re-export states all five; a later Core Release installs; restart and backup / restore succeed.
- **0.1.0 backup and 0.1.2 pack:** both install, with their own five records kept.

## Owner decisions on the installed pack (`8a282f2`)

The Spell is Direct Healing (1 CD, Single Target, Instant). Every Character is a Level 3 Human, Enhancement Trained.

| Character | Affinity Authority (Enhancement) | Arcane Authority |
| --- | --- | --- |
| Vessa (Arcana Expert, Medicine Trained) | **7 MP** (8 × 90% = 7.2) | 7 MP (naming Enhancement) |
| Corin (Arcana Trained, Medicine Trained) | **7 MP**; with **Verbal 6 MP** (8 × 80% = 6.4) | refused (Arcana Expert) |
| Bram (no Arcana, Medicine Trained) | **7 MP**; Verbal refused for capacity, not access (W2-C28) | — (no Arcana) |
| Ilse (Arcana Expert, no Medicine) | refused (Medicine) | refused (Medicine) |

- **Under Affinity Authority:** the only prerequisite is Medicine, and the access for targeting, Effect and Duration is
  satisfied.
- **Builder eligibility:** Bram and Corin are ELIGIBLE, with Arcana shown as "(Arcane Authority only)". Ilse is
  INELIGIBLE.

## Debuff and Control (`8a282f2`)

- **Proven prices:**
  - Encumbering Pressure (2 rounds from the Rounds Duration, Save CON): 10 + 3 + 4 = **17 MP**; Save FIXED to CON; no
    Medicine row.
  - Combat Interference (Damage Rolls): **13 MP**.
  - Stun naming Enhancement (Weakness Control +10): 21 × 110% = **23 MP**.
- **Refused:** a Save not chosen, a Save outside the list, rounds set on the Effect, the Instant Duration, and Mana
  Disruption for an Arcana Expert (it needs Master).
- **Casting Conditions:** Environmental — Darkness gives Enhancement 75% → 10.5 → **11 MP**; Darkness with Light is
  refused.

## Still open

- W2-C27 (separate), W2-C28 and W2-C29.
- W2-G24, W2-G25 and W2-G26 (W2-G26 is RULES-WO3).
- W2-C16–C20, W2-C22, P-01 and P-02.
- B2 stays incomplete (`b2-capability-gaps.md`).

Nothing was merged or installed into the live workspace.
