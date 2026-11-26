# RULES-WO2 — B2 remaining application gaps, by capability (checkpoint 7)

Every B2 section has an entry-level review (`entry-reviews/b2.json`). **B2 is not complete.** Reviewing a section records
what it says and where it stands; it does not make the rule work. This summary groups the open gaps of the decision
register (§B3) by capability, states what already works, what does not, who owns the rest, and the evidence that closes it.

**Layers.** Each row keeps four layers apart: *authoring* (the record exists, validates and is editable), *preview*
(Compendium / builder previews), *sheet* (the Character profile and sheet compute it), and *live execution* (play applies
it when the action is taken).

**Ownership.** "WO2 now" means the existing RULES-WO2 scope requires it: the owner directed bounded contract changes for
settled rules within this order (checkpoint 4). "RULES-WO3" means the established full integration sweep: the RULES-WO1
order (§11) assigns remaining *execution* work to RULES-WO3 or the applicable M7 / M8 / M9 order, and the WO2 Phase A
inventory (§7) lists these kinds as reference-only or partial in play. Where no established order owns a capability, the
row says **owner assignment needed** — nothing is moved into WO3 silently.

| # | Capability | Gaps | What already works | What remains unsupported | Owner | Evidence that closes it |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Flat Skill-benefit bonuses** | W2-G04 (closed), W2-G15 (part) | Authoring, sheet and play: +HP, +MP, +Mana Efficiency, +Initiative, +Movement, +To-Hit when the rank is GRANTED (SKILL_BENEFIT v2; Maximum HP / MP / Base Mana Efficiency formulas carry bonuses terms). Expert totals applied only where the section states them | Concentration (Arcana Expert); Attunement (Crafting); situational / conditional bonuses (Friendly Contractor, Pack Tactics, path-specific Crafting checks) | **WO2 now**: Concentration through the B4 Concentration rule (owner override OV-01–OV-03); Attunement needs an Attunement rule, which this Release does not define. Conditional bonuses at the moment of the roll: **RULES-WO3** | Bonus target + formula term + profile test + pack proof showing the value; for conditional bonuses, a play test applying them only when the condition holds |
| 2 | **Chosen Saving Throw bonuses** | W2-G05 | Authoring: every benefit states its choice | No per-Stat save bonus target; no Character choice recorded when the rank is gained; sheet saves unchanged | **WO2 now** (a sheet calculation of a settled rule; Survival's size waits on W2-C03) | Per-Stat SAVING_THROW target; persisted choice (governed schema change, older Characters unchanged); creation / advancement UI; game, DB and browser tests; pack + upgrade proofs |
| 3 | **Damage-type Resistance** | W2-G06 | Authoring | Sheet: no Resistance values or choice. Play: damage is not reduced (the damage order is B5, s62–s67) | Sheet value and choice: **WO2 now**. Applying it to damage: **RULES-WO3** with the B5 damage order | Sheet test with a recorded choice; play damage test through the B5 order |
| 4 | **Limited-use features** (once per Mission / Scene / turn) | W2-G07 | Authoring; Actions charge their AP or Counter Action | No use tracking; no HP floor, reroll or temporary Resistance applied | **RULES-WO3** (play runtime) | Play-workspace use counters with reset timing; refusal after the limit; restart persistence |
| 5 | **Action and feature effects beyond their cost** | W2-G08 | Authoring; play spends the stated AP / Counter Action / timing for 60+ Skill Actions | Effects: distances, save substitution, Advantage, Dodge / Armor changes, marks, contests, reveals | **RULES-WO3** (granted Actions are shown, not used in play — WO1 inventory) | Per-effect execution through the engine with play tests; card and play show the same result |
| 6 | **Movement modes and falls** | W2-G09 | Authoring | Climb / Swim speeds (Athletics Expert "equal Base Movement" — which Movement value is meant needs confirmation); fall damage and its halving | Climb / Swim as sheet values: **WO2 now**, after the Base Movement reading is confirmed. Fall damage: **RULES-WO3** with B5 damage | Calculated values on the sheet; play fall-damage test |
| 7 | **Worn Armor** | W2-G10 | Authoring, preview, sheet and play: Armor, Dodge cap on the formula's own Agility term (unsupported formulas reported), Movement penalty (needs the bonuses term), one stored choice, browser journey, upgrade and restore proofs | Heavy armor's Stealth Disadvantage is shown, not enforced; **P-01** (refusal below the Strength Requirement) is provisional | Stealth enforcement: **RULES-WO3** (the app does not roll Skill checks). **P-01: owner decision, outstanding before acceptance** | Owner answer on P-01 (and the change it requires); play Skill-check mode applied from the worn armor |
| 8 | **Reference-only weapon and move properties** | W2-G11 | Authoring and display (Ammo, Loading, Reload, Loud, Recoil, Brace, Cleave…) | No ammunition, magazine, reload or noise state | **RULES-WO3** (AMMUNITION not counted — WO1 inventory) | Executable trait contracts and play state, with refusals when empty |
| 9 | **Weapon Moves play cannot execute** | W2-G13 | Authoring; sheet and Attack Library previews (Burst dice and −2, Auto Save, Dual Wield sequences with requirements and Power) | Play refuses an Attack's own accuracy modifier, a weapon Saving Throw, and Dual Wield sequences | **RULES-WO3**; encounter-turn dual attacks also touch **M7-WO2** (encounter combat) | Play tests resolving Burst, Auto (half on success) and a dual sequence with the per-turn count |
| 10 | **Signature slot contributions** | W2-G14 | Authoring | +1 Signature Spell (Arcana), +1 Signature Maneuver (Martial), +1 Spell or Maneuver (Lore); −1 Power Rating (Martial Expert) | **WO2 now** (builder capacity and weapon preview are sheet / builder calculations), but not bounded: needs typed Signature capacity and a Power adjustment | Typed capacity contract; builder refusal / acceptance tests; weapon preview with the adjusted Power |
| 11 | **Companions, mounts and vehicles** | W2-G16 | Authoring (rules written on the benefits) | No companion / mount / vehicle model: companions, taming, Tandem Attack, mount Evasion and AP, Damage Transfer | **Owner assignment needed** — no established order owns a companion or vehicle model (B4's Summon engines are a different system) | A companion / mount model with its own HP / AP; play tests |
| 12 | **Skill modifiers to spell costs and rolls** | W2-G17 | Authoring | Medicine −1 / −2 Healing Spell cost and the healing-die reroll | Cost reduction: **WO2 now, with B3** (spell-cost preview is a builder calculation). Reroll in play: **RULES-WO3** | Spell-cost stage reading the benefit; builder preview test; play reroll test |
| 13 | **Information, permission and narrative passives** | W2-G18 | Authoring (written on each benefit) | No model for knowledge, permissions, no-roll identification, downtime; Surprised Initiative (Awareness Expert) is executable but unapplied | Surprised Initiative: **RULES-WO3 / M7-WO2** (initiative). The rest: **owner assignment needed** (likely never modelled — owner to confirm) | Owner decision per group; for Initiative, an encounter / play test |
| 14 | **Environmental endurance** | W2-G12 | Authoring | Ignoring environmental penalties, hazard immunity, doubled food / water endurance | Hazard content: **WO2, B5** (Mission chapter). Application: **RULES-WO3** | B5 hazard records; play tests |

## Decisions outstanding before B2 acceptance

- **P-01** and **P-02** — applied provisionally in the candidate, not owner-approved (decision register §B4). A warning
  label does not resolve them; each needs the owner's answer and, if it differs, the corresponding change.
- **Canon questions** W2-C02 – W2-C13 (Athletics Expert Throw Distance, Survival save size and Mana cost, generic Shield
  Slam, Martial Unarmed / Duel-Wield tables and Expert HP, Arcana Expert MP / Mana Efficiency, the "Influence" save,
  Analyze Magic's cost, the undefined Crafting system, Aura Projection and Influence Range).

## B2 work in WO2 scope still to do

1. Capability 2 (chosen saves) — the largest in-scope gap: a governed schema change for the recorded choice.
2. Capability 10 (typed Signature capacity, Power Rating adjustment).
3. Capability 3 (Resistance on the sheet with a recorded choice).
4. Capability 6 (Climb / Swim) once the Base Movement reading is confirmed.
5. Capability 12 (Healing Spell cost) together with B3 spell costs.
6. Capability 1 remainder (Concentration with B4; Attunement when a rule exists).

Checkpoint 7 closed part of capability 1 (Arcana Trained +5 MP and +1 Mana Efficiency).
