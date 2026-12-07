import type { JsonObject } from "@prowess/model";
import { deepFreeze, type PathSegment } from "../internal/plain-data.js";
import { Problems, isExactCanonicalKey, own, readEnum, readRecord } from "../internal/problems.js";
import { readDefinitionRef, type ProwessDefinitionRef } from "./envelope.js";
import { readEffectParameterRules, readEffectCosts, type EffectParameterRule, type EffectCostRule } from "./effect-payload.js";
import type { CostContribution } from "./payload.js";
import type { TraitScope } from "../vocabulary/construction.js";

export const TRAIT_FAMILIES = deepFreeze(["SHARED", "SPELL", "MANEUVER"] as const);
export const TRAIT_MODIFICATIONS = deepFreeze(["DAMAGE_TYPE", "TARGETING_MEASURE", "RESOLUTION", "TRIGGER", "COST"] as const);
/** RULES-WO2 W2-G29 (SPELL_TRAIT version 2): modifications of one Effect, calculated and shown, applied in play later. */
export const TRAIT_MODIFICATIONS_V2 = deepFreeze(["DURATION", "ADDITIONAL_TARGET", "CONVERT_TARGETING", "COEXIST", "SAVE_MARGIN"] as const);
/** RULES-WO2 W2-G29: how a DURATION modification changes a round-based Duration, and what a SAVE_MARGIN modification raises. */
export const TRAIT_DURATION_OPERATIONS = deepFreeze(["MULTIPLY", "ADD"] as const);
export const TRAIT_SAVE_MARGIN_INCREASES = deepFreeze(["PENALTY", "DURATION_ROUNDS"] as const);
export const TRAIT_CONVERSION_DESTINATIONS = deepFreeze(["ZONE", "AURA"] as const);
export const TRAIT_ERROR_CODES = deepFreeze({ INVALID: "PROWESS_TRAIT.INVALID", MISSING_RULE: "PROWESS_TRAIT.MISSING_RULE", INCOMPATIBLE: "PROWESS_TRAIT.INCOMPATIBLE", PARAMETER: "PROWESS_TRAIT.PARAMETER", CAPACITY_UNRESOLVED: "PROWESS_TRAIT.CAPACITY_UNRESOLVED" });
export type TraitFamily = typeof TRAIT_FAMILIES[number];
export type TraitModification =
  | { readonly kind: "DAMAGE_TYPE"; readonly parameter: string }
  | { readonly kind: "TARGETING_MEASURE"; readonly parameter: string; readonly measure: "RADIUS" | "RANGE" | "LENGTH" | "WIDTH"; readonly operation: "ADD" | "MULTIPLY" | "SET" }
  | { readonly kind: "RESOLUTION"; readonly mode: "ATTACK_ROLL" | "SAVING_THROW" | "AUTOMATIC"; readonly validSaves: readonly string[] }
  | { readonly kind: "TRIGGER"; readonly event: "ON_HIT" | "ON_MISS" | "ON_DELIVERY" | "ON_ENTRY" }
  | { readonly kind: "COST"; readonly parameter: string; readonly currency: "AP" | "MP"; readonly operation: "ADD" | "MULTIPLY" | "SET" }
  /** W2-G29 v2: a round-based Duration multiplied or extended ("double its duration in rounds", s1012, s1058). */
  | { readonly kind: "DURATION"; readonly operation: "MULTIPLY" | "ADD"; readonly amount: number }
  /** W2-G29 v2: further valid targets of the same Effect (s1015, s1062). */
  | { readonly kind: "ADDITIONAL_TARGET"; readonly amount: number }
  /** W2-G29 v2: a Single Target Effect delivered as a Static Zone or an Aura centred on the caster (s1016, s1063, s1142). */
  | { readonly kind: "CONVERT_TARGETING"; readonly destination: "ZONE" | "AURA" }
  /** W2-G29 v2: may coexist with a different Effect affecting the same system; never with itself (s1027, s1071). */
  | { readonly kind: "COEXIST" }
  /** W2-G29 v2: a failed Save by `margin` or more raises the penalty or the Duration in rounds (s1018, s1144). */
  | { readonly kind: "SAVE_MARGIN"; readonly margin: number; readonly increase: "PENALTY" | "DURATION_ROUNDS"; readonly amount: number };
