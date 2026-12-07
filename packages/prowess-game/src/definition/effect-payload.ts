import type { JsonObject } from "@prowess/model";
import { validateFormulaProgram } from "@prowess/rules";
import { readDefinitionRef, type ProwessDefinitionRef } from "./envelope.js";
import type { CostContribution, EffectDefinitionPayload } from "./payload.js";
import { deepFreeze, isPlainObject, type PathSegment } from "../internal/plain-data.js";
import { Problems, isExactCanonicalKey, isToken, own, readEnum, readRecord, readSafeInteger } from "../internal/problems.js";
import { DURATION_CONCEPTS, RESOLUTION_MODES, type DurationConcept, type ResolutionMode } from "../vocabulary/construction.js";
import { PROWESS_STATS, type ProwessStat } from "../vocabulary/core.js";
import { DAMAGE_OUTCOMES, DAMAGE_TYPES, type DamageOutcome, type DamageType } from "../vocabulary/equipment.js";
import type { TargetCategory } from "../vocabulary/targeting.js";
import {
  EFFECT_ATTACK_TYPES,
  EFFECT_COST_KINDS,
  EFFECT_OUTCOME_KEYS,
  EFFECT_OUTCOME_OPERATIONS,
  EFFECT_RESOLUTION_POLICIES,
  EFFECT_SAVE_SELECTION_POLICIES,
  EFFECT_SUBFAMILIES,
  SPELL_EFFECT_FAMILIES,
  TARGETING_DELIVERY_CHECKS,
  type EffectAttackType,
  type EffectOutcomeOperation,
  type EffectResolutionPolicy,
  type EffectSaveSelectionPolicy,
  type EffectSubfamily,
  type SpellEffectFamily,
  type TargetingDeliveryCheck,
} from "../vocabulary/effect.js";

export const EFFECT_ERROR_CODES = Object.freeze({
  INVALID_EFFECT_RULES: "PROWESS_EFFECT.INVALID_EFFECT_RULES",
  INVALID_EFFECT_COST: "PROWESS_EFFECT.INVALID_EFFECT_COST",
  EFFECT_RULE_MISSING: "PROWESS_EFFECT.EFFECT_RULE_MISSING",
  SPELL_EFFECT_RESOLUTION_REQUIRED: "PROWESS_EFFECT.SPELL_EFFECT_RESOLUTION_REQUIRED",
  INVALID_INHERITED_RESOLUTION: "PROWESS_EFFECT.INVALID_INHERITED_RESOLUTION",
  INVALID_OUTCOMES: "PROWESS_EFFECT.INVALID_OUTCOMES",
  INVALID_DELIVERY_RULE: "PROWESS_EFFECT.INVALID_DELIVERY_RULE",
} as const);
const E = EFFECT_ERROR_CODES;
const TARGETS = ["SELF", "CREATURE", "OBJECT", "POINT", "SPACE", "AREA", "SOURCE"] as const satisfies readonly TargetCategory[];
const PARAM = /^[a-z][A-Za-z0-9]{0,63}$/;

/** RULES-WO2 (SPELL_EFFECT version 2, W2-G25): AUTHORITY_RANK — a value by the caster's rank on the chosen Authority (Arcane
 * Rank, or the governing Affinity's rank), from an explicit per-rank table ("the caster's Rank Value", s982 / s1035). */
export type EffectRankValues = Readonly<Record<string, number>>;
export type EffectLimit = { readonly kind: "FIXED"; readonly value: number } | { readonly kind: "STAT"; readonly stat: ProwessStat } | { readonly kind: "AUTHORITY_RANK"; readonly values: EffectRankValues };
export interface EffectParameterRule { readonly parameter: string; readonly kind: "COUNT" | "TOKEN" | "FLAG"; readonly minimum: number | null; readonly maximum: EffectLimit | null; readonly increment: number | null; readonly default: number | string | boolean | null; readonly allowed: readonly string[]; }
export type EffectFormulaVariable = { readonly variable: string; readonly source: { readonly kind: "STAT"; readonly stat: ProwessStat } | { readonly kind: "PARAMETER"; readonly parameter: string } | { readonly kind: "MARTIAL_RANK_VALUE" } | { readonly kind: "AUTHORITY_RANK"; readonly values: EffectRankValues } };
export interface EffectFormula { readonly formulaKey: string; readonly expression: string; readonly rounding: "NONE" | "FLOOR" | "CEIL"; readonly minimum: number | null; readonly unit: string | null; readonly variables: readonly EffectFormulaVariable[]; }
export interface EffectSaveProfile { readonly validSaves: readonly ProwessStat[]; readonly selectionPolicy: EffectSaveSelectionPolicy; }
export interface EffectDurationPolicy { readonly allowed: readonly DurationConcept[]; readonly default: DurationConcept | null; readonly sustainEligible: boolean; readonly manaLockEligible: boolean; }
export interface EffectRules { readonly branch: "SPELL" | "MANEUVER"; readonly effectSubfamily: EffectSubfamily | null; readonly targetCategories: readonly TargetCategory[]; readonly resolutionPolicy: EffectResolutionPolicy; readonly attackType: EffectAttackType | null; readonly saveProfile: EffectSaveProfile | null; readonly parameters: readonly EffectParameterRule[]; readonly formulas: readonly EffectFormula[]; readonly duration: EffectDurationPolicy; readonly targetingConversion: { readonly destination: ProwessDefinitionRef } | null; readonly restrictions: readonly string[]; readonly resolutionChoice: EffectResolutionChoice | null; readonly damage: EffectDamageRule | null; readonly saveChoice?: EffectSaveChoice; readonly durationRounds?: EffectDurationRounds; readonly durationTier?: EffectDurationTier; readonly effectCategory?: string; }
/**
 * RULES-WO2 (SPELL_EFFECT version 2): the resolution is chosen when the Spell is built (s838, s842 b11–b14). Two TOKEN
 * parameters of the Effect carry the choice: `parameter` (Attack Roll or Saving Throw) and `save.parameter` (one of the
 * listed Saves, only for a Saving Throw). The compiled Effect then has exactly that resolution and a FIXED Save.
 */
/**
 * RULES-WO2 (SPELL_EFFECT version 2, checkpoint 18): a Saving Throw Effect whose Save is chosen when the Spell is built
 * from its listed Saves (s979: "choose one valid Save from the Debuff Effect's listed options"). One TOKEN parameter
 * carries the choice; the compiled Effect then has a FIXED Save. The Effect's resolution is SAVING_THROW and it authors
 * no Save Profile of its own. Absent on every earlier Effect (its reading is unchanged).
 */
