import { describe, expect, it } from "vitest";
import { allocateSignatureSlots, signatureUseFor, skillAdjustedPower, validateStoredProwessDefinition, type SignatureCapacitySources } from "./index";

/**
 * RULES-WO2 (W2-G14) — typed Signature capacity and the Skill-benefit Power adjustment.
 *
 * Owner decision (checkpoint 13): Arcana adds one Spell-only slot, Martial one Maneuver-only slot, Lore one flexible
 * Spell-or-Maneuver slot, all IN ADDITION to the Release's shared capacity. Allocation is automatic: restricted slots for
 * matching Abilities first, then flexible, then shared; recalculated whenever the finalized list changes; the creation
 * order never makes a legal combination illegal. Martial Expert "–1 Power Rating (min 2)" goes through the M4 Modifier
 * engine.
 */
const TIMEOUT = 60_000;
const ref = (key: string) => ({ entityId: `${key}-e`, entityVersionId: `${key}-v`, canonicalKey: key, definitionKind: "SKILL_BENEFIT" as const, systemFamily: "SKILL" as const });
const ARCANA = { benefit: ref("benefit.arcana.trained"), slotKey: "signature_spell", abilityKinds: ["SPELL"] as const, amount: 1 };
const MARTIAL = { benefit: ref("benefit.martial.trained"), slotKey: "signature_maneuver", abilityKinds: ["MANEUVER"] as const, amount: 1 };
const LORE = { benefit: ref("benefit.lore.trained"), slotKey: "signature_ability", abilityKinds: ["SPELL", "MANEUVER"] as const, amount: 1 };
const sources = (shared: number, ...skillSlots: (typeof ARCANA | typeof MARTIAL | typeof LORE)[]): SignatureCapacitySources => ({ shared, skillSlots }) as unknown as SignatureCapacitySources;
const S = (n: number) => ({ id: `s${n}`, kind: "SPELL" as const });
const M = (n: number) => ({ id: `m${n}`, kind: "MANEUVER" as const });
const fits = (src: SignatureCapacitySources, abilities: { id: string; kind: "SPELL" | "MANEUVER" }[]) => !allocateSignatureSlots({ sources: src, abilities }).overCapacity;
const free = (src: SignatureCapacitySources, abilities: { id: string; kind: "SPELL" | "MANEUVER" }[]) => Object.fromEntries(allocateSignatureSlots({ sources: src, abilities }).byScope.map((s) => [s.scope, `${s.free}/${s.total}`]));
/** Finalizing one by one in `order`: each candidate is checked beside the ones already finalized (as the builders do). */
const finalizeInOrder = (src: SignatureCapacitySources, order: { id: string; kind: "SPELL" | "MANEUVER" }[]) => {
  const done: { id: string; kind: "SPELL" | "MANEUVER" }[] = [];
  for (const a of order) {
    const use = signatureUseFor({ sources: src, others: done, candidate: a });
    const accepted = use.candidate.slotUse === "SKILL_SLOT" || use.usedSlots < (src.shared ?? 0);
    if (accepted) done.push(a);
  }
  return done.map((a) => a.id);
};