/** W2-G29 v2: a Trait's category inside its family and that category's per-Effect limit (s858, s951, s1010, s1056, s1132). */
export interface TraitCategory { readonly key: string; readonly limit: number }
/** W2-G29 v2: which Effects and Spells the Trait may modify; every named field must hold. */
export interface TraitConstraints {
  readonly effectCategories?: readonly string[];
  readonly effects?: readonly ProwessDefinitionRef[];
  readonly targetings?: readonly string[];
  readonly durations?: readonly string[];
}
export interface TraitRules {
  readonly family: TraitFamily;
  readonly name: string;
  readonly description: string;
  readonly parameters: readonly EffectParameterRule[];
  readonly modifications: readonly TraitModification[];
  readonly effectFamilies: readonly string[];
  readonly foundationCategories: readonly string[];
  readonly incompatibleTraits: readonly string[];
  /** Null = ordinary access; a specific Affinity must additionally match a Strength, never a Weakness. */
  readonly affinity: ProwessDefinitionRef | null;
  /** RULES-WO2 W2-G29 (SPELL_TRAIT version 2 only). */
  readonly traitCategory?: TraitCategory;
  readonly constraints?: TraitConstraints;
}
const E = TRAIT_ERROR_CODES.INVALID;
const strings = (v: unknown, at: readonly PathSegment[], p: Problems, canonical = false): string[] => {
  if (!Array.isArray(v) || !v.every(x => typeof x === "string" && (canonical ? isExactCanonicalKey(x) : /^[A-Z][A-Z0-9_]*$/.test(x))) || new Set(v).size !== v.length) { p.add(E, at, "unique exact keys/tokens required"); return []; }
  return [...v].sort() as string[];
};
/** Additive typed rules.trait: legacy WO1 Traits remain readable but are not executable without this contract. */
export function readTraitRules(value: unknown, family: "SPELL" | "MANEUVER" | null, scope: TraitScope, at: readonly PathSegment[], p: Problems, schemaVersion = 1): TraitRules | null {
  const before = p.count;
  const v2 = schemaVersion >= 2 && family === "SPELL";
  if (scope === "ACTION_SPECIFIC" && family !== "MANEUVER") p.add(E, at, "Action-specific Traits are Maneuver-only");
  const fields = ["family", "name", "description", "parameters", "modifications", "effectFamilies", "foundationCategories", "incompatibleTraits", "affinity"];
  const r = readRecord(value, at, p, E, v2 ? [...fields, "traitCategory", "constraints"] : fields, fields); if (!r) return null;
  const f = readEnum(own(r, "family"), TRAIT_FAMILIES, [...at, "family"], p, E, "Trait family");
  if (f && f !== (family ?? "SHARED")) p.add(E, [...at, "family"], "Trait family must agree with its exact Definition kind");
  const name = own(r, "name"), description = own(r, "description");
  if (typeof name !== "string" || !name.trim() || typeof description !== "string") p.add(E, at, "name and description are inert text metadata");
  const parameters = readEffectParameterRules(own(r, "parameters"), [...at, "parameters"], p);
  const stacks = parameters.find(q => q.parameter === "stacks");
  if (stacks && (stacks.kind !== "COUNT" || (stacks.default !== null && stacks.default !== 1) || (stacks.minimum !== null && stacks.minimum < 1))) p.add(E, [...at, "parameters"], "stacks uses the permanent positive COUNT contract and default of one (or an explicit required selection)");
  const raw = own(r, "modifications"); const modifications: TraitModification[] = [];
  if (!Array.isArray(raw) || raw.length === 0) p.add(E, [...at, "modifications"], "at least one explicit modification required; Traits cannot author Effect outcomes");
  else raw.forEach((v, i) => {
    const a = [...at, "modifications", i];
    const k = v !== null && typeof v === "object" ? own(v as Record<string, unknown>, "kind") : null;
    if (v2 && (TRAIT_MODIFICATIONS_V2 as readonly unknown[]).includes(k)) { const m = readV2Modification(v, k as (typeof TRAIT_MODIFICATIONS_V2)[number], scope, a, p); if (m) modifications.push(m); return; }
    const kind = readEnum(k, TRAIT_MODIFICATIONS, [...a, "kind"], p, E, "modification"); if (!kind) return;
    const allowed = kind === "RESOLUTION" ? ["kind", "mode", "validSaves"] : kind === "TRIGGER" ? ["kind", "event"] : kind === "DAMAGE_TYPE" ? ["kind", "parameter"] : kind === "COST" ? ["kind", "parameter", "currency", "operation"] : ["kind", "parameter", "measure", "operation"];
    const q = readRecord(v, a, p, E, allowed, allowed); if (!q) return;
    if (kind === "RESOLUTION") {
      if (scope !== "RESOLUTION") p.add(E, a, "resolution modification requires a selected resolution scope");
      const mode = readEnum(own(q, "mode"), ["ATTACK_ROLL", "SAVING_THROW", "AUTOMATIC"] as const, [...a, "mode"], p, E, "resolution");
      const validSaves = strings(own(q, "validSaves"), [...a, "validSaves"], p);
      if (validSaves.some(s => !["STR", "AGI", "PRO", "PER", "CON", "RES"].includes(s)) || (mode === "SAVING_THROW" ? validSaves.length === 0 : validSaves.length !== 0)) p.add(E, a, "Save resolution has explicit valid Saves only");
      if (mode) modifications.push({ kind, mode, validSaves }); return;
    }
    if (kind === "TRIGGER") {
      const event = readEnum(own(q, "event"), ["ON_HIT", "ON_MISS", "ON_DELIVERY", "ON_ENTRY"] as const, [...a, "event"], p, E, "trigger event");
      if (event) modifications.push({ kind, event }); return;
    }
    const parameter = own(q, "parameter"); const rule = parameters.find(x => x.parameter === parameter);
    if (!rule || (kind === "DAMAGE_TYPE" ? rule.kind !== "TOKEN" : rule.kind !== "COUNT")) { p.add(E, [...a, "parameter"], "modification names a declared parameter of the supported type"); return; }
    if (kind === "DAMAGE_TYPE") {
      if (scope !== "EFFECT_SPECIFIC") p.add(E, a, "damage type conversion modifies one selected Effect");
      modifications.push({ kind, parameter: rule.parameter }); return;
    }
    const operation = readEnum(own(q, "operation"), ["ADD", "MULTIPLY", "SET"] as const, [...a, "operation"], p, E, "modifier operation");
    if (kind === "COST") {
      const currency = readEnum(own(q, "currency"), ["AP", "MP"] as const, [...a, "currency"], p, E, "currency");
      if (currency && operation) modifications.push({ kind, parameter: rule.parameter, currency, operation });
    } else {
      if (scope !== "TARGETING") p.add(E, a, "geometry modifications require TARGETING scope");
      const measure = readEnum(own(q, "measure"), ["RADIUS", "RANGE", "LENGTH", "WIDTH"] as const, [...a, "measure"], p, E, "measure");
      if (measure && operation) modifications.push({ kind, parameter: rule.parameter, measure, operation });
    }
  });
  const effectFamilies = strings(own(r, "effectFamilies"), [...at, "effectFamilies"], p);
  const foundationCategories = strings(own(r, "foundationCategories"), [...at, "foundationCategories"], p);
  const incompatibleTraits = strings(own(r, "incompatibleTraits"), [...at, "incompatibleTraits"], p, true);
  const affinity = own(r, "affinity") === null ? null : readDefinitionRef(own(r, "affinity"), [...at, "affinity"], p, E);
  if (affinity && affinity.definitionKind !== "AFFINITY") p.add(E, [...at, "affinity"], "exact Affinity Definition required");
  let traitCategory: TraitCategory | undefined;
  const rawCategory = v2 ? own(r, "traitCategory") : undefined;
  if (rawCategory !== undefined) {
    const c = readRecord(rawCategory, [...at, "traitCategory"], p, E, ["key", "limit"], ["key", "limit"]);
    const key = c ? own(c, "key") : undefined, limit = c ? own(c, "limit") : undefined;
    if (typeof key !== "string" || !/^[A-Z][A-Z0-9_]*$/.test(key)) p.add(E, [...at, "traitCategory", "key"], "the Trait category is a SCREAMING_SNAKE token");
    else if (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1) p.add(E, [...at, "traitCategory", "limit"], "the category's per-Effect limit is a positive whole number");
    else traitCategory = { key, limit };
  }
  let constraints: TraitConstraints | undefined;
  const rawConstraints = v2 ? own(r, "constraints") : undefined;
  if (rawConstraints !== undefined) {
    const c = readRecord(rawConstraints, [...at, "constraints"], p, E, ["effectCategories", "effects", "targetings", "durations"], []);
    if (c) {
      const out: { effectCategories?: string[]; effects?: ProwessDefinitionRef[]; targetings?: string[]; durations?: string[] } = {};
      for (const k of ["effectCategories", "targetings", "durations"] as const) if (own(c, k) !== undefined) { const list = strings(own(c, k), [...at, "constraints", k], p); if (list.length === 0) p.add(E, [...at, "constraints", k], `${k} lists at least one value`); else out[k] = list; }
      if (own(c, "effects") !== undefined) {
        const raw = own(c, "effects");
        const refs = Array.isArray(raw) ? raw.map((x, i) => readDefinitionRef(x, [...at, "constraints", "effects", i], p, E)) : [];
        if (!Array.isArray(raw) || refs.length === 0 || refs.some((x) => x === null || x.definitionKind !== "SPELL_EFFECT")) p.add(E, [...at, "constraints", "effects"], "effects lists exact SPELL_EFFECT Definitions");
        else out.effects = refs as ProwessDefinitionRef[];
      }
      if (Object.keys(out).length === 0) p.add(E, [...at, "constraints"], "constraints name at least one condition");
      else constraints = out;
    }
  }
  if (v2 && modifications.some((m) => (TRAIT_MODIFICATIONS_V2 as readonly string[]).includes(m.kind)) && scope !== "EFFECT_SPECIFIC") p.add(E, at, "a version-2 Effect modification modifies one selected Effect (EFFECT_SPECIFIC scope)");
  return p.count > before || !f ? null : { family: f, name: name as string, description: description as string, parameters, modifications, effectFamilies, foundationCategories, incompatibleTraits, affinity, ...(traitCategory === undefined ? {} : { traitCategory }), ...(constraints === undefined ? {} : { constraints }) };
}