export interface EffectSaveChoice {
  readonly parameter: string;
  readonly validSaves: readonly ProwessStat[];
  /** RULES-WO2 W2-G28(a) (checkpoint 22): another chosen TOKEN parameter whose value the Save may not equal (s992 b17). */
  readonly distinctFrom?: string;
  /** RULES-WO2 W2-G28(b) (checkpoint 22): the valid Saves for each value of a chosen TOKEN parameter (s1106's modes). */
  readonly byParameter?: { readonly parameter: string; readonly saves: Readonly<Record<string, readonly ProwessStat[]>> };
}
/**
 * RULES-WO2 (SPELL_EFFECT version 2, checkpoint 18): the Effect's round count IS the Rounds Duration's own `rounds`
 * ("Duration: 1 round; +4 MP per additional round", s987). The named COUNT parameter is never chosen on the Effect: the
 * compiler binds it to the Spell's Rounds Duration, so the Effect's own PER_UNIT price reads the same number the Duration
 * shows. Absent on every earlier Effect.
 */
export interface EffectDurationRounds { readonly parameter: string }
/**
 * RULES-WO2 (SPELL_EFFECT version 2, W2-G25, checkpoint 19): an Effect priced by the Spell's Duration ("Combat Duration
 * +15 MP / Scene +20 MP / Mission +35 MP", s1040). The named TOKEN parameter offers exactly the Durations the Effect allows
 * and is never chosen on the Effect: the compiler binds it to the Spell's Duration, so a PER_SELECTION price reads it.
 */
export interface EffectDurationTier {
  readonly parameter: string;
  /** RULES-WO2 W2-G28(e) (checkpoint 22): a Stat the caster must have for a Duration tier ("Combat Duration … Prowess 4+", s923). */
  readonly requirements?: Readonly<Record<string, { readonly stat: ProwessStat; readonly minimum: number }>>;
}
export interface EffectResolutionChoice { readonly parameter: string; readonly attack: { readonly attackType: EffectAttackType }; readonly save: { readonly validSaves: readonly ProwessStat[]; readonly parameter: string } }
/**
 * RULES-WO2 (SPELL_EFFECT version 2, Damage family): the damage an outcome deals, per resolution, in the shared Damage
 * outcome vocabulary (FULL / HALF / NO_DAMAGE — the Weapon Attack contract's own words), the dice parameter, and the
 * governed damage type: a default from the shared Damage Type vocabulary with its exact Keyword (s835–s836), converted
 * only by a Damage Type Trait applied to the Effect. The outcomes are derived from this rule, never authored twice.
 */
export interface EffectDamageRule { readonly diceParameter: string; readonly damageType: { readonly default: DamageType; readonly keyword: string; readonly conversion: "DAMAGE_TYPE_TRAIT" }; readonly outcomes: Readonly<Partial<Record<ResolutionMode, { readonly SUCCESS: DamageOutcome; readonly FAILURE: DamageOutcome }>>> }
export const EFFECT_DAMAGE_TYPE_CONVERSIONS = Object.freeze(["DAMAGE_TYPE_TRAIT"] as const);
/** M5-WO11: an Effect-specific flat reduction by the caster's highest rank in one of the exact listed relevant Affinities,
 * never below the component's own authored minimum. Maneuver Effects only; never a global Affinity percentage. */
export interface EffectAffinityReduction { readonly affinities: readonly ProwessDefinitionRef[]; readonly byRank: Readonly<Record<string, number>>; readonly minimum: number; }
export type EffectCostRule = { readonly contributionKey: string; readonly kind: "FIXED"; readonly currency: "AP" | "MP"; readonly amount: number; readonly affinityReduction?: EffectAffinityReduction } | { readonly contributionKey: string; readonly kind: "PER_UNIT"; readonly currency: "AP" | "MP"; readonly parameter: string; readonly amount: number; readonly includedUnits: number } | { readonly contributionKey: string; readonly kind: "PER_SELECTION"; readonly currency: "AP" | "MP"; readonly parameter: string; readonly amounts: Readonly<Record<string, number>> };
export interface EffectOutcomeReading { readonly outcomeKey: "SUCCESS" | "FAILURE"; readonly operations: readonly { readonly kind: EffectOutcomeOperation; readonly data: JsonObject }[]; }
export interface TargetingDeliveryRule { readonly check: TargetingDeliveryCheck; }

