# W2-C30 and W2-C31 — the Evasion Keyword, and Affinities an Effect does not list

**Status: decided by the owner at checkpoint 20 and applied.** W2-C30: display Dodge, key `keyword.dodge`, keep Evasion as source provenance; both Effects modify the existing Dodge value. W2-C31: option (a), including the Weakness route, for Effects with Native Affinity Access tables; explicit source exceptions (s1259, s1295, s1330, s1427, s1689) are listed in the decision register and are handled before the rule reaches those records. The analysis below is kept as presented ("today" meant before checkpoint 20). W2-C27 and the ambiguous Keyword mappings (P-05 section
B "to confirm") are separate and stay open.

## W2-C30 — "Evasion" on the Keyword lines

### What the source and the existing ruling say

| Passage | What it says (paraphrased) |
| --- | --- |
| s1047 b3 | Evasive Surge. "Keywords: Buff, Defense, Evasion, Scaling, Duration"; it raises the target's Evasion by up to the Rank Value |
| s997 b3 | Evasion Suppression. "Keywords: Debuff, Defense, Evasion, Scaling, Duration"; it lowers Evasion by the Rank Value, never below 0 |
| M5-SC-005 (designer ruling, M5-WO2) | Dodge is the canonical name of the derived defence value, and "Evasion" is its legacy name (`vocabulary/terminology.ts`). The structured-content reader refuses "Evasion" as a canonical term |
| The packet | "Evasion" appears in 68 sections and "Dodge" in 38. The M5 system map notes the packet says Dodge for the core defence and Evasion in Spell and Maneuver text, and M5-SC-005 makes them one value |

No released Demo Keyword record is named `keyword.evasion` or `keyword.dodge`. All 63 records were checked, so
neither choice touches P-03 or P-05 compatibility.

### Three separate questions

| Layer | What changes | Options | Consequence |
| --- | --- | --- | --- |
| **1. Words shown** | The Effect's text and the Keyword's display name | (1a) show "Dodge", as M5-SC-005 already does everywhere else; (1b) show the source word "Evasion" | Presentation only. Prices, access and outcomes are the same either way |
| **2. Keyword identity** | The canonical key the Effects carry, a permanent identity in packs and workspaces | (2a) `keyword.dodge` (canonical, accepted by the reader as it stands); (2b) `keyword.evasion` (the source word; the reader would need a governed exception to M5-SC-005); (2c) `keyword.dodge`, with "Evasion" recorded as the source word in provenance | A key cannot be renamed after release without a governed migration. No Demo workspace holds either key today |
| **3. Mechanical matching** | What the Effect changes, and whether any rule matches the Keyword | The Effects change the single Dodge value either way (the operation target is the canonical value). No Affinity Strength or Weakness, and no other rule, matches either key | Choosing a key changes no price, access or result today. It matters only if a later rule matches that key |

**Example.** Evasive Surge, Expert caster, +2, Single Target, 1 round: 6 × 2 + 3 = 15 MP (before any Affinity
percentage). The price, the Rank cap (Trained "not available", Expert +2, Master +3) and the outcome (+2 to Dodge) are
the same under 2a, 2b and 2c. Only the Keyword's key and displayed name differ.

**Decision needed:** a choice for layer 1 and a choice for layer 2. Layer 3 follows from M5-SC-005 unless you want
"Evasion" to be a value separate from Dodge, which would be a new rule and not a mapping.

## W2-C31 — can an Affinity the Effect does not list gain access through its Strength?

### Exact source support

| Passage | Text | Reading it supports |
| --- | --- | --- |
| s624 b7 | "Affinity Authority allows more efficient specialized construction, but Effects must fit the Affinity's Strengths or valid access." | Two separate routes: Strength **or** access |
| s696 b4 | "Effects using Affinity Authority must fit the Affinity's Strengths or permitted access." | The same two routes |
| s682 b2, b4 | "Use Affinity Authority when the spell fits within the caster's Affinity Strengths." "A spell built through Affinity Authority should remain within the Affinity's Strengths unless the spell accepts Weakness penalties." | A Strength (or an accepted Weakness) is enough |
| s1427 b3 | "Other Affinities may build Constructs when the Template fits the Affinity's strengths." | For Constructs: an unlisted Affinity qualifies through its Strengths |
| s1259 b3 | "The GM may allow off-lane Summons if the build fits the Affinity and pays any Weakness penalties." | For Summons: off-list is GM-allowed, not automatic |
| s1828 b5 | "Affinity Access: the required Rank in one valid listed Affinity" | For Equipment Traits: only a **listed** Affinity, at its rank |
| s627 b2–b5 | A Trait is qualified for through "Arcana Rank, or a valid Affinity Rank"; "Affinity access … only allows the caster to qualify for it." | Access is by rank; silent on unlisted Affinities |
| Each Effect's "Native Affinity Access" table (s1049 and others) | Affinity and Required Rank | Says what a listed Affinity needs; silent on Affinities it does not list |

### What happens today (the shipped rule, after W2-C29)

- **Listed Affinity:** it must reach the stated rank. A Strength or Weakness match no longer stands in for that rank.
  This is your W2-C29 ruling, applied at checkpoint 19.
- **Unlisted Affinity:** a Strength match grants access at any owned rank. A Weakness match also grants access, with
  its penalty.

### Example: an unlisted Affinity

**Haste Protocol** (s1049) lists only Enhancement Expert and Manipulation Expert. Buff is a Strength of Enhancement and
Transmutation, and a Major Weakness (+30%) of Conjuration. The examples below are all no-Arcana, Level 3 casters under
Affinity Authority, building Single Target for 1 round (listed 15 + 3 = 18 MP).

| Caster | Listed? | Today (option b) | Option a (table is exhaustive) | Option c (Strength route at the table's highest stated rank) |
| --- | --- | --- | --- | --- |
| Enhancement Trained | listed, Expert | **refused**: below Expert (proven) | refused | refused |
| Transmutation Trained | **unlisted**; Buff Strength | **builds, 18 × 90% = 16.2 → 16 MP** (proven on the installed pack) | refused | refused: Expert needed |
| Transmutation Expert | unlisted; Buff Strength | builds | refused | builds |
| Conjuration Trained | unlisted; Buff Weakness +30% | builds through the Weakness route at a penalty (not run) | refused | refused |
| Divination Trained | unlisted; no Buff Strength or Weakness | refused | refused | refused |

Today, a Transmutation-Trained caster gets Haste Protocol under Affinity Authority, but an Enhancement-Trained caster
(Enhancement is listed) does not.

### Options

| Option | Rule | Source support |
| --- | --- | --- |
| **(a)** | Under Affinity Authority, an Effect with a Native Affinity Access table is open only to the Affinities it lists, at their stated ranks. Strength and Weakness then set only the price | s1828 b5 ("one valid listed Affinity"); reading "permitted access" in s696 as the table |
| **(b)** (today) | Listed Affinities need their stated rank; an unlisted Affinity qualifies through a Strength (or a Weakness, with its penalty) at any rank | s624 b7, s696 b4, s682 b2–b4, s1427 b3 |
| **(c)** | As (b), but an unlisted Affinity's Strength route needs the highest rank the table states | No direct text; a middle reading so that no unlisted Affinity outranks a listed one |

Option (a) or (c) is a bounded change to the construction rule, version-gated to ranked (SPELL_EFFECT version 2) access
like W2-C29, so older Releases read the same. Option (b) needs no change.

**Decision needed:** (a), (b) or (c), and whether the Weakness route (s682 b4) follows the same choice.
