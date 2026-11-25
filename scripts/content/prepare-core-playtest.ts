/**
 * RULES-WO2 — reproducible, idempotent preparation of the Prowess Core Playtest candidate Release.
 *
 *   DATABASE_URL=<disposable *_test database> node --experimental-transform-types --no-warnings \
 *     --import ./scripts/playtest/register.mjs scripts/content/prepare-core-playtest.ts [--dry-run] [--report <file>] [--candidate <file>]
 *
 * --candidate reads another candidate definition (same shape; its sources still resolve against content/core-playtest
 * and the shipped modules) — used by the pack proof to publish an earlier candidate first and prove a governed revision.
 *
 * Reads content/core-playtest/candidate.json: the shipped core-playtest-v0.1 modules and the curated RULES-WO2 records it
 * lists, minus its exclusions. Every Definition goes through the supported services only — Entities, Entity Versions,
 * the review lifecycle (DRAFT → IN_REVIEW → APPROVED, where the M5 readers validate the stored Definition), Keywords,
 * Ruleset, Canon Policy, Manifest, Change Sets and publication. No SQL, no bypass of validation or immutability.
 *
 * Idempotent: an Entity is found by its canonical key; a new revision is created only when the desired Definition or
 * its written text differs from the latest APPROVED revision; a new Release is published only when the desired pin set
 * differs from the latest Release's. An unchanged replay creates nothing. Every reference ({"$ref": key}) is resolved to
 * the exact revision this run pins, so a changed dependency deliberately produces a new dependent revision.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  approveChangeSet, approveRuleset, assertRunningAgainstTestDatabase, createCanonPolicy, createChangeSet, createEntity, createEntityVersion,
  createKeywordCategory, createKeywordDefinition, createRuleset, createRulesetManifest, findEntityByCanonicalKey, findKeywordCategoryByCanonicalKey,
  findKeywordDefinitionByCanonicalKey, findRulesetByCanonicalKey, getLatestRulesetRelease, getRulesetManifest, listCanonPolicies, listEntityVersions,
  prisma, publishRulesetRelease, submitChangeSetForReview, submitRulesetForReview, transitionEntityVersionStatus,
} from "../../packages/prowess-db/src/index";
import { PROWESS_DEFINITION_KINDS } from "../../packages/prowess-game/src/vocabulary/families";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
interface Row { canonicalKey: string; definitionKind: string; schemaVersion: number; displayName: string; shortDescription: string | null; rulesText: string | null; payload: Json; origin: string }
interface Pin { entityId: string; entityVersionId: string; canonicalKey: string; definitionKind: string }

const ROOT = path.resolve(import.meta.dirname, "../..");
const CONTENT = path.join(ROOT, "content/core-playtest");
const MODULES = path.join(ROOT, "packages/prowess-game/src/content/core-playtest-v0.1");
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const reportFile = args.includes("--report") ? args[args.indexOf("--report") + 1] : null;
const candidateFile = args.includes("--candidate") ? path.resolve(args[args.indexOf("--candidate") + 1]!) : path.join(CONTENT, "candidate.json");
const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Record<string, Json>;
/** Key-order-independent JSON (PostgreSQL jsonb does not keep object key order). */
const canonical = (v: unknown): unknown => (Array.isArray(v) ? v.map(canonical) : v !== null && typeof v === "object" ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])])) : v);
const sha = (v: unknown) => createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");

// ---- Assemble the desired content ---------------------------------------------------------------------------------------
const candidate = read(candidateFile) as unknown as {
  ruleset: { canonicalKey: string; name: string; channel: string; description: string };
  canonPolicy: string; sources: Array<{ module?: string; curated?: string }>; exclude: Record<string, string>;
  /** Keys a LATER curated source deliberately revises (a new revision of a shipped Definition), with the reason. */
  overrides?: Record<string, string>;
};
const overridden = new Set<string>();
const names = (read(path.join(CONTENT, "presentation.json")).displayNames ?? {}) as Record<string, string>;
const rows = new Map<string, Row>();
const keywordCategories: Array<{ canonicalKey: string; name: string; description: string | null }> = [];
const keywords: Array<{ canonicalKey: string; name: string; category: string | null }> = [];
for (const s of candidate.sources) {
  const file = s.module ? path.join(MODULES, s.module) : path.join(CONTENT, s.curated!);
  const data = read(file) as unknown as { definitions: Array<Record<string, Json>>; keywordCategory?: { canonicalKey: string; name: string; description?: string }; keywords?: Array<{ canonicalKey: string; name: string; category?: string }> };
  if (data.keywordCategory) keywordCategories.push({ canonicalKey: data.keywordCategory.canonicalKey, name: data.keywordCategory.name, description: data.keywordCategory.description ?? null });
  for (const k of data.keywords ?? []) keywords.push({ canonicalKey: k.canonicalKey, name: k.name, category: k.category ?? null });
  for (const d of data.definitions) {
    const key = d.canonicalKey as string;
    if (candidate.exclude[key]) continue;
    if (rows.has(key)) {
      assert(candidate.overrides?.[key] && s.curated, `${key} is defined twice in the candidate sources`);
      assert(!overridden.has(key), `${key} is overridden twice`);
      overridden.add(key);
      rows.delete(key);
    }
    const displayName = (d.displayName as string | undefined) ?? names[key];
    assert(displayName, `${key} has no readable name (content/core-playtest/presentation.json)`);
    rows.set(key, { canonicalKey: key, definitionKind: d.definitionKind as string, schemaVersion: (d.schemaVersion as number | undefined) ?? 1, displayName,
      shortDescription: (d.shortDescription as string | undefined) ?? null, rulesText: (d.rulesText as string | undefined) ?? null, payload: d.payload, origin: s.module ?? s.curated! });
  }
}