const integer = (v: unknown, at: readonly PathSegment[], p: Problems, what: string, positive = false): number | null => { const n = readSafeInteger(v, at, p, E.INVALID_EFFECT_RULES, what); if (n !== null && (n < 0 || (positive && n === 0))) { p.add(E.INVALID_EFFECT_RULES, at, `${what} is ${positive ? "positive" : "non-negative"}`); return null; } return n; };
/** RULES-WO2 (W2-G25): an explicit per-rank table — every key an Authority rank, every value a non-negative integer. */
const RANK_KEYS = ["TRAINED", "EXPERT", "MASTER"] as const;
const readAuthorityRankTable = (v: unknown, at: readonly PathSegment[], p: Problems): EffectRankValues | null => {
  const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, [...RANK_KEYS], [...RANK_KEYS]); if (!r) return null;
  const out: Record<string, number> = {};
  for (const k of RANK_KEYS) { const n = readSafeInteger(own(r, k), [...at, k], p, E.INVALID_EFFECT_RULES, `${k} value`); if (n === null || n < 0) { p.add(E.INVALID_EFFECT_RULES, [...at, k], "a rank value is a non-negative integer"); return null; } out[k] = n; }
  return out;
};
const limit = (v: unknown, at: readonly PathSegment[], p: Problems, authorityRank = false): EffectLimit | null => {
  if (v == null) return null;
  const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, ["kind", "value", "stat", ...(authorityRank ? ["values"] : [])], ["kind"]); if (!r) return null;
  const k = readEnum(own(r, "kind"), authorityRank ? (["FIXED", "STAT", "AUTHORITY_RANK"] as const) : (["FIXED", "STAT"] as const), [...at, "kind"], p, E.INVALID_EFFECT_RULES, "limit kind");
  if (k === "AUTHORITY_RANK") { const values = readAuthorityRankTable(own(r, "values"), [...at, "values"], p); return values === null ? null : { kind: k, values }; }
  if (k === "FIXED") { const value = integer(own(r, "value"), [...at, "value"], p, "maximum"); return value === null ? null : { kind: k, value }; }
  if (k === "STAT") { const stat = readEnum(own(r, "stat"), PROWESS_STATS, [...at, "stat"], p, E.INVALID_EFFECT_RULES, "limit Stat"); return stat === null ? null : { kind: k, stat }; }
  return null;
};
export function readEffectParameterRules(v: unknown, at: readonly PathSegment[], p: Problems, authorityRank = false): EffectParameterRule[] {
  if (!Array.isArray(v)) { p.add(E.INVALID_EFFECT_RULES, at, "parameters is an array"); return []; }
  const out: EffectParameterRule[] = [];
  v.forEach((x, i) => {
    const q = readRecord(x, [...at, i], p, E.INVALID_EFFECT_RULES, ["parameter", "kind", "minimum", "maximum", "increment", "default", "allowed"], ["parameter", "kind"]); if (!q) return;
    const name = own(q, "parameter"); const kind = readEnum(own(q, "kind"), ["COUNT", "TOKEN", "FLAG"] as const, [...at, i, "kind"], p, E.INVALID_EFFECT_RULES, "parameter kind");
    if (typeof name !== "string" || !PARAM.test(name) || out.some((e) => e.parameter === name)) { p.add(E.INVALID_EFFECT_RULES, [...at, i, "parameter"], "unique lowerCamel parameter"); return; }
    if (!kind) return;
    if (kind === "COUNT") {
      const minimum = own(q, "minimum") == null ? null : integer(own(q, "minimum"), [...at, i, "minimum"], p, "minimum");
      const maximum = limit(own(q, "maximum"), [...at, i, "maximum"], p, authorityRank);
      const increment = own(q, "increment") == null ? 1 : integer(own(q, "increment"), [...at, i, "increment"], p, "increment", true);
      const d = own(q, "default"); const def = d == null ? null : integer(d, [...at, i, "default"], p, "default");
      out.push({ parameter: name, kind, minimum, maximum, increment, default: def, allowed: [] }); return;
    }
    if (kind === "FLAG") { const d = own(q, "default"); if (typeof d !== "boolean") p.add(E.INVALID_EFFECT_RULES, [...at, i, "default"], "FLAG default is boolean"); out.push({ parameter: name, kind, minimum: null, maximum: null, increment: null, default: typeof d === "boolean" ? d : null, allowed: [] }); return; }
    const a = own(q, "allowed"); const allowed = Array.isArray(a) ? a.filter((e): e is string => isToken(e)) : [];
    if (!Array.isArray(a) || allowed.length !== a.length || allowed.length === 0 || new Set(allowed).size !== allowed.length) p.add(E.INVALID_EFFECT_RULES, [...at, i, "allowed"], "TOKEN allowed is a non-empty unique token list");
    const d = own(q, "default"); if (d != null && (typeof d !== "string" || !allowed.includes(d))) p.add(E.INVALID_EFFECT_RULES, [...at, i, "default"], "TOKEN default is allowed");
    out.push({ parameter: name, kind, minimum: null, maximum: null, increment: null, default: typeof d === "string" && allowed.includes(d) ? d : null, allowed });
  }); return out;
}
/** RULES-WO1 Phase G: what an Effect formula variable may read (the closed list this reader accepts). */
export const EFFECT_FORMULA_SOURCE_KINDS = Object.freeze(["STAT", "PARAMETER", "MARTIAL_RANK_VALUE"] as const);
function formulas(v: unknown, declared: readonly EffectParameterRule[], at: readonly PathSegment[], p: Problems, authorityRank = false): EffectFormula[] {
  if (!Array.isArray(v)) { p.add(E.INVALID_EFFECT_RULES, at, "formulas is an array"); return []; }
  const out: EffectFormula[] = [];
  v.forEach((x, i) => {
    const q = readRecord(x, [...at, i], p, E.INVALID_EFFECT_RULES, ["formulaKey", "expression", "rounding", "minimum", "unit", "variables"], ["formulaKey", "expression", "variables"]); if (!q) return;
    const formulaKey = own(q, "formulaKey"); const expression = own(q, "expression"); const rounding = readEnum(own(q, "rounding") ?? "NONE", ["NONE", "FLOOR", "CEIL"] as const, [...at, i, "rounding"], p, E.INVALID_EFFECT_RULES, "rounding");
    const minimum = own(q, "minimum") == null ? null : readSafeInteger(own(q, "minimum"), [...at, i, "minimum"], p, E.INVALID_EFFECT_RULES, "minimum"); const unit = own(q, "unit");
    if (typeof formulaKey !== "string" || !/^[a-z][A-Za-z0-9_.-]*$/.test(formulaKey) || out.some((f) => f.formulaKey === formulaKey)) p.add(E.INVALID_EFFECT_RULES, [...at, i, "formulaKey"], "unique formula key");
    const vr = own(q, "variables"); const vars: EffectFormulaVariable[] = [];
    if (!Array.isArray(vr)) p.add(E.INVALID_EFFECT_RULES, [...at, i, "variables"], "variables is an array"); else vr.forEach((raw, j) => {
      const d = readRecord(raw, [...at, i, "variables", j], p, E.INVALID_EFFECT_RULES, ["variable", "source"], ["variable", "source"]); if (!d) return; const variable = own(d, "variable"); const s = own(d, "source");
      if (!authorityRank && isPlainObject(s) && own(s, "values") !== undefined) { p.add(E.INVALID_EFFECT_RULES, [...at, i, "variables", j, "source", "values"], "a per-rank value table belongs to a version-2 Spell Effect only"); return; }
      if (typeof variable !== "string" || !PARAM.test(variable) || !isPlainObject(s)) { p.add(E.INVALID_EFFECT_RULES, [...at, i, "variables", j], "valid variable/source"); return; }
      const k = readEnum(own(s, "kind"), authorityRank ? ([...EFFECT_FORMULA_SOURCE_KINDS, "AUTHORITY_RANK"] as const) : EFFECT_FORMULA_SOURCE_KINDS, [...at, i, "variables", j, "source", "kind"], p, E.INVALID_EFFECT_RULES, "source kind");
      if (k === "STAT") { const stat = readEnum(own(s, "stat"), PROWESS_STATS, [...at, i, "variables", j, "source", "stat"], p, E.INVALID_EFFECT_RULES, "Stat"); if (stat) vars.push({ variable, source: { kind: k, stat } }); }
      else if (k === "PARAMETER") { const parameter = own(s, "parameter"); if (typeof parameter !== "string" || !declared.some((e) => e.parameter === parameter && e.kind === "COUNT")) p.add(E.INVALID_EFFECT_RULES, [...at, i, "variables", j, "source", "parameter"], "declared COUNT parameter"); else vars.push({ variable, source: { kind: k, parameter } }); }
      else if (k === "AUTHORITY_RANK") { const values = readAuthorityRankTable(own(s, "values"), [...at, i, "variables", j, "source", "values"], p); if (values) vars.push({ variable, source: { kind: k, values } }); }
      else if (k) vars.push({ variable, source: { kind: k } });
    });
    const pr = validateFormulaProgram({ expression, rounding: rounding ?? "NONE", minimum, maximum: null, unit: typeof unit === "string" ? unit : null });
    if (typeof expression !== "string" || !pr.ok) p.add(E.INVALID_EFFECT_RULES, [...at, i, "expression"], "valid M4 Formula");
    else if ([...pr.program.variables].sort().join() !== vars.map((e) => e.variable).sort().join()) p.add(E.INVALID_EFFECT_RULES, [...at, i, "variables"], "variables exactly match M4 Formula variables");
    if (typeof formulaKey === "string" && typeof expression === "string" && rounding) out.push({ formulaKey, expression, rounding, minimum, unit: typeof unit === "string" ? unit : null, variables: vars });
  }); return out;
}
function duration(v: unknown, at: readonly PathSegment[], p: Problems): EffectDurationPolicy | null {
  const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, ["allowed", "default", "sustainEligible", "manaLockEligible"], ["allowed", "default", "sustainEligible", "manaLockEligible"]); if (!r) return null;
  const a = own(r, "allowed"); const allowed = Array.isArray(a) ? a.map((e, i) => readEnum(e, DURATION_CONCEPTS, [...at, "allowed", i], p, E.INVALID_EFFECT_RULES, "Duration")).filter((e): e is DurationConcept => e !== null) : [];
  if (allowed.length === 0 || new Set(allowed).size !== allowed.length) p.add(E.INVALID_EFFECT_RULES, [...at, "allowed"], "non-empty unique Duration list");
  const d = own(r, "default"); const def = d === null ? null : readEnum(d, DURATION_CONCEPTS, [...at, "default"], p, E.INVALID_EFFECT_RULES, "default Duration"); if (def && !allowed.includes(def)) p.add(E.INVALID_EFFECT_RULES, [...at, "default"], "default is allowed");
  const sustainEligible = own(r, "sustainEligible"), manaLockEligible = own(r, "manaLockEligible"); if (typeof sustainEligible !== "boolean" || typeof manaLockEligible !== "boolean") p.add(E.INVALID_EFFECT_RULES, at, "duration flags are boolean");
  return typeof sustainEligible === "boolean" && typeof manaLockEligible === "boolean" ? { allowed, default: def, sustainEligible, manaLockEligible } : null;
}
function saves(v: unknown, at: readonly PathSegment[], p: Problems): EffectSaveProfile | null {
  if (v == null) return null; const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, ["validSaves", "selectionPolicy"], ["validSaves", "selectionPolicy"]); if (!r) return null;
  const a = own(r, "validSaves"); const validSaves = Array.isArray(a) ? a.map((e, i) => readEnum(e, PROWESS_STATS, [...at, "validSaves", i], p, E.INVALID_EFFECT_RULES, "Save")).filter((e): e is ProwessStat => e !== null) : [];
  const selectionPolicy = readEnum(own(r, "selectionPolicy"), EFFECT_SAVE_SELECTION_POLICIES, [...at, "selectionPolicy"], p, E.INVALID_EFFECT_RULES, "Save policy"); if (validSaves.length === 0 || new Set(validSaves).size !== validSaves.length) p.add(E.INVALID_EFFECT_RULES, [...at, "validSaves"], "non-empty unique saves"); if (selectionPolicy === "FIXED" && validSaves.length !== 1) p.add(E.INVALID_EFFECT_RULES, [...at, "validSaves"], "FIXED has one Save");
  return selectionPolicy ? { validSaves, selectionPolicy } : null;
}

