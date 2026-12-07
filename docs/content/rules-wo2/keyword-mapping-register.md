# RULES-WO2 — open Keyword mappings (checkpoint 21)

This file collects the Keyword questions that would change a price or an access result, so none is settled by
default. Until you rule on them, the populated Effects follow one rule throughout:

- A source Keyword whose words are the same as an Affinity Alignment Keyword uses that Keyword. For example, "Damage"
  is `keyword.damage`, "Healing" is `keyword.healing`, and "Instant" is `keyword.instant_effect` (the Affinity tables
  say "Instant Effects").
- Every other source Keyword is defined under its own name and matches no Affinity Strength or Weakness. Examples:
  "Range", "Forced Movement" (listed in the Control Keyword glossary, s746), "Ongoing" (listed in the Damage Keyword
  glossary, s738), "Suppressive", "Seal".

Each question below asks whether such a source word should also count as an Affinity Strength or Weakness (s687).

| ID | Source Keyword(s) | Possible Affinity Keyword | Effects affected today | Price effect if mapped | Status |
| --- | --- | --- | --- | --- | --- |
| KM-01 | "Direct Damage" is an Affinity Strength (Emission) and a Weakness (Transmutation), but it is not on Direct Damage's own Keyword line (s842 b2) | `keyword.direct_damage` | Direct Damage | Evocation −10% (11 → 10 MP); Transmutation +10% (11 → 12 MP) | **Open — W2-C18** |
| KM-02 | "Aura" on Tactical Uplink's Keyword line (s1051) | `keyword.area_effect` (Emission Strength "Area Effects") or a new `keyword.aura` | Tactical Uplink (held); Aura Conversion (s1063, checkpoint 23: populated without an Aura Keyword) | Emission −10% if mapped | **Open** (Tactical Uplink held; Aura Conversion carries no Aura Keyword until this is decided) |
| KM-03 | "Ongoing" (s847) and the Debuff / Control "Duration" Keyword | `keyword.persistent_effect` (Weakness "Persistent Effects": Divination +15%, Manipulation +10%) | Ongoing Damage; every Rounds-priced Debuff and Control Effect | Manipulation casters +10% and Divination casters +15% on those Effects | **Open** |
| KM-04 | Casting Interference Control (Silence, Spell Lock, Seal, Jam: s1100–s1104) and Mana Disruption (s989). Their Keyword lines do not list "Interference"; the category name does | `keyword.interference` (Manipulation Strength "interference") | Spell Lock, Seal, Jam, Mana Disruption | a second Manipulation Strength. Whether two Strengths of one Affinity both apply is itself unstated (s686 states the Weakness rule only) | **Open** |
| KM-05 | "Suppressive", "Seal", "Spell Lock", "System", "Shocked", "Asleep", "Poison", "Forced Movement" (checkpoint 21) | none known. Each is its own Keyword; "Forced Movement" and "Silence" are named in the Control Keyword glossary (s746) | the checkpoint-21 Effects | none | Defined literally; reported, not decided |
| KM-06 | Damage Conversion Traits: Lightning, Ice, Acid, Poison, Psychic, Illusion, Water, Wind, Metal, Light, Dark (s862–s874) | the governed Damage Types are Slashing, Piercing, Bludgeoning, Fire, Energy, Shock, Elemental | Damage Conversion Traits (not populated) | decides which Damage Type, and so which Resistance, applies | **Open — W2-C33** (see `w2-c33-damage-conversion.md`) |

A mapping that is decided gets an owner decision ID in the decision register and is applied version-gated, like
W2-C30.