for (const key of Object.keys(candidate.overrides ?? {})) assert(overridden.has(key), `override ${key} names no Definition a later curated source revises`);

// Dependency order: a row after every row its payload references.
const refsOf = (v: Json, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) v.forEach((x) => refsOf(x, out));
  else if (v !== null && typeof v === "object") {
    const keys = Object.keys(v);
    if (keys.length === 1 && keys[0] === "$ref" && typeof v.$ref === "string") out.add(v.$ref);
    else keys.forEach((k) => refsOf(v[k]!, out));
  }
  return out;
};
const ordered: Row[] = [];
const state = new Map<string, "visiting" | "done">();
const visit = (key: string, from: string) => {
  const row = rows.get(key);
  assert(row, `${from} references ${key}, which is not in the candidate (or is excluded)`);
  if (state.get(key) === "done") return;
  assert(state.get(key) !== "visiting", `reference cycle at ${key}`);
  state.set(key, "visiting");
  for (const r of refsOf(row.payload)) visit(r, key);
  state.set(key, "done");
  ordered.push(row);
};
for (const key of [...rows.keys()].sort()) visit(key, "candidate");

const resolve = (v: Json, pins: Map<string, Pin>): Json => {
  if (Array.isArray(v)) return v.map((x) => resolve(x, pins));
  if (v !== null && typeof v === "object") {
    const keys = Object.keys(v);
    if (keys.length === 1 && keys[0] === "$ref" && typeof v.$ref === "string") {
      const p = pins.get(v.$ref)!;
      return { entityId: p.entityId, entityVersionId: p.entityVersionId, canonicalKey: p.canonicalKey, definitionKind: p.definitionKind, systemFamily: PROWESS_DEFINITION_KINDS[p.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS].family };
    }
    return Object.fromEntries(keys.map((k) => [k, resolve(v[k]!, pins)]));
  }
  return v;
};
const stored = (row: Row, payload: Json) => ({ prowessDefinition: { schemaVersion: row.schemaVersion, systemFamily: PROWESS_DEFINITION_KINDS[row.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS].family, definitionKind: row.definitionKind, payload } });

if (dryRun) {
  console.log(JSON.stringify({ dryRun: true, definitions: ordered.length, keywords: keywords.length, excluded: Object.keys(candidate.exclude), byKind: ordered.reduce<Record<string, number>>((m, r) => ((m[r.definitionKind] = (m[r.definitionKind] ?? 0) + 1), m), {}) }));
  process.exit(0);
}

