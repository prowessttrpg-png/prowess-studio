import type { ManeuverCompilationContext } from "../construction/maneuver-context.js";
import { bundleOfReleaseView, checkRequestPlainData, isReleaseView } from "../bundle/release-view.js";
import type { JsonObject } from "@prowess/model";
import { createRulesetContext, orchestrateRulesEvaluation, type EvaluationPlan, type EvaluationRun, type RuleProvenance } from "@prowess/rules";
import { keywordReference, readKeywordCatalog } from "../affinity/definitions.js";
import { bundleMatchesRuleset, findBundleDefinition, type ProwessDefinitionBundle, type ProwessRulesetProvenance, createBundleWithinCheckedRequest } from "../bundle/bundle.js";
import { assembleFragments, compiledStepKey } from "../compilation/assemble.js";
import type { CompilationFragment, ProwessCompilationSourceMap } from "../compilation/model.js";
import { validateAbilityComposition, type AbilityComposition } from "../construction/composition.js";
import {
  evaluateAbilityConstruction,
  type AbilityConstructionCharacterContext,
  type AbilityConstructionResult,
  type SignatureCandidate,
} from "../construction/legality.js";
import { PROWESS_COMPILATION_CONTRACT_VERSION, SUPPORTED_PROWESS_COMPILATION_CONTRACT_VERSIONS, type ProwessCompilationContractVersion } from "../contract-version.js";
import { COMPILATION_ERROR_CODES as X, DEFINITION_ERROR_CODES as C } from "../definition/codes.js";
import {
  EFFECT_ERROR_CODES as E,
  readEffectCosts,
  readEffectOutcomes,
  readEffectRules,
  readTargetingDeliveryRule,
  type EffectCostRule,
  type EffectDamageRule,
  type EffectOutcomeReading,
  type EffectParameterRule,
  type EffectRules,
  type TargetingDeliveryRule,
} from "../definition/effect-payload.js";
import type { ProwessDefinitionRef } from "../definition/envelope.js";
import type { CompatibilityRule, EffectDefinitionPayload } from "../definition/payload.js";
import { deepFreeze, isPlainObject } from "../internal/plain-data.js";
import { Problems, checkPlainData, finish, isExactLabel, isToken, own, readRecord, readSafeInteger, type ProwessOutcome } from "../internal/problems.js";
import { evaluateAbilityTargeting, type AbilityTargetingResult } from "../targeting/compile.js";
import { readTraitRules } from "../definition/trait-payload.js";
import type { TraitScope } from "../vocabulary/construction.js";
import { DAMAGE_TYPES } from "../vocabulary/equipment.js";
import type { ResolutionMode } from "../vocabulary/construction.js";
import type { ProwessStat } from "../vocabulary/core.js";
import type { AbilityKind, ProwessDefinitionKind } from "../vocabulary/families.js";
import type { EffectDeliveryInteraction, TargetingDeliveryCheck } from "../vocabulary/effect.js";

