# RULES-WO2 checkpoint 23 — capability ledger

What each capability touched at this checkpoint can do, layer by layer. **Authoring** = the Definition can be written
in the guided editor and stored; **construction** = a Character's Signature Maneuver or Spell is validated and priced
with it on an installed Release; **play** = the outcome is applied at the table. "Missing authoring" means the rule is
settled and a contract exists or is named, but no record is written yet; "missing play execution" means the record
exists and is priced, but play does not apply it.

Batch B3: **2,122 of 5,196** entries resolved (populated, reference, duplicate, ruled or table judgment), up from 1,772
at checkpoint 22. Ledger statuses: POPULATED 1,281 · REFERENCE_ONLY 739 · DUPLICATE 55 · RULED 31 · TABLE_JUDGMENT 16 ·
UNIMPLEMENTED 2,173 · UNRESOLVED_CANON 425 · APPLICATION_GAP 292 · provisional 171 · later batch 13.

## Contracts changed

| Capability | Contract | Authoring | Construction | Play | Older Releases |
|---|---|---|---|---|---|
| Maneuver Effect requirements with alternatives (W2-G31) | MANEUVER_EFFECT v2 `rules.construction.alternatives` | Guided editor (groups of "needs one of": weapon category, damage type, melee / ranged, weapon trait, Unarmed, Shield, family; Skill, Affinity or Stat rank). Refused when stored at version 1 or malformed | Evaluated once per attached Action against that Action's own weapon and selected damage profile; another Action or weapon never satisfies it; an unattached Effect is refused before any requirement (every Maneuver Effect needs an attachment) | Not applicable (a construction rule) | Version 1 reads unchanged; new Effects default to version 2 |
| Effect category (W2-G29 item 1) | SPELL_EFFECT v2 `rules.effect.effectCategory` | Guided select, from the family's governed list | Read by Trait constraints | — | Version 1 cannot state it |
| Trait category and per-Effect limit (item 2) | SPELL_TRAIT v2 `traitCategory {key, limit}` | Guided editor | Checked per target Effect | — | Version 1 unchanged |
| Trait compatibility (item 3) | SPELL_TRAIT v2 `constraints` (Effect categories, exact Effects, Targeting, Duration) | Guided editor | Checked; refusal names the constraint | — | Version 1 unchanged |
| Trait Effect modifications (item 4) | DURATION, ADDITIONAL_TARGET, CONVERT_TARGETING (Zone / Aura), COEXIST, SAVE_MARGIN | Guided editor | Priced and validated; require a target Effect | **Missing play execution**: deferred (VALID_WITH_RUNTIME_DEFERRED, W2-G29) | Version 1 cannot state them |

## Content

| Group | Source | Status | Authoring | Play |
|---|---|---|---|---|
| Line Attack Conversion | s2028 | Populated (v2) | Both lengths (5 × STR, 5 × PRO) calculated and shown; which applies is W2-C38 | Missing (W2-G32) |
| Radius Attack Conversion | s2005, s2030 | Populated (v2) | Radius = Martial Rank Base × STR (M5-SC-018) | Missing (W2-G32); origin chosen in play (W2-G20) |
| Thrown Form, Returning Strike | s2032, s2036 | Populated (v2) | Complete | Missing (W2-G32) |
| Projected Edge, Force Thrust, Chain Lash, Ghost Reach | s2033–s2035, s2037 | **Held** | Blocked by rulings W2-C34, W2-C35, W2-C36, W2-C37 | — |
| Martial Condition Effects (10) | s2042–s2055 | Populated (v2) | Complete; condition definitions s2045, s2050, s2052 on the Effects | Missing (W2-G32) |
| AoE Maneuvers | s1998–s2000 | Populated through the Conversion Effects | Complete | Missing (W2-G32) |
| Radius Origin | s2007–s2008 | Application gap | Complete | **Missing play execution** (W2-G20); the "GM-approved physical justification" is table judgment |
| Commitment Scaling | s2009–s2011 | Unimplemented | **Missing authoring** (W2-G33): no governed home for the Commitment Die and Damage Die Step tables. Not blocked by a ruling | Missing |
| Called Shot Options | s2060 | Populated | On Called Shot's operation | Missing (W2-G32) |
| Maneuver Conditions catalogue | s2094–s2110 | Rules populated; 117 catalogue rows: 6 populated (shipped), 3 blocked by rulings (M5-SC-043, M5-SC-044), **108 missing authoring** | Authorable with the existing M5-WO9 Condition contract; not blocked | Play checks the restriction (RULES-WO3) |
| Effect categories | 37 Debuff / Buff / Control Effects | Populated | Complete | — |
| Spell Traits (11) | s1012, s1015, s1016, s1018, s1027, s1058, s1062, s1063, s1071, s1142, s1144 | Populated (v2) | Aura Conversion carries no Aura Keyword (KM-02) | **Missing play execution** (W2-G29 deferral) |

## Held, and why

- **Rulings:** W2-C27 (Cleanse), W2-C32 (Silence), W2-C33 (Damage Conversion; Save conversion s1135–s1136; Save
  Refinement s905–s906), W2-C34–C38, W2-C40 (Traits naming "Spell Cost", "Action Cost", "Armor", "Evasion" Effects:
  s1019, s1025, s1068), M5-SC-043 / 044 / 048 / 049 (triggers: s966, s967, s1021, s1022, s1065, s1066, s1138), KM-02,
  W2-C16–C20, W2-C22, P-01, P-02.
- **Contracts not yet built:** W2-G28 (d) after W2-C32; W2-G29 further kinds (Save DC bonus, healing die steps, cost
  reduction with a floor, Advantage on healing, dividing dice, jumps, HP cost, delayed resolution, damage distribution
  and manipulation); W2-G30 (Spell Interference); W2-G33 (Commitment tables).
- **Sustain Traits** (s960, s1013, s1060): B4 questions Q-01–Q-04.
- **Play execution (RULES-WO3):** W2-G20, W2-G21, W2-G22, W2-G24, W2-G26, W2-G32, and the W2-G29 modifications.
- **B2** stays incomplete as listed in `b2-capability-gaps.md`.
