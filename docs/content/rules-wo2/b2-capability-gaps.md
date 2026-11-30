# RULES-WO2 — B2 remaining application gaps, by capability (checkpoint 15)

Every B2 section has an entry-level review (`entry-reviews/b2.json`). **B2 is not complete.** Reviewing a section records
what it says and where it stands; it does not make the rule work. This summary groups the open gaps of the decision
register (§B3) by capability, states what already works, what does not, who owns the rest, and the evidence that closes it.

**Layers.** Each row keeps four layers apart: *authoring* (the record exists, validates and is editable), *preview*
(Compendium / builder previews), *sheet* (the Character profile and sheet compute it), and *live execution* (play applies
it when the action is taken).

**Ownership is proposed, not transferred.** The "Proposed owner" column cites the scope text that would own each item;
listing an item under another order does **not** approve moving it there, and nothing here is removed from RULES-WO2
until the owner accepts the proposal.

- **WO2 now** — the existing RULES-WO2 scope: exhaustive content population and rule reconciliation (RULES-WO1 order §8),
  with the bounded contract changes for settled rules the owner directed at checkpoint 4. These remain WO2 deliverables.
- **RULES-WO3** — RULES-WO1 order §8: "RULES-WO3 owns the full consumer audit and the remaining integration"; §11: "the
  remaining execution work, assigned to RULES-WO3 or the applicable M7 / M8 / M9 order"; the WO2 Phase A inventory (§7)
  lists these kinds as reference-only or partial in play.
- **M7-WO2** — the M7-WO1 report §8 and architecture §6: encounter combat state, side initiative and shared side phases.
- **Later (RULES-WO1 §4)** — "live campaign management, summon AI, full combat automation and mission generation".
- **Owner assignment needed** — no established order's scope text covers it. These rows stay visible here and in the
  decision register until the owner assigns them.