export type EffectCharacterContext = AbilityConstructionCharacterContext;
export interface EffectUseRequest {
  readonly contractVersion: ProwessCompilationContractVersion;
  readonly subjectKey: string;
  readonly componentKey: string;
  readonly composition: unknown;
  readonly definitions: ProwessDefinitionBundle;
  readonly ruleset: unknown;
  readonly character: EffectCharacterContext;
  readonly keywords: unknown;
  readonly signature: { readonly usedSlots: number; readonly candidate: SignatureCandidate };
  readonly constructionOptions?: { readonly effectSlotsTradedForTraits?: number };
  readonly accessGrants?: readonly { readonly componentKey: string; readonly sourceKey: string }[];
  readonly targetingModifiers?: readonly { readonly componentKey: string; readonly sourceKey: string }[];
}
export type EffectParameterValue = number | string | boolean;
export interface EffectCompiledFormula { readonly formulaKey: string; readonly stepKey: string; readonly unit: string | null; /** RULES-WO2 (W2-G25): reads the Authority Rank Value. */ readonly authorityRank?: true }
export interface EffectCompiledOutputs {
  readonly abilityKind: AbilityKind;
  readonly effect: { readonly componentKey: string; readonly definition: ProwessDefinitionRef; readonly definitionKind: ProwessDefinitionKind; readonly family: string; readonly subfamily: string | null };
  readonly resolutionPolicy: EffectRules["resolutionPolicy"];
  readonly resolution: ResolutionMode | null;
  readonly attackType: EffectRules["attackType"];
  readonly saveProfile: EffectRules["saveProfile"];
  readonly targetingCompatibility: readonly string[];
  readonly targetCategories: EffectRules["targetCategories"];
  readonly deliveryCheck: TargetingDeliveryCheck | null;
  readonly deliveryInteraction: EffectDeliveryInteraction;
  readonly parameters: readonly { readonly parameter: string; readonly value: EffectParameterValue | null; readonly explicit: boolean }[];
  readonly parameterRules: readonly { readonly ruleKey: string; readonly stepKey: string }[];
  readonly formulas: readonly EffectCompiledFormula[];
  readonly costContributions: readonly (EffectCostRule & { readonly selected: EffectParameterValue | null })[];
  readonly outcomes: readonly EffectOutcomeReading[];
  readonly duration: EffectRules["duration"];
  readonly targetingConversion: EffectRules["targetingConversion"];
  readonly restrictions: readonly string[];
  readonly keywordsStepKey: string | null;
  /** RULES-WO2 (SPELL_EFFECT version 2): the resolution and Save chosen when the Spell was built; null for a fixed resolution. */
  readonly resolutionChoice?: { readonly parameter: string | null; readonly chosen: ResolutionMode | null; readonly savingThrowParameter: string; readonly chosenSave: ProwessStat | null; readonly validSaves: readonly ProwessStat[] } | null;
  /** RULES-WO2: the governed damage of a version-2 Damage Effect (calculated outcome only — play applies no damage). */
  readonly damage?: { readonly dice: number | null; readonly damageType: string; readonly keyword: string | null; readonly convertedBy: string | null; readonly outcomes: EffectDamageRule["outcomes"] } | null;
  readonly construction: { readonly valid: boolean; readonly access: AbilityConstructionResult["access"]; readonly prerequisites: AbilityConstructionResult["prerequisites"]; readonly affinityAccess: AbilityConstructionResult["affinityAccess"]; readonly stacking: AbilityConstructionResult["stacking"] };
}
export interface ProwessEffectCompiledPlan {
  readonly contractVersion: ProwessCompilationContractVersion;
  readonly subject: { readonly kind: "ABILITY_EFFECT"; readonly subjectKey: string; readonly abilityKind: AbilityKind; readonly compositionKey: string; readonly componentKey: string };
  readonly rulesetProvenance: ProwessRulesetProvenance;
  readonly evaluationPlan: EvaluationPlan;
  readonly sourceMap: ProwessCompilationSourceMap;
  readonly outputs: EffectCompiledOutputs;
}
export interface EffectUseResult {
  readonly abilityKind: AbilityKind;
  readonly compositionKey: string;
  readonly componentKey: string;
  readonly status: "VALID" | "INVALID";
  readonly valid: boolean;
  readonly effect: EffectCompiledOutputs["effect"];
  readonly resolutionPolicy: EffectCompiledOutputs["resolutionPolicy"];
  readonly resolution: ResolutionMode | null;
  readonly attackType: EffectCompiledOutputs["attackType"];
  readonly validSaves: readonly ProwessStat[];
  readonly saveSelectionPolicy: string | null;
  readonly targetingCompatibility: readonly string[];
  readonly targetingStatus: "COMPATIBLE" | "MODIFIED_BY_EXPLICIT_RULE" | "INCOMPATIBLE" | "NOT_DECLARED";
  readonly access: { readonly satisfied: boolean; readonly constructionValid: boolean; readonly prerequisites: readonly { readonly ruleKey: string; readonly satisfied: boolean }[]; readonly affinity: boolean; readonly stacking: boolean };
  readonly delivery: { readonly check: TargetingDeliveryCheck | null; readonly interaction: EffectDeliveryInteraction; readonly effectResolution: ResolutionMode | null };
  readonly parameters: EffectCompiledOutputs["parameters"];
  readonly formulaValues: readonly { readonly formulaKey: string; readonly value: number; readonly unit: string | null }[];
  readonly costContributions: EffectCompiledOutputs["costContributions"];
  readonly outcomes: EffectCompiledOutputs["outcomes"];
  readonly duration: EffectCompiledOutputs["duration"];
  readonly targetingConversion: EffectCompiledOutputs["targetingConversion"];
  readonly restrictions: readonly string[];
  /** RULES-WO2: present only for a SPELL_EFFECT version-2 use (an earlier Effect's result is unchanged). */
  readonly resolutionChoice?: EffectCompiledOutputs["resolutionChoice"];
  readonly damage?: EffectCompiledOutputs["damage"];
  /** RULES-WO2 (W2-G25): the values of formulas scaled by the Authority Rank Value; present only when there are any. */
  readonly rankScaled?: readonly { readonly formulaKey: string; readonly value: number }[];
  readonly keywords: readonly { readonly keywordId: string; readonly canonicalKey: string; readonly sources: readonly JsonObject[] }[];
  readonly rules: readonly { readonly ruleKey: string; readonly satisfied: boolean; readonly outcome: JsonObject }[];
  readonly problems: readonly string[];
  readonly provenance: { readonly ruleset: ProwessRulesetProvenance; readonly effect: ProwessDefinitionRef; readonly targeting: ProwessDefinitionRef };
}

const REQUEST_FIELDS = ["contractVersion", "subjectKey", "componentKey", "composition", "definitions", "ruleset", "character", "keywords", "signature", "constructionOptions", "accessGrants", "targetingModifiers"];
const REQUEST_REQUIRED = ["contractVersion", "subjectKey", "componentKey", "composition", "definitions", "ruleset", "character", "keywords", "signature"];
const SUBJECT_KIND = "ABILITY_EFFECT";
const KEYWORD_SOURCE_TYPE = "prowess.effect";
const emptyFacts = (): JsonObject => ({ numeric: [], ranks: [], sets: [], ownedEntityIds: null, keywords: null });
const provenanceJson = (p: RuleProvenance): JsonObject => ({ ...p }) as unknown as JsonObject;

function nonNegative(value: unknown, p: Problems, path: readonly (string | number)[], what: string): number | null {
  const n = readSafeInteger(value, path, p, E.INVALID_EFFECT_RULES, what);
  if (n !== null && n < 0) { p.add(E.INVALID_EFFECT_RULES, path, `${what} is non-negative`); return null; }
  return n;
}
function readEffectParameters(raw: Record<string, unknown>, rules: EffectRules, componentKey: string, p: Problems): Map<string, EffectParameterValue> | null {
  const before = p.count; const out = new Map<string, EffectParameterValue>();
  for (const name of Object.keys(raw).sort()) {
    const at = ["composition", "effects", componentKey, "parameters", name]; const rule = rules.parameters.find((q) => q.parameter === name);
    if (!rule) { p.add(E.INVALID_EFFECT_RULES, at, `${name} is not declared by this exact Effect Definition`); continue; }
    const value = own(raw, name);
    if (rule.kind === "COUNT") { const n = nonNegative(value, p, at, name); if (n !== null) out.set(name, n); }
    else if (rule.kind === "FLAG") { if (typeof value !== "boolean") p.add(E.INVALID_EFFECT_RULES, at, `${name} is boolean`); else out.set(name, value); }
    else if (!isToken(value) || !rule.allowed.includes(value)) p.add(E.INVALID_EFFECT_RULES, at, `${name} is one of ${rule.allowed.join(", ")}`); else out.set(name, value);
  }
  return p.count > before ? null : out;
}
const parameterValue = (rule: EffectParameterRule, selected: ReadonlyMap<string, EffectParameterValue>): EffectParameterValue | null => selected.has(rule.parameter) ? selected.get(rule.parameter)! : rule.default;
function deliveryInteraction(check: TargetingDeliveryCheck | null, resolution: ResolutionMode | null, policy: EffectRules["resolutionPolicy"]): EffectDeliveryInteraction {
  if (check === null) return "NONE";
  if (policy === "INHERIT_ABILITY") return "DELIVERY_THEN_INHERITED";
  if (resolution === "ATTACK_ROLL") return "SAME_ATTACK_ROLL";
  if (resolution === "SAVING_THROW") return "DELIVERY_THEN_SAVE";
  if (resolution === "AUTOMATIC") return "DELIVERY_THEN_AUTOMATIC";
  return "NONE";
}
function targetingDelivery(composition: AbilityComposition, bundle: ProwessDefinitionBundle, p: Problems): { ref: ProwessDefinitionRef; rule: TargetingDeliveryRule | null } | null {
  const envelope = findBundleDefinition(bundle, composition.targeting.definition); if (!envelope) return null;
  const payload = envelope.payload as Record<string, unknown>; const raw = own((own(payload, "rules") ?? {}) as Record<string, unknown>, "delivery");
  return { ref: composition.targeting.definition, rule: readTargetingDeliveryRule(raw, ["definitions", envelope.canonicalKey, "payload", "rules", "delivery"], p) };
}

