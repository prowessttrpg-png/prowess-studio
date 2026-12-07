# RULES-WO2 — Weapon-term mapping register (checkpoint 23)

The W2-G31 Maneuver Effect requirements name weapons in the source's words. This register records, for every weapon
term the populated Effects use, the governed property it is matched against, and the terms that have **no** governed
meaning. A term is mapped only when a governed property with the same name and sense exists in the Release; nothing
here is a new ruling.

How a requirement is evaluated: each `WEAPON` alternative is checked against the weapon of the **specific Action the
Effect is attached to** (its category, the damage type of that Action's selected damage profile, its range class,
its weapon-level traits, its equipment role, its profile kind and its family). Another Action's weapon, or another
weapon the Character carries, never satisfies it (W2-G31; tests `rules-wo2-g31.test.ts`, the pack proof's crossed
build, controls 103–105 and 110).

## Mapped terms

| Source term | Governed property | Match field | Used by |
|---|---|---|---|
| Slashing / Piercing / Bludgeoning weapon | Damage type of the Action's selected damage profile | `damageTypes` | Line (Piercing), Radius (Bludgeoning), Bleeding Cut, Stunning Blow, Crippling Strike, Hamstring, Armor Crack, Deep Wound, Dazing Strike, Guard Break, Execution Wound |
| Light / Balanced / Heavy weapon | Weapon category | `categories` | Thrown Form (Light or Balanced, melee), Line, Radius, Stunning Blow, Hamstring, Armor Crack, Guard Break, Nerve Strike, Execution Wound |
| Melee weapon | Range class MELEE (no Attack of the weapon is Ranged, Line or Cone) | `range` | Thrown Form |
| Ranged weapon | Range class RANGED (an Attack of the weapon is RANGED_MULTIPLIER, LINE or CONE) | `range` | Radius |
| Thrown weapon | Weapon trait THROWN | `weaponTraits` | Radius, Returning Strike |
| Reach weapon | Weapon trait REACH | `weaponTraits` | Line |
| Precision weapon | Weapon trait PRECISION | `weaponTraits` | Crippling Strike |
| Return Curve | Weapon trait RETURN_CURVE | `weaponTraits` | Returning Strike |
| Unarmed | Profile kind UNARMED | `profileKinds` | Stunning Blow, Dazing Strike, Nerve Strike |
| Shield | Equipment role SHIELD | `equipmentRoles` | Stunning Blow, Dazing Strike, Guard Break |
| Emission (Affinity) | `affinity.evocation` (M5-SC-001: Emission = Evocation) | `AFFINITY_RANK_AT_LEAST` | Line, Radius |

Non-weapon alternatives in the same groups use governed Skills (Athletics, Burglary, Engineering, Martial, Medicine), Affinities (Evocation, Transmutation, Conjuration, Manipulation) and the PRO Stat, exactly as the source names them.

## Unmapped terms (registered, not guessed)

| ID | Source term | Where | Why it is not mapped | Effect | Decision |
|---|---|---|---|---|---|
| WT-01 | "Chain weapon" | s2035 Chain Lash | No governed weapon trait, category or family is named Chain. The governed Flexible trait may or may not be meant | Chain Lash held | W2-C36 |
| WT-02 | "Whip-like weapon" | s2035 Chain Lash | No governed property is named Whip; "-like" leaves the set open | Chain Lash held | W2-C36 |

Other held Range / Reach Effects are held for rank or grouping questions, not for weapon terms: Projected Edge
(W2-C34), Force Thrust (W2-C35), Ghost Reach (W2-C37).
