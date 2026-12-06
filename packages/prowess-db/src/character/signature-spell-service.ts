import { signatureManeuverRoster, type SignatureManeuverEntry } from "./signature-maneuver-service.js";
import { CHARACTER_ERROR_CODES } from "@prowess/model";
import {
  buildSignatureSpellCatalog,
  emptySignatureSpellDraft,
  evaluateCharacterSignatureSpell,
  readSignatureSpellDraft,
  signatureSpellComponentRefs,
  summarizeSignatureSpell,
  type CharacterSpellSubject,
  type ProwessDefinitionRef,
  type SignatureSpellCatalog,
  type SignatureSpellDraft,
  type SignatureSpellState,
  type SignatureSpellSummary,
} from "@prowess/game";
import { isUuid } from "../ruleset-release/repository.js";
import { fail, namesOf, releaseSummary, type CharacterReleaseSummary } from "./service.js";
import {
  finalizeSignatureSpell,
  insertSignatureSpellDraft,
  retireSignatureSpell,
  selectSignatureAbilities,
  startSignatureSpellRebuild,
  writeSignatureSpellDraft,
  type FinalizeOutcome,
  type SignatureAbilityStatus,
  type SpellWriteOutcome,
  type StoredSignatureAbility,
} from "./signature-spell-repository.js";

/**
 * Character Signature Spell service (PAS-10 M6-WO7). Orchestration and persistence only:
 *
 *   Character + exact Release → the ONE mechanical profile (M6-WO4) → the persisted selections (strict reader)
 *   → @prowess/game evaluateCharacterSignatureSpell (the M5 construction, cost and chain compilers) → views
 *
 * Nothing here computes a rule. Every read re-evaluates the stored selections against the Character's exact Release —
 * a stored value is never trusted (§78, §119). The client submits only selections, versions and prose; never a cost,
 * capacity, discount, Signature availability, Sustain or Concentration (§121). Character Spells are never Compendium
 * canon: no Entity, EntityVersion, ChangeSet or Release is created or changed (§6–§7).
 */

export { loadSignatureContext as loadSpellContext } from "./signature-context.js";
import { skillSpellCostReductionsFor } from "@prowess/game";
import { noSlotMessage, signatureCapacityViewNamed, signatureUseOf, type SignatureCapacityView } from "./signature-capacity.js";
import { loadSignatureContext as loadSpellContext, type SignatureContext as SpellContext } from "./signature-context.js";
export type { SignatureContext as SpellContext } from "./signature-context.js";
import type { SheetRequest } from "./sheet-request.js";

const subjectOf = (ctx: SpellContext, ability: StoredSignatureAbility | null, revisionNumber: number | null): CharacterSpellSubject => ({ kind: "CHARACTER_SIGNATURE_SPELL", characterId: ctx.c.id, signatureAbilityId: ability?.id ?? null, revisionNumber });
/** RULES-WO2 (W2-G14): how the Spell `id` uses capacity beside the other active Abilities (shared allocation). */
const useOf = (ctx: SpellContext, all: readonly StoredSignatureAbility[], id: string) => signatureUseOf(ctx, all, id, "SPELL");

/** Reads a stored payload strictly; a payload that no longer reads is reported, never coerced. */
function storedDraft(raw: unknown): SignatureSpellDraft | null {
  const out = readSignatureSpellDraft(raw);
  return out.ok ? out.value : null;
}

/** `use`: the shared slots the other Abilities use (a number, DEFAULT candidate) or the W2-G14 allocation's request input. */
export function evaluateStored(ctx: SpellContext, draft: SignatureSpellDraft, use: number | ReturnType<typeof signatureUseOf>, subject: CharacterSpellSubject): SignatureSpellSummary {
  const { usedSlots, signatureCandidate } = typeof use === "number" ? { usedSlots: use, signatureCandidate: undefined } : use;
  return summarizeSignatureSpell(evaluateCharacterSignatureSpell({ bundle: ctx.release?.() ?? ctx.bundle, ruleset: ctx.ruleset, profile: ctx.profile, keywords: ctx.keywords, draft, usedSlots, ...(signatureCandidate === undefined ? {} : { signatureCandidate }), subject }));
}

