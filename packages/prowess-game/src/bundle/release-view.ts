import { createRulesetContext, type RulesetContext } from "@prowess/rules";
import { Problems, checkPlainData, finish, own, type ProwessOutcome } from "../internal/problems.js";
import { deepFreeze, isPlainObject } from "../internal/plain-data.js";
import { BUNDLE_ERROR_CODES as B } from "../definition/codes.js";
import { createProwessDefinitionBundle, type ProwessDefinitionBundle, type ProwessRulesetProvenance } from "./bundle.js";
import type { ProwessDefinitionEnvelope } from "../definition/envelope.js";

/**
 * RULES-WO2 W2-G27 option A (owner-authorized bounded prototype, checkpoint 22) — a validated Release view.
 *
 * `prepareReleaseView` runs exactly the public bundle factory (plain-data checks, every envelope and payload, legacy terms,
 * pins, provenance, duplicates) and the M4 RulesetContext reader, then wraps the frozen result in an instance of a
 * module-private class. A public boundary that receives such an instance as its `definitions` recognises it with an ES
 * private-field brand check and, after checking that the request's RulesetContext is the exact Release the view was
 * validated for, uses the view's bundle instead of re-reading it. Anything else — including a structurally identical
 * plain copy, a JSON round trip or an object built on the class prototype — takes the full validation path unchanged.
 *
 * Why no unvalidated view can be accepted:
 *   - The class is not exported. Its constructor demands a module-private symbol and throws otherwise, so
 *     `view.constructor` cannot build one; `Object.create(prototype)` has no private field and fails the brand check.
 *   - The only producer is `prepareReleaseView`, which builds the view from the factory's own validated output.
 *   - Every view and everything it holds is frozen; a mutation attempt throws in strict mode and changes nothing.
 * No state is kept: there is no registry, cache or mutable module binding (M5-WO1 audit). A view lives exactly as long as
 * the caller holds it — the db keeps one per sheet request.
 */
const VIEW_TOKEN: unique symbol = Symbol("prowess.release-view");

class ValidatedRelease implements ProwessDefinitionBundle {
  readonly #token: symbol;
  readonly #ruleset: RulesetContext;
  readonly rulesetProvenance: ProwessRulesetProvenance;
  readonly definitions: readonly ProwessDefinitionEnvelope[];
  constructor(token: symbol, bundle: ProwessDefinitionBundle, ruleset: RulesetContext) {
    if (token !== VIEW_TOKEN) throw new TypeError("a Release view is created only by prepareReleaseView");
    this.#token = token;
    this.#ruleset = deepFreeze(ruleset);
    this.rulesetProvenance = deepFreeze(bundle.rulesetProvenance);
    this.definitions = deepFreeze(bundle.definitions);
    Object.freeze(this);
  }
  static isView(value: unknown): value is ValidatedRelease {
    return typeof value === "object" && value !== null && #token in value;
  }
  static rulesetOf(view: ValidatedRelease): RulesetContext {
    return view.#ruleset;
  }
}

/** A validated, immutable Release bundle (the type only; instances come from `prepareReleaseView`). */
export type ReleaseView = ProwessDefinitionBundle & { readonly __releaseView: unique symbol };

/** Full validation, once; the result is a frozen view usable for the rest of one request. */
export function prepareReleaseView(input: unknown): ProwessOutcome<ReleaseView> {
  const bundle = createProwessDefinitionBundle(input);
  if (!bundle.ok) return bundle;
  const context = createRulesetContext(own(input as Record<string, unknown>, "ruleset"));
  if (!context.ok) {
    const p = new Problems();
    p.add(B.INVALID_RULESET, ["ruleset"], "a Release view requires an exact, valid M4 RulesetContext");
    return finish(p, () => null as never);
  }
  const view = new ValidatedRelease(VIEW_TOKEN, bundle.value, context.value);
  return Object.freeze({ ok: true as const, value: view as unknown as ReleaseView });
}

export function isReleaseView(value: unknown): value is ReleaseView {
  return ValidatedRelease.isView(value);
}

/** Exact Release identity: same Ruleset, Manifest, manifest hash, Release and the same pinned versions in the same order. */
function sameRelease(a: RulesetContext, b: RulesetContext): boolean {
  if (a.rulesetId !== b.rulesetId || a.manifestId !== b.manifestId || a.manifestHash !== b.manifestHash) return false;
  if ((a.release?.releaseId ?? null) !== (b.release?.releaseId ?? null) || (a.release?.releaseNumber ?? null) !== (b.release?.releaseNumber ?? null)) return false;
  if (a.rules.length !== b.rules.length) return false;
  return a.rules.every((x, i) => { const y = b.rules[i]!; return x.entityId === y.entityId && x.entityVersionId === y.entityVersionId && x.canonicalKey === y.canonicalKey && x.entityType === y.entityType; });
}

/**
 * The plain-data guard of a public boundary. When the request's `definitions` is a Release view, the rest of the request
 * is checked exactly as before and the view (already checked when it was prepared) is not walked again.
 */
export function checkRequestPlainData(request: unknown, p: Problems, code: string): boolean {
  if (isPlainObject(request) && Object.hasOwn(request, "definitions") && isReleaseView(own(request, "definitions"))) {
    // Copy the remaining own property descriptors (not their values), so an accessor elsewhere in the request is still
    // seen, and refused, by the plain-data walk.
    const descriptors = Object.getOwnPropertyDescriptors(request) as Record<string, PropertyDescriptor>;
    const rest = Object.defineProperties({}, Object.fromEntries(Object.entries(descriptors).filter(([key]) => key !== "definitions")));
    return checkPlainData(rest, [], p, code);
  }
  return checkPlainData(request, [], p, code);
}

/**
 * The bundle of a boundary request whose `definitions` is a Release view. `context` is the RulesetContext the boundary
 * itself read from the request (never a value supplied in place of it). The view is used only for the exact Release it was
 * validated for; any other Release is refused. Requests whose `definitions` is not a view keep their full rebuild
 * (`createBundleWithinCheckedRequest`) at the call site, unchanged.
 */
export function bundleOfReleaseView(context: RulesetContext, view: ReleaseView): ProwessOutcome<ProwessDefinitionBundle> {
  if (!sameRelease(ValidatedRelease.rulesetOf(view as unknown as ValidatedRelease), context)) {
    const p = new Problems();
    p.add(B.RULESET_MISMATCH, ["definitions"], "this Release view was validated for a different exact Release; Rulesets are never mixed");
    return finish(p, () => null as never);
  }
  return Object.freeze({ ok: true as const, value: view as ProwessDefinitionBundle });
}
