import { describe, expect, it } from "vitest";
import { isReleaseView, prepareReleaseView } from "./bundle/release-view.js";
import { validateEffectUse } from "./effect/compile.js";
import { EFFECT_MANIFEST_2, EFFECT_RULESET_2, effectCharacter, effectFixture, effectRequest, maneuverEffectAbility, spellEffectAbility } from "./testing/effect-fixtures.js";

/**
 * RULES-WO2 W2-G27 option A (owner-authorized bounded prototype, checkpoint 22): a validated Release view.
 * Proves (1) output equivalence — every Effect use of the fixture Release compiles to exactly the same result from a view
 * as from the plain bundle; (2) that no accepted view can be made from unvalidated data; (3) immutability; (4) Release
 * identity — a view validated for one Release is refused for another; (5) ordinary inputs keep full validation.
 */
const f = effectFixture();
const input = () => ({ ruleset: f.ruleset, definitions: f.bundle.definitions });
const viewOf = () => { const v = prepareReleaseView(input()); if (!v.ok) throw new Error(JSON.stringify(v.problems)); return v.value; };
const effectKeys = f.bundle.definitions.filter((d) => d.definitionKind === "SPELL_EFFECT" || d.definitionKind === "MANEUVER_EFFECT").map((d) => [d.canonicalKey, d.definitionKind] as const);

describe("W2-G27 option A — the validated Release view", () => {
  it("prepareReleaseView runs the full bundle factory: invalid input is refused exactly as createProwessDefinitionBundle refuses it", () => {
    const bad = prepareReleaseView({ ruleset: f.ruleset, definitions: [...f.bundle.definitions, { ...f.bundle.definitions[0]! }] });
    expect(bad.ok).toBe(false);
    expect(bad.ok ? [] : bad.problems.map((p) => p.code)).toContain("PROWESS_BUNDLE.DUPLICATE_DEFINITION");
    expect(prepareReleaseView({ ruleset: { not: "a context" }, definitions: [] }).ok).toBe(false);
  });

  it.each(effectKeys)("%s compiles to the same result from a view as from the plain bundle", (key, kind) => {
    const composition = kind === "SPELL_EFFECT" ? spellEffectAbility(f, key) : maneuverEffectAbility(f, key);
    const plain = validateEffectUse(effectRequest(f, composition, effectCharacter({ martial: "MASTER", arcana: "MASTER" })));
    const viewed = validateEffectUse({ ...effectRequest(f, composition, effectCharacter({ martial: "MASTER", arcana: "MASTER" })), definitions: viewOf() });
    expect(JSON.parse(JSON.stringify(viewed))).toEqual(JSON.parse(JSON.stringify(plain)));
  });

  it("no accepted view can be created from unvalidated data", () => {
    const view = viewOf();
    expect(isReleaseView(view)).toBe(true);
    // The class is not exported and its constructor needs a module-private token.
    const Ctor = (view as unknown as { constructor: new (...a: unknown[]) => unknown }).constructor;
    expect(() => new Ctor(Symbol("prowess.release-view"), f.bundle, f.ruleset)).toThrow(/prepareReleaseView/);
    expect(() => new Ctor(undefined, f.bundle, f.ruleset)).toThrow(/prepareReleaseView/);
    // An object on the class prototype, a spread copy, a JSON round trip and the plain bundle are not views.
    const onPrototype = Object.create(Object.getPrototypeOf(view)) as object;
    Object.assign(onPrototype, { rulesetProvenance: f.bundle.rulesetProvenance, definitions: f.bundle.definitions });
    for (const forged of [onPrototype, { ...view }, JSON.parse(JSON.stringify(view)), f.bundle, JSON.parse(JSON.stringify(f.bundle))]) expect(isReleaseView(forged)).toBe(false);
    // A forged object is read as an ordinary bundle and fully validated: the prototype-built object is not plain data.
    const r = validateEffectUse({ ...effectRequest(f, spellEffectAbility(f, "spell.effect.direct_damage")), definitions: onPrototype });
    expect(r.ok).toBe(false);
  });

  it("a view is frozen throughout; mutation attempts throw and change nothing", () => {
    const view = viewOf() as unknown as { definitions: Array<{ payload: Record<string, unknown> }>; rulesetProvenance: { rulesetId: string } };
    expect([Object.isFrozen(view), Object.isFrozen(view.definitions), Object.isFrozen(view.definitions[0]), Object.isFrozen(view.definitions[0]!.payload), Object.isFrozen(view.rulesetProvenance)]).toEqual([true, true, true, true, true]);
    expect(() => { view.rulesetProvenance.rulesetId = "x"; }).toThrow(TypeError);
    expect(() => { (view as unknown as { definitions: unknown }).definitions = []; }).toThrow(TypeError);
    expect(() => { view.definitions.push(view.definitions[0]!); }).toThrow(TypeError);
  });

  it("a view validated for one Release is refused for another exact Release (identity is checked, never assumed)", () => {
    const other = effectFixture({ rulesetId: EFFECT_RULESET_2, manifestId: EFFECT_MANIFEST_2 });
    const composition = spellEffectAbility(other, "spell.effect.direct_damage");
    const r = validateEffectUse({ ...effectRequest(other, composition), definitions: viewOf() });
    expect(r.ok).toBe(false);
    expect(r.ok ? [] : r.problems.map((p) => p.code)).toContain("PROWESS_BUNDLE.RULESET_MISMATCH");
    // The same Ruleset with a different pinned version (a revised Definition) is a different Release too.
    const revised = effectFixture({ revise: { "spell.effect.direct_damage": f.bundle.definitions.find((d) => d.canonicalKey === "spell.effect.direct_damage")!.payload as Record<string, unknown> } });
    const r2 = validateEffectUse({ ...effectRequest(revised, spellEffectAbility(revised, "spell.effect.direct_damage")), definitions: viewOf() });
    expect(r2.ok ? [] : r2.problems.map((p) => p.code)).toContain("PROWESS_BUNDLE.RULESET_MISMATCH");
  });

  it("ordinary plain inputs keep full validation: an unpinned injected Definition is still refused", () => {
    const injected = { ...f.bundle.definitions[0]!, entityVersionId: "00000000-0000-4000-8000-000000099999" };
    const r = validateEffectUse({ ...effectRequest(f, spellEffectAbility(f, "spell.effect.direct_damage")), definitions: { ...f.bundle, definitions: [...f.bundle.definitions, injected] } });
    expect(r.ok).toBe(false);
  });

  it("the rest of a request carrying a view is still checked as plain data", () => {
    const getterRequest = { ...effectRequest(f, spellEffectAbility(f, "spell.effect.direct_damage")), definitions: viewOf() } as Record<string, unknown>;
    Object.defineProperty(getterRequest, "character", { get: () => effectCharacter(), enumerable: true });
    expect(validateEffectUse(getterRequest).ok).toBe(false);
  });
});