export interface SignatureSpellEntry {
  readonly id: string;
  readonly abilityKind: "SPELL";
  readonly status: SignatureAbilityStatus;
  readonly lockVersion: number;
  readonly createdAt: Date;
  readonly retiredAt: Date | null;
  readonly current: { readonly revisionId: string; readonly revisionNumber: number; readonly createdAt: Date; readonly draft: SignatureSpellDraft | null; readonly evaluation: SignatureSpellSummary | null } | null;
  readonly draft: { readonly draft: SignatureSpellDraft | null; readonly evaluation: SignatureSpellSummary | null } | null;
  /** Presentation state of what the Character uses (the current revision), else of the draft. */
  readonly state: SignatureSpellState | "UNREADABLE";
}

function entryOf(ctx: SpellContext, a: StoredSignatureAbility, all: readonly StoredSignatureAbility[]): SignatureSpellEntry {
  const used = useOf(ctx, all, a.id);
  const rev = a.revisions.find((r) => r.id === a.currentRevisionId) ?? null;
  const currentDraft = rev === null ? null : storedDraft(rev.payload);
  const working = a.draftPayload === null ? null : storedDraft(a.draftPayload);
  const current = rev === null ? null : { revisionId: rev.id, revisionNumber: rev.revisionNumber, createdAt: rev.createdAt, draft: currentDraft, evaluation: currentDraft === null ? null : evaluateStored(ctx, currentDraft, used, subjectOf(ctx, a, rev.revisionNumber)) };
  const draft = a.draftPayload === null ? null : { draft: working, evaluation: working === null ? null : evaluateStored(ctx, working, used, subjectOf(ctx, a, null)) };
  const shown = current ?? draft;
  return { id: a.id, abilityKind: "SPELL", status: a.status, lockVersion: a.lockVersion, createdAt: a.createdAt, retiredAt: a.retiredAt, current, draft, state: shown === null || shown.evaluation === null ? "UNREADABLE" : shown.evaluation.state };
}

export interface CharacterAbilitiesView {
  readonly character: { readonly id: string; readonly name: string; readonly level: number; readonly lockVersion: number };
  readonly release: CharacterReleaseSummary;
  /** Signature capacity (the M5 / WO2 statistic on the profile) and the finalized Abilities using it (§15–§18). */
  readonly signature: SignatureCapacityView;
  readonly spells: readonly SignatureSpellEntry[];
  readonly maneuvers: readonly SignatureManeuverEntry[];
  readonly names: Readonly<Record<string, string>>;
}

async function namesFor(ctx: SpellContext, drafts: readonly (SignatureSpellDraft | null)[], extra: readonly ProwessDefinitionRef[] = []): Promise<Record<string, string>> {
  // RULES-WO2 (W2-G17): the Skill benefits behind a spell-cost reduction row are named too.
  const reductions = drafts.flatMap((d) => (d === null ? [] : skillSpellCostReductionsFor({ bundle: ctx.bundle, profile: ctx.profile, effects: d.effects.map((u) => ({ componentKey: u.componentKey, definition: u.definition })) }).map((r) => r.benefit)));
  return { ...(await namesOf([...drafts.flatMap((d) => (d === null ? [] : signatureSpellComponentRefs(d))), ...extra, ...reductions])), ...(await statNamesOf(ctx)) };
}
/**
 * RULES-WO2: the display names of the Release's own STAT Definitions, keyed `stat:<STAT>` (for example `stat:AGI` →
 * "Agility"), so a chosen Saving Throw reads in the Release's words. Keys are distinct from the EntityVersion ids.
 */
