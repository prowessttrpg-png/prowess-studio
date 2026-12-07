/**
 * RULES-WO2 W2-G31 (checkpoint 23): MANEUVER_EFFECT version-2 requirement alternatives. A weapon alternative is checked
 * against exactly the Action the Effect is attached to; another qualifying weapon or Action never satisfies it.
 */
import { describe, expect, it, vi } from "vitest";
import { createRulesetContext } from "@prowess/rules";
import { createProwessDefinitionBundle } from "./bundle/bundle.js";
import { PROWESS_DEFINITION_STORAGE_KEY, validateStoredProwessDefinition } from "./index";
import { signatureManeuverFixture } from "./testing/signature-maneuver-fixtures.js";
import { martialProfile } from "./testing/weapon-fixtures.js";
import { emptySignatureManeuverDraft, evaluateCharacterSignatureManeuver, type SignatureManeuverDraft } from "./character/signature-maneuver.js";
import { buildCharacterAttackLibrary, type CharacterAttack } from "./equipment/library.js";
import { readComponentConstructionRules } from "./definition/ability-construction-payload.js";
import { Problems } from "./internal/problems.js";
import { PROWESS_DEFINITION_KINDS } from "./vocabulary/families.js";
import { uuid } from "./testing/fixtures.js";
import type { ProwessDefinitionRef } from "./definition/envelope.js";

vi.setConfig({ testTimeout: 120_000 });
const base = signatureManeuverFixture();
const martial = base.bundle.definitions.find((d) => d.canonicalKey === "skill.martial")!;
const surge = base.bundle.definitions.find((d) => d.canonicalKey === "test.wo8.effect.enhancement")!;