const CHOICE_MODES = ["ATTACK_ROLL", "SAVING_THROW"] as const;
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
function readResolutionChoice(v: unknown, ps: readonly EffectParameterRule[], attackType: EffectAttackType | null, saveProfile: EffectSaveProfile | null, at: readonly PathSegment[], p: Problems): EffectResolutionChoice | null {
  const before = p.count;
  const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, ["parameter", "attack", "save"], ["parameter", "attack", "save"]); if (!r) return null;
  if (attackType !== null || saveProfile !== null) p.add(E.INVALID_EFFECT_RULES, at, "a chosen resolution carries its attack type and Saves itself; the Effect's own attack type and Save Profile stay unset");
  const token = (name: unknown, allowed: readonly string[], path: readonly PathSegment[], what: string) => {
    const q = typeof name === "string" ? ps.find((x) => x.parameter === name) : undefined;
    if (!q || q.kind !== "TOKEN" || !sameSet(q.allowed, allowed) || q.default !== null) { p.add(E.INVALID_EFFECT_RULES, path, `${what} is a declared list parameter offering exactly ${allowed.join(", ")}, with no default (it is chosen when the Spell is built)`); return null; }
    return q.parameter;
  };
  const parameter = token(own(r, "parameter"), CHOICE_MODES, [...at, "parameter"], "the resolution choice");
  const a = readRecord(own(r, "attack"), [...at, "attack"], p, E.INVALID_EFFECT_RULES, ["attackType"], ["attackType"]);
  const chosenAttack = a ? readEnum(own(a, "attackType"), EFFECT_ATTACK_TYPES, [...at, "attack", "attackType"], p, E.INVALID_EFFECT_RULES, "attack type") : null;
  const sv = readRecord(own(r, "save"), [...at, "save"], p, E.INVALID_EFFECT_RULES, ["validSaves", "parameter"], ["validSaves", "parameter"]);
  const list = sv ? own(sv, "validSaves") : undefined;
  const validSaves = Array.isArray(list) ? list.map((e, i) => readEnum(e, PROWESS_STATS, [...at, "save", "validSaves", i], p, E.INVALID_EFFECT_RULES, "Save")).filter((e): e is ProwessStat => e !== null) : [];
  if (!Array.isArray(list) || validSaves.length === 0 || new Set(validSaves).size !== validSaves.length) p.add(E.INVALID_EFFECT_RULES, [...at, "save", "validSaves"], "non-empty unique Saves");
  const throwParameter = sv ? token(own(sv, "parameter"), validSaves, [...at, "save", "parameter"], "the Save choice") : null;
  if (parameter !== null && throwParameter !== null && parameter === throwParameter) p.add(E.INVALID_EFFECT_RULES, [...at, "save", "parameter"], "the Save choice is its own parameter");
  return p.count > before || parameter === null || chosenAttack === null || throwParameter === null ? null : { parameter, attack: { attackType: chosenAttack }, save: { validSaves, parameter: throwParameter } };
}
function readSaveChoice(v: unknown, ps: readonly EffectParameterRule[], mode: ResolutionMode | null, saveProfile: EffectSaveProfile | null, at: readonly PathSegment[], p: Problems): EffectSaveChoice | null {
  const before = p.count;
  const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, ["parameter", "validSaves", "distinctFrom", "byParameter"], ["parameter", "validSaves"]); if (!r) return null;
  if (mode !== "SAVING_THROW" || saveProfile !== null) p.add(E.INVALID_EFFECT_RULES, at, "a Save chosen when the Spell is built belongs to a Saving Throw Effect that authors no Save Profile of its own");
  const list = own(r, "validSaves");
  const validSaves = Array.isArray(list) ? list.map((e, i) => readEnum(e, PROWESS_STATS, [...at, "validSaves", i], p, E.INVALID_EFFECT_RULES, "Save")).filter((e): e is ProwessStat => e !== null) : [];
  if (!Array.isArray(list) || validSaves.length === 0 || validSaves.length !== list.length || new Set(validSaves).size !== validSaves.length) p.add(E.INVALID_EFFECT_RULES, [...at, "validSaves"], "non-empty unique Saves");
  const name = own(r, "parameter"); const q = typeof name === "string" ? ps.find((x) => x.parameter === name) : undefined;
  if (!q || q.kind !== "TOKEN" || !sameSet(q.allowed, validSaves) || q.default !== null) p.add(E.INVALID_EFFECT_RULES, [...at, "parameter"], `the Save choice is a declared list parameter offering exactly ${validSaves.join(", ")}, with no default (it is chosen when the Spell is built)`);
  // W2-G28(a): the Save may not equal another chosen TOKEN parameter of the same Effect that offers Saves.
  const rawDistinct = own(r, "distinctFrom"); let distinctFrom: string | undefined;
  if (rawDistinct !== undefined) {
    const o = typeof rawDistinct === "string" ? ps.find((x) => x.parameter === rawDistinct) : undefined;
    if (!o || o.kind !== "TOKEN" || o.parameter === name || o.default !== null || !o.allowed.every((s) => (PROWESS_STATS as readonly string[]).includes(s))) p.add(E.INVALID_EFFECT_RULES, [...at, "distinctFrom"], "distinctFrom names another declared list parameter of Saves, with no default");
    else distinctFrom = o.parameter;
  }
  // W2-G28(b): the valid Saves depend on another chosen TOKEN parameter; every value has a non-empty subset of validSaves and together they cover them.
  const rawBy = own(r, "byParameter"); let byParameter: EffectSaveChoice["byParameter"];
  if (rawBy !== undefined) {
    const b = readRecord(rawBy, [...at, "byParameter"], p, E.INVALID_EFFECT_RULES, ["parameter", "saves"], ["parameter", "saves"]);
    const bn = b ? own(b, "parameter") : undefined; const o = typeof bn === "string" ? ps.find((x) => x.parameter === bn) : undefined;
    const raw = b ? own(b, "saves") : undefined; const saves: Record<string, ProwessStat[]> = {};
    if (!o || o.kind !== "TOKEN" || o.parameter === name || o.default !== null || !isPlainObject(raw) || !sameSet(Object.keys(raw), o.allowed)) p.add(E.INVALID_EFFECT_RULES, [...at, "byParameter"], "byParameter names another declared list parameter (no default) and gives the Saves for exactly its values");
    else {
      for (const k of o.allowed) {
        const l = own(raw, k); const list = Array.isArray(l) ? l.map((e, i) => readEnum(e, PROWESS_STATS, [...at, "byParameter", "saves", k, i], p, E.INVALID_EFFECT_RULES, "Save")).filter((e): e is ProwessStat => e !== null) : [];
        if (!Array.isArray(l) || list.length === 0 || list.length !== l.length || new Set(list).size !== list.length || !list.every((s) => validSaves.includes(s))) p.add(E.INVALID_EFFECT_RULES, [...at, "byParameter", "saves", k], "a non-empty unique subset of validSaves");
        saves[k] = list;
      }
      if (!sameSet([...new Set(Object.values(saves).flat())], validSaves)) p.add(E.INVALID_EFFECT_RULES, [...at, "byParameter", "saves"], "the per-value Saves together are exactly validSaves");
      byParameter = { parameter: o.parameter, saves };
    }
  }
  return p.count > before || !q ? null : { parameter: q.parameter, validSaves, ...(distinctFrom === undefined ? {} : { distinctFrom }), ...(byParameter === undefined ? {} : { byParameter }) };
}
function readDamageRule(v: unknown, ps: readonly EffectParameterRule[], modes: readonly ResolutionMode[], at: readonly PathSegment[], p: Problems): EffectDamageRule | null {
  const before = p.count;
  const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, ["diceParameter", "damageType", "outcomes"], ["diceParameter", "damageType", "outcomes"]); if (!r) return null;
  const dice = own(r, "diceParameter"); const dq = typeof dice === "string" ? ps.find((x) => x.parameter === dice) : undefined;
  if (!dq || dq.kind !== "COUNT") p.add(E.INVALID_EFFECT_RULES, [...at, "diceParameter"], "the dice are a declared number parameter");
  const t = readRecord(own(r, "damageType"), [...at, "damageType"], p, E.INVALID_EFFECT_RULES, ["default", "keyword", "conversion"], ["default", "keyword", "conversion"]);
  const def = t ? readEnum(own(t, "default"), DAMAGE_TYPES, [...at, "damageType", "default"], p, E.INVALID_EFFECT_RULES, "default Damage Type") : null;
  const keyword = t ? own(t, "keyword") : undefined;
  if (t && (!isExactCanonicalKey(keyword) || !String(keyword).startsWith("keyword."))) p.add(E.INVALID_EFFECT_RULES, [...at, "damageType", "keyword"], "the default Damage Type names its exact Keyword");
  const conversion = t ? readEnum(own(t, "conversion"), EFFECT_DAMAGE_TYPE_CONVERSIONS, [...at, "damageType", "conversion"], p, E.INVALID_EFFECT_RULES, "damage type conversion") : null;
  const o = readRecord(own(r, "outcomes"), [...at, "outcomes"], p, E.INVALID_EFFECT_RULES, [...RESOLUTION_MODES], []);
  const outcomes: Partial<Record<ResolutionMode, { SUCCESS: DamageOutcome; FAILURE: DamageOutcome }>> = {};
  if (o) {
    for (const m of Object.keys(o)) if (!modes.includes(m as ResolutionMode)) p.add(E.INVALID_EFFECT_RULES, [...at, "outcomes", m], "damage outcomes are given only for a resolution the Effect can use");
    for (const m of modes) {
      const x = readRecord(own(o, m), [...at, "outcomes", m], p, E.INVALID_EFFECT_RULES, ["SUCCESS", "FAILURE"], ["SUCCESS", "FAILURE"]);
      if (!x) continue;
      const success = readEnum(own(x, "SUCCESS"), DAMAGE_OUTCOMES, [...at, "outcomes", m, "SUCCESS"], p, E.INVALID_EFFECT_RULES, "damage outcome");
      const failure = readEnum(own(x, "FAILURE"), DAMAGE_OUTCOMES, [...at, "outcomes", m, "FAILURE"], p, E.INVALID_EFFECT_RULES, "damage outcome");
      if (success && failure) outcomes[m] = { SUCCESS: success, FAILURE: failure };
    }
  }
  return p.count > before || !dq || !def || !conversion ? null : { diceParameter: dq.parameter, damageType: { default: def, keyword: keyword as string, conversion }, outcomes };
}

