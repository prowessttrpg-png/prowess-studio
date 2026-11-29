# RULES-WO2 checkpoint 11 — verification record

Every result names the exact commit it ran on. All runs were made on a clean working tree (`git status` empty before and
after), checked out at that commit, and are local, not hosted CI. GitHub access is still not enabled for this session,
so no hosted run and no Windows job has run. Earlier results stay attributed to their own commits; the checkpoint 10
record's attribution is corrected in that record.

## Commits since checkpoint 10 (`22a9652`)

| Commit | Tree | Signed | What it is |
| --- | --- | --- | --- |
| `4284e8f` | `adbf0bbd…` | yes | P-03 (provisional) for W2-C21; the released Demo upgrade proof; Saving Throw choices at creation and advancement; RULES-WO2 controls 42–46; the corrected checkpoint 10 attribution |
| `60c5ebd` | `2359c046…` | yes | The pack proof's conflict stage compares its two messages in a stable order — **the verified candidate** |
| this commit | | | This record (documentation only) |

`60c5ebd` differs from `4284e8f` only in `scripts/playtest/rules-wo2-pack.ts` (the order of one comparison).

## What the runs found (not counted as passes)

- **The final run of `4284e8f`:** the pack proof's `conflict` stage failed. It sorted the two conflict messages while they
  still carried random record ids, so its expected order held only by chance; it had passed at checkpoint 10 by luck.
  Fixed in `60c5ebd`, then the pack, upgrade and Demo upgrade proofs were run again on `60c5ebd` (below).
- **While building the Demo proof** (before `4284e8f`, not counted): onward transfer of the Demo workspace's re-export
  into a fresh workspace made the original Core pack a false "different pack receipt" conflict there. The original adds
  an Affinity Alignment Category that no Keyword uses once the Keywords are mapped. Such a Category is no longer counted
  when deciding whether a re-export is the installed Release; the database integration tests and the proof cover it.

## Results