describe("RULES-WO2 SKILL_BENEFIT version 2 — signatureSlots and powerAdjustments: the stored contract", { timeout: TIMEOUT }, () => {
  const SKILL = { entityId: "00000000-0000-4000-8000-000000000001", entityVersionId: "00000000-0000-4000-8000-000000000002", canonicalKey: "skill.arcana", definitionKind: "SKILL", systemFamily: "SKILL" };
  const benefit = (extra: Record<string, unknown>) => ({ benefitKey: "B", skill: SKILL, minimumRankKey: "TRAINED", contributions: [], grantedActions: [], prerequisiteGroups: [], writtenBenefit: "Illustrative.", source: { locators: ["s188"], conflicts: [] }, bonuses: [], ...extra });
  const stored = (version: number, payload: unknown) => validateStoredProwessDefinition({ entityType: "GENERIC_RULE", structuredData: { prowessDefinition: { schemaVersion: version, systemFamily: "SKILL", definitionKind: "SKILL_BENEFIT", payload } } });
  it("version 2 accepts them (optional); malformed entries are refused", () => {
    expect(stored(2, benefit({ signatureSlots: [{ slotKey: "signature_spell", amount: 1, abilityKinds: ["SPELL"] }] })).ok).toBe(true);
    expect(stored(2, benefit({ signatureSlots: [{ slotKey: "flex", amount: 1, abilityKinds: ["SPELL", "MANEUVER"] }], powerAdjustments: [{ adjustmentKey: "power_rating", amount: -1, minimum: 2 }] })).ok).toBe(true);
    for (const bad of [
      { signatureSlots: [{ slotKey: "x", amount: 0, abilityKinds: ["SPELL"] }] },
      { signatureSlots: [{ slotKey: "x", amount: 1, abilityKinds: [] }] },
      { signatureSlots: [{ slotKey: "x", amount: 1, abilityKinds: ["SPELL", "SPELL"] }] },
      { signatureSlots: [{ slotKey: "x", amount: 1, abilityKinds: ["TRAIT"] }] },
      { signatureSlots: [{ slotKey: "x", amount: 1, abilityKinds: ["SPELL"] }, { slotKey: "x", amount: 1, abilityKinds: ["MANEUVER"] }] },
      { signatureSlots: [{ slotKey: "x", amount: 1, abilityKinds: ["SPELL"], scope: "SHARED" }] },
      { powerAdjustments: [{ adjustmentKey: "p", amount: 0, minimum: 2 }] },
      { powerAdjustments: [{ adjustmentKey: "p", amount: -1, minimum: 0 }] },
      { powerAdjustments: [{ adjustmentKey: "Bad Key", amount: -1, minimum: 2 }] },
    ]) expect(stored(2, benefit(bad)).ok, JSON.stringify(bad)).toBe(false);
    const { bonuses: _b, ...v1 } = benefit({ signatureSlots: [{ slotKey: "s", amount: 1, abilityKinds: ["SPELL"] }] });
    void _b;
    expect(stored(1, v1).ok).toBe(false);
  });
});

