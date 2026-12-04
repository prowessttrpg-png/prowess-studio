# W2-G23 and W2-C25 — Affinity access and Healing requirements

**Status: decided by the owner and applied at checkpoint 18 — options 1a, 2a and 3a.** General Casting Conditions are
also open to every Affinity, subject to their authored requirements and capacity. The pack proof built the examples:
Vessa, Corin and Bram build Enhancement-Authority Direct Healing at 7 MP; Ilse is refused on both paths; Corin's
Affinity-Authority build with Verbal is 6 MP. Two follow-on questions were found and decided by the owner at checkpoint
19: Casting Condition capacity follows the chosen Authority's rank (W2-C28 — Bram now adds Verbal through Enhancement),
and 2a extends to every Effect with explicit Native Affinity Access (W2-C29). W2-C27 stays separately open. The analysis below is kept
as it was presented ("today" meant before checkpoint 18).

## Governing passages

| Passage | What it says (paraphrased) |
| --- | --- |
| s624 b2, b7 | Arcana Rank **or the relevant Affinity Rank** sets Effect Capacity. Under Affinity Authority, the **Effects** must fit the Affinity's Strengths or valid access |
| s627 b2–b5 | A caster qualifies for a Trait through Arcana Rank **or** a valid Affinity Rank. Access does not make the Trait free |
| s628, s657 | The Targeting Type table (base MP only) and the Duration types. Neither names an Arcana or Affinity requirement |
| s682 b2–b4, b8 | Affinity Authority is for spells within the Affinity's Strengths, unless the spell accepts Weakness penalties. "Enhancement Healing" is one of its examples |
| s683 b2–b4 | Arcane Rank gives flexibility and Affinity Rank gives efficiency. They do not stack past normal limits |
| s694 b5 | The chosen Authority determines Effect Capacity, Trait Capacity, **access** and cost modifiers |
| s696 b4 | Effects built through Affinity Authority must fit the Affinity's Strengths or permitted access |
| s677 b5, s681 b4 | Arcane Authority builds broadly "as long as the caster meets all requirements" |
| s920 b14–b15 (also s925, s927) | "Access Requirements: Arcana: Expert / Medicine: Trained" on separate lines, followed by a Native Affinity Access table (Enhancement Trained, Divination Trained, Manipulation Expert, Transmutation Expert) |
| s993, s1690 | Elsewhere, the packet writes alternatives with an explicit "or" |

## Example Characters

All four are Humans with PRO 5 and a Trained Enhancement Affinity. Each tries to build **Direct Healing, 1 Character Die,
Single Target, Instant**:

- **Under Affinity Authority (Enhancement):** listed 6 + 3 = 9 MP. With Medicine Trained the base is 8, so 8 × 0.9 = 7.2,
  rounded to 7 MP. Without Medicine, 9 × 0.9 = 8.1, rounded to 8 MP.
- **Under Arcane Authority:** 8 MP with Medicine, or 9 MP without (no Affinity named).

| Character | Arcana | Medicine | Enhancement |
| --- | --- | --- | --- |
| **Vessa** | Expert | Trained | Trained |
| **Corin** | Trained | Trained | Trained |
| **Ilse** | Expert | — | Trained |
| **Bram** | — | Trained | Trained |

## The decisions

**1. Which basic Targeting and Duration components should every Affinity be able to use? (W2-G23)**

| Option | Reading | Source support | Example |
| --- | --- | --- | --- |
| **1a** | Every Targeting Type (s628) and every Duration (s657) is open to every Affinity. Only Effects and Traits are gated by Affinity access | s624 b7 and s696 b4 gate *Effects*; s628 and s657 list no access | Vessa builds Enhancement-Authority Direct Healing for **7 MP** |
| **1b** | Only the basic components are open to every Affinity: Self, Touch and Single Target, with Instant. Area and lasting forms (Multi-Target, Line, Cone, Radius, Zone, Aura, Trigger, Glyph; Timed, Sustained, Mana Lock) need the Affinity to list them | s687 names "Area Effects" and "persistent" forms as Strengths of particular Affinities | Vessa builds the Single Target spell for 7 MP. A later Radius Healing would need Enhancement access to Radius |
| **1c** (today) | Every component needs an explicit Affinity listing. The source gives none for Targeting or Duration, so nothing can be built under Affinity Authority until those tables are written | The construction engine's current rule | Vessa is **refused** (checkpoint 16 pack proof) |

**2. Under Affinity Authority, does the Affinity rank replace Healing's Arcana requirement? (W2-C25)**

| Option | Reading | Source support | Example |
| --- | --- | --- | --- |
| **2a** | Yes. Under Affinity Authority, the Native Affinity Access rank (Enhancement Trained) stands in for "Arcana: Expert". Under Arcane Authority, Arcana Expert is still needed | s624 b2, s627 b2–b4, s683, s694 b5 ("Arcana Rank or … Affinity Rank") | **Corin** and **Bram** can build it through Enhancement. Neither can build it through Arcane Authority |
| **2b** (today) | No. Arcana Expert is required on both paths, and the Affinity access is an extra requirement under Affinity Authority | s920 b14 lists Arcana without a condition; s681 b4 ("meets all requirements") | Only **Vessa** can build it. Corin and Bram are refused |

Option 2a needs one bounded contract change: a prerequisite that applies only under one Authority. It would go through
the registered M5 change, gated by version so that earlier Releases read the same.

**3. Is Medicine still required on its own? (W2-C25)**

| Option | Reading | Source support | Example |
| --- | --- | --- | --- |
| **3a** (today, P-04) | Yes. Medicine Trained is required on both paths, in addition to Arcana or the Affinity rank | s920 b14: separate lines with no "or"; the packet writes "or" explicitly elsewhere (s993, s1690) | **Ilse** is refused on both paths |
| **3b** | No. Either listed requirement is enough | A reading of the separate lines as alternatives | Ilse builds it through Arcane Authority for **9 MP**, with no Medicine row |

## How the choices combine

| Choices | Who can build Enhancement-Authority Direct Healing | Who can build it through Arcane Authority |
| --- | --- | --- |
| 1c + 2b + 3a (today) | nobody | Vessa |
| 1a or 1b + 2b + 3a | Vessa | Vessa |
| 1a or 1b + 2a + 3a | Vessa, Corin, Bram | Vessa |
| 1a or 1b + 2a + 3b | Vessa, Corin, Bram, Ilse (Ilse through her Affinity rank alone) | Vessa, Ilse (Arcana alone), Corin (Medicine alone; Arcane Authority itself needs Arcana Trained, which Bram lacks) |

These choices affect who can build the Healing Spells, not what they cost. Prices are set by the named Affinity and by
Medicine's own rows, and stay as shown at checkpoint 16.