| Check | Commit | Result |
| --- | --- | --- |
| `pnpm build` (packages and the Studio production build), `pnpm lint`, architecture check, `pnpm typecheck` | `4284e8f` | pass |
| `@prowess/model` / `rules` / `import` / `ui` | `4284e8f` | 513 / 659 / 128 / 21 passed |
| `@prowess/game` | `4284e8f` | 1,985 passed |
| `@prowess/db` unit (incl. the P-03 decisions) | `4284e8f` | 258 passed |
| Studio unit (incl. every static gate and `rules-wo2-save-prompt-ui.test.tsx`) | `4284e8f` | 4,034 passed |
| Desktop and distribution node tests | `4284e8f` | 19 passed |
| `@prowess/db` integration (one run, fresh migrated database), incl. the P-03 tests in real workspaces | `4284e8f` | 678 passed |
| Studio API integration | `4284e8f` | 247 passed |
| Playwright end-to-end, every spec. It uses the build above and includes the new journeys in `rules-wo2-spells.spec.ts`: completing Core Creation asks for the Dwarf's three pending Saving Throw choices, records Athletics → CON (CON Save +1), and leaves the others unapplied on the sheet; advancing to Level 3 by training Insight asks for its PER / RES choice, records RES (+1), and a second choice is refused (422). The Direct Damage, sheet-choice and worn-armor journeys are unchanged | `4284e8f` | **124 passed** |
| DIST-WO2 and RULES-WO1 transfer proofs | `4284e8f` | pass |
| Control scripts (23), all caught and restored, working tree unchanged | `4284e8f` | RULES-WO2 **46**, RULES-WO1 13, DIST-WO2 4, M6-WO1 18, M6-WO2 18, M6-WO3 28, M6-WO4 37, M6-WO5 33, M6-WO6 53, M6-WO7 68, M6-WO8 36, M6-WO9 46, M6-WO10 52, M6-WO11 25, M6-WO12 25, M7-WO1 10, PRE-M7-WO1 13, M5-WO1 17, M5-WO2 18, M5-WO5 29, M5-WO8 8, M5-WO9 12, M5-WO12 26 |
| Gate inventory | `4284e8f` | 49 gates, **805** controls |
| RULES-WO2 pack proof (**equivalent-Keyword receiver**, constructed; not the released Demo workspace) | `60c5ebd` | pass — **446 Definitions**; pack 796,119 bytes, SHA-256 `2ae98fa6bdcf15efa79097332495fcb968b047febbca63a42ae972a3e3f719eb`; governed revision, unchanged replay, preview / tamper / replay; Saving Throws as at checkpoint 10 (Dwarf CON 6 → 7, PER 3 → 4); Spells 11 MP / 1 AP and 15 MP / 2 AP; `conflict` stage (WO12 test-world Keywords, no Demo provenance): Conflict, install refused, nothing written; restart and backup restore (71 tables) identical |
| RULES-WO2 upgrade proof (**equivalent-Keyword workspace**, constructed with the released build's services) | `60c5ebd` | pass — 0.1.3 refused the pack; both RULES-WO2 migrations applied; the pack installed; Dwarf Armor 3, +4 worn; CON Save 6 → 7 after its choice; restart identical |
| **Released Demo upgrade proof** (`verify-rules-wo2-demo-upgrade.mjs`) | `60c5ebd` | pass — see below |

## The released Demo upgrade path (on `60c5ebd`)

**Inputs.**

- The released build: `46ec828` (tree `42219029…`), 0.1.3, as named by `upgrade-baseline.json`.
- Its installed package's `prototype.json`: package `58d2bc8b…`.
- That package's own `Demo.prowesspack`, unchanged. Its SHA-256 `4c49874a…beddf`, content digest `c3c93eb8…` and Release
  `e5174e66-…` equal the package identity.
- The Core pack above.

Both applications ran as production servers of their own builds and were driven only through their HTTP routes. The
representative workspace and its checks are the installed-upgrade proof's own (`desktop/installed-upgrade.mjs`).

| Step | Result |
| --- | --- |
| 0.1.3, Demo first run (the launcher's checks) | Ready, sample provenance, recorded digest and Release; Installed. Its `keyword.damage` / `keyword.instant_effect` (`8a82e18b-…` / `bcbba44b-…`) are uncategorized |
| 0.1.3 workspace | authored Release, two completed Characters and a Draft, a two-sided encounter, one Character mid-turn (Move spent) |
| 0.1.3 shown the Core pack | refused (422 "Unsupported Definition schema: ANCESTRY/ANCESTRY@2"); nothing written |
| Upgrade | recovery backup (1,356,263 bytes), then migrations 31 → 33; receipts, Keywords and Categories unchanged |
| Candidate reads the workspace | every recorded Release, Character, sheet, play state, event and encounter preserved; play continues (another Move: AP 2; encounter version 6) |
| Core pack | preview Ready (1,350 to add, 2 reused — the Demo's two Keywords, P-03); preview wrote nothing; Installed; unchanged replay "Already installed"; one `keyword.damage` and one `keyword.instant_effect`, both the Demo's records, unchanged; the Demo receipt kept beside the Core receipt (original digest); every earlier row kept |
| Mechanics on the installed Release | Direct Damage: 11 MP / 1 AP (Attack) and 15 MP / 2 AP (Save, AGI), Bludgeoning — as in the equivalent-Keyword workspace; Dwarf Armor 3 (Stone Build +2); Athletics choice CON → CON Save 6 → 7 |
| A damaged copy of the Core pack | refused (422) |
| Onward: the Release re-exported from the upgraded Demo workspace | differs from the original only in `keyword-categories.json` and `keyword-definitions.json`; replays as "Already installed" there, as does the original |
| → a fresh workspace | Installed; then the original: Already installed; the re-export again: Already installed |
| → a workspace that installed the original (categorized Keywords) | Already installed; nothing written |
| → another Demo workspace | Demo Installed; re-export Installed; the original: Already installed |
| Restart | everything identical; the Core pack: Already installed |
| Restore (backup of 71 tables → a new database) | every table identical, receipts and ownership included; both packs "Already installed"; the Dwarf's sheet with its recorded choice identical |
| 0.1.0 workspace (Demo restored from the 0.1.0 package's `Demo.prowess-backup`, SHA-256 `52239be5…`, with the 0.1.0 build's own restore code and its 29 migrations), upgraded | Core pack Ready → Installed → replay Already installed; earlier rows kept; the 0.1.0 Demo Keywords (`1f7920ac-…`, `82c8f9e1-…`) kept uncategorized |
| 0.1.2 Demo pack (SHA-256 `451a3934…`), then the Core pack | Installed, Installed, Already installed |

**Not proven here:**

- The Windows installer itself, and the owner's live workspace. That workspace was not touched; the proof used only the
  released package's files, read from the installed package folders.
- The CI `windows-upgrade` job, which should take the same code path.

## What is applied and what is not

- **P-03 is provisional.** W2-C21 stays open until the owner answers (`docs/content/rules-wo2/w2-c21-demo-keywords.md`).
  Every Category difference other than the six released Demo records against Affinity Alignment, with their provenance,
  is still refused.
- **W2-G05.** Pending Saving Throw choices are asked for at the end of Core Creation and of an advancement, with the
  sheet's control. A choice left for later is shown and not applied. Changing a recorded choice is not offered: a
  temporary restriction while W2-C20 is open, not canon.
- W2-C18, W2-C19, W2-C20, W2-C21, P-01, P-02 and P-03 remain open or provisional. The Spell prices reflect the candidate's
  current Keyword choices only.
