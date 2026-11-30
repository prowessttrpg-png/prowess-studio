# RULES-WO2 B3 — Spell Effects: what the contract can carry (checkpoint 8; updated checkpoints 9 and 15)

Read before populating the Spell Effect library. It compares the packet's Damage branch (s832–s848, the "baseline model
for all offensive spell design", s842 b21) with the M5 Effect contract the Spell builder and play read
(`definition/effect-payload.ts`, `vocabulary/effect.ts`, `ability/effect-execution.ts`).

**Checkpoint 9 status.** F1–F4 are implemented as SPELL_EFFECT version 2 (version 1 unchanged) and Direct Damage is
populated with them. F5 and F6 are registered as W2-C16 and W2-C17 and their Effects are held. F2's application to HP
is W2-G21 (RULES-WO3).

**Checkpoint 15 status.** The Healing branch fits the existing contract (version 2 for ranked access; an AUTOMATIC
resolution and an inert HEAL operation): Direct Healing, Stabilization and Self Healing are populated. Area Healing shares
F5 (W2-C16); Ongoing Healing shares F7 (Durations and per-round ticks); Revival needs a revival operation. The Healing
Keyword is held (W2-C26). Applying healing to HP is W2-G22 (RULES-WO3).

**Checkpoint 16 status.** The Healing Keyword is applied (W2-C26 decided; P-03 extended to the three released Demo
records). Affinity-Authority construction of these Spells waits on Targeting / Duration Affinity access (W2-G23).

**Checkpoint 17 status.** The Timed Durations (Rounds, Combat, Scene, Mission) and six Casting Conditions are in the
candidate (s656–s676). F7 (Ongoing Damage / Healing) now waits only on its per-round pricing and ticks; Durations are
not tracked in play (W2-G24).

The shipped `effects.ts` is **representative M5-WO7 grammar, not packet content** (its header says so): its Direct Damage
always uses an Attack Roll, offers PHYSICAL / FIRE / ICE / LIGHTNING / ARCANE with ARCANE by default and has no Affinity
access. It is not copied into the candidate.

## 1. What the contract already carries for Damage

| Packet rule | Contract | Fit |
| --- | --- | --- |
| Base MP per Character Die, + per extra die (s842–s847) | `PER_UNIT` cost on a `dice` COUNT parameter | yes |
| Dice cannot exceed the caster's Prowess (s834) | parameter maximum `{ kind: STAT, stat: PRO }` | yes |
| Targeting compatibility (Single Target, Touch, Projectile; Radius, Zone; Line; Cone) | `compatibility: [{ relation: TARGETING, allow }]` | yes |
| Projectile delivers as Single Target (s842 b7, M5-SC-016 / M5-SC-039) | Projectile's Ranged Attack Roll delivery check, the Effect keeps its own resolution | yes |
| A Saving Throw chosen at creation from a list (s840) | `saveProfile: { validSaves, selectionPolicy: CONSTRUCTION_CHOICE }` | yes |
| Access: Arcana Trained / Expert | `rules.construction.prerequisites` SKILL_RANK_AT_LEAST | yes |
| Duration Instant, Sustain not allowed | `rules.effect.duration` (allowed, sustainEligible false) | yes |
| Damage does not add Conditions (s837) | nothing to author | yes |

## 2. Where the contract does not fit (each needs a bounded contract change or a ruling)

| # | Packet rule | Contract today | Needed | Kind |
| --- | --- | --- | --- | --- |
| F1 | Direct Damage: "choose at spell creation: Attack Roll or Saving Throw" (s838, s842 b11–b14) | one `resolution.mode` per Effect | a construction-time resolution choice (Attack Roll *or* a Save from the profile) | **done** (v2 `resolutionChoice`) |
| F2 | Save success = **half** damage, failure = full (s840, s843–s846); Ongoing: success = no effect (s847) | SUCCESS / FAILURE outcomes with free-form operation data; play routes the outcome but **applies nothing** (outcomes are inert) | a damage fraction on the outcome, read the same way by preview and play; applying damage to HP is play runtime | **done** (v2 `damage.outcomes`, FULL / HALF / NO_DAMAGE); application W2-G21 |
| F3 | Default damage type **Bludgeoning**; exactly one Damage Type keyword; Traits convert it (s835, s836) | `damageType` is a free TOKEN parameter; `DAMAGE_TYPES` (equipment) is SLASHING … ELEMENTAL; Traits may convert via `DAMAGE_TYPE` modifications | Bludgeoning fixed by default with its Keyword; conversion only by a Damage Type Trait, to the shared Damage Types; the remaining packet types (s862–s874) join that shared vocabulary with their conversion Traits (B3) | **done** for the default and conversion rule; vocabulary growth with the Traits |
| F4 | Native Affinity access **by rank** (Emission Trained, Manipulation Expert …; s842 t2, s846 t3) | `affinityAccess` lists Affinities with no rank | a required Affinity rank per access entry | **done** (v2 `{ affinity, minimumRank }`) |
| F5 | Area Damage "+5 ft Radius +3 MP"; Line / Cone Damage "+5 ft length +2 MP" | Targeting carries its own steps: Line / Cone +10 ft for +3 MP (s631); radius expansion superseded by Widen Area (M5-SC-024) | which scaling applies when an Effect and its Targeting both price the area | **canon question W2-C16** |
| F6 | Chain Damage: Targeting "Chain", jump range 5 ft × PRO, +5 MP per jump, no target twice (s846) | no **Spell** Chain Targeting Type (Chain is Maneuver-only, M5-WO6); the packet's Spell Targeting list (s628, s751) has no Chain either | a Spell Chain Targeting or a ruling that Chain Damage carries its own jumps | **canon question W2-C17** |
| F7 | Ongoing Damage: duration bought in rounds (+3 MP / round), damage at the start of the target's turn (s847) | Rounds Duration exists (M5-WO9); per-round damage timing is play runtime | Duration records (s656–s662); start-of-turn damage: **RULES-WO3** with active magic | records + later execution |
| F8 | Attack Roll = Character Dice + Perception + bonuses vs Evasion (s839) | `core.resolution.attack_roll` totals natural + PER + Accuracy (floor(PRO / 3), M5-SC-009) + bonuses | confirm s839 is that roll (Accuracy read as one of its bonuses) when the Damage entries are reviewed | review against B1 |

## 3. Order of work

1. Owner questions F5 and F6 (they decide prices), registered as canon questions with the Damage review.
2. Bounded contract changes F1–F4 through the registered M5 change `RULES-WO2` (gate + controls), version-gated so every
   earlier Release reads identically.
3. The Damage Effect records from the packet, then Healing / Cleanse, Debuff, Buff, Control, Interference, each with its
   Traits; Durations and Casting Conditions alongside.
4. Closing evidence for W2-G19: a Spell and a Maneuver built and finalized from the installed candidate.