/**
 * RULES-WO2 W2-G29 (SPELL_EFFECT version 2): the Effect's category inside its family, as the source's section headings
 * name them (s985 Debuff categories, s1037 Buff categories, s1083 Control categories). Trait compatibility (s1016, s1063,
 * s1142 …) names these categories. Healing and Damage have no categories in the source.
 */
export const EFFECT_CATEGORIES = deepFreeze({
  DEBUFF: ["COST_INCREASE", "ROLL_IMPAIRMENT", "DEFENSE_DEGRADATION", "RANGE_POSITION", "LIMITED_ACTION"],
  BUFF: ["STAT", "ROLL", "DEFENSIVE", "ACTION", "AURA"],
  CONTROL: ["HARD_LOCK", "MOVEMENT_LOCK", "FORCED_MOVEMENT", "COUNTER_ACTION", "CASTING_INTERFERENCE", "ZONE"],
} as const);

export function readEffectRules(v: unknown, effectFamily: string, branch: "SPELL" | "MANEUVER", resolution: EffectDefinitionPayload["resolution"], at: readonly PathSegment[], p: Problems, schemaVersion = 1): EffectRules | null {
  const v2 = schemaVersion >= 2 && branch === "SPELL";
  const before = p.count; const fields = ["branch", "effectSubfamily", "targetCategories", "resolutionPolicy", "attackType", "saveProfile", "parameters", "formulas", "duration", "targetingConversion", "restrictions", ...(v2 ? ["resolutionChoice", "damage", "saveChoice", "durationRounds", "durationTier", "effectCategory"] : [])];
  const chosen = v2 && isPlainObject(v) && own(v, "resolutionChoice") != null;
  const r = readRecord(v, at, p, E.INVALID_EFFECT_RULES, fields, ["branch", "resolutionPolicy", "parameters", "formulas", "duration"]); if (!r) return null;
  const authoredBranch = readEnum(own(r, "branch"), ["SPELL", "MANEUVER"] as const, [...at, "branch"], p, E.INVALID_EFFECT_RULES, "branch"); if (authoredBranch && authoredBranch !== branch) p.add(E.INVALID_EFFECT_RULES, [...at, "branch"], "branch matches Definition kind");
  if (branch === "SPELL" && !(SPELL_EFFECT_FAMILIES as readonly string[]).includes(effectFamily)) p.add(E.INVALID_EFFECT_RULES, at, `Spell Effect family is one of ${SPELL_EFFECT_FAMILIES.join(", ")}`);
  const sr = own(r, "effectSubfamily"); const effectSubfamily = sr == null ? null : readEnum(sr, EFFECT_SUBFAMILIES, [...at, "effectSubfamily"], p, E.INVALID_EFFECT_RULES, "subfamily");
  if (branch === "SPELL" && effectSubfamily === "CLEANSE" && effectFamily !== "HEALING") p.add(E.INVALID_EFFECT_RULES, [...at, "effectSubfamily"], "CLEANSE is HEALING");
  if (branch === "SPELL" && ["MOVEMENT", "COUNTERSPELL", "DETECTION"].includes(effectSubfamily ?? "") && effectFamily !== "UTILITY") p.add(E.INVALID_EFFECT_RULES, [...at, "effectSubfamily"], `${effectSubfamily} is UTILITY`);
  if (branch === "SPELL" && effectSubfamily === "FORCED_MOVEMENT" && effectFamily !== "CONTROL") p.add(E.INVALID_EFFECT_RULES, [...at, "effectSubfamily"], "FORCED_MOVEMENT is CONTROL");
  const ta = own(r, "targetCategories"); const targetCategories = ta == null ? [] : Array.isArray(ta) ? ta.map((e, i) => readEnum(e, TARGETS, [...at, "targetCategories", i], p, E.INVALID_EFFECT_RULES, "target category")).filter((e): e is TargetCategory => e !== null) : [];
  const resolutionPolicy = readEnum(own(r, "resolutionPolicy"), EFFECT_RESOLUTION_POLICIES, [...at, "resolutionPolicy"], p, E.INVALID_EFFECT_RULES, "resolution policy");
  if (branch === "SPELL" && resolution === null && !chosen) p.add(E.SPELL_EFFECT_RESOLUTION_REQUIRED, [...at, "resolutionPolicy"], "executable Spell Effect has resolution");
  if (chosen && resolution !== null) p.add(E.INVALID_EFFECT_RULES, [...at, "resolutionChoice"], "a resolution chosen when the Spell is built leaves the Effect's own resolution unset");
  if (resolutionPolicy === "INHERIT_ABILITY" && (branch !== "MANEUVER" || resolution !== null)) p.add(E.INVALID_INHERITED_RESOLUTION, [...at, "resolutionPolicy"], "inherit is explicit Maneuver-only with null structural resolution");
  if (resolutionPolicy === "OWN" && resolution === null && !chosen) p.add(E.INVALID_INHERITED_RESOLUTION, [...at, "resolutionPolicy"], "OWN requires resolution");
  if (chosen && resolutionPolicy !== "OWN") p.add(E.INVALID_EFFECT_RULES, [...at, "resolutionPolicy"], "a Spell Effect with a chosen resolution resolves on its own (OWN)");
  const ar = own(r, "attackType"); const attackType = ar == null ? null : readEnum(ar, EFFECT_ATTACK_TYPES, [...at, "attackType"], p, E.INVALID_EFFECT_RULES, "attack type"); const saveProfile = saves(own(r, "saveProfile"), [...at, "saveProfile"], p); const mode: ResolutionMode | null = resolution?.mode ?? null;
  if (mode === "ATTACK_ROLL" && attackType === null) p.add(E.INVALID_EFFECT_RULES, [...at, "attackType"], "Attack Effect identifies attack type"); if (mode !== "ATTACK_ROLL" && attackType !== null) p.add(E.INVALID_EFFECT_RULES, [...at, "attackType"], "attackType only on ATTACK_ROLL"); if (mode === "SAVING_THROW" && !saveProfile && !(v2 && own(r, "saveChoice") != null)) p.add(E.INVALID_EFFECT_RULES, [...at, "saveProfile"], "Save Effect owns Save Profile"); if (mode !== "SAVING_THROW" && saveProfile) p.add(E.INVALID_EFFECT_RULES, [...at, "saveProfile"], "Save Profile only on SAVING_THROW");
  const ps = readEffectParameterRules(own(r, "parameters"), [...at, "parameters"], p, v2); const fs = formulas(own(r, "formulas"), ps, [...at, "formulas"], p, v2); const du = duration(own(r, "duration"), [...at, "duration"], p);
  let targetingConversion: { destination: ProwessDefinitionRef } | null = null; const cv = own(r, "targetingConversion"); if (cv != null) { const q = readRecord(cv, [...at, "targetingConversion"], p, E.INVALID_EFFECT_RULES, ["destination"], ["destination"]); const ref = q ? readDefinitionRef(own(q, "destination"), [...at, "targetingConversion", "destination"], p, E.INVALID_EFFECT_RULES) : null; if (branch !== "MANEUVER" || effectSubfamily !== "TARGETING_CONVERSION" || (ref && ref.definitionKind !== "MANEUVER_TARGETING")) p.add(E.INVALID_EFFECT_RULES, [...at, "targetingConversion"], "Maneuver Targeting Conversion owns exact MANEUVER_TARGETING destination"); else if (ref) targetingConversion = { destination: ref }; }
  const rr = own(r, "restrictions"); const restrictions = rr == null ? [] : Array.isArray(rr) ? rr.filter((e): e is string => isToken(e)) : []; if (rr != null && (!Array.isArray(rr) || restrictions.length !== rr.length || new Set(restrictions).size !== restrictions.length)) p.add(E.INVALID_EFFECT_RULES, [...at, "restrictions"], "unique restriction tokens");
  const resolutionChoice = chosen ? readResolutionChoice(own(r, "resolutionChoice"), ps, attackType, saveProfile, [...at, "resolutionChoice"], p) : null;
  const rawSaveChoice = v2 ? own(r, "saveChoice") : undefined;
  if (rawSaveChoice != null && chosen) p.add(E.INVALID_EFFECT_RULES, [...at, "saveChoice"], "a chosen resolution already carries its Save choice");
  const saveChoice = rawSaveChoice != null && !chosen ? readSaveChoice(rawSaveChoice, ps, mode, saveProfile, [...at, "saveChoice"], p) : null;
  const rawRounds = v2 ? own(r, "durationRounds") : undefined;
  let durationRounds: EffectDurationRounds | null = null;
  if (rawRounds != null) {
    const dr = readRecord(rawRounds, [...at, "durationRounds"], p, E.INVALID_EFFECT_RULES, ["parameter"], ["parameter"]);
    const name = dr ? own(dr, "parameter") : undefined; const q = typeof name === "string" ? ps.find((x) => x.parameter === name) : undefined;
    if (!q || q.kind !== "COUNT" || q.minimum === null || !Number.isSafeInteger(q.minimum) || q.minimum < 1 || q.default !== null) p.add(E.INVALID_EFFECT_RULES, [...at, "durationRounds", "parameter"], "the round count is a declared number parameter (minimum 1 or more — W2-G28(c): the Effect\'s base Duration — no default) the Rounds Duration sets");
    else if (!du || !du.allowed.includes("ROUNDS")) p.add(E.INVALID_EFFECT_RULES, [...at, "durationRounds"], "an Effect priced by the Rounds Duration allows the Rounds Duration");
    else durationRounds = { parameter: q.parameter };
  }
  const rawTier = v2 ? own(r, "durationTier") : undefined;
  let durationTier: EffectDurationTier | null = null;
  if (rawTier != null) {
    const dt = readRecord(rawTier, [...at, "durationTier"], p, E.INVALID_EFFECT_RULES, ["parameter", "requirements"], ["parameter"]);
    const name = dt ? own(dt, "parameter") : undefined; const q = typeof name === "string" ? ps.find((x) => x.parameter === name) : undefined;
    if (!q || q.kind !== "TOKEN" || q.default !== null || !du || !sameSet(q.allowed, du.allowed)) p.add(E.INVALID_EFFECT_RULES, [...at, "durationTier", "parameter"], "the Duration tier is a declared list parameter offering exactly the Durations the Effect allows, with no default (the Spell's Duration sets it)");
    else {
      // W2-G28(e): a Stat the caster must have for a listed Duration tier.
      const rawReq = dt ? own(dt, "requirements") : undefined; let requirements: Record<string, { stat: ProwessStat; minimum: number }> | undefined;
      if (rawReq !== undefined) {
        requirements = {};
        if (!isPlainObject(rawReq) || Object.keys(rawReq).length === 0 || !Object.keys(rawReq).every((k) => q.allowed.includes(k))) p.add(E.INVALID_EFFECT_RULES, [...at, "durationTier", "requirements"], "requirements are keyed by Durations the Effect allows");
        else for (const k of Object.keys(rawReq)) {
          const x = readRecord(own(rawReq, k), [...at, "durationTier", "requirements", k], p, E.INVALID_EFFECT_RULES, ["stat", "minimum"], ["stat", "minimum"]);
          const stat = x ? readEnum(own(x, "stat"), PROWESS_STATS, [...at, "durationTier", "requirements", k, "stat"], p, E.INVALID_EFFECT_RULES, "Stat") : null;
          const minimum = x ? own(x, "minimum") : undefined;
          if (typeof minimum !== "number" || !Number.isSafeInteger(minimum) || minimum < 1) p.add(E.INVALID_EFFECT_RULES, [...at, "durationTier", "requirements", k, "minimum"], "a positive whole minimum");
          else if (stat) requirements[k] = { stat, minimum };
        }
      }
      durationTier = { parameter: q.parameter, ...(requirements === undefined ? {} : { requirements }) };
    }
  }
  const rawCategory = v2 ? own(r, "effectCategory") : undefined;
  const categories = (EFFECT_CATEGORIES as Record<string, readonly string[]>)[effectFamily];
  let effectCategory: string | null = null;
  if (rawCategory != null) {
    if (categories === undefined) p.add(E.INVALID_EFFECT_RULES, [...at, "effectCategory"], `${effectFamily} Effects have no categories`);
    else effectCategory = readEnum(rawCategory, categories, [...at, "effectCategory"], p, E.INVALID_EFFECT_RULES, `${effectFamily} category`);
  }
  const rawDamage = v2 ? own(r, "damage") : undefined;
  if (rawDamage != null && effectFamily !== "DAMAGE") p.add(E.INVALID_EFFECT_RULES, [...at, "damage"], "only a Damage Effect has a damage rule");
  const modes: readonly ResolutionMode[] = resolutionChoice ? ["ATTACK_ROLL", "SAVING_THROW"] : mode ? [mode] : [];
  const damage = rawDamage != null && effectFamily === "DAMAGE" ? readDamageRule(rawDamage, ps, modes, [...at, "damage"], p) : null;
  return p.count > before || !authoredBranch || !resolutionPolicy || !du ? null : { branch: authoredBranch, effectSubfamily, targetCategories, resolutionPolicy, attackType, saveProfile, parameters: ps, formulas: fs, duration: du, targetingConversion, restrictions, resolutionChoice, damage, ...(saveChoice === null ? {} : { saveChoice }), ...(durationRounds === null ? {} : { durationRounds }), ...(durationTier === null ? {} : { durationTier }), ...(effectCategory === null ? {} : { effectCategory }) };
}