function readV2Modification(v: unknown, kind: (typeof TRAIT_MODIFICATIONS_V2)[number], scope: TraitScope, a: readonly PathSegment[], p: Problems): TraitModification | null {
  void scope;
  const positive = (x: unknown, at: readonly PathSegment[], label: string) => { if (typeof x !== "number" || !Number.isSafeInteger(x) || x < 1) { p.add(E, at, `${label} is a positive whole number`); return null; } return x; };
  if (kind === "COEXIST") return readRecord(v, a, p, E, ["kind"], ["kind"]) ? { kind } : null;
  if (kind === "ADDITIONAL_TARGET") { const q = readRecord(v, a, p, E, ["kind", "amount"], ["kind", "amount"]); const n = q ? positive(own(q, "amount"), [...a, "amount"], "amount") : null; return n === null ? null : { kind, amount: n }; }
  if (kind === "CONVERT_TARGETING") { const q = readRecord(v, a, p, E, ["kind", "destination"], ["kind", "destination"]); const d = q ? readEnum(own(q, "destination"), TRAIT_CONVERSION_DESTINATIONS, [...a, "destination"], p, E, "conversion destination") : null; return d === null ? null : { kind, destination: d }; }
  if (kind === "DURATION") { const q = readRecord(v, a, p, E, ["kind", "operation", "amount"], ["kind", "operation", "amount"]); const op = q ? readEnum(own(q, "operation"), TRAIT_DURATION_OPERATIONS, [...a, "operation"], p, E, "duration operation") : null; const n = q ? positive(own(q, "amount"), [...a, "amount"], "amount") : null; return op === null || n === null ? null : { kind, operation: op, amount: n }; }
  const q = readRecord(v, a, p, E, ["kind", "margin", "increase", "amount"], ["kind", "margin", "increase", "amount"]);
  const margin = q ? positive(own(q, "margin"), [...a, "margin"], "margin") : null;
  const increase = q ? readEnum(own(q, "increase"), TRAIT_SAVE_MARGIN_INCREASES, [...a, "increase"], p, E, "what the margin increases") : null;
  const amount = q ? positive(own(q, "amount"), [...a, "amount"], "amount") : null;
  return margin === null || increase === null || amount === null ? null : { kind, margin, increase, amount };
}
/** Listed contributions reuse WO7's parameterized cost grammar; no final Ability cost or payment is computed. */
export function readTraitCosts(costs: readonly CostContribution[], rules: TraitRules, at: readonly PathSegment[], p: Problems): EffectCostRule[] {
  return readEffectCosts(costs, { parameters: rules.parameters } as Parameters<typeof readEffectCosts>[1], at, p);
}
export type TraitSelectedModification = { readonly definition: ProwessDefinitionRef; readonly componentKey: string; readonly targetComponentKey: string | null; readonly modification: TraitModification; readonly selected: number | string | boolean | null };
export type TraitDefinitionData = JsonObject;
