# P-05 — compatibility for the remaining released Demo Keywords

**Status: approved by the owner and applied at checkpoint 18** (section A: the 54 exact records, every P-03 safeguard
unchanged). Section B's exact mappings Debuff and Control are now carried by ten Effects; Buff, Resistance and Illusion
wait on W2-G25 and the Control Traits; the mappings marked "to confirm" stay open. Before checkpoint 18, P-03 covered only `keyword.damage`, `keyword.instant_effect` (W2-C21) and `keyword.healing`
(W2-C26): nine records. Compatibility (A) changes no Effect's Keywords.

The proposal separates two questions that are easy to mix up:

- **A. Compatibility** (a content-pack identity question). When a candidate record names a Keyword that a released Demo
  workspace holds without a Category, may that exact released record count as the candidate's Affinity Alignment Keyword?
  This only decides whether the candidate can install in a Demo workspace.
- **B. Effect Keywords** (a rules-content question). Which Keywords each Effect carries. This follows the source's Keyword
  lines and the confirmed mappings below. A Keyword is never left off an Effect to avoid a conflict. If A is not
  approved, an Effect that needs a Keyword P-03 does not cover is held, as Healing was before W2-C26.

## A. Compatibility — the exact released records

Read from the released artifacts:

- **0.1.0** `Demo.prowess-backup`, SHA-256 `52239be5…0c254`, Release `376355f5-…`
- **0.1.2** `Demo.prowesspack`, SHA-256 `451a3934…8547d`, Release `e608d9e6-…`
- **0.1.3** `Demo.prowesspack`, SHA-256 `4c49874a…beddf`, Release `e5174e66-…`

All three agree on the following:

- every record is uncategorized;
- no artifact has a Keyword Category;
- no Keyword is assigned to anything;
- names are derived from the keys.

The 0.1.0 creation times are converted to UTC, as P-03 stores them. The 0.1.0 backup holds all 29 Affinity Alignment
keys; the two packs hold 17.

The table lists the 26 Keywords not covered by P-03: 54 records in all.

