# RULES-WO2 checkpoint 8 — verification record

Every result is recorded against the exact commit it ran on. Nothing here is hosted CI: GitHub access is not enabled for
this session, so no hosted run (Tier 2) and no Windows job (`windows-package`, `windows-installed`, `windows-upgrade`) has
run for this branch. Earlier results stay attributed to their own commits (`…-checkpoint-6-verification.md` and earlier).

## Commits since checkpoint 6 (`673fb81`)

| Commit | What it is |
| --- | --- |
| `55d3b18` | Checkpoint 7: B2 gaps summarized by capability (`b2-capability-gaps.md`); Arcana Trained +5 MP / +1 Mana Efficiency applied (W2-G15 part) |
| `70142e7` | Checkpoint 8: Spell and Maneuver Targeting in the candidate with the M5-WO7 amendments; construction policies (W2-G19); B3 Targeting review — **the verified candidate** (tree `8dae56e125c4cd49840262102e8db7ab00f0d5df`) |
| this commit | This record and `b3-spell-effect-contract-fit.md` (documentation only) |

`55d3b18` had no full run of its own; its changes are inside `70142e7` and verified there.

## Final candidate `70142e7` — one clean checkout (26 Nov 2026, 20:44–22:42 UTC; clean before and after)

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, architecture check, `pnpm build`, gate inventory (49 gates, 781 controls) | pass |
| Studio unit (incl. every static gate) | **first run: 4,007 passed, 1 failed** — `m3-final-static.test.ts` "no .docx … in reachable history" hit its 5-second timeout while the suite ran in parallel. Not counted. Rerun on the same commit and clean tree: the file alone 31 / 31 passed (22:58 UTC), then the whole Studio unit suite **4,008 passed** (22:58–23:03 UTC) |
| `@prowess/game` | 1,964 passed |
| `@prowess/db` unit (incl. the B3 Targeting and construction-revision content tests) | 239 passed |
| `@prowess/db` integration (2 shards, fresh migrated database each) | 315 + 350 passed |
| Studio API integration | 247 passed |
| Playwright end-to-end (incl. `rules-wo2-armor.spec.ts`) | 119 passed |
| `@prowess/model` / `rules` / `import` / `ui` | 513 / 659 / 128 / 21 passed |
| Desktop and distribution node tests | 5 + 14 passed |
| Control scripts (17) | all caught and restored: RULES-WO2 22, RULES-WO1 13, M6-WO1 18, M6-WO3 28, M6-WO4 37, M6-WO5 33, M6-WO6 53, M6-WO8 36, M6-WO10 52, M6-WO12 25, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18, M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 |
| RULES-WO2 pack proof | pass — **444 Definitions** (SPELL_TARGETING 10, MANEUVER_TARGETING 9; Projectile Base MP 3; Line width `5 * ceil(pro / 2)`; construction rule with the condition, Maneuver cost and Effect Chain policies and no active-magic policy); pack 786,849 bytes, SHA-256 `72f948e67f17b3f9f45b23332311661e87ecc94e5dc36ea682aae8c8bb931484`; governed revision, unchanged replay, independent install beside an older Release, preview / tamper / replay; Human, Dwarf and worn-armor values as at checkpoint 6; restart and backup restore identical |
| RULES-WO2 upgrade proof (released `46ec828` / 0.1.3 → 0.1.4) | pass — 0.1.3 refused the pack; the upgrade applied the worn-armor migration; older state unchanged; the pack installed; restart identical |
| RULES-WO1 transfer proof | pass |

The remaining control scripts guard files RULES-WO2 did not change; they run in hosted CI. Local migrations used an
offline stand-in for `prisma migrate deploy`.

## Not proven by this run

- **W2-G19 is partly applied.** The construction policies are in the installed candidate, but no Spell or Maneuver is
  built from it: the candidate has no Spell Effect, Duration or Casting Condition records yet, and Signature Maneuvers
  also need the M6-WO8-A extension (W2-C15).
- Targeting is POPULATED only where the builder and play read it; area reach, Line of Sight / Effect, cover and Zone /
  Aura behaviour in play are W2-G20.

## Pending

- Hosted CI (Tier 2) and the three Windows jobs, including the installed upgrade with this pack.
- The DIST-WO1 standard-user Windows 11 lifecycle check (separately deferred).
- The owner walkthrough and the owner's answers: **P-01, P-02** (provisional, applied, not approved), W2-C01–C15, Cone
  (D) and the seven gameplay rulings.