/** RULES-WO2: a construction-time choice left open is an incomplete Effect (named problem), never a default. */
function choiceProblems(c: EffectCompiledOutputs["resolutionChoice"]): string[] {
  if (c === undefined || c === null) return [];
  if (c.chosen === null) return ["resolution.choice"];
  return c.chosen === "SAVING_THROW" && c.chosenSave === null ? ["resolution.save_choice"] : [];
}
/** RULES-WO2: the Damage Type Trait (EFFECT_SPECIFIC, rules.trait DAMAGE_TYPE) that converts this Effect's damage, if any. */
function damageConversion(composition: AbilityComposition, bundle: ProwessDefinitionBundle, componentKey: string, branch: "SPELL" | "MANEUVER", p: Problems): { traitKey: string; damageType: string } | null {
  const found: { traitKey: string; damageType: string }[] = [];
  for (const t of composition.traits) {
    if (t.appliesTo.componentKey !== componentKey) continue;
    const d = findBundleDefinition(bundle, t.definition); if (!d) continue;
    const tp = d.payload as Record<string, unknown>; const raw = own((own(tp, "rules") ?? {}) as Record<string, unknown>, "trait"); if (raw === undefined) continue;
    const rules = readTraitRules(raw, branch, own(tp, "scope") as TraitScope, ["definitions", d.canonicalKey, "payload", "rules", "trait"], p, d.schemaVersion); if (!rules) continue;
    for (const m of rules.modifications) {
      if (m.kind !== "DAMAGE_TYPE") continue;
      const q = rules.parameters.find((x) => x.parameter === m.parameter)!;
      const value = Object.hasOwn(t.parameters, m.parameter) ? (t.parameters as Record<string, unknown>)[m.parameter] : q.default;
      if (typeof value !== "string") { p.add(E.INVALID_EFFECT_RULES, ["composition", "traits", t.componentKey, "parameters", m.parameter], "the converting Trait names its Damage Type"); continue; }
      found.push({ traitKey: t.componentKey, damageType: value });
    }
  }
  if (found.length > 1) p.add(E.INVALID_EFFECT_RULES, ["composition", "traits"], "a Damage Effect has exactly one Damage Type: at most one Trait converts it (s836)");
  return found[0] ?? null;
}
/** RULES-WO2: the success / failure outcomes of a version-2 Damage Effect for its resolution, derived from its damage rule. */
function damageOutcomes(rule: EffectDamageRule, mode: ResolutionMode | null, damage: NonNullable<EffectCompiledOutputs["damage"]>): EffectOutcomeReading[] {
  const amounts = mode === null ? undefined : rule.outcomes[mode];
  if (amounts === undefined) return [];
  const op = (amount: string) => ({ kind: "DAMAGE" as const, data: { diceParameter: rule.diceParameter, dice: damage.dice, damageType: damage.damageType, amount, applied: false } as unknown as JsonObject });
  return [{ outcomeKey: "SUCCESS", operations: [op(amounts.SUCCESS)] }, { outcomeKey: "FAILURE", operations: [op(amounts.FAILURE)] }];
}