| Keyword | 0.1.0 backup (id · created) | 0.1.2 pack (id · created) | 0.1.3 pack (id · created) |
| --- | --- | --- | --- |
| `keyword.aoe_scaling` | `0dd0592c-b938-40a1-a932-ff2b671f955c` · 2026-11-12T06:19:47.994Z | — | — |
| `keyword.area_effect` | `2d36284f-f634-4f58-b317-340fc454dd95` · 2026-11-12T06:19:47.995Z | `9397ef26-ca7f-4764-a170-e79435f880af` · 2026-11-16T04:27:28.528Z | `8f60e855-7bb4-4de5-b4d8-4886b688c077` · 2026-11-24T06:39:00.199Z |
| `keyword.buff` | `b23b0ad9-58ea-458c-b7de-09961dae703e` · 2026-11-12T06:19:47.996Z | `69eb02f9-3575-4995-b3ca-c817b4428844` · 2026-11-16T04:27:28.532Z | `65b8d90c-7eff-4d8c-b073-71083657c002` · 2026-11-24T06:39:00.203Z |
| `keyword.channeled_output` | `10a3c37f-e12a-4cae-a3d1-04542d4c858e` · 2026-11-12T06:19:47.997Z | — | — |
| `keyword.construct` | `6ec0e019-8163-47ed-a691-6e97d8f61c89` · 2026-11-12T06:19:47.998Z | — | — |
| `keyword.control` | `3995d66a-b255-48c0-858e-48e43378c170` · 2026-11-12T06:19:47.999Z | `655e9192-1daa-408f-ae37-ab4781de808b` · 2026-11-16T04:27:28.540Z | `13b0404e-6823-4e57-bff7-b9822e9e6cb6` · 2026-11-24T06:39:00.214Z |
| `keyword.debuff` | `fd6bc7fa-8a8e-488d-929a-72f1fe99b899` · 2026-11-12T06:19:48.000Z | `37082117-b546-4e44-aa4b-14182e2f79fc` · 2026-11-16T04:27:28.546Z | `382a7d09-2d4f-4f33-8e42-5566b23ea288` · 2026-11-24T06:39:00.225Z |
| `keyword.detection` | `f3bdb96e-fe85-45be-bf5d-6c6c60d99056` · 2026-11-12T06:19:48.001Z | `9ba1bd79-f9a8-4160-bc23-c8ac696ed680` · 2026-11-16T04:27:28.550Z | `c58ceab4-0670-48a2-91f8-93ee46d1a6c1` · 2026-11-24T06:39:00.229Z |
| `keyword.direct_damage` | `ab8e4e3b-9933-43b1-b41c-768c36cfca87` · 2026-11-12T06:19:48.002Z | `2ba4456a-b84b-449f-af4e-80004051f6f9` · 2026-11-16T04:27:28.553Z | `4ff6b029-e903-456e-bbb9-3015ed3882ef` · 2026-11-24T06:39:00.233Z |
| `keyword.elemental_alteration` | `43aeca15-a838-4bc7-bb08-b9a1be0baf9a` · 2026-11-12T06:19:48.003Z | `bb2a039d-3179-46ec-a50f-901a1f5780a4` · 2026-11-16T04:27:28.556Z | `fd88e011-8194-463d-b803-058d4625a7a3` · 2026-11-24T06:39:00.237Z |
| `keyword.illusion` | `995259ea-5146-406f-892f-5e5ffacf6f7c` · 2026-11-12T06:19:48.004Z | — | — |
| `keyword.interference` | `ba63d729-bcdc-43f7-8d41-68d3472205e2` · 2026-11-12T06:19:48.006Z | `5ae3ddd9-156b-48b8-8c65-e4c78d006ba0` · 2026-11-16T04:27:28.571Z | `a1eebbb4-52cd-4bf3-94cd-ec22f1c67220` · 2026-11-24T06:39:00.251Z |
| `keyword.knowledge` | `ca0a6b3f-6474-4524-a011-ddf430a1894d` · 2026-11-12T06:19:48.007Z | `163d0e67-3d8f-47e5-887c-2980385ecab1` · 2026-11-16T04:27:28.575Z | `728c3ee2-ef67-48c4-9479-479a8e0e58a6` · 2026-11-24T06:39:00.255Z |
| `keyword.mind_effect` | `63b44a5b-519f-4d03-901c-0244fc928920` · 2026-11-12T06:19:48.008Z | — | — |
| `keyword.persistent_creation` | `da3534e6-49c3-4292-9aa5-32e4e8f9ab94` · 2026-11-12T06:19:48.009Z | `c5f548ef-9a4e-4b20-914c-3810d681123e` · 2026-11-16T04:27:28.583Z | `c2cf81a9-b02c-412e-9bfc-ae6ebe98b134` · 2026-11-24T06:39:00.262Z |
| `keyword.persistent_effect` | `86f896f7-7978-4baa-96a5-961da9b6386b` · 2026-11-12T06:19:48.009Z | — | — |
| `keyword.predictive_effect` | `0b153c1b-c8db-4e57-b288-04f1d7176fca` · 2026-11-12T06:19:48.010Z | — | — |
| `keyword.reactive_effect` | `1fd695ba-d534-4337-88b8-5f955fb4bc18` · 2026-11-12T06:19:48.011Z | — | — |
| `keyword.recovery` | `2f00fe02-fdab-4361-9701-0451e24cce25` · 2026-11-12T06:19:48.011Z | `541eeee6-4339-4206-9a15-6aef009509f8` · 2026-11-16T04:27:28.597Z | `d56119f9-a7a4-4c42-8b23-78632dc372cf` · 2026-11-24T06:39:00.276Z |
| `keyword.redirection` | `20c3811e-7436-46af-b356-f1f38dc51cb5` · 2026-11-12T06:19:48.012Z | — | — |
| `keyword.reinforcement` | `18fdc1c9-26d1-4ab9-a78c-b835f6aee6ea` · 2026-11-12T06:19:48.013Z | `c343b23f-1df5-4706-8064-43985a62e8e7` · 2026-11-16T04:27:28.604Z | `f8635433-5e10-4b5a-bba1-719e1a3c1194` · 2026-11-24T06:39:00.283Z |
| `keyword.resistance` | `af45a45f-467b-4dec-b841-8eeae8088f3d` · 2026-11-12T06:19:48.014Z | — | — |
| `keyword.summon` | `8c5ac412-0e38-463f-828d-baff8756332d` · 2026-11-12T06:19:48.015Z | `9e12daff-6a1a-4280-931e-27530145eaad` · 2026-11-16T04:27:28.615Z | `32dec46d-af80-45fc-a5c9-5686cab1b64b` · 2026-11-24T06:39:00.292Z |
| `keyword.sustained_output` | `9bec99d0-8a45-4b54-8ad4-6bde32454910` · 2026-11-12T06:19:48.016Z | — | — |
| `keyword.terrain_alteration` | `fb6e0968-5b9a-488b-8a45-fe0cd059c4e5` · 2026-11-12T06:19:48.016Z | — | — |
| `keyword.utility` | `bf114433-b156-4c15-9c27-5ccd46b24789` · 2026-11-12T06:19:48.017Z | `ca6066c2-7890-4df5-be7b-e64cb7335e38` · 2026-11-16T04:27:28.625Z | `33a2dc53-5ced-4fd3-9a79-4f9b48665ace` · 2026-11-24T06:39:00.303Z |

