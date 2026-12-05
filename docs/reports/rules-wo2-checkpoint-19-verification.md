# RULES-WO2 checkpoint 19 — verification record (W2-C28 / W2-C29 decided; W2-G25 applied; Buffs)

Every result names the commit it ran on. All runs were local, on a clean working tree checked out at that commit. They
are not hosted CI, and no Windows job has run. Checkpoints 16–18 are preserved unchanged beneath these commits.

## Commits

| Commit | Tree | What it is |
| --- | --- | --- |
| `7f96da9` | `857ce810…` | W2-C28 and W2-C29 applied; W2-G25 (`durationTier`, `AUTHORITY_RANK`); six Buffs, Armor Shear, Expose; controls 86–91 |
| `cc97bd8` | `91379141…` | Defect fix: a pack carrying an Affinity carries its Strength and Weakness Keywords; control 92 |
| `1343a91` | `10d39f59…` | That link is exported, never required of an older pack (the released Demo packs read as before). **Partial recovery bundle** |
| `e5d9b73` | `3f19ad46…` | Saving Throw browser failure diagnosed (W2-G27; sheet waits 20 s, assertions unchanged); pack proof `fresh` role — **the verified candidate** |
| `c303ae8` | `7c76b26c…` | Control 26 follows the W2-C29 rank rule (a control-script fix only) |
| this commit | | Documentation only: this record, `w2-c30-w2-c31-decision.md`, README and register notes |

## Checks

| Check | Commit | Result |
| --- | --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | `e5d9b73` | pass |
| `@prowess/game` unit (incl. Duration tier, Authority rank, W2-C29 rank kept against a Strength match; every byte-identical M5 / M6 baseline) | `e5d9b73` | 2,036 passed |
| `@prowess/db` unit (Buff, Armor Shear, Expose content against the source; the Affinity Keyword link) | `e5d9b73` | 310 passed |
| Studio unit (static gates; gate inventory **851** controls) | `e5d9b73` | 4,079 passed |
| `@prowess/db` integration | `e5d9b73` | 694 passed |
| Studio API integration | `e5d9b73` | 247 passed |
| Playwright `rules-wo2-spells.spec.ts` (incl. Armor Reinforcement through Enhancement, Combat, 17 MP, in a fresh workspace; the Saving Throw journey) | `e5d9b73` | **11 passed** |
| Playwright `rules-wo2-armor`, `m6-signature-spell`, `m6-character-sheet` | `e5d9b73` | 11 passed |
| RULES-WO2 pack proof (export, receiver, conflict, **fresh**, resume, backup, resume) | `e5d9b73` | pass. Pack 966,965 bytes, SHA-256 `1faed279a9416a4cb32d94c91427f0552d09c368015487f4e34a9fff85c0629d` |
| RULES-WO2 upgrade proof | `e5d9b73` | pass |
| Released Demo upgrade proof (onward, restart / restore, 0.1.0 backup, 0.1.2 pack) | `e5d9b73` | pass; evidence `candidateTreeClean: true` |
| DIST-WO2 transfer proof | `e5d9b73` | pass |
| DIST-WO2 controls (4) | `e5d9b73` | all caught and restored |
| RULES-WO2 controls on `e5d9b73` | `e5d9b73` | **stopped at control 26** (not caught: since W2-C29 its single edit changed nothing). Nothing left mutated |
| RULES-WO2 controls (**92**) | `c303ae8` | all caught and restored; working tree unchanged |

The product code is identical in `e5d9b73` and `c303ae8`; only the control script differs.

### Earlier runs, kept for the record

- **`cc97bd8`:** a full run stopped when the Demo proof could not install the released 0.1.3 Demo pack in a second
  workspace. The new Affinity Keyword link was required, and the old pack does not carry those Keywords. Fixed in
  `1343a91`.
- **`1343a91`:** build, lint, typecheck, all unit tests and both integration suites passed. The Saving Throw browser test
  failed again. The run then ended when the environment restarted, before the proofs and controls. Logs are preserved.

## The Saving Throw browser failure

It failed twice at two different steps: once waiting for the sheet after navigation, and once waiting for the recorded
choice to appear. Both were the default 5 s wait. It passed on its own and also under added CPU load. Measurements on the
same journey:

