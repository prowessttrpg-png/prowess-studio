# RULES-WO2 — unresolved decision register

Status key: **OPEN** (needs the owner's ruling; nothing executable is defaulted) · **RECONCILED** (an older register
listed it, but an existing ruling settles it — evidence given) · **APPROVAL** (a prepared change that needs the owner's
publication approval).

Source locators are the approved parser's section keys for the designated packet (structure hash `3d9a429c…f1e7`).
Wording is quoted only as far as needed to identify the rule.

## A. Open canon decisions (affect executable content)

| ID | Batch | Question | Source | Affected content | Current handling |
| --- | --- | --- | --- | --- | --- |
| M5-SC-043 | B3 | **Cannot Move This Turn**: −1 AP or −2 AP? | s2020 (Common Conditions) lists −1 AP; s2099 (Movement Conditions) lists −2 AP | MANEUVER_CONDITION "Cannot Move This Turn" | Not authored as executable; written reference names both values |
| M5-SC-044 | B3 | **Once per Mission** −5 AP vs the 3 AP total Maneuver-Condition cap (s2094 / s2095 / s2097; M5-SC-025 ruled the cap stands) — capped at −3, or an exception? | s2020 | MANEUVER_CONDITION "Once per Mission" | Not executable |
| M5-SC-044 | B3 | **Environmental Lock** "−1 to −3 AP": fixed per authored Condition by severity, or chosen in play? | s2020 / s2105 | MANEUVER_CONDITION "Environmental Lock" | Not executable |
| M5-SC-044 | B3 | **Material** casting component: what benefit does a Material give? | s674 | SPELL_CASTING_CONDITION "Material" | Written only |
| M5-SC-044 | B3 | **Risk**: what earns more than −10% MP? | s675 | SPELL_CASTING_CONDITION "Risk" | −10% exact instance only |
| M5-SC-044 | B3 | **Focus**: "GM-set reduction" — may the ruleset fix a value per authored Focus Condition (within the rank cap)? | s675 | SPELL_CASTING_CONDITION "Focus" | GM-delegated; no fixed value |
| M5-SC-045 | B3 | **Permanent Duration**: which requirement grants it and what it costs | s657, s662 | SPELL_DURATION "Permanent" | Not offered |
| M5-SC-046 | B3 | **Multi-Target** additional-target pricing has no authored base count | s628, s631 | SPELL_TARGETING Multi-Target cost | Base cost only |
| M5-SC-047 | B3/B4 | Signature Spell MP discount: which structured authority applies | s645 | ABILITY_CONSTRUCTION_RULE | Not applied |
| M5-SC-048 | B3 | Elemental Damage Conversion MP cost and its relevant-Affinity reduction are not exactly structured | s2012, s2017 | MANEUVER_EFFECT Elemental Damage Conversion | Written; cost not executable |
| M5-SC-042 | B2/B3 | Additional Affinity Trait capacity has no authored grant | (register) | Trait capacity | Not granted |
| M5-SC-049 | B3 | Trait TRIGGER modifications have no executable Effect-chain semantics | (register) | Trigger traits | Written / contract gap |
| M5-SC-050 | B3 | Save profiles without an executable runtime selection | (register) | Effects with save profiles | Preview only |
| M5-SC-051 | B3 | Maneuver Effect resolution combinations without authored routing | (register) | MANEUVER_EFFECT | Preview only |
| M5-SC-052 | B4 | Generic Mana Lock amount has no exact formula | s648 | Mana Lock | Not executable |
| M5-SC-053 | B4 | Standard Spell MP payment timing during Channeling | s652 | Channeling | Unresolved in runtime |

## B. Open questions carried from RULES-WO1

