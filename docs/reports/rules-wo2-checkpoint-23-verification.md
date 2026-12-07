# RULES-WO2 checkpoint 23 — verification record (W2-G31; W2-G29 items 1–4; Range / Reach and Martial Condition Effects; eleven Spell Traits; the remaining Maneuver sections)

Every result names the commit it ran on. All runs were local. They are **not hosted CI**, and **no Windows job has
run**. Checkpoint 22 (`8f53d84`) is preserved unchanged beneath these commits. No published Release and no live
workspace was changed. W2-G27 stays at option A as implemented at checkpoint 22; B and C were not begun.

## Commits

| Commit | Tree | What it is |
| --- | --- | --- |
| `c842640` | `4cae38f4…` | W2-G31 requirement alternatives (MANEUVER_EFFECT v2); W2-G29 items 1–4 (SPELL_EFFECT v2 `effectCategory`, SPELL_TRAIT v2); Line / Radius, Thrown Form, Returning Strike, ten Martial Condition Effects; Effect categories on 37 Effects; eleven Spell Traits; entry reviews; pack proofs |
| `a2828f6` | `0b289b47…` | Gates, M5 change registry, negative controls 103–109 (W2-G31: 103–105 and, from `c47a6be`, 110; W2-G29: 106–108; Radius formula: 109) |
| `27c4081` | `6a852267…` | Decision register (W2-C35–C38, W2-C40, W2-G33; W2-G29 and W2-G31 implemented; KM-02 extended); weapon-term mapping register; contract plan status; README §27 |
| `c47a6be` | `9ad9bc4f…` | Alternatives refused when **stored** at version 1 or malformed; governed `RANGED_ATTACK_TARGETING_MODES`, `TRAIT_DURATION_OPERATIONS`, `TRAIT_SAVE_MARGIN_INCREASES`; guided editors read every value from the catalog; editor unit tests; two selected browser journeys; control 104 retargeted to the storage gate and control 110 added; registry characterizations |
| `7ef8397` | `1e622eaa…` | Browser journeys use the builder's keys (`effects1`, `action2`) and the Review step; capability ledger. **The full run started here** |
| `4e40945` | `8b0207ef…` | Entry reviews: table judgment only where the text names the GM (s2008 b8, s2095 t1r6); found by the db unit run on `7ef8397` |
| `a43ac78` | `cec6d8bb…` | Control anchors 07 and 88 made unique again; found by the controls run on `4e40945` |
| `78074de` | `1f02855b…` | Control 105 replaced (see below); the unattached-Effect test states the actual refusal. **The verified candidate** |
| `8dd4dc0`, and the commit holding this text | | Documentation only: this record; the capability ledger's wording on unattached Effects; the control numbers per gap in the register, README and mapping register |

**Found and fixed during verification.**
- *Store-time gap (c47a6be).* A version-1 MANEUVER_EFFECT carrying `alternatives` passed `validateStoredProwessDefinition`
  and was refused only when a Maneuver was built. The stored reader now reads the alternatives of any MANEUVER_EFFECT
  that states them, refusing them at version 1 and refusing a malformed group at version 2. Payloads without the field
  read exactly as before.
- *Audit findings (c47a6be).* The M5-WO1 game audit flagged a literal `"LINE" / "CONE"` comparison (shape-implies-
  mechanics) and a `.weapon` property read (kind-inference) in the new code; both now use governed vocabulary and a
  neutral field name. The M6-I002 Studio gate flagged kind and vocabulary literals in the new editors; they now read
  every value from the catalog, and `SPELL_EFFECT` is the sanctioned kind of the "Only these Effects" picker (documented
  in the gate).
- *Characterizations (c47a6be).* Four registry characterization tests (M6-WO3/4/6/9) and the W2-C25 options test now
  list MANEUVER_EFFECT and SPELL_TRAIT among the kinds RULES-WO2 gave a second schema version; the new tests pin
  `schemaVersions` to exactly `[1, 2]`. The Studio catalog fixture was regenerated deliberately.
- *Entry review (4e40945).* Three Maneuver Condition guidance lines and one Radius Origin line had been marked table
  judgment; the rule admits table judgment only where the text gives the decision to the GM. They are reference now.
- *Control anchors (a43ac78).* The Radius formula and `effectCategory` gave controls 07 and 88 a second match. All 113
  anchors were checked for uniqueness before the controls ran again.