export function compileEffectUse(request: unknown, maneuverContext?: ManeuverCompilationContext): ProwessOutcome<ProwessEffectCompiledPlan> {
  const p = new Problems(); if (!checkRequestPlainData(request, p, C.NOT_PLAIN_DATA)) return finish(p, () => null as never);
  const r = readRecord(request, [], p, E.INVALID_EFFECT_RULES, REQUEST_FIELDS, REQUEST_REQUIRED); if (!r) return finish(p, () => null as never);
  const contractVersion = own(r, "contractVersion"); if (typeof contractVersion !== "number" || !SUPPORTED_PROWESS_COMPILATION_CONTRACT_VERSIONS.includes(contractVersion)) p.add(X.UNSUPPORTED_CONTRACT_VERSION, ["contractVersion"], `supported Prowess compilation contract versions: ${SUPPORTED_PROWESS_COMPILATION_CONTRACT_VERSIONS.join(", ")}`);
  const subjectKey = own(r, "subjectKey"), componentKey = own(r, "componentKey"); if (!isExactLabel(subjectKey)) p.add(E.INVALID_EFFECT_RULES, ["subjectKey"], "subjectKey is an exact label"); if (!isExactLabel(componentKey)) p.add(E.INVALID_EFFECT_RULES, ["componentKey"], "componentKey is an exact label");
  const ruleset = createRulesetContext(own(r, "ruleset")); const rawBundle = own(r, "definitions"); let bundle: ProwessDefinitionBundle | null = null;
  if (!ruleset.ok) p.add(E.INVALID_EFFECT_RULES, ["ruleset"], "an exact valid M4 RulesetContext is required");
  else if (!isPlainObject(rawBundle) && !isReleaseView(rawBundle)) p.add(E.INVALID_EFFECT_RULES, ["definitions"], "definitions is exact ProwessDefinitionBundle");
  else { const rebuilt = isReleaseView(rawBundle) ? bundleOfReleaseView(ruleset.value, rawBundle) : createBundleWithinCheckedRequest(own(r, "ruleset"), own(rawBundle, "definitions") ?? null, true); if (!rebuilt.ok) for (const problem of rebuilt.problems) p.list.push({ ...problem, path: `/definitions${problem.path}` }); else if (!bundleMatchesRuleset(rebuilt.value, ruleset.value)) p.add(X.BUNDLE_RULESET_MISMATCH, ["definitions"], "bundle belongs to another Ruleset"); else bundle = rebuilt.value; }
  const catalog = readKeywordCatalog(own(r, "keywords"), ["keywords"], p); if (p.count || !bundle || !catalog) return finish(p, () => null as never);
  const compositionOut = validateAbilityComposition(own(r, "composition"), { bundle, context: maneuverContext }); if (!compositionOut.ok) for (const problem of compositionOut.problems) p.list.push({ ...problem, path: `/composition${problem.path}` }); if (!compositionOut.ok || p.count) return finish(p, () => null as never);
  const composition = compositionOut.value; const effectUse = composition.effects.find((x) => x.componentKey === componentKey); if (!effectUse) { p.add(E.INVALID_EFFECT_RULES, ["componentKey"], "componentKey names one Effect use"); return finish(p, () => null as never); }
  const envelope = findBundleDefinition(bundle, effectUse.definition); if (!envelope || (envelope.definitionKind !== "SPELL_EFFECT" && envelope.definitionKind !== "MANEUVER_EFFECT")) { p.add(E.INVALID_EFFECT_RULES, ["componentKey"], "exact Effect Definition required"); return finish(p, () => null as never); }
  const branch = envelope.definitionKind === "SPELL_EFFECT" ? "SPELL" : "MANEUVER"; const payload = envelope.payload as unknown as EffectDefinitionPayload; const rawEffectRules = own((payload.rules ?? {}) as Record<string, unknown>, "effect");
  if (rawEffectRules === undefined) { p.add(E.EFFECT_RULE_MISSING, ["definitions", envelope.canonicalKey, "payload", "rules", "effect"], "executable rules.effect contract required"); return finish(p, () => null as never); }
  const eAt = ["definitions", envelope.canonicalKey, "payload"]; const effectRules = readEffectRules(rawEffectRules, payload.effectFamily, branch, payload.resolution, [...eAt, "rules", "effect"], p, envelope.schemaVersion); const costs = effectRules ? readEffectCosts(payload.costContributions, effectRules, [...eAt, "costContributions"], p) : null; const outcomes = effectRules?.damage ? [] : readEffectOutcomes(payload.outcomes, [...eAt, "outcomes"], p);
  if (!effectRules || !costs || p.count) return finish(p, () => null as never);
  const params = readEffectParameters(effectUse.parameters as Record<string, unknown>, effectRules, effectUse.componentKey, p); const delivery = targetingDelivery(composition, bundle, p); if (!params || !delivery || p.count) return finish(p, () => null as never);
  // RULES-WO2 (checkpoint 18): an Effect priced per round reads the Spell's Rounds Duration count, never its own choice.
  const roundsBinding = effectRules.durationRounds ?? null;
  if (roundsBinding !== null) {
    if (params.has(roundsBinding.parameter)) { p.add(E.INVALID_EFFECT_RULES, ["composition", "effects", effectUse.componentKey, "parameters", roundsBinding.parameter], `${roundsBinding.parameter} is set by the Spell's Rounds Duration, not chosen on the Effect`); return finish(p, () => null as never); }
    const d = composition.duration === null ? null : findBundleDefinition(bundle, composition.duration.definition);
    const rounds = d !== null && own(d.payload as Record<string, unknown>, "durationConcept") === "ROUNDS" ? own(composition.duration!.parameters as Record<string, unknown>, "rounds") : undefined;
    if (typeof rounds === "number" && Number.isSafeInteger(rounds) && rounds >= 1) params.set(roundsBinding.parameter, rounds);
    // RULES-WO2 (checkpoint 19, W2-G25): a duration-tiered Effect priced per round under Rounds holds one (unpriced) round
    // under any other Duration it allows; Effects without a Duration tier read exactly as at checkpoint 18.
    else if (effectRules.durationTier !== undefined && d !== null) { const concept = own(d.payload as Record<string, unknown>, "durationConcept"); if (typeof concept === "string" && concept !== "ROUNDS" && effectRules.duration.allowed.includes(concept as never)) params.set(roundsBinding.parameter, 1); }
  }
  // RULES-WO2 (checkpoint 19, W2-G25): a duration-priced Effect reads its price tier from the Spell's Duration, never a choice.
  const tierBinding = effectRules.durationTier ?? null;
  if (tierBinding !== null) {
    if (params.has(tierBinding.parameter)) { p.add(E.INVALID_EFFECT_RULES, ["composition", "effects", effectUse.componentKey, "parameters", tierBinding.parameter], `${tierBinding.parameter} is set by the Spell's Duration, not chosen on the Effect`); return finish(p, () => null as never); }
    const d = composition.duration === null ? null : findBundleDefinition(bundle, composition.duration.definition);
    const concept = d === null ? undefined : own(d.payload as Record<string, unknown>, "durationConcept");
    if (typeof concept === "string" && effectRules.duration.allowed.includes(concept as never)) params.set(tierBinding.parameter, concept);
  }
  // RULES-WO2 (version 2): the resolution and Save chosen at construction; the governed damage type and its outcomes.
  const choice = effectRules.resolutionChoice;
  // RULES-WO2 (checkpoint 18): a Saving Throw Effect whose Save is chosen when the Spell is built (no mode choice).
  const saveOnly = effectRules.saveChoice ?? null;
  const chosenMode = choice === null ? null : ((params.get(choice.parameter) ?? null) as ResolutionMode | null);
  const chosenSave = saveOnly !== null ? ((params.get(saveOnly.parameter) ?? null) as ProwessStat | null) : choice === null || chosenMode !== "SAVING_THROW" ? null : ((params.get(choice.save.parameter) ?? null) as ProwessStat | null);
  const resolutionMode: ResolutionMode | null = choice === null ? (payload.resolution?.mode ?? null) : chosenMode;
  const attackType = choice === null ? effectRules.attackType : chosenMode === "ATTACK_ROLL" ? choice.attack.attackType : null;
  const saveProfile: EffectRules["saveProfile"] = saveOnly !== null ? (chosenSave === null ? { validSaves: saveOnly.validSaves, selectionPolicy: "CONSTRUCTION_CHOICE" } : { validSaves: [chosenSave], selectionPolicy: "FIXED" }) : choice === null ? effectRules.saveProfile : chosenMode !== "SAVING_THROW" ? null : chosenSave === null ? { validSaves: choice.save.validSaves, selectionPolicy: "CONSTRUCTION_CHOICE" } : { validSaves: [chosenSave], selectionPolicy: "FIXED" };
  const conversion = effectRules.damage === null ? null : damageConversion(composition, bundle, effectUse.componentKey, branch, p);
  if (conversion !== null && !(DAMAGE_TYPES as readonly string[]).includes(conversion.damageType)) p.add(E.INVALID_EFFECT_RULES, ["composition", "traits", conversion.traitKey], `a converted Damage Type is one of the shared Damage Types (${DAMAGE_TYPES.join(", ")})`);
  if (p.count) return finish(p, () => null as never);
  const constructionOptions = own(r, "constructionOptions"); const accessGrants = own(r, "accessGrants");
  const construction = evaluateAbilityConstruction({ contractVersion: PROWESS_COMPILATION_CONTRACT_VERSION, subjectKey: `${String(subjectKey)}.construction`, composition, definitions: bundle, ruleset: own(r, "ruleset"), character: own(r, "character"), keywords: own(r, "keywords"), signature: own(r, "signature"), ...(constructionOptions === undefined ? {} : { options: constructionOptions }), ...(accessGrants === undefined ? {} : { accessGrants }) }, maneuverContext);
  if (!construction.ok) for (const problem of construction.problems) p.list.push({ ...problem, path: `/construction${problem.path}` }); if (!construction.ok || p.count) return finish(p, () => null as never); const constructionResult = construction.value;
  const character = own(r, "character") as EffectCharacterContext; const stat = (s: ProwessStat): number | null => { const v = character.stats[s]; if (!Number.isSafeInteger(v) || (v as number) < 0) { p.add(E.INVALID_EFFECT_RULES, ["character", "stats", s], `valid ${s} required`); return null; } return v as number; };
  // RULES-WO2 (checkpoint 19, W2-G25): Rank Value is the caster's current rank on the chosen Authority (Arcana under Arcane
  // Authority, the governing Affinity under Affinity Authority) — "Use the Rank that qualified the spell" (s896) — never the
  // Effect's minimum access rank. A rank the table does not price, or a non-Spell path, fails closed.
  const authorityRank = (values: Readonly<Record<string, number>>, what: string): number | null => { const a = constructionResult.access; const v = a.path === "MARTIAL" ? undefined : values[a.rank]; if (typeof v !== "number") { p.add(E.INVALID_EFFECT_RULES, ["composition", "effects", effectUse.componentKey], `${what} needs a Spell Authority rank of Trained, Expert or Master`); return null; } return v; };
  const fragments: CompilationFragment[] = []; const components = new Map<string, ProwessDefinitionRef[]>([[effectUse.componentKey, [effectUse.definition]]]); const emit = (f: CompilationFragment) => { fragments.push(f); return f.fragmentKey; };
  const effectProv: RuleProvenance = { entityId: envelope.entityId, entityVersionId: envelope.entityVersionId, canonicalKey: envelope.canonicalKey, rulesetId: bundle.rulesetProvenance.rulesetId, manifestId: bundle.rulesetProvenance.manifestId } as RuleProvenance;
  const parameterRules: { ruleKey: string; stepKey: string }[] = [];
  const requirement = (ruleKey: string, parameter: string, value: number, operator: ">=" | "<=", expected: number) => { const factKey = `effect.parameter.${effectUse.componentKey}.${parameter}`; const fragmentKey = emit({ fragmentKey: ruleKey, order: 100, operation: "REQUIREMENT", input: { requirement: { kind: "NUMERIC_COMPARE", factKey, operator, expected, provenance: provenanceJson(effectProv) }, facts: { ...emptyFacts(), numeric: [{ key: factKey, value, provenance: null }] } }, bindings: [], role: "effect-parameter-bound", componentKeys: [effectUse.componentKey], definitions: [effectUse.definition] }); parameterRules.push({ ruleKey, stepKey: fragmentKey }); };
  for (const q of effectRules.parameters) { const value = parameterValue(q, params); if (q.kind === "COUNT" && typeof value === "number") { if (q.minimum !== null) requirement(`parameter.${q.parameter}.minimum`, q.parameter, value, ">=", q.minimum); if (q.maximum?.kind === "FIXED") requirement(`parameter.${q.parameter}.maximum`, q.parameter, value, "<=", q.maximum.value); if (q.maximum?.kind === "STAT") { const max = stat(q.maximum.stat); if (max !== null) requirement(`parameter.${q.parameter}.maximum`, q.parameter, value, "<=", max); } if (q.maximum?.kind === "AUTHORITY_RANK") { const max = authorityRank(q.maximum.values, `parameter ${q.parameter}`); if (max !== null) requirement(`parameter.${q.parameter}.maximum`, q.parameter, value, "<=", max); } } }
  // RULES-WO2 W2-G28 (checkpoint 22): construction rules relating two choices of one Effect, and a Duration tier's Stat
  // requirement — each an M4 requirement step, so a build that breaks one is shown as invalid with its reason.
  const setRequirement = (ruleKey: string, node: Record<string, unknown>, sets: Array<{ key: string; members: string[] }>) => { const fragmentKey = emit({ fragmentKey: ruleKey, order: 100, operation: "REQUIREMENT", input: { requirement: node as JsonObject, facts: { ...emptyFacts(), sets: sets.map((s) => ({ ...s, provenance: null })) } }, bindings: [], role: "effect-parameter-bound", componentKeys: [effectUse.componentKey], definitions: [effectUse.definition] }); parameterRules.push({ ruleKey, stepKey: fragmentKey }); };
  if (saveOnly?.distinctFrom !== undefined && chosenSave !== null) { const other = params.get(saveOnly.distinctFrom); if (typeof other === "string") { const factKey = `effect.parameter.${effectUse.componentKey}.${saveOnly.distinctFrom}`; setRequirement(`parameter.${saveOnly.parameter}.distinct_from.${saveOnly.distinctFrom}`, { kind: "NONE", provenance: provenanceJson(effectProv), children: [{ kind: "SET_CONTAINS", factKey, member: chosenSave, provenance: provenanceJson(effectProv) }] }, [{ key: factKey, members: [other] }]); } }
  if (saveOnly?.byParameter !== undefined && chosenSave !== null) { const by = saveOnly.byParameter; const value = params.get(by.parameter); const allowed = typeof value === "string" ? by.saves[value] : undefined; if (allowed !== undefined) { const factKey = `effect.parameter.${effectUse.componentKey}.${saveOnly.parameter}.valid_for.${by.parameter}`; setRequirement(`parameter.${saveOnly.parameter}.valid_for.${by.parameter}`, { kind: "SET_CONTAINS", factKey, member: chosenSave, provenance: provenanceJson(effectProv) }, [{ key: factKey, members: [...allowed] }]); } }
  if (tierBinding?.requirements !== undefined) { const tier = params.get(tierBinding.parameter); const need = typeof tier === "string" ? tierBinding.requirements[tier] : undefined; if (need !== undefined) { const have = stat(need.stat); if (have !== null) { const factKey = `effect.duration_tier.${effectUse.componentKey}.${need.stat}`; const fragmentKey = emit({ fragmentKey: `duration_tier.${String(tier)}.${need.stat}.minimum`, order: 100, operation: "REQUIREMENT", input: { requirement: { kind: "NUMERIC_COMPARE", factKey, operator: ">=", expected: need.minimum, provenance: provenanceJson(effectProv) }, facts: { ...emptyFacts(), numeric: [{ key: factKey, value: have, provenance: null }] } }, bindings: [], role: "effect-parameter-bound", componentKeys: [effectUse.componentKey], definitions: [effectUse.definition] }); parameterRules.push({ ruleKey: `duration_tier.${String(tier)}.${need.stat}.minimum`, stepKey: fragmentKey }); } } }
  if (p.count) return finish(p, () => null as never);
  const compiledFormulas: EffectCompiledFormula[] = [];
  for (const f of effectRules.formulas) { const variables: Record<string, number> = {}; for (const v of f.variables) { if (v.source.kind === "STAT") { const x = stat(v.source.stat); if (x !== null) variables[v.variable] = x; } else if (v.source.kind === "PARAMETER") { const parameter = v.source.parameter; const q = effectRules.parameters.find((x) => x.parameter === parameter)!; const x = parameterValue(q, params); if (typeof x !== "number") p.add(E.INVALID_EFFECT_RULES, ["composition", "effects", effectUse.componentKey, "parameters", parameter], `numeric ${parameter} required`); else variables[v.variable] = x; } else if (v.source.kind === "AUTHORITY_RANK") { const x = authorityRank(v.source.values, `formula ${f.formulaKey}`); if (x !== null) variables[v.variable] = x; } else { const x = constructionResult.access.martialRankValue; if (x === null) p.add(E.INVALID_EFFECT_RULES, ["composition", "effects", effectUse.componentKey], `Martial Rank Value required by ${f.formulaKey}`); else variables[v.variable] = x; } } if (p.count) continue; const k = emit({ fragmentKey: `formula.${f.formulaKey}`, order: 200, operation: "FORMULA", input: { program: { expression: f.expression, rounding: f.rounding, ...(f.minimum === null ? {} : { minimum: f.minimum }), ...(f.unit === null ? {} : { unit: f.unit }), provenance: provenanceJson(effectProv) }, variables }, bindings: [], role: "effect-scaling-formula", componentKeys: [effectUse.componentKey], definitions: [effectUse.definition] }); compiledFormulas.push({ formulaKey: f.formulaKey, stepKey: k, unit: f.unit, ...(f.variables.some((v) => v.source.kind === "AUTHORITY_RANK") ? { authorityRank: true as const } : {}) }); }
  let keywordsStepKey: string | null = null; const effectKeywords = conversion === null ? payload.keywords : payload.keywords.filter((k) => k !== effectRules.damage!.damageType.keyword); if (effectKeywords.length) { const contributions: JsonObject[] = []; for (const canonicalKey of effectKeywords) { const ref = keywordReference(catalog, canonicalKey); if (!ref) p.add(E.INVALID_EFFECT_RULES, [...eAt, "keywords"], `${canonicalKey} must resolve by exact Keyword identity`); else contributions.push({ keyword: { keywordId: ref.keywordId, canonicalKey: ref.canonicalKey, categoryId: ref.categoryId }, source: { sourceType: KEYWORD_SOURCE_TYPE, sourceKey: effectUse.componentKey, sourceId: envelope.entityVersionId, provenance: provenanceJson(effectProv) }, ordinal: 0 }); } if (!p.count) keywordsStepKey = emit({ fragmentKey: "keywords", order: 300, operation: "KEYWORD", input: { contributions }, bindings: [], role: "effect-keywords", componentKeys: [effectUse.componentKey], definitions: [effectUse.definition] }); }
  if (p.count) return finish(p, () => null as never);
  const targetingAllow = ((payload.compatibility ?? []) as readonly CompatibilityRule[]).filter((q) => q.relation === "TARGETING").flatMap((q) => q.allow).filter((v, i, a) => a.indexOf(v) === i).sort(); const selected = (q: EffectParameterRule) => parameterValue(q, params); const costContributions = costs.map((c) => ({ ...c, selected: "parameter" in c ? selected(effectRules.parameters.find((q) => q.parameter === c.parameter)!) : null })); const interaction = deliveryInteraction(delivery.rule?.check ?? null, resolutionMode, effectRules.resolutionPolicy);
  const diceRule = effectRules.damage === null ? null : effectRules.parameters.find((q) => q.parameter === effectRules.damage!.diceParameter)!;
  const diceValue = diceRule === null ? null : parameterValue(diceRule, params);
  const damage: EffectCompiledOutputs["damage"] = effectRules.damage === null ? null : { dice: typeof diceValue === "number" ? diceValue : null, damageType: conversion?.damageType ?? effectRules.damage.damageType.default, keyword: conversion === null ? effectRules.damage.damageType.keyword : null, convertedBy: conversion?.traitKey ?? null, outcomes: effectRules.damage.outcomes };
  const effectOutcomes = effectRules.damage === null ? outcomes : damageOutcomes(effectRules.damage, resolutionMode, damage!);
  const assembled = assembleFragments({ subjectKind: SUBJECT_KIND, subjectKey: subjectKey as string, components, bundle, fragments }, p); if (p.count) return finish(p, () => null as never); const step = (k: string | null) => k === null ? null : compiledStepKey(SUBJECT_KIND, subjectKey as string, k);
  const outputs: EffectCompiledOutputs = { abilityKind: composition.abilityKind, effect: { componentKey: effectUse.componentKey, definition: effectUse.definition, definitionKind: envelope.definitionKind, family: payload.effectFamily, subfamily: effectRules.effectSubfamily }, resolutionPolicy: effectRules.resolutionPolicy, resolution: resolutionMode, attackType, saveProfile, targetingCompatibility: targetingAllow, targetCategories: effectRules.targetCategories, deliveryCheck: delivery.rule?.check ?? null, deliveryInteraction: interaction, parameters: effectRules.parameters.map((q) => ({ parameter: q.parameter, value: selected(q), explicit: params.has(q.parameter) })), parameterRules: parameterRules.map((q) => ({ ...q, stepKey: step(q.stepKey)! })), formulas: compiledFormulas.map((f) => ({ ...f, stepKey: step(f.stepKey)! })), costContributions, outcomes: effectOutcomes, duration: effectRules.duration, targetingConversion: effectRules.targetingConversion, restrictions: effectRules.restrictions, keywordsStepKey: step(keywordsStepKey), ...(choice === null ? {} : { resolutionChoice: { parameter: choice.parameter, chosen: chosenMode, savingThrowParameter: choice.save.parameter, chosenSave, validSaves: choice.save.validSaves } }), ...(saveOnly === null ? {} : { resolutionChoice: { parameter: null, chosen: "SAVING_THROW" as const, savingThrowParameter: saveOnly.parameter, chosenSave, validSaves: saveOnly.validSaves } }), ...(damage === null || damage === undefined ? {} : { damage }), construction: { valid: constructionResult.valid, access: constructionResult.access, prerequisites: constructionResult.prerequisites.filter((x) => x.componentKey === effectUse.componentKey), affinityAccess: constructionResult.affinityAccess.filter((x) => x.componentKey === effectUse.componentKey), stacking: constructionResult.stacking.filter((x) => x.componentKey === effectUse.componentKey) } };
  return finish(p, () => deepFreeze({ contractVersion: PROWESS_COMPILATION_CONTRACT_VERSION, subject: { kind: SUBJECT_KIND, subjectKey: subjectKey as string, abilityKind: composition.abilityKind, compositionKey: composition.compositionKey, componentKey: effectUse.componentKey }, rulesetProvenance: bundle.rulesetProvenance, evaluationPlan: { steps: assembled.steps, primaryStepKey: null, validationStepKey: null, explanationStepKey: null }, sourceMap: { entries: assembled.entries }, outputs }) as ProwessEffectCompiledPlan);
}