describe("RULES-WO2 typed Signature capacity — automatic allocation (W2-G14)", { timeout: TIMEOUT }, () => {
  it("no Skill-benefit slot: the shared capacity alone, exactly as before", () => {
    expect(fits(sources(2), [S(1), M(1)])).toBe(true);
    expect(fits(sources(2), [S(1), M(1), S(2)])).toBe(false);
  });
  it("mixed builds: restricted slots take matching Abilities first, then flexible, then shared", () => {
    const src = sources(2, ARCANA, MARTIAL, LORE); // 2 shared + Spell-only + Maneuver-only + flexible = 5
    const all = [S(1), S(2), M(1), M(2), S(3)];
    expect(fits(src, all)).toBe(true);
    const placed = allocateSignatureSlots({ sources: src, abilities: all });
    expect(placed.total).toBe(5);
    expect(placed.free).toBe(0);
    expect(placed.placements.filter((x) => x.placement.kind === "SKILL_SLOT" && x.placement.scope === "SPELL_ONLY").map((x) => x.ability.kind)).toEqual(["SPELL"]);
    expect(placed.placements.filter((x) => x.placement.kind === "SKILL_SLOT" && x.placement.scope === "MANEUVER_ONLY").map((x) => x.ability.kind)).toEqual(["MANEUVER"]);
    expect(fits(src, [...all, M(3)])).toBe(false);
  });
  it("restricted slots first: a Spell takes its Spell-only slot so a Maneuver can still use the flexible one", () => {
    expect(fits(sources(0, ARCANA, LORE), [S(1), M(1)])).toBe(true);
    // Whatever the ids sort to: here the Spell is placed first, and still leaves the flexible slot for the Maneuver.
    expect(fits(sources(0, ARCANA, LORE), [{ id: "a-spell", kind: "SPELL" }, { id: "b-maneuver", kind: "MANEUVER" }])).toBe(true);
    expect(fits(sources(0, ARCANA, LORE), [S(1), S(2)])).toBe(true);
    expect(fits(sources(0, ARCANA, LORE), [M(1), M(2)])).toBe(false);
  });
  it("all-Spell and all-Maneuver limits: a restricted slot never takes the other kind", () => {
    const src = sources(1, ARCANA, MARTIAL, LORE); // 4 slots; Spells may use Spell-only + flexible + shared = 3
    expect(fits(src, [S(1), S(2), S(3)])).toBe(true);
    expect(fits(src, [S(1), S(2), S(3), S(4)])).toBe(false);
    expect(fits(src, [M(1), M(2), M(3)])).toBe(true);
    expect(fits(src, [M(1), M(2), M(3), M(4)])).toBe(false);
    expect(free(src, [S(1), S(2), S(3)])).toEqual({ SPELL_ONLY: "0/1", MANEUVER_ONLY: "1/1", FLEXIBLE: "0/1", SHARED: "0/1" });
  });
  it("reversed creation order: finalizing a Spell before a Maneuver never makes a legal combination illegal", () => {
    // Shared 1 + Spell-only + Maneuver-only: one Spell and two Maneuvers fit (Spell-only, Maneuver-only, shared).
    const src = sources(1, ARCANA, MARTIAL);
    const set = [S(1), M(1), M(2)];
    expect(fits(src, set)).toBe(true);
    for (const order of [[S(1), M(1), M(2)], [M(1), M(2), S(1)], [M(1), S(1), M(2)], [S(1), M(2), M(1)]]) expect(finalizeInOrder(src, order).sort(), JSON.stringify(order)).toEqual(["m1", "m2", "s1"]);
    // A first Spell lands in its Spell-only slot, not the shared one a later Maneuver needs.
    expect(signatureUseFor({ sources: src, others: [], candidate: S(1) }).candidate.slotUse).toBe("SKILL_SLOT");
  });
  it("the candidate's construction input: usedSlots counts only the OTHER Abilities in shared slots", () => {
    const src = sources(1, ARCANA);
    const m = signatureUseFor({ sources: src, others: [S(1)], candidate: M(1) });
    expect([m.usedSlots, m.candidate.slotUse]).toEqual([0, "DEFAULT"]); // the Spell sits in its Spell-only slot
    const s = signatureUseFor({ sources: src, others: [M(1)], candidate: S(1) });
    expect(s.candidate).toEqual({ slotUse: "SKILL_SLOT", benefit: { entityId: ARCANA.benefit.entityId, entityVersionId: ARCANA.benefit.entityVersionId }, slotKey: "signature_spell" });
    // No room: the candidate asks for a shared slot with every shared slot counted as used, so the rule refuses it.
    const none = signatureUseFor({ sources: src, others: [M(1), S(1)], candidate: S(2) });
    expect([none.usedSlots, none.candidate.slotUse, none.allocation.overCapacity]).toEqual([1, "DEFAULT", true]);
    // Even when the candidate itself would get a slot, a set that does not fit as a whole is refused.
    const whole = signatureUseFor({ sources: src, others: [S(2), S(3)], candidate: S(1) });
    expect([whole.usedSlots, whole.candidate.slotUse, whole.allocation.overCapacity]).toEqual([1, "DEFAULT", true]);
  });
  it("releasing capacity: retiring (removing from the finalized list) frees a slot; the allocation is recalculated", () => {
    const src = sources(1, MARTIAL);
    expect(fits(src, [M(1), M(2), M(3)])).toBe(false);
    expect(fits(src, [M(1), M(3)])).toBe(true);
    expect(free(src, [M(1)])).toEqual({ SPELL_ONLY: "0/0", MANEUVER_ONLY: "0/1", FLEXIBLE: "0/0", SHARED: "1/1" });
  });
  it("the placement does not depend on the order the list is given in", () => {
    const src = sources(1, ARCANA, LORE);
    const a = allocateSignatureSlots({ sources: src, abilities: [S(1), S(2), M(1)] });
    const b = allocateSignatureSlots({ sources: src, abilities: [M(1), S(2), S(1)] });
    expect(a.placements).toEqual(b.placements);
  });
});

describe("RULES-WO2 Skill-benefit Power adjustment — –1 Power Rating (min 2) (W2-G14)", { timeout: TIMEOUT }, () => {
  const adj = { benefit: ref("benefit.martial.expert"), adjustmentKey: "power_rating", amount: -1, minimum: 2 };
  it("Power − 1, never below 2; a Power already at or below 2 is never raised", () => {
    expect([8, 7, 6, 5, 3, 2, 1].map((p) => skillAdjustedPower(p, adj as never))).toEqual([7, 6, 5, 4, 2, 2, 1]);
  });
});
