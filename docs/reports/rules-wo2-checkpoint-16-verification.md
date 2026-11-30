# RULES-WO2 checkpoint 16 — verification record (Medicine Expert fix; the Healing Keyword, W2-C26)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run.

## Commits

| Commit | Tree | What it is |
| --- | --- | --- |
| `63dc200` | `95529961…` | **The fix, on its own.** The Skill-benefit cost contribution's identity names the originating Definition, and its key names the benefit and reduction key (Medicine Trained / Expert no longer collide). Control 78. No Keyword or prerequisite change |
| `b9500d7` | `b268b4a1…` | **W2-C26 (owner decision, option (a)).** `keyword.healing` on Direct Healing, Stabilization and Self Healing; P-03 extended to exactly the three released Demo `keyword.healing` records; Healing price proofs; gap W2-G23 recorded; later shared-Keyword conflicts listed; control 79 — **the verified candidate** |
| this commit | | This record (documentation only) |

## Checks run on `63dc200` (the fix alone)

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit (incl. the new `rules-wo2-spell-cost-reductions.test.ts`, which fails without the fix) | 2,008 passed |
| `@prowess/db` unit | 266 passed |
| Studio unit | 4,079 passed |
| Playwright `rules-wo2-spells.spec.ts` (incl. the Medicine Expert Character: 13 MP, both "−1 MP" rows, after reload) | 8 passed |
| RULES-WO2 pack proof | pass — `expertDirect` final MP 13 with rows `benefit.medicine.trained` and `benefit.medicine.expert`; restart and restore identical |
| RULES-WO2 controls (**78**) | all caught and restored |

Not run on `63dc200`: the integration suites, the upgrade / Demo / transfer proofs. They ran on `b9500d7`, which
contains the fix.

## Checks run on `b9500d7`

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit (every byte-identical M5 / M6 cost baseline — older Releases unchanged) | 2,008 passed |
| `@prowess/db` unit (incl. the nine-record P-03 list and the healing-record rejections) | 269 passed |
| Studio unit (every static gate; gate inventory **838** controls) | 4,079 passed |
| `@prowess/db` integration (fresh migrated database) | 694 passed |
| Studio API integration | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` | 8 passed |
| Playwright `rules-wo2-armor.spec.ts`, `m6-signature-spell.spec.ts`, `m6-character-sheet.spec.ts` (older worlds) | 11 passed |
| RULES-WO2 pack proof | pass — pack 812,956 bytes, SHA-256 `b542f663e71b307e0157af5b3f7aa14064fc79dbae0020b46627520fa7f13e9f`; prices below; the WO12 world is a Conflict with **three** conflicts (damage, healing, instant_effect), refused, nothing written; restart and restore identical |
| RULES-WO2 upgrade proof (equivalent-Keyword workspace, now with `keyword.healing` in Affinity Alignment) | pass |
| **Released Demo upgrade proof** | pass — below |
| DIST-WO2 transfer proof | pass |
| Control scripts RULES-WO2 (**79**), DIST-WO2 (4) | all caught and restored, working tree unchanged |

Not rerun: the other Playwright specs and the other 21 control scripts.

## The released Demo workspaces (`b9500d7`)

| Workspace | Demo `keyword.healing` kept | Candidate | Further |
| --- | --- | --- | --- |
| 0.1.3 + unchanged Demo pack, upgraded | `0f2a3721-…`, uncategorized, unchanged | Preview Ready (1,332 added, 3 Keywords reused); installed; replay "Already installed"; no assignment on the Demo Keywords | Re-export states the provenance of all three Demo Keywords; installs in a fresh workspace; a later Core Release (R2) installs there, with replays; restored and further workspaces; restart and backup / restore identical (72 tables) |
| 0.1.0 backup restored | `22467d8a-…`, uncategorized | Ready; installed; replay unchanged; earlier rows kept | — |
| 0.1.2 Demo pack | `cef03f65-…`, uncategorized | Installed; replay "Already installed" | — |

Rejections kept (unit, `rules-wo2-keyword-sharing.test.ts`): a healing record with another creation time, another
Category, an unrelated id, `keyword.buff` with the same shape, no provenance, the 0.1.2 record with the 0.1.3 receipt,
and inconsistent provenance statements. Control 79 adds a `keyword.buff` record to the list and is caught.

## Healing prices on the installed pack (`b9500d7`)

Each Character is a Human, Arcana Expert, Medicine Trained (or Expert), whose primary Affinity (Trained) is the one the
Spell names, under Arcane Authority. Order: base MP (listed costs, then one −1 row per Medicine benefit) → one net
percentage → `unrounded = base × net ÷ 100` → round half up once. Every row was asserted and read back identically.

| Spell | Affinity | Medicine | Listed | Base | Net % | Unrounded | Final | Medicine after rounding (comparison only) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Direct Healing 2 CD, Single Target | Enhancement (Strength) | T | 15 | 14 | 90 | 12.6 | **13** | 13 |
| | Enhancement | T + E | 15 | 13 | 90 | 11.7 | **12** | 12 |
| | Evocation (Weakness 30) | T | 15 | 14 | 130 | 18.2 | **18** | 19 |
| | Evocation | T + E | 15 | 13 | 130 | 16.9 | **17** | 18 |
| | Conjuration (30 and 20; highest only) | T | 15 | 14 | 130 | 18.2 | **18** | 19 |
| | Divination (30) | T | 15 | 14 | 130 | 18.2 | **18** | 19 |
| | Manipulation (20) | T | 15 | 14 | 120 | 16.8 | **17** | 17 |
| Self Healing 2 CD, Self | Enhancement / Evocation / Conjuration / Divination / Manipulation | T | 8 | 7 | 90 / 130 / 130 / 130 / 120 | 6.3 / 9.1 / 9.1 / 9.1 / 8.4 | 6 / 9 / 9 / 9 / 8 | 6 / 9 / 9 / 9 / 9 |
| Stabilization, Touch | same order | T | 11 | 10 | 90 / 130 / 130 / 130 / 120 | 9 / 13 / 13 / 13 / 12 | 9 / 13 / 13 / 13 / 12 | same |

Affinity Authority: an Enhancement-Authority Direct Healing (Single Target) is INVALID — access satisfied for the Effect,
not for `targeting` or `duration` — and finalizing is refused (`CHARACTER.SIGNATURE_SPELL_NOT_FINALIZABLE`). Recorded as
W2-G23; nothing changed.

## During development

- The first pack-proof run after adding the Keyword failed on the `conflict` stage's expected list (two → three
  conflicts); the expectation was updated, since the WO12 world's `keyword.healing` has no Demo provenance.
- The first Demo-proof run failed with a healing Conflict because the Studio server was still the build from before the
  change; after `pnpm run build` it passed. The final run above rebuilt first.
- The price assertion first counted a 0 % Casting Conditions row as applied; the assertion now ignores 0 % rows.

## Still open

W2-C25 (P-04 provisional), W2-C27, W2-G23 (new), W2-G17's Sustain part and reroll, W2-G22; W2-C16–C20, W2-C22, P-01,
P-02. B2 stays incomplete (`b2-capability-gaps.md`). Hosted CI and the Windows jobs are pending. Nothing was merged or
installed into the live workspace.