// ---- Apply through the services -----------------------------------------------------------------------------------------
assertRunningAgainstTestDatabase(process.env.DATABASE_URL!);
const report = { created: { entities: 0, versions: 0, keywords: 0, keywordCategories: 0, releases: 0 }, reused: { versions: 0, keywords: 0 }, release: null as null | Record<string, unknown>, definitions: 0, contentDigest: "" };
try {
  for (const c of keywordCategories) if (!(await findKeywordCategoryByCanonicalKey(c.canonicalKey))) { await createKeywordCategory(c); report.created.keywordCategories++; }
  for (const k of keywords) {
    if (await findKeywordDefinitionByCanonicalKey(k.canonicalKey)) { report.reused.keywords++; continue; }
    const category = k.category ? await findKeywordCategoryByCanonicalKey(k.category) : null;
    await createKeywordDefinition({ canonicalKey: k.canonicalKey, name: k.name, categoryId: category?.id ?? null });
    report.created.keywords++;
  }

  const pins = new Map<string, Pin>();
  for (const row of ordered) {
    const kind = PROWESS_DEFINITION_KINDS[row.definitionKind as keyof typeof PROWESS_DEFINITION_KINDS];
    assert(kind, `${row.canonicalKey}: unknown kind ${row.definitionKind}`);
    let entity = await findEntityByCanonicalKey(row.canonicalKey);
    if (!entity) { entity = await createEntity({ entityType: kind.entityTypes[0] as string, canonicalKey: row.canonicalKey }); report.created.entities++; }
    const structuredData = stored(row, resolve(row.payload, pins));
    const want = sha({ structuredData, displayName: row.displayName, shortDescription: row.shortDescription, rulesText: row.rulesText });
    const approved = (await listEntityVersions(entity.id)).filter((v) => v.status === "APPROVED").sort((a, b) => b.revisionNumber - a.revisionNumber);
    let version = approved.find((v) => sha({ structuredData: v.structuredData, displayName: v.displayName, shortDescription: v.shortDescription ?? null, rulesText: v.rulesText ?? null }) === want) ?? null;
    if (version && version.id !== approved[0]!.id) version = null; // only the latest approved revision is reused; older equal content gets a new revision
    if (version) report.reused.versions++;
    else {
      const draft = await createEntityVersion(entity.id, { displayName: row.displayName, shortDescription: row.shortDescription, rulesText: row.rulesText, structuredData,
        parentVersionId: approved[0]?.id ?? null, changeSummary: approved[0] ? `RULES-WO2: ${row.origin} changed` : `RULES-WO2: ${row.origin}` });
      await transitionEntityVersionStatus(draft.id, "IN_REVIEW");
      version = await transitionEntityVersionStatus(draft.id, "APPROVED");
      report.created.versions++;
    }
    pins.set(row.canonicalKey, { entityId: entity.id, entityVersionId: version.id, canonicalKey: row.canonicalKey, definitionKind: row.definitionKind });
  }
  report.definitions = pins.size;

  let ruleset = await findRulesetByCanonicalKey(candidate.ruleset.canonicalKey);
  if (!ruleset) {
    ruleset = await createRuleset({ canonicalKey: candidate.ruleset.canonicalKey, name: candidate.ruleset.name, channel: candidate.ruleset.channel, description: candidate.ruleset.description });
    await submitRulesetForReview(ruleset.id);
    ruleset = await approveRuleset(ruleset.id);
  }
  const policy = (await listCanonPolicies(ruleset.id)).find((p) => p.name === candidate.canonPolicy) ?? (await createCanonPolicy(ruleset.id, { name: candidate.canonPolicy, authorities: [] }));

  const desired = new Map([...pins.values()].map((p) => [p.entityId, p.entityVersionId]));
  const latest = await getLatestRulesetRelease(ruleset.id).catch(() => null);
  const current = latest ? new Map((await getRulesetManifest(latest.manifestId)).entries.map((e: { entityId: string; entityVersionId: string }) => [e.entityId, e.entityVersionId])) : null;
  const same = current !== null && current.size === desired.size && [...desired].every(([e, v]) => current.get(e) === v);
  let release = latest;
  if (!same) {
    const label = `core-playtest-v0.1+wo2.${(latest?.releaseNumber ?? 0) + 1}`;
    if (!latest) {
      const manifest = await createRulesetManifest(ruleset.id, { entries: [...desired].map(([entityId, entityVersionId]) => ({ entityId, entityVersionId })) });
      release = await publishRulesetRelease({ rulesetId: ruleset.id, baseManifestId: manifest.id, canonPolicyId: policy.id, versionLabel: label });
    } else {
      const operations = [
        ...[...desired].filter(([e]) => !current!.has(e)).map(([e, v]) => ({ operationType: "ADD_ENTITY_TO_MANIFEST" as const, targetEntityId: e, toEntityVersionId: v })),
        ...[...desired].filter(([e, v]) => current!.has(e) && current!.get(e) !== v).map(([e, v]) => ({ operationType: "REPLACE_ENTITY_VERSION" as const, targetEntityId: e, fromEntityVersionId: current!.get(e)!, toEntityVersionId: v })),
        ...[...current!].filter(([e]) => !desired.has(e)).map(([e, v]) => ({ operationType: "REMOVE_ENTITY_FROM_MANIFEST" as const, targetEntityId: e, fromEntityVersionId: v })),
      ];
      const cs = await createChangeSet(ruleset.id, { name: `RULES-WO2 ${label}`, operations });
      await submitChangeSetForReview(cs.id);
      await approveChangeSet(cs.id);
      release = await publishRulesetRelease({ rulesetId: ruleset.id, baseManifestId: latest.manifestId, canonPolicyId: policy.id, changeSetId: cs.id, versionLabel: label });
    }
    report.created.releases++;
  }
  const r = release!;
  report.release = { rulesetId: ruleset.id, releaseId: r.id, releaseNumber: r.releaseNumber, manifestId: r.manifestId, manifestHash: r.manifestHash, versionLabel: r.versionLabel };
  report.contentDigest = sha([...pins.values()].map((p) => [p.canonicalKey, p.entityVersionId]).sort());
  console.log(JSON.stringify(report));
  if (reportFile) writeFileSync(reportFile, JSON.stringify({ ...report, pins: Object.fromEntries([...pins].map(([k, p]) => [k, p.entityVersionId])) }, null, 2) + "\n");
} finally {
  await prisma.$disconnect();
}
