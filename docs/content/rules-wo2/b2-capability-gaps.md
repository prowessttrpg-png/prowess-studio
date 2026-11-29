# RULES-WO2 — B2 remaining application gaps, by capability (checkpoint 11)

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
| 12 | **Skill modifiers to spell costs and rolls** | W2-G17 | Authoring | Medicine −1 / −2 Healing Spell cost and the healing-die reroll | Cost reduction: **WO2 now, with B3** (spell-cost preview is a builder calculation). Reroll in play: **RULES-WO3** (§11) | Spell-cost stage reading the benefit; builder preview test; play reroll test |
| 13 | **Information, permission and narrative passives** | W2-G18 | Authoring (written on each benefit) | No model for knowledge, permissions, no-roll identification, downtime; Surprised Initiative (Awareness Expert) is executable but unapplied | Surprised Initiative: **M7-WO2** (side initiative, M7-WO1 report §8). The rest: **owner assignment needed** (no scope text; possibly never modelled — owner to confirm) | Owner decision per group; for Initiative, an encounter / play test |
| 14 | **Environmental endurance** | W2-G12 | Authoring | Ignoring environmental penalties, hazard immunity, doubled food / water endurance | Hazard content: **WO2, B5** (Mission chapter). Application: **RULES-WO3** (§11) | B5 hazard records; play tests |

## Decisions outstanding before B2 acceptance

- **P-01** and **P-02** — applied provisionally in the candidate, not owner-approved (decision register §B4). A warning
  label does not resolve them; each needs the owner's answer and, if it differs, the corresponding change.
- **W2-C20** — whether a recorded Saving Throw choice may be changed later. Today it cannot be changed: a temporary
  implementation restriction, not a ruling.
- **W2-C21** — a shared Keyword with a Category on one side only (the released Demo workspace). Proposed treatment
  **P-03** is applied provisionally and proven on the real Demo upgrade path; it needs the owner's answer.
- **Canon questions** W2-C02 – W2-C13 (Athletics Expert Throw Distance, Survival save size and Mana cost, generic Shield
  Slam, Martial Unarmed / Duel-Wield tables and Expert HP, Arcana Expert MP / Mana Efficiency, the "Influence" save,
  Analyze Magic's cost, the undefined Crafting system, Aura Projection and Influence Range).

## Unassigned capabilities (owner assignment needed)

- Companions, mounts and vehicles (capability 11, W2-G16).
- Information, permission and narrative passives other than Surprised Initiative (capability 13, W2-G18).

## B2 work in WO2 scope still to do

1. Capability 2 (chosen saves, W2-G05) — **delivered** (row 2; the creation and advancement prompts at checkpoint 11).
   Remaining: W2-C20 (may a choice change), W2-C10 and W2-C03 (the held lists).
2. Capability 10 (typed Signature capacity, Power Rating adjustment) — **delivered** at checkpoint 14 (row 10). Remaining:
   W2-C24 (the Power Rating order / floor reading).
3. Capability 3 (Resistance on the sheet with a recorded choice) — **delivered** at checkpoint 13 (row 3). Remaining:
   applying it to damage (RULES-WO3 with B5) and W2-C22 (may a choice change).
4. Capability 6 (Climb / Swim) once the Base Movement reading is confirmed.
5. Capability 12 (Healing Spell cost) together with B3 spell costs.
6. Capability 1 remainder (Concentration with B4; Attunement when a rule exists).

Checkpoint 7 closed part of capability 1 (Arcana Trained +5 MP and +1 Mana Efficiency). B3's start (checkpoints 8–9) closes
none of these items and transfers none of them. Checkpoint 10 closes capability 2; checkpoint 11 completes its user flow. Checkpoint 13 delivers capability 3's sheet value
and choice; checkpoint 14 delivers capability 10.
