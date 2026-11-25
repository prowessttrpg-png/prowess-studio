# RULES-WO2 checkpoint 4 — verification record

Every result is recorded against the exact commit it ran on. Nothing here is hosted CI: GitHub access is not enabled for
this session, so no hosted run (Tier 2) and no Windows job (`windows-package`, `windows-installed`, `windows-upgrade`) has
run for this branch. Earlier results stay attributed to their own commits
(`docs/reports/rules-wo2-checkpoint-3-verification.md`).

## Commits since checkpoint 3 (`466860e`)

| Commit | What it is |
| --- | --- |
| `960385d` | Accounting: table judgment vs application gaps; unreviewed sections provisional |
| `5d58798` | W2-G04: Skill benefit version 2 (HP, Movement, Initiative bonuses), MAXIMUM_HP bonus target, Maximum HP revision |
| `f5bcb55` | B1 DC reference rule; B2 weapon / shield reconciliation, weapon catalog and construction rule in the candidate, armor records |
| `a77a124` | README pack size — **the verified candidate** (tree `f61e380d2455a2d2a64540c3dca9706b2a18af04`) |
| this commit | This record (documentation only) |

## Final candidate `a77a124` — one clean checkout, every suite in one run (25 Nov 2026, 20:40–23:06 UTC; clean before and after)

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, architecture check, `pnpm build`, gate inventory (49 gates, 773 controls) | pass |
| Studio unit (incl. every static gate) | 3,992 passed |
| `@prowess/game` | 1,948 passed |
| `@prowess/db` unit | 226 passed |
| `@prowess/db` integration (2 shards, fresh migrated database each) | 309 + 352 passed |
| Studio API integration | 247 passed |
| Playwright end-to-end | 118 passed |
| `@prowess/model` / `rules` / `import` / `ui` | 513 / 659 / 128 / 21 passed |
| Desktop and distribution node tests | 5 + 14 passed |
| Control scripts touching any file changed since `46ec828` (17 scripts) | all caught and restored: RULES-WO2 14, RULES-WO1 13, M6-WO1 18, M6-WO3 28, M6-WO4 37, M6-WO5 33, M6-WO6 53, M6-WO8 36, M6-WO10 52, M6-WO12 25, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18, M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 |
| RULES-WO2 pack proof | pass — 341 Definitions; pack 573,748 bytes, SHA-256 `544f298f…2aad`; earlier candidate → governed revision (Release 1 unchanged); unchanged replay creates nothing; independent install beside an older Release; preview / tamper / replay; Human HP 24, Movement 25, Throw Distance +25 ft from bonuses; Dwarf Armor 3, with Long Blade + Light Shield Armor 4 and Dodge +1; restart and backup restore identical |
| RULES-WO2 upgrade proof (released build `46ec828` / 0.1.3 → 0.1.4) | pass — 0.1.3 refused the pack ("Unsupported Definition schema: ANCESTRY/ANCESTRY@2"), nothing written; 0.1.4 installed it on the same database; Dwarf Armor 3; older Release, Character, play state and encounter unchanged; restart identical |
| RULES-WO1 transfer proof | pass |

The remaining control scripts guard files RULES-WO2 did not change; they run in hosted CI. Local migrations used an
offline stand-in for `prisma migrate deploy` (the schema engine download is blocked here); RULES-WO2 adds no migration.

## Pending

- Hosted CI (Tier 2) and the three Windows jobs, including the installed upgrade from the released 0.1.3 installer with
  the candidate pack (the job is prepared; it needs the branch pushed).
- The DIST-WO1 standard-user Windows 11 lifecycle check (separately deferred).
- The owner walkthrough.