export function readEffectCosts(value: readonly CostContribution[], rules: EffectRules, at: readonly PathSegment[], p: Problems): EffectCostRule[] {
  const out: EffectCostRule[] = []; value.forEach((c, i) => {
    if (c.currency !== "AP" && c.currency !== "MP") { p.add(E.INVALID_EFFECT_COST, [...at, i, "currency"], "Effect cost currency is AP or MP; ME is payment only"); return; }
    const d = readRecord(c.data, [...at, i, "data"], p, E.INVALID_EFFECT_COST, ["kind", "amount", "parameter", "includedUnits", "amounts", "affinityReduction"], ["kind"]); if (!d) return; const kind = readEnum(own(d, "kind"), EFFECT_COST_KINDS, [...at, i, "data", "kind"], p, E.INVALID_EFFECT_COST, "cost kind");
    if (own(d, "affinityReduction") !== undefined && (kind !== "FIXED" || rules.branch !== "MANEUVER")) { p.add(E.INVALID_EFFECT_COST, [...at, i, "data", "affinityReduction"], "an Effect-specific Affinity reduction belongs to one FIXED Maneuver Effect cost only"); return; }
    if (kind === "FIXED") {
      const amount = integer(own(d, "amount"), [...at, i, "data", "amount"], p, "amount"); if (amount === null) return;
      const raw = own(d, "affinityReduction"); if (raw === undefined) { out.push({ contributionKey: c.contributionKey, kind, currency: c.currency, amount }); return; }
      const ra = [...at, i, "data", "affinityReduction"], q = readRecord(raw, ra, p, E.INVALID_EFFECT_COST, ["affinities", "byRank", "minimum"], ["affinities", "byRank", "minimum"]); if (!q) return;
      const list = own(q, "affinities"), byRank = own(q, "byRank"), minimum = integer(own(q, "minimum"), [...ra, "minimum"], p, "minimum");
      const affinities = Array.isArray(list) ? list.map((x, j) => readDefinitionRef(x, [...ra, "affinities", j], p, E.INVALID_EFFECT_COST)).filter((x): x is ProwessDefinitionRef => x !== null) : [];
      if (!Array.isArray(list) || !list.length || affinities.length !== list.length || affinities.some(x => x.definitionKind !== "AFFINITY") || new Set(affinities.map(x => x.entityId)).size !== affinities.length) p.add(E.INVALID_EFFECT_COST, [...ra, "affinities"], "one or more unique exact relevant Affinity references");
      const ranks: Record<string, number> = {};
      if (!isPlainObject(byRank) || !Object.keys(byRank).length) p.add(E.INVALID_EFFECT_COST, [...ra, "byRank"], "explicit per-rank flat reductions"); else for (const k of Object.keys(byRank)) { const n = integer(byRank[k], [...ra, "byRank", k], p, "rank reduction"); if (!isToken(k)) p.add(E.INVALID_EFFECT_COST, [...ra, "byRank", k], "rank token"); else if (n !== null) ranks[k] = n; }
      if (minimum !== null && minimum > amount) p.add(E.INVALID_EFFECT_COST, [...ra, "minimum"], "the component minimum cannot exceed its listed amount");
      if (minimum !== null) out.push({ contributionKey: c.contributionKey, kind, currency: c.currency, amount, affinityReduction: { affinities, byRank: ranks, minimum } });
      return;
    }
    const parameter = own(d, "parameter"); const pr = typeof parameter === "string" ? rules.parameters.find((e) => e.parameter === parameter) : undefined; if (!pr) { p.add(E.INVALID_EFFECT_COST, [...at, i, "data", "parameter"], "scaled cost names parameter"); return; }
    if (kind === "PER_UNIT") { if (pr.kind !== "COUNT") p.add(E.INVALID_EFFECT_COST, [...at, i, "data", "parameter"], "PER_UNIT uses COUNT"); const amount = integer(own(d, "amount"), [...at, i, "data", "amount"], p, "amount"); const includedUnits = own(d, "includedUnits") == null ? 0 : integer(own(d, "includedUnits"), [...at, i, "data", "includedUnits"], p, "included units"); if (amount !== null && includedUnits !== null) out.push({ contributionKey: c.contributionKey, kind, currency: c.currency, parameter: pr.parameter, amount, includedUnits }); return; }
    const a = own(d, "amounts"); const amounts: Record<string, number> = {}; if (!isPlainObject(a) || pr.kind !== "TOKEN") p.add(E.INVALID_EFFECT_COST, [...at, i, "data", "amounts"], "PER_SELECTION uses TOKEN amounts map"); else Object.keys(a).sort().forEach((k) => { const n = integer(a[k], [...at, i, "data", "amounts", k], p, "amount"); if (isToken(k) && n !== null) amounts[k] = n; }); if (pr.kind === "TOKEN") out.push({ contributionKey: c.contributionKey, kind: "PER_SELECTION", currency: c.currency, parameter: pr.parameter, amounts });
  }); return out;
}