| # | Capability | Gaps | What already works | What remains unsupported | Proposed owner (scope reference) | Evidence that closes it |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Flat Skill-benefit bonuses** | W2-G04 (closed), W2-G15 (part) | Authoring, sheet and play: +HP, +MP, +Mana Efficiency, +Initiative, +Movement, +To-Hit when the rank is GRANTED (SKILL_BENEFIT v2; Maximum HP / MP / Base Mana Efficiency formulas carry bonuses terms). Expert totals applied only where the section states them | Concentration (Arcana Expert); Attunement (Crafting); situational / conditional bonuses (Friendly Contractor, Pack Tactics, path-specific Crafting checks) | **WO2 now**: Concentration through the B4 Concentration rule (owner override OV-01–OV-03); Attunement needs an Attunement rule, which this Release does not define. Conditional bonuses at the moment of the roll: **RULES-WO3** (§8 remaining integration) | Bonus target + formula term + profile test + pack proof showing the value; for conditional bonuses, a play test applying them only when the condition holds |
| 2 | **Chosen Saving Throw bonuses** | W2-G05 (applied, checkpoints 10–11) | Authoring, sheet and pack transfer: 24 benefits carry `savingThrowBonuses` (SKILL_BENEFIT v2) — fixed (Awareness +1 Perception Save) or chosen from the section's list; the Character records each choice with one guided control (listing only the benefit's Saves) — offered at the end of Core Creation, at the end of an advancement that grants it, and on the sheet; the sheet adds +1 to that Save through the Release's own SAVING_THROW procedure; a pending choice applies nothing; an older Release's sheet is byte-identical; upgrade adds one empty table | Changing a recorded choice is not offered — a temporary restriction while **W2-C20** is open, not canon; Animal Handling Expert (W2-C10) and Survival (W2-C03) lists are held; play does not roll the Character's own Saves (defender Saves are GM-entered) | **WO2** — delivered | `rules-wo2-saving-throws.test.ts` (game, db), `rules-wo2-content.test.ts`, pack proof (`savingThrows` record), upgrade proof (`conSaveChosen`), browser journeys (`rules-wo2-spells.spec.ts`: sheet, creation, advancement), `rules-wo2-save-prompt-ui.test.tsx`, RULES-WO2 controls 33–41, 45–46 |
| 3 | **Damage-type Resistance** | W2-G06 (sheet and choice applied, checkpoint 13) | Authoring, sheet and pack transfer: Survival Trained and Expert carry `resistanceChoices` (SKILL_BENEFIT v2) over the seven governed Damage Types; the Character records each benefit's choice separately with one guided control — offered at the end of Core Creation, at the end of an advancement that grants it, and on the sheet; the sheet's Resistances panel shows the total per Damage Type with its sources (the same type twice stacks to 2; another diversifies); a pending choice contributes nothing; an older Release reads as before | Play: damage is not reduced by Resistance (the damage order is B5, s62–s67); the panel says so. Changing a recorded choice (W2-C22, open; a temporary restriction) | Applying it to damage: **RULES-WO3** (§11 execution) with the B5 damage order | Done: `rules-wo2-resistances.test.ts` (game and database), `rules-wo2-resistance-ui.test.tsx`, the pack proof (stacking and diversifying after transfer, restart, restore). Still to do: play damage test through the B5 order |
| 4 | **Limited-use features** (once per Mission / Scene / turn) | W2-G07 | Authoring; Actions charge their AP or Counter Action | No use tracking; no HP floor, reroll or temporary Resistance applied | **RULES-WO3** (§11 execution: play runtime) | Play-workspace use counters with reset timing; refusal after the limit; restart persistence |
| 5 | **Action and feature effects beyond their cost** | W2-G08 | Authoring; play spends the stated AP / Counter Action / timing for 60+ Skill Actions | Effects: distances, save substitution, Advantage, Dodge / Armor changes, marks, contests, reveals | **RULES-WO3** (§11 execution; granted Actions are shown, not used in play — Phase A §7) | Per-effect execution through the engine with play tests; card and play show the same result |
| 6 | **Movement modes and falls** | W2-G09 | Authoring | Climb / Swim speeds (Athletics Expert "equal Base Movement" — which Movement value is meant needs confirmation); fall damage and its halving | Climb / Swim as sheet values: **WO2 now**, after the Base Movement reading is confirmed. Fall damage: **RULES-WO3** (§11) with B5 damage | Calculated values on the sheet; play fall-damage test |
| 7 | **Worn Armor** | W2-G10 | Authoring, preview, sheet and play: Armor, Dodge cap on the formula's own Agility term (unsupported formulas reported), Movement penalty (needs the bonuses term), one stored choice, browser journey, upgrade and restore proofs | Heavy armor's Stealth Disadvantage is shown, not enforced; **P-01** (refusal below the Strength Requirement) is provisional | Stealth enforcement: **RULES-WO3** (§11; the app does not roll Skill checks). **P-01: owner decision, outstanding before acceptance** | Owner answer on P-01 (and the change it requires); play Skill-check mode applied from the worn armor |
| 8 | **Reference-only weapon and move properties** | W2-G11 | Authoring and display (Ammo, Loading, Reload, Loud, Recoil, Brace, Cleave…) | No ammunition, magazine, reload or noise state | **RULES-WO3** (§11; AMMUNITION not counted — Phase A §7) | Executable trait contracts and play state, with refusals when empty |
| 9 | **Weapon Moves play cannot execute** | W2-G13 | Authoring; sheet and Attack Library previews (Burst dice and −2, Auto Save, Dual Wield sequences with requirements and Power) | Play refuses an Attack's own accuracy modifier, a weapon Saving Throw, and Dual Wield sequences | **RULES-WO3** (§11); encounter-turn dual attacks also touch **M7-WO2** (M7-WO1 report §8: encounter combat) | Play tests resolving Burst, Auto (half on success) and a dual sequence with the per-turn count |
| 10 | **Signature slot contributions** | W2-G14 (applied, checkpoint 14; owner decision W2-C23) | Authoring, both builders, cards, the Abilities panel and pack transfer: Arcana a Spell-only slot, Martial a Maneuver-only slot, Lore Trained / Expert a flexible slot each, beside the Release's shared capacity; automatic, order-independent allocation under the Character lock; plain-language totals, restrictions and what is free. Martial Expert –1 Power Rating (min 2) on every Power-scaled Weapon Attack preview, with its source; the weapon record unchanged | The –1 Power Rating order and floor readings (W2-C24, open; no shipped weapon affected) | — | Done: `rules-wo2-signature-slots.test.ts` (game and database: mixed, all-Spell, all-Maneuver, reversed order, concurrent finalization, retirement, older Release), `rules-wo2-signature-capacity-ui.test.tsx`, the pack proof, the browser journey |
| 11 | **Companions, mounts and vehicles** | W2-G16 | Authoring (rules written on the benefits) | No companion / mount / vehicle model: companions, taming, Tandem Attack, mount Evasion and AP, Damage Transfer | **Owner assignment needed** — no scope text covers a companion or vehicle model (B4's Summon engines are a different system; "summon AI" in RULES-WO1 §4 is not a companion model) | A companion / mount model with its own HP / AP; play tests |
| 12 | **Skill modifiers to spell costs and rolls** | W2-G17 (base MP applied, checkpoint 15) | Authoring and calculation: Medicine Trained −1 and Expert another −1 (−2 total) to the base MP of each Healing-family Effect use, as its own "Skill benefit" row in the Spell cost (builder preview, finalize, cards); Healing Effects Direct Healing, Stabilization and Self Healing are in the candidate (B3) | The Sustain-cost reduction (no Sustainable Healing Effect exists yet); the healing-die reroll (play rolls no healing); whether Cleanse counts (W2-C27) | Sustain reduction: **WO2, with B3** (when a Sustain-eligible Healing Effect or the Sustained Regeneration Trait is populated). Reroll in play: **RULES-WO3** (§11) | Done: `rules-wo2-healing.test.ts`, `rules-wo2-healing-ui.test.tsx`, the pack proof (three Healing Spells with the −1 row). Still to do: a Sustain-cost test with a Sustained Healing Spell; a play reroll test |
| 13 | **Information, permission and narrative passives** | W2-G18 | Authoring (written on each benefit) | No model for knowledge, permissions, no-roll identification, downtime; Surprised Initiative (Awareness Expert) is executable but unapplied | Surprised Initiative: **M7-WO2** (side initiative, M7-WO1 report §8). The rest: **owner assignment needed** (no scope text; possibly never modelled — owner to confirm) | Owner decision per group; for Initiative, an encounter / play test |
| 14 | **Environmental endurance** | W2-G12 | Authoring | Ignoring environmental penalties, hazard immunity, doubled food / water endurance | Hazard content: **WO2, B5** (Mission chapter). Application: **RULES-WO3** (§11) | B5 hazard records; play tests |

## Decisions outstanding before B2 acceptance

- **P-01**, **P-02** and **P-04** — applied provisionally in the candidate, not owner-approved (decision register §B4). A
  warning label does not resolve them; each needs the owner's answer and, if it differs, the corresponding change.
- **W2-C20** and **W2-C22** — whether a recorded Saving Throw / Resistance choice may be changed later. Today neither can
  be changed: a temporary implementation restriction, not a ruling.
- **W2-C26** — decided at checkpoint 15, applied at checkpoint 16 (the Healing Keyword; P-03 extended). **W2-C27** — whether
  Medicine's reduction covers Cleanse Effects; **W2-C25** (P-04).
- **Canon questions** W2-C02 – W2-C13 (Athletics Expert Throw Distance, Survival save size and Mana cost, generic Shield
  Slam, Martial Unarmed / Duel-Wield tables and Expert HP, Arcana Expert MP / Mana Efficiency, the "Influence" save,
  Analyze Magic's cost, the undefined Crafting system, Aura Projection and Influence Range).
- Decided since checkpoint 11: W2-C21 (P-03 accepted), W2-C23 (typed Signature slots), W2-C24 (–1 Power Rating order and
  floor).

## Unassigned capabilities (owner assignment needed)

- Companions, mounts and vehicles (capability 11, W2-G16).
- Information, permission and narrative passives other than Surprised Initiative (capability 13, W2-G18).

## Every outstanding B2 item — planned batch and acceptance evidence

**B2 stays incomplete** until every row below is resolved. "Planned batch" is the work order (or RULES-WO2 batch) that owns
the remaining work; nothing is moved out of RULES-WO2 until the owner accepts it. Statuses keep the three layers apart:
authoring (A), calculation in the builders / sheet (C), live execution in play (E).

| Item | Capability | Status now (A / C / E) | Blocked by | Planned batch | Acceptance evidence |
| --- | --- | --- | --- | --- | --- |
| **Climb / Swim speeds** (Athletics Expert "equal Base Movement", W2-G09: s238) | 6 | A done / C not started / E not started | Owner confirmation of which Movement value "Base Movement" means | **RULES-WO2, B2** (sheet values) once confirmed | Calculated values on the sheet for an Athletics-Expert Character; older Release unchanged |
| **Fall damage and its halving** (W2-G09: s419; Survival Expert Fall Hardening) | 6 | A done / C — / E not started | B5 damage order | **RULES-WO3** (§11) with B5 | Play fall-damage test, halved for Survival Expert |
| **Concentration** (Arcana Expert's Concentration bonus) | 1 | A done / C not started / E not started | The B4 Concentration rule (OV-01–OV-03) and the M5-WO13 active-magic policy not yet in the candidate (W2-G19) | **RULES-WO2, B4** | Concentration Save total on the sheet with the bonus; active-magic policy in the candidate; play Concentration check |
| **Attunement** (Crafting's Attunement benefits) | 1 | A done / C not started / E not started | No Attunement rule exists in this Release | **RULES-WO2, B2** once an Attunement rule is authored (owner) | Attunement capacity on the sheet from the rule; refusal above it |
| **Conditional / situational bonuses** (Friendly Contractor, Pack Tactics, path-specific Crafting checks) | 1 | A done / C — / E not started | The moment-of-roll condition | **RULES-WO3** (§8 remaining integration) | Play test applying each only when its condition holds |
| **Damage-type Resistance applied to damage** | 3 | A, C done / E not started | B5 damage order | **RULES-WO3** with B5 | Play damage test reduced by the recorded Resistance |
| **Changing a recorded choice** (Saves W2-C20, Resistance W2-C22) | 2, 3 | temporary restriction | Owner ruling | **RULES-WO2, B2** after the ruling | A change test per the ruling |
| **Held Save lists** (Animal Handling Expert W2-C10; Survival W2-C03) | 2 | held | Owner rulings | **RULES-WO2, B2** | Curated lists with tests |
| **Limited-use features** | 4 | A done / E not started | Play runtime | **RULES-WO3** | Use counters with reset timing, refusals, restart persistence |
| **Action effects beyond cost** | 5 | A done / E not started | Play runtime | **RULES-WO3** | Per-effect execution tests |
| **Worn Armor: Stealth Disadvantage; P-01** | 7 | A, C done / E not enforced | P-01 owner answer; play Skill checks | P-01: **RULES-WO2**; enforcement: **RULES-WO3** | Owner answer; play Skill-check mode |
| **Reference-only weapon properties** | 8 | A done / E not started | Play state | **RULES-WO3** | Ammunition / reload state with refusals |
| **Weapon Moves play cannot execute** | 9 | A, C done / E refused | Play runtime; encounter turns | **RULES-WO3**; encounter part **M7-WO2** | Play tests for Burst, Auto, Dual Wield sequences |
| **Companions, mounts, vehicles** | 11 | A done | Owner assignment | **Owner assignment needed** | A companion / mount model with play tests |
| **Medicine: Sustain-cost reduction** | 12 | A partly / C not applicable yet | No Sustainable Healing Effect | **RULES-WO2, B3** with Sustained Healing | Sustain-cost test |
| **Medicine: healing-die reroll; Death-Save Advantage** | 12, 13 | A done / E not started | Play rolls no healing / Death Saves | **RULES-WO3** | Play reroll / Death-Save tests |
| **Information and narrative passives** (except Surprised Initiative) | 13 | A done | Owner assignment | **Owner assignment needed** | Owner decision per group |
| **Surprised Initiative** (Awareness Expert) | 13 | A done / E not applied | Side initiative | **M7-WO2** | Encounter initiative test |
| **Environmental endurance** | 14 | A done | B5 hazard tables (H-01) | Hazards **RULES-WO2, B5**; application **RULES-WO3** | B5 hazard records; play tests |
| **P-02** (Martial Expert +1 To-Hit stacking) | 1 | applied provisionally | Owner answer | **RULES-WO2** | Owner answer |

Delivered (kept for the record): capability 2 (checkpoints 10–11), capability 3's sheet value and choice (checkpoint 13),
capability 10 (checkpoint 14), capability 12's base-MP reduction (checkpoint 15), capability 1's flat bonuses (W2-G04) and
Arcana Trained +5 MP / +1 Mana Efficiency (checkpoint 7).