export function readEffectRun(input: { readonly plan: ProwessEffectCompiledPlan; readonly run: unknown; readonly targeting: AbilityTargetingResult }): ProwessOutcome<EffectUseResult> {
  const p = new Problems(); if (!checkPlainData(input.run, ["run"], p, C.NOT_PLAIN_DATA)) return finish(p, () => null as never); const steps = isPlainObject(input.run) ? own(input.run, "steps") : undefined; if (!Array.isArray(steps)) { p.add(E.INVALID_EFFECT_RULES, ["run"], "EvaluationRun steps required"); return finish(p, () => null as never); }
  const planned = new Set(input.plan.evaluationPlan.steps.map((s) => s.stepKey)), ran = new Set(steps.map((s) => isPlainObject(s) ? own(s, "stepKey") : null)); if (planned.size !== ran.size || ![...planned].every((k) => ran.has(k))) { p.add(E.INVALID_EFFECT_RULES, ["run", "steps"], "run evaluates exactly this Effect plan"); return finish(p, () => null as never); }
  const data = (stepKey: string): Record<string, unknown> | null => { const s = steps.find((x) => isPlainObject(x) && own(x, "stepKey") === stepKey) as Record<string, unknown> | undefined; const response = s ? own(s, "response") : undefined; const d = isPlainObject(response) && own(response, "success") === true ? own(response, "data") : undefined; if (!s || own(s, "executionStatus") !== "EXECUTED" || !isPlainObject(d)) { p.add(E.INVALID_EFFECT_RULES, ["run", "steps"], `step ${stepKey} did not execute successfully`); return null; } return d; };
  const rules = input.plan.outputs.parameterRules.map((q) => { const d = data(q.stepKey); return { ruleKey: q.ruleKey, satisfied: d !== null && own(d, "satisfied") === true, outcome: ((d ? own(d, "outcome") : null) ?? {}) as JsonObject }; });
  const formulaValues = input.plan.outputs.formulas.map((f) => { const d = data(f.stepKey), v = d ? own(d, "finalValue") : undefined; if (typeof v !== "number" || !Number.isFinite(v)) p.add(E.INVALID_EFFECT_RULES, ["run", "steps"], `formula ${f.formulaKey} missing finite result`); return { formulaKey: f.formulaKey, value: typeof v === "number" ? v : Number.NaN, unit: f.unit }; });
  const rankScaled = input.plan.outputs.formulas.flatMap((f, i) => (f.authorityRank ? [{ formulaKey: f.formulaKey, value: formulaValues[i]!.value }] : []));
  const keywordData = input.plan.outputs.keywordsStepKey === null ? null : data(input.plan.outputs.keywordsStepKey); const keywords = ((keywordData ? own(keywordData, "keywords") ?? [] : []) as { keyword: { keywordId: string; canonicalKey: string }; contributors?: JsonObject[] }[]).map((k) => ({ keywordId: k.keyword.keywordId, canonicalKey: k.keyword.canonicalKey, sources: [...(k.contributors ?? [])] })); if (p.count) return finish(p, () => null as never);
  const c = input.plan.outputs.construction; const prerequisites = c.prerequisites.map((x) => ({ ruleKey: x.ruleKey, satisfied: x.satisfied })); const affinity = c.affinityAccess.every((x) => x.satisfied), stacking = c.stacking.every((x) => x.satisfied), accessSatisfied = c.access.satisfied && prerequisites.every((x) => x.satisfied) && affinity && stacking; const target = input.targeting.compatibility.find((x) => x.componentKey === input.plan.subject.componentKey); const targetingStatus = target?.status ?? "NOT_DECLARED"; const targetingSatisfied = targetingStatus === "COMPATIBLE" || targetingStatus === "MODIFIED_BY_EXPLICIT_RULE"; const valid = rules.every((x) => x.satisfied) && accessSatisfied && c.valid && targetingSatisfied && input.targeting.valid && choiceProblems(input.plan.outputs.resolutionChoice).length === 0;
  const problems = [...rules.filter((x) => !x.satisfied).map((x) => x.ruleKey), ...(!accessSatisfied ? ["access"] : []), ...(!c.valid ? ["construction"] : []), ...(!targetingSatisfied ? ["targeting.compatibility"] : []), ...(!input.targeting.valid ? ["targeting"] : []), ...choiceProblems(input.plan.outputs.resolutionChoice)];
  return finish(p, () => deepFreeze({ abilityKind: input.plan.outputs.abilityKind, compositionKey: input.plan.subject.compositionKey, componentKey: input.plan.subject.componentKey, status: valid ? "VALID" : "INVALID", valid, effect: input.plan.outputs.effect, resolutionPolicy: input.plan.outputs.resolutionPolicy, resolution: input.plan.outputs.resolution, attackType: input.plan.outputs.attackType, validSaves: input.plan.outputs.saveProfile?.validSaves ?? [], saveSelectionPolicy: input.plan.outputs.saveProfile?.selectionPolicy ?? null, targetingCompatibility: input.plan.outputs.targetingCompatibility, targetingStatus, access: { satisfied: accessSatisfied, constructionValid: c.valid, prerequisites, affinity, stacking }, delivery: { check: input.plan.outputs.deliveryCheck, interaction: input.plan.outputs.deliveryInteraction, effectResolution: input.plan.outputs.resolution }, parameters: input.plan.outputs.parameters, formulaValues, costContributions: input.plan.outputs.costContributions, outcomes: input.plan.outputs.outcomes, duration: input.plan.outputs.duration, targetingConversion: input.plan.outputs.targetingConversion, restrictions: input.plan.outputs.restrictions, ...(input.plan.outputs.resolutionChoice ? { resolutionChoice: input.plan.outputs.resolutionChoice } : {}), ...(input.plan.outputs.damage ? { damage: input.plan.outputs.damage } : {}), ...(rankScaled.length === 0 ? {} : { rankScaled }), keywords, rules, problems, provenance: { ruleset: input.plan.rulesetProvenance, effect: input.plan.outputs.effect.definition, targeting: input.targeting.targeting.definition } }) as EffectUseResult);
}

