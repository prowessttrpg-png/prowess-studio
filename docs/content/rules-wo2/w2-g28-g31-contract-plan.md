# W2-G28 – W2-G31 — bounded contract plan (checkpoint 22)

Each item below is split into what is **settled implementation**, which can be built from the source text without a
ruling, and what is an **unresolved gameplay decision**, which waits for the owner. Missing play execution is not a
reason to defer authoring. Play application stays with RULES-WO3, but construction rules and prices are authored now
wherever the contract can express them.

## W2-G28 — construction rules relating choices (SPELL_EFFECT version 2)

| Part | Settled implementation | Unresolved decision | Status |
| --- | --- | --- | --- |
| (a) one Save may not equal another chosen Save (s992 b17) | `saveChoice.distinctFrom`. An M4 requirement (`NONE` of `SET_CONTAINS`) checks it when the Spell is built | the Master-level Trait exception (no such Trait exists) | **Implemented**; Saving Throw Distortion populated |
| (b) the valid Saves depend on a chosen mode (s1106) | `saveChoice.byParameter`. Each mode's Saves are a subset of the Effect's Saves, and together they cover them. An M4 `SET_CONTAINS` step checks the chosen Save | none for construction. The per-creature entry / turn-start resolution and the Sustained Zone (B4) are separate | **Implemented**; Control Zone populated (Rounds only) |
| (c) a Rounds Duration whose base is more than 1 round (s998) | The Rounds parameter's `minimum` may be above 1, with `includedUnits` equal to it. The existing parameter-bound requirement refuses fewer rounds | none | **Implemented**; Corrode populated |
| (d) an Effect price keyed by the Spell's Targeting (s1101) | a `PER_TARGETING` cost contribution keyed by the Targeting identity | **W2-C32**: Silence's Projectile price, and whether the 18 MP Zone price includes the Zone base | **Not implemented.** Its only consumer is blocked by W2-C32. It will be built together with Silence once W2-C32 is ruled |
| (e) a Duration tier that requires a Stat (s923) | `durationTier.requirements` (Stat and minimum per tier), checked as an M4 `NUMERIC_COMPARE` against the caster's Stat | none | **Implemented**; Ongoing Healing populated |

**Evidence for each implemented part:**
- `rules-wo2-g28.test.ts`: the reader accepts and refuses the right shapes, and each rule is enforced when the Spell is
  built.
- Controls 96–99.
- Content tests.
- The pack proof.

**Older Releases:** all of these fields are version-2 only and no earlier Effect uses them, so older Releases read
unchanged.

## W2-G29 — the Spell Trait catalogue (SPELL_TRAIT version 2)

**Settled implementation** (no ruling needed), in order:

1. An Effect category field (for example Cost Increase, Roll Impairment, Hard Lock). Every populated Debuff and
   Control Effect already names its category in its rules text.
2. Per-category Trait limits on an Effect (s858, s951, s1010, s1056, s1132), inside the Ability's Trait capacity
   (s783).
3. Trait compatibility by Effect category.
4. New modification kinds:
   - `DURATION` (double, or add rounds);
   - `ADDITIONAL_TARGET`;
   - `CONVERT_TO_ZONE` / `CONVERT_TO_AURA` (the Effect contract already has `targetingConversion`);
   - `COEXIST` (stacking exception);
   - `PENALTY_ON_SAVE_MARGIN`.

**Unresolved decisions:**
- **Damage Conversion** (W2-C33): Damage Types, and who chooses the Save.
- **Trigger semantics** (M5-SC-049).
- **Sustain Traits:** the Sustained Duration (B4, Q-01–Q-04).
- **Save-conversion Traits** (s1135, s1136): who chooses the Save is governed by s1989–s1991 for Maneuvers but is not
  stated for Spells. This needs the owner's reading before it is built.

**Next step:** implement items 1–4 as one registered change, then author the Debuff, Buff and Control Traits whose
modifications they cover.

**Status at checkpoint 23:** items 1–4 are implemented (SPELL_EFFECT version 2 `effectCategory`; SPELL_TRAIT version 2
`traitCategory`, `constraints` and the modifications `DURATION`, `ADDITIONAL_TARGET`, `CONVERT_TARGETING`
(destination ZONE or AURA), `COEXIST`, `SAVE_MARGIN`). Eleven Debuff, Buff and Control Traits are populated; play
defers the modifications. Held: the unresolved decisions above, W2-C40 (Traits that name "Spell Cost", "Action
Cost", "Armor" or "Evasion" Effects) and further kinds (Save DC bonus, die steps, cost reduction with a floor, damage
distribution and manipulation).

## W2-G30 — Spell Interference

**Settled implementation:**
- A resolution mode in which the caster makes a Prowess Saving Throw against a target effect's Spell DC (s1119).
- Outcomes: end, suppress, fail.
- Paid Suppression: a second check with the Rank Value bonus (s1127).
- A target category for active spell effects (Zones, Barriers, Auras, Glyphs, Anchors, spell-linked summons).
- Counter Action and prepared activation in the construction rule (s1124, s1125).

**Unresolved decisions:**
- Dispel lists "Static Zone, Mobile Zone" delivery, which are not Spell Targeting Types. The owner should confirm that
  they mean the Zone Targeting.
- How a Spell DC is computed for an effect that is not a Spell (for example a Mage Art).

**Next step:** build the resolution mode and Disrupt (s1129, Single Target, no Zone question), then Dispel once the
Zone question is answered.

## W2-G31 — Maneuver Effect requirements naming weapon properties or alternatives

**Settled implementation:**
- A prerequisite group (`ANY`) whose members are:
  - a property of the weapon Attack the Effect is attached to (weapon category Light / Balanced / Heavy, damage type,
    melee or ranged, or a weapon trait such as Thrown or Flexible);
  - a Skill rank;
  - an Affinity rank;
  - a Stat minimum ("Prowess 5", s2051).
- The group is evaluated against the Maneuver's own Action, exactly as the Signature Maneuver builder already binds
  Effects to Actions.
- It is registered, version-gated (MANEUVER_EFFECT version 2), and has controls.

**Unresolved decisions:**
- Weapon words that do not match a governed property: "Precision weapon", "Chain weapon", "Whip-like weapon", "Return
  Curve", "Reach weapon" where no Reach property exists. Each needs a mapping or the owner's ruling. They are listed in
  the register when the group is built.

**Then:** populate Line and Radius Attack Conversion, the Range / Reach Effects and the Martial Condition Effects.

**Status at checkpoint 23:** implemented as MANEUVER_EFFECT version 2 `rules.construction.alternatives`. Precision,
Return Curve and Reach turned out to be governed weapon traits and are mapped; Chain and Whip-like are not mapped
(`weapon-term-mapping-register.md`, W2-C36). Populated: Line, Radius, Thrown Form, Returning Strike and ten Martial
Condition Effects. Held: Projected Edge (W2-C34), Force Thrust (W2-C35), Chain Lash (W2-C36), Ghost Reach (W2-C37).

## Order of work

1. W2-G28 (a), (b), (c), (e) — done at checkpoint 22.
2. W2-G31 (unlocks about 20 Maneuver Effects) — done at checkpoint 23.
3. W2-G29 items 1–4 (unlocks most Debuff, Buff and Control Traits) — done at checkpoint 23.
3a. W2-G33 (Commitment Die and Damage Die Step tables) and the Maneuver Conditions catalogue (missing authoring).
4. W2-G30.
5. W2-G28 (d), after W2-C32.