| | Checkpoint 18 (`a96b9e9`) | Checkpoint 19 |
| --- | --- | --- |
| Sheet API per request | 2.26–2.36 s | 2.49–3.48 s |
| Sheet visible after navigation | 3.45 s | 3.53–4.09 s |
| Recorded choice visible after Save | 3.38 s | 3.90–4.50 s |

- **Profile:** a CPU profile of `getCharacterSheet` shows about half the server time in re-reading and re-validating
  the whole Release bundle for each Signature Spell evaluation (`readEnvelope`, `hasUnsafeDataProperties`,
  `legacyTermUses`).
- **Classification:** an application performance limitation, registered as **W2-G27** and not changed in RULES-WO2.
  Checkpoint 19's extra content pushed it past the test's tight timeout. It is not a wrong result, and not an
  environment fault.
- **Fix:** the three sheet waits allow 20 s, and every assertion is unchanged.

## Specifically verified (`e5d9b73`, installed pack)

- **Haste Protocol's explicit Expert requirement holds against a Buff Strength match.**
  - **Pack proof:** an Enhancement-Trained caster without Arcana is refused, even though Buff is an Enhancement
    Strength. Stat Enhancement (listed Transmutation Expert) is refused for Transmutation Trained.
  - **Unit test:** the stated rank is kept against a Strength match.
  - **Control 91:** removing that rule is caught.
  - **Today's reading for an unlisted Affinity:** Transmutation (not listed for Haste Protocol) still builds it at 16 MP
    through its Strength. That is W2-C31, open.
- **A genuinely fresh workspace** (0 Releases, 0 Keywords, 0 Categories, 0 receipts) installs the pack and holds all 29
  Affinity Strength and Weakness Keywords. It prices:
  - **Strength:** Armor Reinforcement through Enhancement, Combat: base 19, 90%, **17 MP**.
  - **Weakness:** Stun naming Enhancement: base 21, 110%, **23 MP**.
  - **Browser:** the same Armor Reinforcement build in a fresh workspace, 17 MP after reload.
- **Onward export, replay, older packs, restart and restore.**
  - **Pack proof:** replay is unchanged; a conflict workspace is refused with nothing written (29 conflicts); restart
    and backup / restore are unchanged.
  - **Demo proof:** the re-export from the Demo workspace differs only in Keyword identity and replays; R2 installs
    onward; restart and restore are identical; the 0.1.0 backup and the 0.1.2 pack install and replay; a second
    workspace installs the released 0.1.3 Demo pack, then the re-export.

## Owner decisions on the installed pack (`e5d9b73`)

- **W2-C28:**
  - Bram (no Arcana, Enhancement Trained) adds Verbal under Affinity Authority: **6 MP**. A second Condition is refused
    for capacity.
  - Vessa (Arcana Expert, Enhancement Trained) is refused with two Conditions under Affinity Authority (capacity 1). She
    builds with two under Arcane Authority (capacity 2): **6 MP**.
- **W2-C29:**
  - Root through Transmutation without Arcana: **15 MP**.
  - Evocation Trained is refused for Root (Emission Expert needed).
  - Root through Arcane Authority without Arcana is refused.
  - Direct Damage through Evocation without Arcana: **7 MP**.
  - Ilse (no Medicine) is refused on both paths.
- **W2-G25 (Rank Value: the caster's current rank on the chosen Authority):**
  - **Armor Reinforcement:** +1 Armor at Enhancement Trained (8 MP). An Arcana Expert gets +2 under Arcane Authority
    and +1 under Affinity Authority. 3 rounds: 14 MP; Combat: 17 MP; Mission: 24 MP. Setting the tier on the Effect is
    refused.
  - **Stat Enhancement:** +1 Combat 23 MP; +2 refused at Trained; +2 Scene for an Arcana Expert 35 MP.
  - **Others:** Tactical Advantage (Saving Throw, Mission) 31 MP. Elemental Resistance: Combat 12 MP; two steps Scene
    30 MP; Rounds refused. Armor Shear (Arcana Expert, Arcane Authority): −2 Armor, 11 MP.

## Still open

- W2-C27, W2-C30 and W2-C31 (presented in `w2-c30-w2-c31-decision.md`), and the ambiguous Keyword mappings.
- W2-G24, W2-G26 (RULES-WO3) and W2-G27 (sheet server time).
- W2-C16–C20, W2-C22, P-01 and P-02.
- B2 stays incomplete (`b2-capability-gaps.md`).

Nothing was merged or installed into the live workspace.
