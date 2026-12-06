# W2-C33 — Damage Conversion Traits: Damage Types and who chooses the Save (for the owner's ruling)

**Status: open (checkpoint 21).** None of the thirteen Damage Conversion Traits (s862–s874) is populated. This is the
next Damage Trait group. The Trait contract can already express a damage-type change (`DAMAGE_TYPE` modification) and
a Save list (`RESOLUTION` modification). What blocks it are two rule questions and one contract gap.

## 1. Which Damage Types exist

| Source | Damage Types named |
| --- | --- |
| Weapons chapter, s524 | Slashing, Piercing, Bludgeoning, "Elemental / Energy" |
| Shipped governed vocabulary (M6; Survival's Resistance choices use all seven) | Slashing, Piercing, Bludgeoning, Fire, Energy, Shock, Elemental |
| Damage Conversion Traits, s862–s874 | Fire, Lightning, Ice, Acid, Poison, Psychic, Illusion, Earth (Piercing or Bludgeoning), Water, Wind, Metal, Light, Dark |
| Required Damage Type Keyword example, s836 | Bludgeoning, Fire, Lightning, Acid |

Only Fire, Piercing and Bludgeoning appear in every list.

**Question 1.** Choose one:

- **(a)** Extend the governed Damage Types to the source's conversion list. This is a registered vocabulary change.
  Survival's Resistance choice would then offer every listed type.
- **(b)** Map each conversion onto the existing seven (for example Lightning → Shock, and Ice / Acid / Water / Wind /
  Metal → Elemental). You would give the full table.
- **(c)** Another treatment.

**Example.** A Dwarf with Survival Trained has Resistance 1 to Shock.
- Under (b), a Lightning Rail Spell is resisted.
- Under (a), Lightning is its own type, and the Dwarf's Shock Resistance does not apply.

## 2. Who chooses the Saving Throw

- Direct Damage chooses its resolution and Save **when the Spell is built** (s838, s842).
- s859 says a Damage Conversion Trait's Save options replace the Effect's options.
- Each Trait lists its options as "defender's choice" (for example Fire, s862: "Agility or Constitution, defender's
  choice").

**Question 2.** With a Conversion Trait, is the Save:

- **(a)** chosen by the defender at resolution, from the Trait's list (the literal text); or
- **(b)** chosen when the Spell is built, from the Trait's list?

**Contract gap.** Under (a), the Effect contract needs a "defender chooses" Save mode, because today the Save is always
fixed at build time. It would be registered and version-gated, and play would resolve it under RULES-WO3. Under (b),
the existing `RESOLUTION` modification is enough.

## 3. Other points in this group (no ruling needed, recorded)

- Earth (s869): "The caster chooses the damage type when casting" (Piercing or Bludgeoning). That is a cast-time
  choice, which is play (RULES-WO3). The record would carry both types.
- Additional behaviours (ignition, Line of Effect through rubble, and the like) are written on the records and
  applied in play (W2-G20, W2-G21).
- The Trait category limit of one Conversion Trait per Damage Effect (s858, s861) needs a Trait-category limit in the
  construction rule. It is a contract item, listed with the Trait contract work and not a ruling.

Once Questions 1 and 2 are answered, the thirteen Traits can be authored with their prices, access and Save lists in one
group.