**Proposed treatment (A).** Extend P-03 to these 54 records in **one** decision, with exactly P-03's checks:

- the same id, canonical key and creation time, still uncategorized;
- only against `keyword_category.affinity_alignment`;
- only with the workspace's Demo provenance (the pack receipt, or the 0.1.0 backup's Release), a same-Release re-export,
  or a consistent provenance statement.

Any other uncategorized record, another Category or missing provenance stays a conflict.

**What (A) does not do:**

- It adds no Keyword to any Effect, and it changes no price.
- It takes effect for a Keyword only when a candidate record names it. Today's candidate names only `damage`,
  `instant_effect` and `healing` from this set, so nothing else changes until B adds a Keyword.

**Alternatives:**

- **(A1)** Approve per Keyword, each time a batch needs one, as was done with W2-C26. This repeats the review about 26 times.
- **(A2)** Approve only the Keywords with confirmed mappings below now, and the rest when their mapping is confirmed.
- **(A3)** No further compatibility. A Demo workspace then cannot install a candidate whose Effects carry these Keywords,
  without a Demo revision or migration.

**Evidence plan if approved:**

- the nine-record P-03 tests, repeated over all 63 records;
- the Demo upgrade proof, with a fixture Effect naming one Keyword from each group;
- the controls that guard against broadening, kept and extended.

## B. Effect Keywords — mappings from the source's Keyword lines

The source words below come from the Effect Keyword lines (s700–s2200). "Exact" means the source word equals the
released record's name. Everything else needs the owner's confirmation before an Effect carries the key.

| Source word on Effect Keyword lines | Key | Mapping | First Effects (count) |
| --- | --- | --- | --- |
| Debuff | `keyword.debuff` | exact | s987 Encumbering Pressure … (26) |
| Control | `keyword.control` | exact | s1086 Stun … (26) |
| Buff | `keyword.buff` | exact | s1040 Stat Enhancement … (19) |
| Resistance | `keyword.resistance` | exact (0.1.0 only) | s1046 Elemental Resistance, s1380 Sanctuary Zone |
| Illusion | `keyword.illusion` | exact (0.1.0 only) | s1135 Illusory Control |
| Summoning | `keyword.summon` | **to confirm** (s687 uses "Summoning" / "Summons" for the same Strength) | s1152 Summon |
| Spell Interference | `keyword.interference` | **to confirm** (the branch is "Spell Interference", s621; the Strength is "interference", s687) | s1121 … |
| Persistent | `keyword.persistent_effect` | **to confirm** | s1152 |
| Creation | `keyword.persistent_creation` | **to confirm** | s1152 |
| Radius, Zone, Aura (Targeting words) | `keyword.area_effect` | **to confirm** — or no Area Keyword on these Effects (connected to W2-C16) | s843, s921, s938 … |
| *(not on s842's line)* | `keyword.direct_damage` | **W2-C18** | — |

The other keys appear on no Effect Keyword line read so far: `detection`, `elemental_alteration`, `knowledge`,
`recovery`, `reinforcement`, `utility`, `aoe_scaling`, `channeled_output`, `construct`, `mind_effect`,
`predictive_effect`, `reactive_effect`, `redirection`, `sustained_output` and `terrain_alteration`. They appear in the
Affinity Strength and Weakness tables (s687). Whether an Effect carries one is a B decision for its batch.

## What is blocked until the owner answers

- **Blocked by B (and by A in Demo workspaces):** the Debuff, Control and Buff branches; Summoning; Spell Interference;
  Illusion.
- **Not blocked:** the Healing Traits (their lines carry Healing and Keywords new to the candidate), Durations, Casting
  Conditions and Cleanse records with no shared Affinity Alignment Keyword.