async function statNamesOf(ctx: SpellContext): Promise<Record<string, string>> {
  const stats = ctx.bundle.definitions.filter((d) => d.definitionKind === "STAT");
  const names = await namesOf(stats.map((d) => ({ entityId: d.entityId, entityVersionId: d.entityVersionId, canonicalKey: d.canonicalKey, definitionKind: d.definitionKind, systemFamily: d.systemFamily }) as ProwessDefinitionRef));
  return Object.fromEntries(stats.flatMap((d) => { const stat = (d.payload as { stat?: unknown }).stat; const name = names[d.entityVersionId]; return typeof stat === "string" && name ? [[`stat:${stat}`, name]] : []; }));
}

export async function getCharacterAbilities(characterId: string): Promise<CharacterAbilitiesView> {
  const ctx = await loadSpellContext(characterId);
  const all = await selectSignatureAbilities(ctx.c.id);
  const spells = all.filter(a => a.abilityKind === "SPELL").map((a) => entryOf(ctx, a, all));
  return {
    character: { id: ctx.c.id, name: ctx.c.name, level: ctx.c.level, lockVersion: ctx.c.lockVersion },
    release: await releaseSummary(ctx.c.rulesetReleaseId),
    signature: await signatureCapacityViewNamed(ctx, all),
    spells,
    maneuvers: await signatureManeuverRoster(ctx.c.id, all),
    names: await namesFor(ctx, spells.flatMap((s) => [s.current?.draft ?? null, s.draft?.draft ?? null])),
  };
}

/** One compact Signature Spell line for the Character Sheet's Actions (§94–§95, §134): the CURRENT revision only. */
export interface SheetSignatureSpell {
  readonly id: string;
  readonly name: string;
  readonly revisionNumber: number;
  readonly state: SignatureSpellState;
  readonly finalApCost: number | null;
  readonly finalMpCost: number | null;
  readonly targeting: ProwessDefinitionRef | null;
  readonly range: NonNullable<SignatureSpellSummary["targeting"]>["range"] | null;
  readonly effectFamilies: readonly string[];
  readonly keywords: readonly string[];
  readonly duration: ProwessDefinitionRef | null;
  readonly deferred: SignatureSpellSummary["runtime"]["deferred"];
}

/**
 * The finalized, active Signature Spells for the Character Sheet (M6-WO7 §94). A Character with no Signature Ability
 * row never loads the Spell context, so the M6-WO5 / WO6 sheet is unchanged for it.
 */
export async function signatureSpellsForSheet(characterId: string, request?: SheetRequest): Promise<{ readonly spells: readonly SheetSignatureSpell[]; readonly refs: readonly ProwessDefinitionRef[] }> {
  const all = await selectSignatureAbilities(characterId);
  const active = all.filter((a) => a.abilityKind === "SPELL" && a.status === "ACTIVE" && a.currentRevisionId !== null);
  if (active.length === 0) return { spells: [], refs: [] };
  const ctx = await loadSpellContext(characterId, request);
  const spells: SheetSignatureSpell[] = [];
  const refs: ProwessDefinitionRef[] = [];
  for (const a of active) {
    const rev = a.revisions.find((r) => r.id === a.currentRevisionId);
    const draft = rev === undefined ? null : storedDraft(rev.payload);
    if (rev === undefined || draft === null) continue;
    const e = evaluateStored(ctx, draft, useOf(ctx, all, a.id), subjectOf(ctx, a, rev.revisionNumber));
    refs.push(...signatureSpellComponentRefs(draft));
    spells.push({
      id: a.id,
      name: draft.concept.name,
      revisionNumber: rev.revisionNumber,
      state: e.state,
      finalApCost: e.cost?.finalApCost ?? null,
      finalMpCost: e.cost?.finalMpCost ?? null,
      targeting: draft.targeting?.definition ?? null,
      range: e.targeting?.range ?? null,
      effectFamilies: e.effects.map((x) => x.family),
      keywords: e.keywords,
      duration: draft.duration?.definition ?? null,
      deferred: e.runtime.deferred,
    });
  }
  return { spells, refs };
}

