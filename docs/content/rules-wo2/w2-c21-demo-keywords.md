# W2-C21 — the released Demo workspace's two uncategorized Keywords (treatment P-03)

**Status: decided.** The owner accepted P-03 as documented at checkpoint 12, including carrying validated legacy-Demo
provenance through transfers so receiving workspaces can install later Core Releases. Hosted CI and the Windows jobs are
still pending. The narrow restrictions below and their conflict tests stay. Acceptance does not authorize installing
into the live workspace or merging.

## What collides

At checkpoint 10, a pack Keyword whose key the workspace already uses was reused only when its Category matches. The
Core candidate defines `keyword.damage` and `keyword.instant_effect` in the Affinity Alignment Category, as the released
Core module does (`affinity.json`). Every released Demo artifact carries them without a Category. So the candidate was a
Conflict in every Demo workspace, including the CI `windows-upgrade` path (its baseline starts with the Demo).

## The released artifacts (read from the installed packages on the owner's machine)

| Package | Demo artifact | SHA-256 (matches the package identity) | Demo Release | `keyword.damage` / `keyword.instant_effect` ids |
| --- | --- | --- | --- | --- |
| 0.1.0 (`66a1e42`) | `Demo.prowess-backup` (a workspace backup, restored on first run) | `52239be5…0c254` | `376355f5-…-5f972926cb27` | `1f7920ac-…` / `82c8f9e1-…` |
| 0.1.2 (`16ee5c6`) | `Demo.prowesspack` | `451a3934…8547d` | `e608d9e6-…-5bc5214aee38` | `1e78a06e-…` / `8bbf788e-…` |
| 0.1.3 (`46ec828`) | `Demo.prowesspack` | `4c49874a…beddf` | `e5174e66-…-2538940aaa65` | `8a82e18b-…` / `bcbba44b-…` |

## Is the missing Category incomplete metadata or a meaningful distinction?

Evidence that it is **incomplete metadata**:

- In all three artifacts, **none** of the 17 Keywords has a Category and the workspace has no Category at all.
- No Keyword is assigned to anything (no `entity-keywords` / `entity-version-keywords` rows).
- Their names are derived from their keys ("damage", "instant effect").
- All 17 keys are among the released Core module's 29 Affinity Alignment keys. The M6-WO7 / WO8 test worlds list
  exactly those 29 keys, and their fixture upserts them with no Category (`tests/fixtures/m6-wo3-character-release.ts`).
- The M4 Keyword engine treats a Category as "organizational metadata only". Affinity Strength / Weakness matching uses
  the Keyword itself, so Spell costs on the installed Core Release are the same in a Demo workspace (11 / 15 MP) as in a
  workspace with categorized Keywords.

There is no evidence of a different meaning.

## Treatment P-03 (accepted)

The six released records count as the Core Affinity Alignment Keyword with the same key only when all of these hold:

1. **The exact record.** Same id, canonical key and creation time, and still uncategorized. Presentation such as the name
   may differ.
2. **The right Category.** The other side is in `keyword_category.affinity_alignment`.
3. **Provenance**, for a record the workspace already holds, one of:
   - the workspace still holds its Demo pack's receipt (content digest, archive SHA-256 and Release);
   - for 0.1.0, the backup's Demo Release with its manifest hash;
   - the record arrived inside a re-export of the same Release now being received;
   - the record arrived inside a pack that **stated its verified Demo provenance**.

**Carrying provenance through a transfer.** When a workspace exports a Release that carries one of the six records, it
adds a provenance statement to the pack manifest (`keywordProvenance`), but only if it verifiably holds that provenance
itself (one of the cases above). The receiver checks each statement against the released records built into the
application: it must name exactly a released record, with its released source, that the pack carries unchanged. If any
statement fails, the whole pack is refused and nothing is written. The statement is kept with the receipt, so a later
Release is recognised and an onward export states it again. A record that arrives without a statement is never
recognised on a later Release.

When P-03 applies:

- Both directions are handled. A Demo workspace keeps its uncategorized record. A categorized workspace keeps its record
  when a Demo workspace's re-export arrives.
- No record is rewritten.
- A new Category that no incoming Keyword uses after mapping is not counted when deciding whether a re-export is the
  installed Release.

Still conflicts:

- any other uncategorized Keyword, including the WO12 test world built afresh with new ids;
- the same ids without the Demo receipt;
- any other Category;
- an edited Category.

## Consequences

- In a Demo workspace, the two Keywords stay uncategorized. The Core Release resolves to them, and mechanics are
  unchanged.
- A Release re-exported from a Demo workspace carries the uncategorized records and their provenance statement. It
  installs:
  - in a fresh workspace, where the original Core pack is then "Already installed";
  - in a categorized workspace ("Already installed");
  - in another Demo workspace.
- **A fresh workspace that received Core this way installs later, categorized Core Releases.** Its earlier Characters
  are unchanged, new Characters can use the new Release, and its own exports state the provenance again.
- A record transferred without a statement (an export from a workspace that could not verify it) is not recognised on a
  later Release.
- The CI `windows-upgrade` job should now pass the candidate-pack install (same code path as the local proof). It has not
  run.