| ID | Batch | Question | Source | Current handling |
| --- | --- | --- | --- | --- |
| Q-05 | B1 | **Carry Capacity** has no canonical formula | none: no section of the packet states a carry formula (searched) | WO1's "Carry Capacity = STR lb" is a **test-only** demonstration and is not shipped |
| Q-06 | B1/B2 | **Throw Distance** base is not stated (Athletics: Trained +5 ft per STR; Expert +5) | s226, s232 (Athletics) | RULES-WO2: Throw Distance is a calculated value with **no base**; the Trained bonus (+5 ft per STR) is a structured contribution, so the sheet shows "+N ft from bonuses (base not stated in the rulebook)". No base is assumed. Expert: see W2-C02 |
| Q-01 | B4 | Concentration point **reassignment** cost/timing while Effects are active | s663–s668 | Lifecycle not executed |
| Q-02 | B4 | Does a Concentration **Save** policy exist under OV-03? | s663–s668 | Not applied |
| Q-03 | B4 | Do Sustained **Summons** and **Mage Arts** use OV-03 point allocation? | s1159, s1911, s1974 | Shown as undecided per engine |
| Q-04 | B2/B4 | **Expert Arcana "+1 Concentration"** under OV-01 | Arcana benefits | Kept, labelled unconfirmed |
| Q-07 | B4 | **Mage Art D1–D3** (cost shape, structured effects, activation / Signature investment) | s1905–s1977 | Reference + previews only |
| H-01 | B5 | **Terrain hazard** effects in combat: the movement / terrain rules (s69–s84) state none; the Mission chapter's Environmental Hazard Tables (s2398) are GM tables | s69–s84, s2398 | Terrain movement cost only; hazard tables as reference |
| A-01 | B2 | **Ammunition capacity** (magazine / quiver size) is not stated anywhere (searched); weapons state Loading and Reload | s526, s529 | Loading / Reload only |

## B2. Found during RULES-WO2 entry review

| ID | Batch | Question / gap | Source | Affected content | Current handling |
| --- | --- | --- | --- | --- | --- |
| W2-C01 | B1 | **Orcani racial Skills**: s96 says every Race grants 2 Trained Skills (or a choice between listed options); Orcani's Racial Skill grants one choice, Athletics or Survival. Is that the whole grant, or is a second Skill missing? (The s152–s154 example is a draft.) | s96, s167, s154 | ANCESTRY Orcani | **Held out** of the candidate; Human, Elf and Dwarf grant 2 each |
| W2-G01 | B1 | **Contract gap — closed by RULES-WO2**: Dwarves' Stone Build "+2 Armor" had no structured home (ANCESTRY had no Armor grant; the sheet's Armor read only STR and equipment) | s176 | ANCESTRY Dwarf; Character sheet Armor | **Applied.** ANCESTRY version 2 adds `armorGrants`; the exact pinned Ancestry's grant is added to the sheet's Armor through the M4 Modifier total, with provenance, stacking with equipped Armor modifiers. Version-1 Ancestries (every earlier Release) produce byte-identical profiles and sheets. Evidence: `rules-wo2-ancestry.test.ts`, the RULES-WO2 gate and controls 01–05, and the pack proof (installed Dwarf: Armor = floor(STR / 3) + 2). Registered M5 change `RULES-WO2`. Needs an app build containing RULES-WO2 to install. |
| W2-G02 | B1 | **Application gap** (was "manual resolution"): once-per-Mission racial features — the rerolls of Lucky Creature and Studious Observer are established mechanics the app does not apply (see W2-G07) | s167, s170, s173 | ANCESTRY rules text | Each feature keeps its full effect and limit in the Race's rules text with a plain "the app does not apply this" notice. Entry status `APPLICATION_GAP` (W2-G07), **not** complete. (Critical Resilience is held with Orcani.) |
| W2-C02 | B2 | **Expert Athletics Throw Distance**: "+5 to Base Throw Distance (total +10 at Expert)". Trained is "+5 ft per STR", so "total +10" fits only if the Expert bonus is also per STR (or Trained is read as flat +5). Is the Expert bonus +5 ft, or +5 ft per STR? | s226, s232 | Athletics Expert benefit | Written in the benefit's rules text; **not applied** (entry `UNRESOLVED_CANON`). The Trained bonus is applied |
| W2-G03 | B2 | **Source gap**: some Skills have no Master section. Athletics: the only Master-rank rule is inside Air Step ("At Master Rank, you may spend 1 AP to Sustain your Position in the air", s234). Survival: the only Master-rank rule is inside Reduce Lethal Harm ("Master: roll 3 dice", s412) | s234, s412 | Athletics and Survival Master benefits | Each Master benefit carries exactly the stated Master rule (manual resolution). Nothing else is invented for a Master rank |
| W2-C03 | B2 | **Survival Saving Throw bonus size**: "Choose ANY ONE Saving Throw" (Trained and Expert) states which save, not by how much (Athletics states "+1") | s407, s414 | Survival Trained and Expert benefits | Written as stated, with the size marked "not stated"; **not applied** (entries `UNRESOLVED_CANON`) |
| W2-C04 | B2 | **Generic Shield Slam** (s576: "Shield Slam, 2 AP, 1d6 Bludgeoning, Push or Stagger") matches no shipped shield move. The shipped shield movesets follow the owner's M6-WO6 catalog (§62–§64): Balanced Shield Bash 2 AP 1d6, Shove 2 AP 1d4, Shield Slam 2 AP 1d8; Heavy Bash 2 AP 1d8, Slam 3 AP 1d10 Stagger, Shield Rush 3 AP 1d8 Push. Does s576 add a move to every shield, or is it superseded by M6-WO6? | s576 | Shield weapons | Shipped movesets kept as approved in M6-WO6; s576 Shield Slam entry `UNRESOLVED_CANON`. The s576 Shield Bash (1 AP, 1d4, Close) matches the Light Shield |
| W2-C05 | B2 | **Survival Environmental Endurance cost**: "you may sustain yourself without food or water for the entire Mission by consuming your own Mana" — how much Mana, and when? | s415 b4 | Survival Expert benefit | Written as stated; **not applied**; entry `UNRESOLVED_CANON` |