export interface SignatureSpellDetailView extends Omit<CharacterAbilitiesView, "spells" | "maneuvers"> {
  readonly spell: SignatureSpellEntry;
  /** Every finalized revision, oldest first, each re-evaluated against its own pinned Release (§133). */
  readonly history: readonly { readonly revisionId: string; readonly revisionNumber: number; readonly createdAt: Date; readonly characterReleaseId: string; readonly current: boolean; readonly draft: SignatureSpellDraft | null; readonly evaluation: SignatureSpellSummary | null }[];
}

async function requireAbility(ctx: SpellContext, spellId: string): Promise<{ ability: StoredSignatureAbility; all: StoredSignatureAbility[] }> {
  const id = spellId.trim().toLowerCase();
  const all = await selectSignatureAbilities(ctx.c.id);
  const ability = isUuid(id) ? all.find((a) => a.id === id && a.abilityKind === "SPELL") : undefined;
  if (ability === undefined) throw fail(CHARACTER_ERROR_CODES.SIGNATURE_SPELL_NOT_FOUND, `No Signature Spell ${spellId} belongs to this Character`);
  return { ability, all };
}

async function detailOf(ctx: SpellContext, ability: StoredSignatureAbility, all: readonly StoredSignatureAbility[]): Promise<SignatureSpellDetailView> {
  const spell = entryOf(ctx, ability, all);
  const used = useOf(ctx, all, ability.id);
  const history = ability.revisions.map((r) => {
    // Characters are pinned to one Release; a revision pinned to another Release (only possible after a future, explicit
    // migration) is never re-evaluated against this one — its mechanics are shown as unavailable instead (§80).
    const draft = storedDraft(r.payload);
    const evaluation = draft === null || r.characterReleaseId !== ctx.c.rulesetReleaseId ? null : evaluateStored(ctx, draft, used, subjectOf(ctx, ability, r.revisionNumber));
    return { revisionId: r.id, revisionNumber: r.revisionNumber, createdAt: r.createdAt, characterReleaseId: r.characterReleaseId, current: r.id === ability.currentRevisionId, draft, evaluation };
  });
  return {
    character: { id: ctx.c.id, name: ctx.c.name, level: ctx.c.level, lockVersion: ctx.c.lockVersion },
    release: await releaseSummary(ctx.c.rulesetReleaseId),
    signature: await signatureCapacityViewNamed(ctx, all),
    spell,
    history,
    names: await namesFor(ctx, [spell.current?.draft ?? null, spell.draft?.draft ?? null, ...history.map((h) => h.draft)]),
  };
}

export async function getCharacterSignatureSpell(characterId: string, spellId: string): Promise<SignatureSpellDetailView> {
  const ctx = await loadSpellContext(characterId);
  const { ability, all } = await requireAbility(ctx, spellId);
  return detailOf(ctx, ability, all);
}

export interface SignatureSpellBuilderView extends SignatureSpellDetailView {
  /** Exactly the Character's Release components, with eligibility and alignment (§82–§85). */
  readonly catalog: SignatureSpellCatalog;
  readonly stats: Readonly<Partial<Record<string, number>>>;
}

/** The ONE builder read (§82, §122): the Spell, its live evaluation and every catalog the builder needs. */
export async function getSignatureSpellBuilder(characterId: string, spellId: string): Promise<SignatureSpellBuilderView> {
  const ctx = await loadSpellContext(characterId);
  const { ability, all } = await requireAbility(ctx, spellId);
  const detail = await detailOf(ctx, ability, all);
  const catalog = buildSignatureSpellCatalog({ bundle: ctx.bundle, profile: ctx.profile });
  const refs = [...catalog.targeting, ...catalog.effects, ...catalog.traits, ...catalog.durations, ...catalog.castingConditions].map((o) => o.ref);
  const names = { ...detail.names, ...(await namesOf([...refs, ...catalog.affinities.map((a) => a.affinity)])) };
  return { ...detail, catalog, stats: ctx.profile.constructionContext.stats, names };
}

// ---- writes ---------------------------------------------------------------------------------------------------------

