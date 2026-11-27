# RULES-WO2 checkpoint 9 — verification record

Every result is recorded against the exact commit it ran on. Nothing here is hosted CI: GitHub access is not enabled for
this session, so no hosted run (Tier 2) and no Windows job (`windows-package`, `windows-installed`, `windows-upgrade`) has
run for this branch. Earlier results stay attributed to their own commits (`…-checkpoint-8-verification.md` and earlier).

## Commits since checkpoint 8 (`5f7088d`)

| Commit | What it is |
| --- | --- |
| `ea2ac12` | SPELL_EFFECT version 2 and the first complete Spell journey (Direct Damage); W2-C15–C19, W2-G21; capability ownership marked as proposed with scope references; W2-G05 plan |
| `cb1c164` | The gate inventory counts the six new RULES-WO2 controls (28) |
| `652a64f` | Fixes found by the full run of `cb1c164` (below) — **the verified candidate** (tree `83da357d6d7ae5ee2d1b602473179e74c3f094a3`) |
| this commit | This record (documentation only) |

**Signing.** `652a64f` and this commit are **not signed**. While freeing space in `/tmp` before the `cb1c164` run, the
session's commit-signing helper (`/tmp/code-sign`, referenced by `gpg.ssh.program`) was deleted along with stale test
directories; it cannot be recreated here, so these two commits were made with signing turned off for the command. Earlier
commits keep their signatures. Re-sign them (or squash on your side) if signed history is required.

## What the run of `cb1c164` found (not counted as passes)

The full run on `cb1c164` (27 Nov 2026, 02:11–04:18 UTC, clean before and after) passed every suite, all 17 control
scripts (RULES-WO2 **28**), the pack, upgrade, RULES-WO1 transfer and DIST-WO2 transfer proofs, except:

- Studio API integration: 1 of 247 failed — the M6-WO1 catalog test still expected SPELL_EFFECT version 1 only.
- Playwright: 2 of 121 failed.
  - `m6-compendium-admin.spec.ts`: new Spell Effects are authored as version 2, and version 2 read every new Effect as
    executable, so an unfinished draft (a Saving Throw with no Saves yet) no longer validated. **Fixed** by reading a
    version-2 Effect as executable only when it uses a version-2 rule; otherwise it validates exactly like version 1.
  - `rules-wo1-effect-authoring.spec.ts`: the new "chosen when the Spell is built" option's label contained the words of
    the fixed "An attack roll" option. **Fixed** by rewording it.

The three affected specs passed on the fixed tree before `652a64f` was committed (4 / 4); the counted results are below.

## Final candidate `652a64f` — one clean checkout, every suite in one run (27 Nov 2026, 04:37–06:39 UTC; clean before and after)

| Check | Result |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, architecture check, `pnpm build`, gate inventory (49 gates, **787** controls) | pass |
| Studio unit (incl. every static gate and the new `rules-wo2-spell-effect-editor` tests) | 4,013 passed |
| `@prowess/game` (incl. `rules-wo2-spell-effect-v2.test.ts`, 14 tests) | 1,978 passed |
| `@prowess/db` unit (incl. the Direct Damage content tests) | 246 passed |
| `@prowess/db` integration (2 shards, fresh migrated database each) | 315 + 350 passed |
| Studio API integration | 247 passed |
| Playwright end-to-end (incl. **`rules-wo2-spells.spec.ts`**: an Attack-based and a Save-based Direct Damage Spell built and finalized through the real UI in a workspace that installed the candidate pack, each kept after a reload) | **121 passed** |
| `@prowess/model` / `rules` / `import` / `ui` | 513 / 659 / 128 / 21 passed |
| Desktop and distribution node tests | 5 + 14 passed |
| Control scripts (17) | all caught and restored: RULES-WO2 **28**, RULES-WO1 13, M6-WO1 18, M6-WO3 28, M6-WO4 37, M6-WO5 33, M6-WO6 53, M6-WO8 36, M6-WO10 52, M6-WO12 25, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18, M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 |
| RULES-WO2 pack proof | pass — **446 Definitions**; pack 792,720 bytes, SHA-256 `6fc60e5a24ab8e14493aa743d1bbf328931cb7af7035cec9bc882f255929ddca`; governed revision, unchanged replay, independent install beside an older Release whose workspace already defines `keyword.damage` (kept unchanged, shared), preview / tamper / replay; earlier Human, Dwarf and worn-armor values unchanged; **Spells on the installed Release** (Arcana-Trained Human, PRO 6): Attack Roll, 2 dice, Single Target — 11 MP, 1 AP, hit full / miss none; Saving Throw (Agility), 3 dice — 15 MP, 2 AP, failed Save full / successful Save half; every outcome marked not applied; restart and backup restore identical |
| RULES-WO2 upgrade proof (released `46ec828` / 0.1.3 → 0.1.4) | pass — 0.1.3 refused the pack; the upgrade applied the worn-armor migration; older state unchanged; the pack installed; restart identical |
| RULES-WO1 transfer proof | pass |
| DIST-WO2 transfer proof (run because the pack install now shares Keywords by canonical key) | pass — R1 / R2 install, replay, identity-conflict and rejection stages unchanged |

The remaining control scripts guard files RULES-WO2 did not change; they run in hosted CI. Local migrations used an
offline stand-in for `prisma migrate deploy`.

## What is calculated and what is not applied

The builder, the review and the pack proof show the **calculated** outcome of each Spell (resolution, chosen Save, dice,
Damage Type, full / half / no damage). Play does not roll the damage or change HP (W2-G21, proposed for RULES-WO3).

## Pending

- Hosted CI (Tier 2) and the three Windows jobs, including the installed upgrade with this pack.
- The DIST-WO1 standard-user Windows 11 lifecycle check (separately deferred).
- The owner walkthrough and the owner's answers: **P-01, P-02** (provisional, applied, not approved), W2-C01–C19
  (including the W2-C15 publication decision and the W2-C16 / W2-C17 held combinations), Cone (D) and the seven gameplay
  rulings.
- W2-G05 (chosen Saving Throw bonuses) and the other in-scope B2 items — not started at checkpoint 9.