## B3. Application gaps — established mechanics the app does not apply yet

An `APPLICATION_GAP` entry is settled canon, written in full in its record, that no contract can apply yet. It is never
counted as complete. Each gap names the contract change it needs; a gap is closed only when that change is made through
the governed process (a registered M5 change, its gate and controls) and the entries are re-reviewed as `POPULATED`.
`TABLE_JUDGMENT` is reserved for rules whose text gives the decision to the GM ("the GM sets the DC", "the GM may rule
the armor cannot be worn effectively", "the GM determines whether the shield provides Cover"); it is a deliberate resolution,
not a gap. A fixed benefit the app cannot track (for example "survive twice as long without food or water") keeps its
mechanical meaning and is an `APPLICATION_GAP`: missing tracking alone never makes a rule GM discretion.

| ID | Mechanic | Entries | Required contract change | Status |
| --- | --- | --- | --- | --- |
| W2-G04 | Skill-benefit additions to **Maximum HP**, **Movement** and **Initiative** (Athletics Trained / Expert: +5 HP, +5 ft, +1; Survival Trained / Expert: +5 HP) | s226 b1–b3, s232 b1–b3, s408 b1, s415 b1 | SKILL_BENEFIT version 2 with structured `bonuses` ({bonusKey, appliesTo, amount}) applied as the Character's explicit bonuses when the benefit is GRANTED; the bonus targets gain MAXIMUM_HP; the candidate's Maximum HP formula gains its bonuses term. Movement +5 ft is added to the Movement total (s156: "20 ft (+5 Athletics)") | **Closed** by the registered M5 change `RULES-WO2` (SKILL_BENEFIT v2, MAXIMUM_HP bonus target, candidate Maximum HP revision). A Release without version-2 benefits is byte-identical. Evidence: `rules-wo2-skill-bonuses.test.ts`, the pack proof (Human HP / Movement), RULES-WO2 controls |
| W2-G05 | **Chosen Saving Throw bonus** (+1 to one of STR / CON / AGI Saves, chosen) | s225, s231 (and Survival s407, s414 once W2-C03 is decided) | A per-Stat Saving Throw bonus target (today SAVING_THROW applies to every save) and a Character choice recorded when the rank is gained (like Ancestry Stat choices) | Open |
| W2-G06 | **Damage-type Resistance** (Resistance 1 to a chosen type) | s408 b2, s415 b2 | Resistance values by damage type on the sheet and in play, with a recorded choice; the damage order that applies them is B5 (s62–s67) | Open |
| W2-G07 | **Limited-use features and their effects**: once per Mission / Scene rerolls, damage reduction, remain at 1 HP | s170 b2, s173 b2, s412, s420 | Per-Mission / per-Scene use tracking in the play workspace, and effect application (reroll, damage reduction, HP floor, temporary Resistance) | Open |
| W2-G08 | **Action and feature effects beyond their cost** (Skill Actions / Counter Actions: leap distances, air step, surface walk upkeep, save substitution, Advantage on a save; shield features Deflect Shot, Brace Wall, Full Guard; the Expert Unarmed Counter-Action Grapple) | s229, s234, s235, s236, s237, s410, s411, s417, s418, s568, s570, s572, s592 b1 | ACTION effect semantics beyond the single `movementGrant` formula (STR-scaled distances, save substitution, Advantage grants, damage reduction, temporary Armor, sustained upkeep), and executable shield features in place of the WEAPON `grantedFeatures` reference text | Open (Action costs are applied) |
| W2-G09 | **Fall damage and Climb / Swim speeds** | s238, s419 | A fall-damage rule (B5 damage) with a halving modifier, and Climb / Swim speeds as derived values | Open |
| W2-G10 | **Worn Armor** (Light / Medium / Heavy: Armor value, Strength Requirement, Dodge AGI cap, –5 ft Movement, Stealth Disadvantage; stacking with Strength Armor) | s539–s557 | A worn-armor slot in the Character loadout (persisted, exact Release ref, optimistic concurrency like the weapon loadout), the profile applying the ARMOR record (Armor through the same M4 Armor total as shields and Stone Build; Dodge with AGI capped; Movement penalty after AGI; a Stealth Disadvantage signal) and a requirement check. ARMOR is a reference kind today (RULES-WO1: "The Character sheet does not equip worn Armor yet"). The nine packet armors are authored as ARMOR records | Open |
| W2-G11 | **Reference-only weapon and move properties** (Brace, Reinforced, Concealable, Silent, Thrown / Throwing, Cleave, Stagger, Shockwave, Ammo, Loading, Reload, Loud, Recoil, Precision — `executionStatus: REFERENCE_ONLY`, M6-WO6 §16) | s615 rows | Executable trait contracts in place of `executionStatus: REFERENCE_ONLY` (each its own effect: cover / readied attacks, area, ammunition state, noise radius, fire modes) | Open |
| W2-G12 | **Environmental endurance** (Survival: ignore penalties from basic natural environments; survive twice as long without food or water; immunity to moderate environmental hazards) | s408 b3–b4, s415 b3 | Environmental penalty and hazard application (owned by B5: the Mission chapter's environmental hazard tables, H-01) with a per-Character immunity / ignore flag, and a food / water endurance duration with a ×2 multiplier. These are fixed benefits, not GM discretion; no survival subsystem is built only to relabel them | Open |

## C. Reconciled (no decision needed)

| Item | Older listing | Evidence |
| --- | --- | --- |
| Massive Base Movement | WO1 acceptance §3 and the capability registry's CREATURE_SIZE note still say "pending canon" | M5-SC-036 `RESOLVED_BY_DESIGNER`: Huge 20 ft, Massive 40 ft (× AGI); shipped `runtime-resources.json` authors both. The stale capability note is a WO2 correction item. |
| Projectile base cost; Line width | `targeting.json` `deferred` | M5-SC-039 / M5-SC-040 ruled in M5-WO7 (Projectile 3 MP; Line 10 ft × PRO long, 5 ft × ceil(PRO / 2) wide); shipped in `targeting-wo7-amendments.ts`. |
| M5-SC-001 … M5-SC-041, M5-SC-054 | — | `RESOLVED_BY_DESIGNER` in `docs/architecture/m5-core-playtest-source-conflicts.md`; applied as recorded there. |

## D. Approval needed

| Item | Status |
| --- | --- |
| **Cone Attack Conversion** correction (`5 * martial_rank` → `5 * martialRankValue`; Martial Expert prerequisite and all other mechanics unchanged) | Prepared as a governed correction and shown in the content review. **Excluded from any published candidate Release until you approve its inclusion.** |

New conflicts found during entry-level batch review are appended here with exact locators; none is defaulted.
