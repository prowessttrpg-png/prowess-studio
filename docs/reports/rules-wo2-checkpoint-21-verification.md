# RULES-WO2 checkpoint 21 — verification record (remaining Debuff and Control Effects; Ongoing Damage; held groups named)

Every result names the commit it ran on. All runs were local, on a clean working tree. They are **not hosted CI**, and
**no Windows job has run**. Checkpoint 20 (`e6249b2`) is preserved unchanged beneath these commits.

**Correction to the checkpoint-20 record.** Checkpoint 20 ran **22 selected browser tests**
(`rules-wo2-spells.spec.ts` 11; `rules-wo2-armor`, `m6-signature-spell` and `m6-character-sheet` 11). That is not the
complete Playwright suite. The same 22 tests ran here, and the rest of the browser suite has not run.

## Commits

| Commit | Tree | What it is |
| --- | --- | --- |
| `1a72f33` | `d76f0204…` | Eleven Effects populated; Debuff and Control branch rules reviewed; W2-G28 / G29 / G30, W2-C32 / C33 registered; Keyword mapping register; README section 25 |
| `ab808d2` | `38f46e39…` | W2-G27 bounded proposal (documentation only). **The verified candidate** (also the partial recovery bundle) |
| this commit | | Documentation only: this record |

## Checks (one full run, all on `ab808d2`)

| Check | Result |
| --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | pass |
| `@prowess/game` unit | 2,037 passed (no game code changed) |
| `@prowess/db` unit (the new records against the source; Ongoing Damage; held Effects absent; table-judgment list) | 329 passed |
| Studio unit (static gates; gate inventory 854) | 4,079 passed |
| `@prowess/db` integration | 694 passed |
| Studio API integration | 247 passed |
| Playwright, **22 selected tests** (`rules-wo2-spells.spec.ts` 11; `rules-wo2-armor`, `m6-signature-spell`, `m6-character-sheet` 11) | 22 passed. The complete browser suite was not run |
| RULES-WO2 pack proof (export, receiver, conflict, fresh, resume, backup, restore) | pass. Pack 1,047,138 bytes, SHA-256 `dc599f2e3f3fe252f109fc85e1f18aafaa91fb465d83bc965c83e5872581cb74` |
| RULES-WO2 upgrade proof | pass |
| Released Demo upgrade proof (0.1.0 backup, 0.1.2 and 0.1.3 packs, onward, restart, restore) | pass |
| DIST-WO2 transfer proof | pass |
| RULES-WO2 controls (95) | all caught and restored |
| DIST-WO2 controls (4) | all caught and restored |

**Earlier, recorded for completeness.** A Studio unit run on the uncommitted tree had one timeout. The test was
`m3-final-static` "no .docx … in reachable history", which runs `git` over the history: 5 s exceeded while other suites
were running. It passed alone in 1.7 s and passed in the full run above, and nothing was changed for it.

## Proven on the installed pack (`ab808d2`)

Vessa (Arcana Expert, Arcane Authority) names Enhancement. Enhancement has a Control Weakness (+10%) and a Damage
Weakness (+30%), and no Debuff Strength or Weakness. Every price includes Single Target's 3 MP base.

| Effect | Build | Result |
| --- | --- | --- |
| Poisoned State (s993) | 1 round | **11 MP** (8 + 3) |
| Force Push (s1094) | Instant | **14 MP** ((10 + 3) × 110%) |
| Suppress (s1099) | 2 rounds | **21 MP** ((12 + 4 + 3) × 110%) |
| Shock (s1098) | 2 rounds | refused (exactly 1 round) |
| Shock | Enhancement under Affinity Authority | refused (not listed, W2-C31) |
| Sleep (s1088) | Arcana Expert | refused (needs Arcana Master) |
| Ongoing Damage (s847) | 2 dice, 2 rounds | **23 MP** ((6 + 6 + 3 + 3) × 130%) |

Every checkpoint-19 and checkpoint-20 proof still holds, including W2-C30, W2-C31 and the fresh workspace (17 / 23 MP).

## Catalogue status after checkpoint 21

Batch B3 has 1,302 of 5,196 entries resolved (899 at checkpoint 20). 240 are application gaps and 13 are table
judgment.

- **Complete sections** (every entry resolved):
  - Debuff branch rules: s974, s975, s977–s982, s985, s986, s990, s995, s1001, s1004.
  - Control branch rules: s1073, s1075–s1077, s1080, s1081, s1083–s1085, s1089, s1093, s1097, s1100, s1105, s1110–s1113,
    s1115.
  - Buff Rank Value s1035 (unchanged).
- **Populated; the remaining entries are application gaps** (play does not apply the outcome, W2-G21 / W2-G26), plus
  table judgment where the text gives the GM the decision: every populated Debuff and Control Effect section
  (s987–s1005, s1086–s1104, except the held ones below) and Ongoing Damage s847.
- **Blocked by a ruling:**
  - Silence s1101 (W2-C32).
  - Damage Conversion Traits s862–s874 (W2-C33).
  - Cleanse Effects s934–s939 (W2-C27).
  - Area, Line, Cone and Chain Damage (W2-C16, W2-C17).
  - Shock's Chain delivery (W2-C17).
- **Blocked by a contract dependency:**
  - Saving Throw Distortion s992, Corrode s998, Control Zone s1106 and Ongoing Healing s922–s923 (W2-G28).
  - Spell Traits (W2-G29).
  - Spell Interference s1116–s1129 (W2-G30).
  - Tactical Uplink and the Sustained Duration (KM-02, B4).
- **Not yet reviewed:**
  - The Buff branch rules (s1029–s1039, s1041, s1044, s1048, s1050, s1052, s1053).
  - The Maneuver chapter (s1978–s2105).

## Still open

- W2-C27.
- The Keyword mappings KM-01–KM-06.
- W2-C16–C20, W2-C22, W2-C32 and W2-C33.
- P-01 and P-02.
- W2-G24, W2-G26, W2-G27 (proposal awaiting review), W2-G28, W2-G29 and W2-G30.
- The source-specific access exceptions (s1259, s1295, s1330, s1427, s1689).
- **B2 stays incomplete**, as listed in `b2-capability-gaps.md`.
- Hosted CI and Windows verification are **pending**.

Nothing was merged or installed into the live workspace. The unchanged GitHub authorization was not retried. No later
work order was started.