- *Control 105 (78074de).* On `a43ac78` control 105 ("an unattached Effect borrows the Maneuver's Actions") was **not
  caught**. Investigation: Maneuver construction refuses an unattached Effect earlier ("every Maneuver Effect has an
  explicit attachment"), so the requirement's unattached branch is defensive and the mutation was equivalent. The test
  now asserts that refusal and that no requirement is evaluated; control 105 now makes every weapon a ranged weapon
  and is caught by the melee test. It was checked by hand before the controls ran again.

## Checks

| Check | Commit | Result |
| --- | --- | --- |
| `pnpm build`, `pnpm lint`, `pnpm typecheck` | `7ef8397` | pass |
| `@prowess/game` unit (`rules-wo2-g31` 9, `rules-wo2-g29` 9) | `7ef8397` | 2,096 passed. After it only the g31 test file changed (re-run below) |
| Studio unit (static gates; editors `rules-wo2-g31-g29-editors` 5; gate inventory 869) | `7ef8397` | 4,088 passed |
| `@prowess/db` unit | `7ef8397` | 338 passed, **1 failed** (the table-judgment list; fixed in `4e40945`) |
| `@prowess/db` unit | `a43ac78` | 339 passed |
| `@prowess/db` integration | `7ef8397` → `4e40945`¹ | 694 passed |
| Studio API integration | `4e40945` | 247 passed |
| Playwright, **25 selected tests**: `rules-wo2-spells.spec.ts` 14 (adds the W2-G31 and W2-G29 journeys); `rules-wo2-armor`, `m6-signature-spell`, `m6-character-sheet` 11 | `4e40945` | 25 passed. **The complete browser suite was not run** |
| RULES-WO2 pack proof (export, receiver, conflict, fresh, resume, backup, restore) | `4e40945` | pass. Pack 1,368,117 bytes, SHA-256 `7acf9f0f5a55477b8ed3d3e28e4c503a926868eda09bac8d84e2e46a58b5bb21` |
| RULES-WO2 upgrade proof (0.1.3 → 0.1.4) | `4e40945` | pass |
| Released Demo upgrade proof (0.1.0 backup, 0.1.2 and 0.1.3 packs, onward, restart, restore) | `4e40945` | pass |
| DIST-WO2 transfer proof | `4e40945` | pass |
| DIST-WO2 controls (4) | `4e40945` | all caught and restored |
| RULES-WO2 controls (110) | `4e40945` | stopped at control 07 (anchor matched twice); nothing was mutated |
| RULES-WO2 controls (110) | `a43ac78` | 01–104 caught and restored; **105 not caught** (see above) |
| `rules-wo2-g31` and `rules-wo2-g29` | `78074de` | 18 passed |
| Studio unit (static gates and M5 change registry at the final hashes) | `78074de` | 4,088 passed |
| RULES-WO2 controls (110) | `78074de` | **all 110 caught and restored** |

¹ The integration run started on `7ef8397`; `4e40945` was committed during it and changed only entry-review data and
a db unit test outside that suite.

## Proven on the installed candidate pack (`4e40945`)

| Proof | Result |
| --- | --- |
| Bleeding Cut on the Long Blade's Slash | VALID |
| Bleeding Cut on the Bash | refused: `prerequisite.effect1.requirement.attack` |
| One Maneuver with Slash (attack1) and Bash (attack2), Bleeding Cut on attack2 | refused for attack2 only; attack1 is never consulted |
| Stunning Blow on the Bash; Thrown Form (Balanced melee); Radius via the Bludgeoning alternative | VALID |
| Armor Shear + Lingering Pressure / + Spread Pressure | **19 MP** / **25 MP** |
| Escalating Tax on Armor Shear (Defense Degradation) | refused (Cost Increase only) |
| Encumbering Pressure without / with Escalating Tax | **17 MP** / **23 MP** |
| Lingering Pressure with the Combat Duration | refused (round-based Durations only) |
| Layered Buff for Vessa (Arcana Expert) | refused (Arcana Master) |
| Shared Buff | finalized, **17 MP** |

Every checkpoint-19 to checkpoint-22 proof still holds (Rending Drive 3 AP, Cone 3 AP, Chain refused at Expert, and the
Spell proofs). Older Releases, their Characters, play state and encounter read identically after the install.

## Proven through the real UI from the installed candidate pack (`4e40945`, selected)

- **W2-G31.** A Martial Expert adds the Long Blade's Slash and Bash to one Maneuver. The Bleeding Cut offer states
  "Needs one of (checked against the Action it is attached to): Slashing weapon; Piercing weapon". Attached to the Slash,
  validation reports nothing and Finalize is enabled. Moved to the Bash, the server reports
  `prerequisite.effects1.requirement.action2` and nothing for `action1`, Finalize is disabled, and the refusal is still
  there after a reload. Not finalized.
- **W2-G29.** Encumbering Pressure, Rounds 2: 17 MP. With Lingering Pressure: 25 MP, no issues. Switched to the Combat
  Duration: the Traits step needs attention and the Review lists `trait.trait1.constraint.duration`, also after a
  reload. Not finalized.

## Guided editors (unit, `7ef8397`)

`rules-wo2-g31-g29-editors.test.tsx`: new Maneuver Effects and Spell Traits default to version 2; "Slashing weapon,
Light weapon or Burglary Expert" is stored as one group, read by the real M5 reader at version 2 and refused at
version 1, while the same payload without the group reads at version 1; a weapon property chosen by name and an emptied
group leave no stray fields; a Spell Trait's category, limit, Effect-category compatibility, Rounds-only constraint and
"double the Duration" read at version 2 and are refused at version 1; an older Trait reads unchanged.

## Pack identity

`prowess-core-candidate-cp23-4e40945.prowesspack` is the pack the proof exported on `4e40945`. No content file and no
game source changed after `4e40945` (only a test, the controls script and the M5 change registry), so it is the pack of
the verified candidate `78074de`.

## Catalogue status after checkpoint 23

Batch B3 has **2,122 of 5,196** entries resolved (1,772 at checkpoint 22). See the capability ledger for authoring vs
play by capability.

- **Complete or populated at this checkpoint:** Line (s2028) and Radius (s2005, s2030) Attack Conversion; Range / Reach
  s2031, s2032, s2036; the Martial Condition Effects s2042–s2055; AoE s1998–s2000; Called Shot Options s2060; the
  Maneuver Condition rules s2094–s2097; the Debuff, Buff and Control Trait rules s1010, s1056, s1132 and the eleven Traits.
- **Missing authoring, not blocked:** Commitment Scaling s2009–s2011 (W2-G33); 108 Maneuver Condition catalogue rows
  (s2098–s2110), authorable with the M5-WO9 Condition contract.
- **Missing play execution (RULES-WO3):** every populated Maneuver Effect (W2-G32); Radius origin (W2-G20); the W2-G29
  Trait modifications; W2-G20–G22, W2-G24, W2-G26.
- **Blocked by a ruling:** W2-C27, W2-C32, W2-C33 (incl. Save conversion and Save Refinement), W2-C34 (Projected Edge,
  Affinity Maneuver Effects), W2-C35 (Force Thrust), W2-C36 (Chain Lash), W2-C37 (Ghost Reach), W2-C38 (which Line length
  applies), W2-C40 (Trait categories), M5-SC-043 / 044 (three Condition rows), M5-SC-048, M5-SC-049 (trigger Traits),
  KM-02 (Aura Keyword), Sustain Traits (B4 Q-01–Q-04).
- **Blocked by a contract not yet built:** W2-G28 (d) after W2-C32; W2-G29 further kinds; W2-G30; W2-G33.

## Next group that can proceed without the owner

1. Author the Maneuver Conditions catalogue rows s2098–s2110 marked missing authoring (existing Condition contract).
2. W2-G33: a governed table for the Commitment Die by Base AP and the Damage Die Step ladder, then s2009–s2011.
3. W2-G29 further kinds that need no ruling (Save DC bonus, die steps, cost reduction with a floor), then their Traits.

## Still open

- W2-C27, W2-C32, W2-C33, W2-C34–C38, W2-C40, W2-C16–C20, W2-C22, P-01, P-02, KM-01–KM-06. No damage-type equivalence was
  invented, who chooses a Save was not changed, and no weapon term was given a meaning (WT-01, WT-02).
- W2-G24, W2-G26, W2-G27 (option A only), W2-G28 (d), W2-G29 (further kinds; play), W2-G30, W2-G32, W2-G33.
- The source-specific access exceptions (s1259, s1295, s1330, s1427, s1689). **B2 stays incomplete.**
- Hosted CI and Windows verification are **pending**.

Nothing was merged or installed into the live workspace. No published Release was changed. The unchanged GitHub
authorization was not retried. RULES-WO3 and M7-WO2 were not begun.