const readVersion = (value: unknown, what = "expectedVersion"): number => {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `${what} is the version the Signature Spell was loaded at`);
  return value;
};
const requireBody = (body: unknown, fields: readonly string[]): Record<string, unknown> => {
  if (body === null || typeof body !== "object" || Array.isArray(body)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `The body is { ${fields.join(", ")} }`);
  for (const k of Object.keys(body)) if (!fields.includes(k)) throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, `Unknown field "${k}" — only Spell selections and prose are submitted; cost, capacity and Signature availability are derived`);
  return body as Record<string, unknown>;
};
const readDraft = (raw: unknown): SignatureSpellDraft => {
  const out = readSignatureSpellDraft(raw);
  if (!out.ok) throw fail(CHARACTER_ERROR_CODES.INVALID_SIGNATURE_SPELL, `The Signature Spell draft is not well formed: ${out.problems.map((q) => `${q.path || "/"} ${q.message}`).join("; ")}`);
  return out.value;
};
function writeResult(out: SpellWriteOutcome | FinalizeOutcome): void {
  switch (out.outcome) {
    case "ok":
      return;
    case "stale":
      throw fail(CHARACTER_ERROR_CODES.STALE_WRITE, `This Signature Spell changed since it was loaded (now at version ${out.current}). Reload and try again.`);
    case "not_found":
      throw fail(CHARACTER_ERROR_CODES.SIGNATURE_SPELL_NOT_FOUND, "No such Signature Spell belongs to this Character");
    case "state":
      throw fail(CHARACTER_ERROR_CODES.SIGNATURE_SPELL_STATE, `Not possible for a ${out.status.toLowerCase()} Signature Spell: ${out.reason}`);
    case "character_changed":
      throw fail(CHARACTER_ERROR_CODES.STALE_WRITE, "The Character changed since the Spell was evaluated (e.g. it advanced). Reload and try again.");
    case "rejected":
      throw fail(out.reason === "capacity" ? CHARACTER_ERROR_CODES.SIGNATURE_CAPACITY_EXCEEDED : CHARACTER_ERROR_CODES.SIGNATURE_SPELL_NOT_FINALIZABLE, out.detail);
  }
}

/** Creates a DRAFT Signature Spell with a name; it uses no Signature slot (§12, M6-I089). */
export async function createCharacterSignatureSpell(characterId: string, body: unknown): Promise<SignatureSpellDetailView> {
  const raw = requireBody(body, ["name"]);
  if (typeof raw.name !== "string" || raw.name.trim() === "") throw fail(CHARACTER_ERROR_CODES.INVALID_INPUT, "A new Spell needs a name (display text only)");
  const draft = readDraft(JSON.parse(JSON.stringify(emptySignatureSpellDraft(raw.name))));
  const ctx = await loadSpellContext(characterId);
  const created = await insertSignatureSpellDraft(ctx.c.id, draft);
  return detailOf(ctx, created, await selectSignatureAbilities(ctx.c.id));
}

/** Saves the working composition (any completeness / legality — §12); optimistic concurrency (§87). */
export async function updateCharacterSignatureSpellDraft(characterId: string, spellId: string, body: unknown): Promise<SignatureSpellDetailView> {
  const raw = requireBody(body, ["expectedVersion", "draft"]);
  const expected = readVersion(raw.expectedVersion);
  const draft = raw.draft === null ? null : readDraft(raw.draft);
  const ctx = await loadSpellContext(characterId);
  const { ability } = await requireAbility(ctx, spellId);
  writeResult(await writeSignatureSpellDraft(ctx.c.id, ability.id, expected, draft));
  return getCharacterSignatureSpell(characterId, ability.id);
}

/** Validates the working composition without writing anything (§13 preview). */
export async function validateCharacterSignatureSpell(characterId: string, spellId: string, body: unknown): Promise<{ readonly evaluation: SignatureSpellSummary; readonly lockVersion: number }> {
  requireBody(body ?? {}, ["expectedVersion"]);
  const ctx = await loadSpellContext(characterId);
  const { ability, all } = await requireAbility(ctx, spellId);
  const draft = ability.draftPayload === null ? null : storedDraft(ability.draftPayload);
  if (draft === null) throw fail(CHARACTER_ERROR_CODES.SIGNATURE_SPELL_STATE, "There is no readable draft to validate");
  return { evaluation: evaluateStored(ctx, draft, useOf(ctx, all, ability.id), subjectOf(ctx, ability, null)), lockVersion: ability.lockVersion };
}