## W2-C26 — P-03 extended to `keyword.healing` (owner, checkpoint 15; applied at checkpoint 16)

Direct Healing, Stabilization and Self Healing now carry the governed Affinity Alignment Keyword `keyword.healing`. Every
released Demo artifact carries `keyword.healing` without a Category, so P-03 now also covers exactly these three
records — nine records in all — under the same checks (exact id, canonical key and creation time, still uncategorized;
only against Affinity Alignment; only with the workspace's provenance, a same-Release re-export, or a consistent
provenance statement):

| Package | `keyword.healing` id | Created |
| --- | --- | --- |
| 0.1.0 backup | `22467d8a-0313-4d5d-a8e2-e2b2d0187486` | 2026-11-12T06:19:48.004Z |
| 0.1.2 pack | `cef03f65-97ff-4fe1-9fe9-88c90c64bcdf` | 2026-11-16T04:27:28.559Z |
| 0.1.3 pack | `0f2a3721-463b-4af6-99f5-875f410f114c` | 2026-11-24T06:39:00.240Z |

A workspace whose `keyword.healing` is uncategorized without that provenance (the WO12 test world) is a Conflict with
three conflicts (damage, healing, instant_effect), and nothing is written. Controls 75 (the Keyword stays on the Effects)
and 79 (P-03 is not broadened to another Keyword) guard the change.

## Shared Demo Keywords expected to conflict in later batches (not covered — each needs its own decision)

A pack Keyword conflicts in a Demo workspace only when a candidate Definition names it (then the pack carries it,
categorized). P-03 covers only `keyword.damage`, `keyword.instant_effect` and `keyword.healing`. The rest of the Demo's
uncategorized Keywords:

- In all three artifacts (17 Keywords; 14 not covered): `area_effect`, `buff`, `control`, `debuff`, `detection`,
  `direct_damage`, `elemental_alteration`, `interference`, `knowledge`, `persistent_creation`, `recovery`,
  `reinforcement`, `summon`, `utility`.
- In the 0.1.0 backup only (all 29 Affinity Alignment keys; 12 more): `aoe_scaling`, `channeled_output`, `construct`,
  `illusion`, `mind_effect`, `persistent_effect`, `predictive_effect`, `reactive_effect`, `redirection`, `resistance`,
  `sustained_output`, `terrain_alteration`.

Where the source's Effect Keyword lines (read across s700–s2200) name them, so a conflict is expected when the Effect is
populated:

| Keyword | Source Keyword lines | Expected batch | Artifacts |
| --- | --- | --- | --- |
| `keyword.debuff` | "Debuff" on 26 Effects (from s987 Encumbering Pressure) | B3 Debuff Effects | all three |
| `keyword.control` | "Control" on 26 Effects (from s1086 Stun) | B3 Control Effects | all three |
| `keyword.buff` | "Buff" on 19 Effects (from s1040 Stat Enhancement) | B3 Buff Effects | all three |
| `keyword.summon` | "Summoning" (s1152 Summon) — key mapping to `summon` needs confirming | B3 Summoning | all three |
| `keyword.resistance` | "Resistance" (s1046 Elemental Resistance, s1380 Sanctuary Zone) | B3 Buff / Totem Effects | 0.1.0 only |
| `keyword.illusion` | "Illusion" (s1135 Illusory Control) | B3 Control | 0.1.0 only |
| `keyword.interference` | "Spell Interference" (s1121) — mapping needs confirming | B3 Interference | all three |
| `keyword.persistent_effect`, `keyword.persistent_creation` | "Persistent", "Creation" (s1152) — mapping needs confirming | B3 Summoning | 0.1.0 / all three |
| `keyword.area_effect` | none by that name; Area Effects list "Radius" / "Zone" (W2-C16) | B3 Area Effects, if mapped | all three |
| `keyword.direct_damage` | none (W2-C18: s842's line omits it) | only if W2-C18 adds it | all three |

The other keys (`detection`, `elemental_alteration`, `knowledge`, `recovery`, `reinforcement`, `utility`,
`aoe_scaling`, `channeled_output`, `construct`, `mind_effect`, `predictive_effect`, `reactive_effect`, `redirection`,
`sustained_output`, `terrain_alteration`) appear in the Affinity Strength / Weakness tables but on no Effect Keyword line
read so far. Each would still conflict if a later record names it. The exception is **not** broadened automatically.

## Alternatives for the owner

- **(a) No exception.** Keep every Category difference a conflict, and provide a Demo revision or migration.
- **(b) No Category in the candidate.** Publish the Core candidate's two Keywords without a Category.
- **(c) Fix future Demo packs.** Categorize the Demo Keywords in future Demo packs. Existing workspaces still need (a) or
  P-03.

## Evidence

- `scripts/distribution/verify-rules-wo2-demo-upgrade.mjs`: released 0.1.3 and its unchanged Demo pack → candidate →
  Core pack, onward transfer, restart and restore. It also covers the 0.1.0 backup and the 0.1.2 pack.
- `packages/prowess-db/tests/unit/rules-wo2-keyword-sharing.test.ts` (P-03 decisions).
- `tests/integration/rules-wo2-keyword-sharing.test.ts` (P-03 in real databases).
- RULES-WO2 controls 42–44, 75 and 79.