export function validateEffectUse(request: unknown): ProwessOutcome<EffectUseResult> {
  const plan = compileEffectUse(request); if (!plan.ok) return plan as ProwessOutcome<never>; const raw = request as Record<string, unknown>;
  const targetingModifiers = own(raw, "targetingModifiers");
  const character = own(raw, "character") as EffectCharacterContext;
  const targetingCharacter = { stats: character.stats, skillRanks: character.skillRanks };
  const targeting = evaluateAbilityTargeting({ contractVersion: PROWESS_COMPILATION_CONTRACT_VERSION, subjectKey: `${String(own(raw, "subjectKey"))}.targeting`, composition: own(raw, "composition"), definitions: own(raw, "definitions"), ruleset: own(raw, "ruleset"), character: targetingCharacter, keywords: own(raw, "keywords"), ...(targetingModifiers === undefined ? {} : { targetingModifiers }) }); if (!targeting.ok) return targeting as ProwessOutcome<never>;
  const response = orchestrateRulesEvaluation({ evaluationKey: `effect.${plan.value.subject.subjectKey}.${plan.value.subject.componentKey}`, contexts: { ruleset: own(raw, "ruleset") }, plan: plan.value.evaluationPlan }); if (!response.success || response.data === null) { const p = new Problems(); p.add(E.INVALID_EFFECT_RULES, ["run"], `M4 could not evaluate Effect plan: ${JSON.stringify(response.errors)}`); return finish(p, () => null as never); }
  return readEffectRun({ plan: plan.value, run: response.data as unknown as EvaluationRun, targeting: targeting.value });
}