/**
 * Finalizes the working composition as revision N+1 — atomically against the Signature roster (§88–§89). Refused unless
 * M5 reports the Spell VALID (or VALID with an explicit runtime deferral, §76) with a Signature slot available.
 */
export async function finalizeCharacterSignatureSpell(characterId: string, spellId: string, body: unknown): Promise<SignatureSpellDetailView> {
  const raw = requireBody(body, ["expectedVersion"]);
  const expected = readVersion(raw.expectedVersion);
  const ctx = await loadSpellContext(characterId);
  const { ability } = await requireAbility(ctx, spellId);
  const out = await finalizeSignatureSpell({
    characterId: ctx.c.id,
    abilityId: ability.id,
    expected,
    characterLockVersion: ctx.c.lockVersion,
    characterReleaseId: ctx.c.rulesetReleaseId,
    decide: (stored, _usedSlots, activeOthers) => {
      const draft = storedDraft(stored);
      if (draft === null) return { ok: false, reason: "invalid", detail: "The stored draft no longer reads as a Character Spell" };
      // RULES-WO2 (W2-G14): the allocation over the locked roster (the others read in this transaction, plus this Spell).
      const use = useOf(ctx, activeOthers as unknown as StoredSignatureAbility[], ability.id);
      const usedSlots = use.usedSlots;
      const e = evaluateStored(ctx, draft, use, subjectOf(ctx, ability, null));
      if (e.state === "VALID" || e.state === "VALID_WITH_RUNTIME_DEFERRED") return { ok: true, payload: JSON.parse(JSON.stringify(draft)) as object };
      // A capacity refusal is one M5 would accept with a free slot: the same Spell evaluated with no other slot used.
      const unconstrained = e.construction?.signature.satisfied === false ? evaluateStored(ctx, draft, 0, subjectOf(ctx, ability, null)).state : null;
      const capacityOnly = unconstrained === "VALID" || unconstrained === "VALID_WITH_RUNTIME_DEFERRED";
      return { ok: false, reason: capacityOnly ? "capacity" : "invalid", detail: capacityOnly ? noSlotMessage(ctx, activeOthers, "SPELL", usedSlots, e.construction?.signature.capacity ?? null) : `The Spell is ${e.state.toLowerCase().replaceAll("_", " ")}: ${e.issues.map((q) => q.message).join("; ") || e.costUnresolved.map((q) => q.message).join("; ")}` };
    },
  });
  writeResult(out);
  return getCharacterSignatureSpell(characterId, ability.id);
}

/** Starts a rebuild of a finalized Spell: the draft becomes a copy of the current revision; the current one stays usable (§91–§92). */
export async function rebuildCharacterSignatureSpell(characterId: string, spellId: string, body: unknown): Promise<SignatureSpellDetailView> {
  const raw = requireBody(body, ["expectedVersion"]);
  const expected = readVersion(raw.expectedVersion);
  const ctx = await loadSpellContext(characterId);
  const { ability } = await requireAbility(ctx, spellId);
  writeResult(await startSignatureSpellRebuild(ctx.c.id, ability.id, expected));
  return getCharacterSignatureSpell(characterId, ability.id);
}

/** Retires the Spell: its Signature slot is released; its history remains (§90, M6-I094). */
export async function retireCharacterSignatureSpell(characterId: string, spellId: string, body: unknown): Promise<SignatureSpellDetailView> {
  const raw = requireBody(body, ["expectedVersion"]);
  const expected = readVersion(raw.expectedVersion);
  const ctx = await loadSpellContext(characterId);
  const { ability } = await requireAbility(ctx, spellId);
  writeResult(await retireSignatureSpell(ctx.c.id, ability.id, expected));
  return getCharacterSignatureSpell(characterId, ability.id);
}