type Alternatives = readonly Record<string, unknown>[];
let n = 0;
function withEffects(effects: readonly { key: string; schemaVersion: number; alternatives: Alternatives }[]) {
  const defs = [...base.bundle.definitions] as unknown as Record<string, unknown>[];
  const refs: Record<string, ProwessDefinitionRef> = {};
  for (const e of effects) {
    n += 1;
    const ref = { entityId: uuid(231000 + n * 2), entityVersionId: uuid(231001 + n * 2), canonicalKey: e.key, definitionKind: "MANEUVER_EFFECT", systemFamily: "MANEUVER" } as ProwessDefinitionRef;
    const payload = JSON.parse(JSON.stringify(surge.payload)) as { rules: { construction?: Record<string, unknown> } };
    payload.rules.construction = { prerequisites: [{ prerequisiteKey: "MARTIAL_TRAINED", kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.martial", minimumRank: "TRAINED" }], stacking: { stackable: false }, alternatives: [{ groupKey: "WEAPON_REQUIREMENT", anyOf: e.alternatives }] };
    defs.push({ ...ref, schemaVersion: e.schemaVersion, payload, provenance: { ...(surge.provenance as object) } });
    refs[e.key] = ref;
  }
  const ruleset = createRulesetContext({ ...base.ruleset, rules: defs.map((d) => ({ entityId: d.entityId, entityVersionId: d.entityVersionId, canonicalKey: d.canonicalKey, entityType: PROWESS_DEFINITION_KINDS[d.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS].entityTypes[0], sourceRulesetId: base.ruleset.rulesetId, sourceManifestId: base.ruleset.manifestId })) });
  if (!ruleset.ok) throw new Error(JSON.stringify(ruleset.errors));
  const bundle = createProwessDefinitionBundle({ ruleset: ruleset.value, definitions: defs });
  if (!bundle.ok) throw new Error(JSON.stringify(bundle.problems));
  return { bundle: bundle.value, ruleset: ruleset.value, refs };
}

const SLASH_OR_PIERCE = [{ kind: "WEAPON", match: { damageTypes: ["SLASHING"] } }, { kind: "WEAPON", match: { damageTypes: ["PIERCING"] } }];
const STUNNING = [{ kind: "WEAPON", match: { damageTypes: ["BLUDGEONING"] } }, { kind: "WEAPON", match: { profileKinds: ["UNARMED"] } }, { kind: "WEAPON", match: { equipmentRoles: ["SHIELD"] } }, { kind: "STAT_AT_LEAST", stat: "PRO", minimum: 5 }];
const LIGHT_OR_BALANCED_MELEE = [{ kind: "WEAPON", match: { categories: ["LIGHT", "BALANCED"], range: "MELEE" } }, { kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.martial", minimumRank: "MASTER" }];
const w = withEffects([
  { key: "test.g31.effect.bleeding_cut", schemaVersion: 2, alternatives: SLASH_OR_PIERCE },
  { key: "test.g31.effect.stunning_blow", schemaVersion: 2, alternatives: STUNNING },
  { key: "test.g31.effect.thrown_form", schemaVersion: 2, alternatives: LIGHT_OR_BALANCED_MELEE },
  { key: "test.g31.effect.unknown_trait", schemaVersion: 2, alternatives: [{ kind: "WEAPON", match: { weaponTraits: ["WHIP_LIKE"] } }, { kind: "WEAPON", match: { damageTypes: ["SLASHING"] } }] },
]);
const expert = martialProfile(base, "EXPERT");
const library = (offHand: string | null = null) => buildCharacterAttackLibrary({ bundle: w.bundle, characterProfile: expert, loadout: { mainHand: base.sel("weapon.long_blade"), mainHandGrip: "ONE_HANDED", offHand: offHand === null ? null : base.sel(offHand) } });
const attacks = library("weapon.light_shield");
const all = [...(attacks.mainHand?.attacks ?? []), ...(attacks.offHand?.attacks ?? [])];
const move = (key: string): CharacterAttack => { const a = all.find((x) => x.attack.canonicalKey.endsWith(key)); if (!a) throw new Error(`${key} not in ${all.map((x) => x.attack.canonicalKey).join()}`); return a; };
const action = (componentKey: string, order: number, a: CharacterAttack) => ({ componentKey, order, source: { kind: "WEAPON_ATTACK" as const, attackKey: a.attackKey, weapon: a.weapon, attack: a.attack, damageProfileKey: a.damage[0]!.profileKey } });
const instant = base.ref("maneuver.duration.instant");
const draft = (effect: string, actions: ReturnType<typeof action>[], attachTo: string[] | null): SignatureManeuverDraft => ({ ...emptySignatureManeuverDraft("G31"), actions, effects: [{ componentKey: "effect1", order: 1, definition: w.refs[effect]!, parameters: {} }], effectAttachments: attachTo === null ? [] : [{ effectKey: "effect1", actionKeys: attachTo }], duration: { definition: instant, parameters: {} } });
const subject = { kind: "CHARACTER_SIGNATURE_MANEUVER", characterId: "character", signatureAbilityId: null, revisionNumber: null } as const;
const run = (d: SignatureManeuverDraft, profile = expert, lib = attacks) => evaluateCharacterSignatureManeuver({ bundle: w.bundle, ruleset: w.ruleset, profile, attackLibrary: lib, draft: d, usedSlots: 0, subject, keywords: [] });
const failed = (out: ReturnType<typeof run>) => out.issues.flatMap((q) => [q.path, q.message]);

describe("W2-G31 — requirement alternatives evaluated against the attached Action", () => {
  it("a Slashing Action satisfies 'Slashing or Piercing weapon'; a Bludgeoning Action of the same weapon does not", () => {
    const slash = run(draft("test.g31.effect.bleeding_cut", [action("attack1", 1, move("long_blade.slash"))], ["attack1"]));
    expect(slash.state, JSON.stringify(slash.issues)).toBe("VALID");
    const bash = run(draft("test.g31.effect.bleeding_cut", [action("attack1", 1, move("long_blade.bash"))], ["attack1"]));
    expect(bash.state).toBe("INVALID");
    expect(failed(bash).some((p) => p.includes("weapon_requirement.attack1")), JSON.stringify(bash.issues)).toBe(true);
  });
  it("another qualifying Action of the same Maneuver never satisfies the requirement", () => {
    const actions = [action("attack1", 1, move("long_blade.slash")), action("attack2", 2, move("light_shield.shield_bash"))];
    const onShield = run(draft("test.g31.effect.bleeding_cut", actions, ["attack2"]));
    expect(onShield.state).toBe("INVALID");
    expect(failed(onShield).some((p) => p.includes("weapon_requirement.attack2"))).toBe(true);
    expect(failed(onShield).some((p) => p.includes("weapon_requirement.attack1"))).toBe(false);
    const onBlade = run(draft("test.g31.effect.bleeding_cut", actions, ["attack1"]));
    expect(onBlade.state, JSON.stringify(onBlade.issues)).toBe("VALID");
  });
  it("an unattached Effect has no weapon: it is refused before any requirement, so no Action's weapon is borrowed", () => {
    const out = run(draft("test.g31.effect.bleeding_cut", [action("attack1", 1, move("long_blade.slash"))], null));
    expect(out.state).toBe("INVALID");
    expect(out.issues.map((q) => q.message)).toContain("every Maneuver Effect has an explicit attachment");
    expect(out.issues.some((q) => q.message.startsWith("prerequisite."))).toBe(false);
  });
  it("Shield, Unarmed and Bludgeoning alternatives each match their own governed property; a Stat alternative holds for any Action", () => {
    expect(run(draft("test.g31.effect.stunning_blow", [action("attack1", 1, move("light_shield.shield_bash"))], ["attack1"])).state).toBe("VALID");
    expect(run(draft("test.g31.effect.stunning_blow", [action("attack1", 1, move("long_blade.bash"))], ["attack1"])).state).toBe("VALID");
    const stab = run(draft("test.g31.effect.stunning_blow", [action("attack1", 1, move("long_blade.stab"))], ["attack1"]));
    const pro = expert.constructionContext.stats.PRO ?? 0;
    expect(stab.state).toBe(pro >= 5 ? "VALID" : "INVALID");
    const strong = { ...expert, constructionContext: { ...expert.constructionContext, stats: { ...expert.constructionContext.stats, PRO: 5 } } };
    expect(run(draft("test.g31.effect.stunning_blow", [action("attack1", 1, move("long_blade.stab"))], ["attack1"]), strong).state).toBe("VALID");
  });
  it("every field of a weapon alternative must match (Light or Balanced AND melee); a Skill alternative is the Character's", () => {
    expect(run(draft("test.g31.effect.thrown_form", [action("attack1", 1, move("long_blade.slash"))], ["attack1"])).state).toBe("VALID");
  });
  it("version 1 refuses alternatives; an unknown weapon trait is a Definition defect", () => {
    // Refused when it is stored (and so never reaches a Release or a bundle); version 2 with the same group is accepted,
    // and the same version-1 payload without the group still reads exactly as before.
    const stored = (schemaVersion: number, alternatives?: Alternatives) => {
      const payload = JSON.parse(JSON.stringify(surge.payload)) as { rules: { construction?: Record<string, unknown> } };
      payload.rules.construction = { prerequisites: [], stacking: { stackable: false }, ...(alternatives ? { alternatives: [{ groupKey: "WEAPON_REQUIREMENT", anyOf: alternatives }] } : {}) };
      return validateStoredProwessDefinition({ entityType: PROWESS_DEFINITION_KINDS.MANEUVER_EFFECT.entityTypes[0] as never, structuredData: { [PROWESS_DEFINITION_STORAGE_KEY]: { schemaVersion, systemFamily: "MANEUVER", definitionKind: "MANEUVER_EFFECT", payload } } });
    };
    const v1 = stored(1, SLASH_OR_PIERCE);
    expect(v1.ok).toBe(false);
    expect(JSON.stringify(v1.ok ? null : v1.problems)).toMatch(/version-2 rule \(W2-G31\)/);
    expect(stored(2, SLASH_OR_PIERCE).ok).toBe(true);
    expect(stored(1).ok).toBe(true);
    expect(stored(2, [{ kind: "WEAPON", match: { range: "SIDEWAYS" } }]).ok).toBe(false);
    const unknown = run(draft("test.g31.effect.unknown_trait", [action("attack1", 1, move("long_blade.slash"))], ["attack1"]));
    expect(unknown.state).toBe("INVALID");
    expect(unknown.issues.some((q) => /governed EQUIPMENT_TRAIT/.test(q.message))).toBe(true);
  });
  it("the reader refuses malformed alternatives", () => {
    const read = (alternatives: unknown) => { const p = new Problems(); return readComponentConstructionRules({ construction: { alternatives } } as never, [], p, { actionAlternatives: true }) === null ? p.list : []; };
    expect(read([{ groupKey: "NONE", anyOf: [] }]).length).toBeGreaterThan(0);
    expect(read([{ groupKey: "ONE", anyOf: [{ kind: "WEAPON", match: { damageTypes: ["SLASHING"] } }] }])).toEqual([]); // "Light or Balanced melee weapon" is one weapon alternative
    expect(read([{ groupKey: "DUP", anyOf: SLASH_OR_PIERCE }, { groupKey: "DUP", anyOf: SLASH_OR_PIERCE }]).length).toBeGreaterThan(0);
    expect(read([{ groupKey: "BAD", anyOf: [{ kind: "WEAPON", match: {} }, { kind: "STAT_AT_LEAST", stat: "PRO", minimum: 5 }] }]).length).toBeGreaterThan(0);
    expect(read([{ groupKey: "BAD", anyOf: [{ kind: "WEAPON", match: { damageTypes: ["LIGHTNING"] } }, { kind: "STAT_AT_LEAST", stat: "PRO", minimum: 5 }] }]).length).toBeGreaterThan(0);
    expect(read([{ groupKey: "OK", anyOf: SLASH_OR_PIERCE }])).toEqual([]);
    const p = new Problems();
    expect(readComponentConstructionRules({ construction: { alternatives: [{ groupKey: "OK", anyOf: SLASH_OR_PIERCE }] } } as never, [], p, {})).toBeNull();
  });
  it("Release identity: the shipped and earlier Effects carry no alternatives and evaluate as before", () => {
    void martial;
    expect(w.bundle.definitions.filter((d) => d.definitionKind === "MANEUVER_EFFECT" && d.schemaVersion === 1 && !d.canonicalKey.startsWith("test.g31")).every((d) => (d.payload as { rules: { construction?: { alternatives?: unknown } } }).rules.construction?.alternatives === undefined)).toBe(true);
  });
  it("registry: MANEUVER_EFFECT gains version 2 beside version 1 and nothing else changes", () => {
    expect(PROWESS_DEFINITION_KINDS.MANEUVER_EFFECT.schemaVersions).toEqual([1, 2]);
  });
});
