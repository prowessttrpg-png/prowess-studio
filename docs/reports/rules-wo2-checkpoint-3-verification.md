# RULES-WO2 checkpoint 3 — verification record

Every result is recorded against the exact commit it ran on. Nothing here is hosted CI: GitHub access is not enabled for
this session, so no hosted run exists for this branch yet.

## Commits

| Commit | What it is |
| --- | --- |
| `2b92634` | Checkpoint 2 (Stone Build, entry ledger, B1 pack proof, Athletics Trained / Expert) |
| `fcf4877` | Checkpoint 3 (reconciled ledger, Athletics Master and Throw Distance, Survival, application 0.1.4, upgrade proofs) — tree `492608e6f20a74306beeda0c0ef6bb3363b3e394` |
| `4628b34` | One control-script fix found by verifying `fcf4877` (below); no application, content or test change |
| this commit | This record and the README pointer (documentation only) |

## Checkpoint 2 — full Studio unit rerun after the CI-label fix

Clean worktree of `2b92634` (0 uncommitted files), packages rebuilt from that commit: **125 files, 3,987 tests passed**.

## Final candidate `fcf4877` — one clean checkout, all suites in one run (25 Nov 2026, 08:08–09:42 UTC; clean before and after)

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, architecture check, `pnpm build`, gate inventory | pass |
| Studio unit (incl. every static gate) | 3,989 passed |
| `@prowess/game` | 1,943 passed |
| `@prowess/db` unit | 219 passed |
| `@prowess/db` integration (2 shards, fresh migrated database each) | 309 + 352 passed |
| Studio API integration | 247 passed |
| Playwright end-to-end (incl. RULES-WO1 V01 About page, now reading the built version) | 118 passed |
| `@prowess/model` / `rules` / `import` / `ui` | 513 / 659 / 128 / 21 passed |
| Desktop and distribution node tests (incl. installed-upgrade test) | 5 + 14 passed |
| RULES-WO2 controls | 12 of 12 caught and restored |
| RULES-WO1 controls / M6-WO1 controls | 13 / 18 caught and restored |
| **M6-WO3 controls** | **failed**: the control "unsupported Ancestry schema version accepted" anchored on `ANCESTRY: active("ANCESTRY"),`, which RULES-WO2 changed. Fixed in `4628b34` (see below) |
| RULES-WO2 pack proof | pass — pack 157,051 bytes, SHA-256 `20c8ea47…e3ab59` |
| RULES-WO2 upgrade proof (released build 46ec828 / 0.1.3 → this build) | pass — released build refused the pack ("Unsupported Definition schema: ANCESTRY/ANCESTRY@2"), nothing written; candidate 0.1.4 installed it; Dwarf Armor 3 at STR 5 |
| RULES-WO1 transfer proof (packs, restart, restore) | pass |

## Control fix `4628b34` — every control script that touches a file RULES-WO2 changed, re-run

The M6-WO3 control now adds an unregistered ANCESTRY version 3 (still refused by the M6-WO3 registry characterization).
Re-run on `4628b34` (clean before and after, 09:48–10:52 UTC): M6-WO3 28, M6-WO4 37, M6-WO5 33, M6-WO6 53, M6-WO8 36,
M6-WO12 25, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18, M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 — **all caught and restored**.
These are every control script that names a file changed since `46ec828` (application, game and CI files). The remaining
control scripts guard files RULES-WO2 did not change; they run in hosted CI.

## Not run here

- Hosted CI (Tier 2) and the three Windows jobs (`windows-package`, `windows-installed`, `windows-upgrade`), including the
  installed upgrade from the released 0.1.3 installer with the candidate pack — they need the branch pushed.
- The DIST-WO1 standard-user Windows 11 lifecycle check (separately deferred).
- Local migrations ran through an offline stand-in for `prisma migrate deploy` (the schema engine download is blocked
  here). RULES-WO2 adds no migration and no schema change.
