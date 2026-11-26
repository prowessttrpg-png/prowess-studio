# RULES-WO2 checkpoint 6 — verification record

Every result is recorded against the exact commit it ran on. Nothing here is hosted CI: GitHub access is not enabled for
this session, so no hosted run (Tier 2) and no Windows job (`windows-package`, `windows-installed`, `windows-upgrade`) has
run for this branch. Earlier results stay attributed to their own commits (`…-checkpoint-5-verification.md` and earlier).

## Commits since checkpoint 5 (`d2044b6`)

| Commit | What it is |
| --- | --- |
| `1a31ac8` | The Armor Dodge cap follows the Release's own Dodge formula (regression tests, controls 21–22); the Armor browser journey; P-01 / P-02 labelled provisional |
| `117d765` | The ten remaining Skills and Affinity access (s677–s687) reviewed; every B2 section reviewed; 75 records |
| `07ed1e1` | Typecheck fix in the content test — **the verified candidate** (tree `787e3f526c3b319d94ce65b1f6d0c9f6c100f57f`) |
| this commit | This record (documentation only) |

## Final candidate `07ed1e1` — one clean checkout (26 Nov 2026)

The full run started 07:08 UTC and ended 09:31 UTC, clean before and after. During its last control scripts the sandbox
ran out of disk space: the M5-WO5 control run failed to start, and the logs of M5-WO8, M5-WO9, M5-WO12, the pack, upgrade
and RULES-WO1 transfer proofs were lost. After space was freed, exactly those seven were rerun on the **same commit and
clean tree** (09:49–10:00 UTC, clean before and after). Results below are from those two invocations; nothing from the
lost logs is counted.

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, architecture check, `pnpm build`, gate inventory (49 gates, 781 controls) | pass |
| Studio unit (incl. every static gate) | 4,008 passed |
| `@prowess/game` (incl. the Dodge-cap regression suite) | 1,963 passed |
| `@prowess/db` unit | 234 passed |
| `@prowess/db` integration (2 shards, fresh migrated database each) | 315 + 350 passed |
| Studio API integration | 247 passed |
| Playwright end-to-end (incl. **`rules-wo2-armor.spec.ts`**: equip, replace, remove armor through the UI and API; values checked against the server sheet after reloads) | 119 passed |
| `@prowess/model` / `rules` / `import` / `ui` | 513 / 659 / 128 / 21 passed |
| Desktop and distribution node tests | 5 + 14 passed |
| Control scripts (17) | all caught and restored: RULES-WO2 **22**, RULES-WO1 13, M6-WO1 18, M6-WO3 28, M6-WO4 37, M6-WO5 33, M6-WO6 53, M6-WO8 36, M6-WO10 52, M6-WO12 25, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18; rerun: M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 |
| RULES-WO2 pack proof (rerun) | pass — **425 Definitions**; pack 747,148 bytes, SHA-256 `16483c66…7753cd`; governed revision, unchanged replay, independent install beside an older Release, preview / tamper / replay; Human HP 29, Movement 25, Awareness Range 15 × PER + 5; Dwarf Armor 3 → 4 with a Light Shield → 9 in Heavy Tactical Plate, Movement 25 → 20, Dodge unchanged (AGI 4 within the cap of 5); restart and backup restore identical |
| RULES-WO2 upgrade proof (rerun; released `46ec828` / 0.1.3 → 0.1.4) | pass — 0.1.3 refused the pack; the upgrade applied the worn-armor migration; older state unchanged; the pack installed; Dwarf Armor 3, + 4 in a Reinforced Breastplate; restart identical |
| RULES-WO1 transfer proof (rerun) | pass |

The remaining control scripts guard files RULES-WO2 did not change; they run in hosted CI. Local migrations used an
offline stand-in for `prisma migrate deploy`.

## Pending

- Hosted CI (Tier 2) and the three Windows jobs, including the installed upgrade with this pack.
- The DIST-WO1 standard-user Windows 11 lifecycle check (separately deferred).
- The owner walkthrough and the owner's answers: P-01, P-02 (provisional interpretations, applied but not approved),
  W2-C01–C13, Cone (D) and the seven gameplay rulings.
