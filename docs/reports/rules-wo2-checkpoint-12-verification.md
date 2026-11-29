# RULES-WO2 checkpoint 12 — verification record (P-03's future-update path)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run. The checkpoint 11 split stands unchanged: broad checks on `4284e8f`, then
the corrected proofs on `60c5ebd` (whose only change was the order of one comparison).

## Commit

| Commit | Tree | Signed | What it is |
| --- | --- | --- | --- |
| `60bb32e` | `41bfdeed…` | yes | P-03 provenance travels with a transfer (optional manifest `keywordProvenance`, verified on export and on receipt); the R1 → re-export → R2 proof; database negative tests; RULES-WO2 controls 47–49 — **the verified candidate** |
| this commit | | | This record (documentation only) |

## Checks run (affected by the change: the content-pack manifest, export and install; the gates; the proofs)

| Check | Commit | Result |
| --- | --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | `60bb32e` | pass |
| `@prowess/db` unit (incl. the P-03 transfer decisions) | `60bb32e` | 260 passed |
| Studio unit (incl. every static gate; gate inventory 49 gates, **808** controls) | `60bb32e` | 4,035 passed |
| `@prowess/db` integration (fresh migrated database), incl. the new P-03 tests: a later Release with and without a statement, wrong Category, inconsistent and unrecognized statements | `60bb32e` | 682 passed |
| Studio API integration | `60bb32e` | 247 passed |
| DIST-WO2 transfer proof (the manifest format gained an optional field) | `60bb32e` | pass |
| Control scripts RULES-WO2 (**49**), DIST-WO2 (4) | `60bb32e` | all caught and restored, working tree unchanged |
| RULES-WO2 pack proof (equivalent-Keyword receiver) | `60bb32e` | pass — 446 Definitions; pack 796,119 bytes, SHA-256 `a5e76c31815c2ccd0c08b811c085d8b828eecc47e21df6f85dae1ecfdba68aad`; `conflict` stage refused, nothing written |
| RULES-WO2 upgrade proof (equivalent-Keyword workspace) | `60bb32e` | pass |
| **Released Demo upgrade proof** | `60bb32e` | pass — below |

These were not rerun: the game, model, rules, import and ui unit suites (unchanged since `4284e8f`); Playwright; the
RULES-WO1 transfer proof; and the other 21 control scripts. The change touches only `@prowess/db` content-pack code, its
tests, the gates, the proof scripts and documentation. Studio bundles `@prowess/db`, so the content-pack routes did
change. They were exercised through the Studio API integration and through the Demo upgrade proof, which drives this
build's production server over HTTP. The browser journeys were not rerun.

## The future-update path (on `60bb32e`)

Core R1 (the candidate without its worn-armor records) and R2 (the full candidate, a governed revision of the same
Ruleset) were prepared and exported from their own source database. R1 SHA-256 is `9384b552…`; R2 SHA-256 is
`b61e34d0…`. Both are original, categorized packs.

| Step | Result |
| --- | --- |
| Released 0.1.3 with its unchanged Demo pack, the installed-upgrade workspace, upgrade, candidate | as at checkpoint 11 (everything preserved; play continues) |
| 1. The Demo workspace installs R1 | Ready → Installed; replay Already installed; the Demo Keywords kept |
| 2. It exports R1 | the re-export states both Demo records' provenance (`keywordProvenance`); only Keyword files differ from the original |
| → a fresh workspace | Installed; the original R1: Already installed |
| 3. That workspace installs the original, categorized R2 | preview Ready, wrote nothing; Installed; the transferred Demo records kept (no second `keyword.damage`, still uncategorized); every earlier row kept |
| 4. Characters | the R1 Character's row and sheet are unchanged; a new Character is created on R2 and builds Direct Damage at 11 / 15 MP |
| 5. Replay | R2, R1 and the R1 re-export are all "Already installed" |
| Restart | identical; R2 Already installed |
| Backup / restore of that workspace | every table identical; the R1 Character unchanged; R2 and R1 Already installed |
| Further onward: R2 exported from it | still states the provenance |
| → a further workspace: R1-from-it, then the original R2 | Installed, Installed; the original R1 and the R2 re-export: Already installed |
| → another: R2-from-it, then the originals | Installed; the original R2: Already installed; the original R1: Installed |
| The upgraded Demo workspace itself installs R2 | Installed; replay Already installed; its Demo Keywords unchanged (asserted by the proof; not written into the evidence file) |
| Restart and restore of the Demo workspace; the 0.1.0 Demo workspace; the 0.1.2 Demo pack | as at checkpoint 11 (with R1) |

## Still open

W2-C21 stays open: P-03, including this transfer path, is provisional until the owner accepts the complete proposal
(`docs/content/rules-wo2/w2-c21-demo-keywords.md`). W2-C20 (changing a recorded Saving Throw choice), W2-C18, W2-C19,
P-01 and P-02 are unchanged.
