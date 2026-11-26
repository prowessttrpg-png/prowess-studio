# RULES-WO2 checkpoint 5 — verification record

Every result is recorded against the exact commit it ran on. Nothing here is hosted CI: GitHub access is not enabled for
this session, so no hosted run (Tier 2) and no Windows job (`windows-package`, `windows-installed`, `windows-upgrade`) has
run for this branch. Earlier results stay attributed to their own commits
(`docs/reports/rules-wo2-checkpoint-4-verification.md`, `…-checkpoint-3-verification.md`).

## Commits since checkpoint 4 (`6c459d6`)

| Commit | What it is |
| --- | --- |
| `bba4127` | Bounded, collision-resistant Skill-benefit bonus identifiers (regression test, control 15); fixed Survival benefits re-classified as application gap W2-G12 / canon question W2-C05 |
| `8bdab90` | Worn Armor (W2-G10): table, migration, route, sheet slot, profile wiring; general weapon rules s512–s538 and Martial s353–s373 reviewed; W2-G13, W2-G14, W2-C06–C08 recorded |
| `3eb1910` | Fixes found by the full rerun of `8bdab90` (below) |
| `4c03eb8` | Studio reads the capability state by key — **the verified candidate** (tree `af73dc344ecf253da8138a17444fb7c6bb411390`) |
| this commit | This record (documentation only) |

## What the earlier runs found (not counted as passes)

- `bba4127` was only partly checked when committed. The first full Studio run after it (on `8bdab90`) showed the M5-WO1 and
  M5-WO2 audits rejecting `Math.imul` in `character/advancement.ts` (game code may not do hidden math). The digest moved to
  `internal/stable-id.ts` (infrastructure, no `Math` call) in `8bdab90`; it produces identical identifiers, pinned by a
  known vector in `rules-wo2-skill-bonuses.test.ts`.
- The full run on `8bdab90` (26 Nov 2026, 01:34–03:44 UTC) failed: `pnpm typecheck` (two test files), two RULES-WO1
  Phase C unit tests and the P02 end-to-end test (they still expected ARMOR to be reference-only), the public-surface guard
  and the M6-WO3 migration-order check (new export and migration not yet listed), and the pack proof (8 Skill benefits, not
  6). Every other suite and all 17 control scripts passed there. Fixed in `3eb1910`.
- The run on `3eb1910` stopped at the Studio unit suite: the M6-WO1 audit forbids the M5 vocabulary literal
  `"REFERENCE_ONLY"` in Studio source. Fixed in `4c03eb8`.

## Final candidate `4c03eb8` — one clean checkout, every suite in one run (26 Nov 2026, 04:06–06:12 UTC; clean before and after)

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, architecture check, `pnpm build`, gate inventory (49 gates, 779 controls) | pass |
| Studio unit (incl. every static gate) | 4,008 passed |
| `@prowess/game` | 1,957 passed |
| `@prowess/db` unit | 231 passed |
| `@prowess/db` integration (2 shards, fresh migrated database each; includes `rules-wo2-worn-armor.test.ts`) | 315 + 350 passed |
| Studio API integration | 247 passed |
| Playwright end-to-end | 118 passed |
| `@prowess/model` / `rules` / `import` / `ui` | 513 / 659 / 128 / 21 passed |
| Desktop and distribution node tests | 5 + 14 passed |
| Control scripts touching any file changed since `46ec828` (17 scripts) | all caught and restored: RULES-WO2 **20**, RULES-WO1 13, M6-WO1 18, M6-WO3 28, M6-WO4 37, M6-WO5 33, M6-WO6 53, M6-WO8 36, M6-WO10 52, M6-WO12 25, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18, M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 |
| RULES-WO2 pack proof | pass — **350 Definitions** (8 Skill benefits, 29 Actions, 9 Armors); pack 594,551 bytes, SHA-256 `d4a67896…bd58082`; earlier candidate → governed revision (Release 1 unchanged); unchanged replay creates nothing; independent install beside an older Release; preview / tamper / replay; Human HP 29 (Base 8 + CON 6 + Athletics 5 + Survival 5 + Martial 5), Movement 25; Dwarf Armor 3 → with Long Blade + Light Shield 4 (Dodge 7 → 8) → wearing Heavy Tactical Plate 9, Movement 25 → 20, Dodge 8 (AGI 4 within the cap of 5); restart and backup restore identical, worn-armor row included |
| RULES-WO2 upgrade proof (released build `46ec828` / 0.1.3 → 0.1.4) | pass — 0.1.3 refused the pack ("Unsupported Definition schema: ANCESTRY/ANCESTRY@2"), nothing written; the upgrade applied the one RULES-WO2 migration (empty `character_worn_armor`); the older Character wears nothing and reads identically; 0.1.4 installed the pack; Dwarf Armor 3, + 4 wearing a Reinforced Breastplate; older Release, Character, play state and encounter unchanged; restart identical |
| RULES-WO1 transfer proof | pass |

The remaining control scripts guard files RULES-WO2 did not change; they run in hosted CI. Local migrations used an
offline stand-in for `prisma migrate deploy` (the schema engine download is blocked here).

## Pending

- Hosted CI (Tier 2) and the three Windows jobs, including the installed upgrade from the released 0.1.3 installer with
  the candidate pack (the job is prepared; it needs the branch pushed). The Windows upgrade now also applies the worn-armor
  migration.
- The DIST-WO1 standard-user Windows 11 lifecycle check (separately deferred).
- The owner walkthrough, and the owner's decisions on W2-C01–C08, Cone (D) and the seven gameplay rulings.