export function readEffectOutcomes(value: EffectDefinitionPayload["outcomes"], at: readonly PathSegment[], p: Problems): EffectOutcomeReading[] {
  const out: EffectOutcomeReading[] = []; value.forEach((o, i) => { const key = readEnum(o.outcomeKey, EFFECT_OUTCOME_KEYS, [...at, i, "outcomeKey"], p, E.INVALID_OUTCOMES, "outcome key"); const raw = own(o.data as Record<string, unknown>, "operations"); const operations: { kind: EffectOutcomeOperation; data: JsonObject }[] = []; if (!Array.isArray(raw) || raw.length === 0) p.add(E.INVALID_OUTCOMES, [...at, i, "data", "operations"], "non-empty structured operations"); else raw.forEach((x, j) => { const q = readRecord(x, [...at, i, "data", "operations", j], p, E.INVALID_OUTCOMES, ["kind", "data"], ["kind"]); if (!q) return; const kind = readEnum(own(q, "kind"), EFFECT_OUTCOME_OPERATIONS, [...at, i, "data", "operations", j, "kind"], p, E.INVALID_OUTCOMES, "operation"); const d = own(q, "data"); if (kind && (d == null || isPlainObject(d))) operations.push({ kind, data: (d ?? {}) as JsonObject }); else if (d != null && !isPlainObject(d)) p.add(E.INVALID_OUTCOMES, [...at, i, "data", "operations", j, "data"], "plain JSON object"); }); if (key) out.push({ outcomeKey: key, operations }); }); if (!out.some((e) => e.outcomeKey === "SUCCESS")) p.add(E.INVALID_OUTCOMES, at, "SUCCESS outcome required"); return out;
}

export function readTargetingDeliveryRule(v: unknown, at: readonly PathSegment[], p: Problems): TargetingDeliveryRule | null { if (v == null) return null; const r = readRecord(v, at, p, E.INVALID_DELIVERY_RULE, ["check"], ["check"]); if (!r) return null; const check = readEnum(own(r, "check"), TARGETING_DELIVERY_CHECKS, [...at, "check"], p, E.INVALID_DELIVERY_RULE, "delivery check"); return check ? { check } : null; }
export function isSpellEffectFamily(value: string): value is SpellEffectFamily { return (SPELL_EFFECT_FAMILIES as readonly string[]).includes(value); }
