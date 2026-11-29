/**
 * RULES-WO2 — content-pack Keyword sharing (M1: a Keyword is its canonical key), across real, separately migrated
 * workspace databases. A pack Keyword Category / Keyword whose canonical key a workspace already defines under another id
 * is reused ONLY when its protected meaning agrees after category ids are mapped (a Keyword: its canonical key and its
 * Category); the workspace's record is never modified. A Keyword whose Category differs is a conflict, and nothing is
 * written. Then the onward transfer: a Release installed with reused Keywords is exported again (it now carries the
 * workspace's Keyword ids, so its digest differs from the receipt's) and transferred on; the original and the re-exported
 * pack are each checked against existing receipts — no false conflict, and genuine conflicts are still refused.
 *
 * Source: the shared test database (the M6-WO12 playtest Release, exported). Workspaces: scratch databases migrated with
 * the repository's own migration SQL, each reached through its own Prisma client.
 */
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { canonicalJson } from "@prowess/import";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LEGACY_DEMO_KEYWORDS, legacyClaimOf } from "../../src/content-pack/sharing";
import { PrismaClient } from "../../generated/prisma/client";
import { sha256, writeContentPack } from "../../src/content-pack/archive";
import { sortedRows } from "../../src/content-pack/graph";
import { exportContentPack, installContentPack, previewContentPack, readContentPack } from "../../src/content-pack/index";
import { assertRunningAgainstTestDatabase } from "../../src/testDatabaseGuard";
import { cleanupPlaytestWorlds, preparePlaytestRelease } from "../fixtures/m6-wo12-playtest";
import { getTestDatabaseUrl } from "./env";

const TIMEOUT = 600_000;
const MIGRATIONS = path.resolve(__dirname, "../../prisma/migrations");
const ALL = readdirSync(MIGRATIONS).filter((d) => /^\d{14}_/.test(d)).sort();
const run = `kw${Date.now().toString(36)}`;
const names = ["w", "x", "y", "z"].map((n) => `prowess_rw2kw_${run}_${n}_test`);
const [W, X, Y, Z] = names as [string, string, string, string];
type Row = Record<string, unknown>;

function urlFor(database: string): string {
  const u = new URL(getTestDatabaseUrl());
  u.pathname = `/${database}`;
  u.search = "";
  return u.toString();
}
async function withClient<T>(database: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: urlFor(database) });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
const clients = new Map<string, PrismaClient>();
const db = (name: string) => clients.get(name)!;

/** Every public table's row count and content digest: "nothing was written" is an exact comparison of this. */
async function stateOf(name: string): Promise<Record<string, string>> {
  return withClient(name, async (c) => {
    const tables = (await c.query("select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' and table_name <> '_prisma_migrations' order by 1")).rows.map((r) => r.table_name as string);
    const out: Record<string, string> = {};
    for (const t of tables) out[t] = (await c.query(`select count(*)::text || ':' || coalesce(md5(string_agg(x::text, '|' order by x::text)), '') as d from "${t}" x`)).rows[0].d as string;
    return out;
  });
}
const keywordRows = (name: string) => withClient(name, async (c) => ({
  categories: (await c.query("select to_jsonb(k) as v from keyword_categories k order by canonical_key")).rows.map((r) => r.v as Row),
  keywords: (await c.query("select to_jsonb(k) as v from keyword_definitions k order by canonical_key")).rows.map((r) => r.v as Row),
}));

/** Rewrites (or adds) record files of a pack and re-seals its manifest — a deliberately different pack. */
function withRecords(bytes: Uint8Array, edits: Partial<Record<string, (rows: Row[]) => Row[]>>): Buffer {
  const { manifest: { contentDigest: _digest, ...manifest }, files } = readContentPack(bytes);
  void _digest;
  for (const [kind, edit] of Object.entries(edits)) {
    let member = manifest.files.find((f) => f.type === "records" && f.kind === kind);
    const rows = member ? (JSON.parse(Buffer.from(files.get(member.path)!).toString("utf8")) as Row[]) : [];
    const next = sortedRows(kind as never, edit!(rows));
    if (next.length === 0) { // an exporter writes no file for an empty kind
      if (member) { manifest.files.splice(manifest.files.indexOf(member), 1); files.delete(member.path); }
      continue;
    }
    const payload = Buffer.from(canonicalJson(next));
    if (!member) {
      member = { type: "records", kind, path: `records/${kind}.json`, byteSize: 0, recordCount: 0, sha256: "" } as never;
      manifest.files.push(member!);
      manifest.files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    }
    files.set(member!.path, payload);
    Object.assign(member!, { byteSize: payload.byteLength, recordCount: next.length, sha256: sha256(payload) });
  }
  return writeContentPack(manifest, files);
}
const recordsOf = (bytes: Uint8Array, kind: string): Row[] => {
  const { manifest, files } = readContentPack(bytes);
  const m = manifest.files.find((f) => f.type === "records" && f.kind === kind);
  return m ? (JSON.parse(Buffer.from(files.get(m.path)!).toString("utf8")) as Row[]) : [];
};

let original: Buffer; // P: the source pack, with one categorized Keyword (category "keyword_category.rules_wo2_test")
let releaseId: string;
let packKeywords: Row[];
const CATEGORY_KEY = `keyword_category.rw2_${run}`;

beforeAll(async () => {
  assertRunningAgainstTestDatabase(getTestDatabaseUrl());
  for (const name of names) {
    await withClient("postgres", (c) => c.query(`CREATE DATABASE "${name}"`));
    await withClient(name, async (c) => { for (const m of ALL) await c.query(readFileSync(path.join(MIGRATIONS, m, "migration.sql"), "utf8")); });
    clients.set(name, new PrismaClient({ adapter: new PrismaPg({ connectionString: urlFor(name) }) }));
  }
  const { world } = await preparePlaytestRelease(run);
  releaseId = world.release.id;
  const exported = await exportContentPack(releaseId, { producerId: randomUUID(), label: "RULES-WO2 Keyword sharing source", provenance: { claimedCreator: "RULES-WO2 test", category: "sample" } });
  // Give the pack's first Keyword a Category (inside the pack only — the shared test database is not edited).
  const categoryId = randomUUID();
  const firstKeyword = recordsOf(exported, "keyword-definitions")[0]!;
  const first = String(firstKeyword.canonicalKey);
  const version = recordsOf(exported, "entity-versions")[0]!;
  original = withRecords(exported, {
    // ...and one explicit Keyword assignment, so the re-pointing of assignment rows is exercised too.
    "entity-version-keywords": (rows) => [...rows, { entityVersionId: version.id, keywordId: firstKeyword.id, sourceType: "AUTHORED", createdAt: "2026-11-27T00:00:00.000Z" }],
    "keyword-categories": (rows) => [...rows, { id: categoryId, canonicalKey: CATEGORY_KEY, name: "RULES-WO2 test category", description: null, createdAt: "2026-11-27T00:00:00.000Z" }],
    "keyword-definitions": (rows) => rows.map((r) => (r.canonicalKey === first ? { ...r, categoryId } : r)),
  });
  packKeywords = recordsOf(original, "keyword-definitions");
  expect(packKeywords.length).toBeGreaterThan(1);
}, TIMEOUT);

afterAll(async () => {
  for (const c of clients.values()) await c.$disconnect();
  for (const name of names) await withClient("postgres", (c) => c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
  await cleanupPlaytestWorlds(run);
}, TIMEOUT);

/** A workspace's own Keywords: the same canonical keys as the pack, with OTHER ids; `category` decides the categorized one. */
async function localKeywords(name: string, category: "equivalent" | "different" | "none") {
  await withClient(name, async (c) => {
    const categorized = packKeywords.find((k) => k.categoryId !== null)!;
    let localCategory: string | null = null;
    if (category !== "none") {
      localCategory = randomUUID();
      await c.query("insert into keyword_categories (id, canonical_key, name) values ($1, $2, $3)", [localCategory, category === "equivalent" ? CATEGORY_KEY : `${CATEGORY_KEY}_other`, "Local name (kept)"]);
    }
    for (const k of packKeywords) {
      await c.query("insert into keyword_definitions (id, canonical_key, name, category_id, deprecated) values ($1, $2, $3, $4, false)", [randomUUID(), k.canonicalKey, `Local ${String(k.name)}`, k.canonicalKey === categorized.canonicalKey ? localCategory : null]);
    }
  });
}

// EQUIVALENT-KEYWORD workspaces (built here). These are NOT the released Demo workspace: compatibility with the released
// 0.1.3 Demo workspace is proven by scripts/distribution/verify-rules-wo2-demo-upgrade.mjs with the released artifacts.
describe("RULES-WO2 — a pack Keyword is reused only when it means the same thing (equivalent-Keyword workspaces, database integration)", { timeout: TIMEOUT }, () => {
  it("equivalent Keywords and Categories with different ids: preview writes nothing; install reuses them unchanged; a repeat is idempotent", async () => {
    await localKeywords(W, "equivalent");
    const before = await stateOf(W);
    const local = await keywordRows(W);
    const preview = await previewContentPack(original, db(W));
    expect(preview.state, JSON.stringify(preview.conflicts)).toBe("Ready");
    expect(await stateOf(W)).toEqual(before); // preview writes nothing
    expect((await installContentPack(original, preview.previewFingerprint, db(W))).state).toBe("Installed");
    expect(await keywordRows(W)).toEqual(local); // the workspace's records, exactly: no second Keyword, nothing renamed
    // Any installed Keyword assignment points at the workspace's own Keywords.
    const assigned = await withClient(W, async (c) => (await c.query("select distinct keyword_id as id from entity_version_keywords union select distinct keyword_id from entity_keywords")).rows.map((r) => r.id as string));
    // (Definitions name their Keywords by canonical key; explicit assignment rows, when a pack has any, are re-pointed.)
    expect(assigned.length).toBeGreaterThan(0);
    for (const id of assigned) expect(local.keywords.map((k) => k.id)).toContain(id);
    // A repeated installation changes nothing.
    const installed = await stateOf(W);
    const again = await previewContentPack(original, db(W));
    expect(again.state).toBe("Already installed");
    expect((await installContentPack(original, again.previewFingerprint, db(W))).state).toBe("Already installed");
    expect(await stateOf(W)).toEqual(installed);
  });

  it("the same Keyword key in a conflicting Category: preview names the conflict, installation is refused, and nothing changes", async () => {
    await localKeywords(Z, "different");
    const before = await stateOf(Z);
    const preview = await previewContentPack(original, db(Z));
    expect(preview.state).toBe("Conflict");
    expect(preview.conflicts.join("\n")).toMatch(/keyword-definitions identity .*different Keyword Category/);
    expect(await stateOf(Z)).toEqual(before);
    await expect(installContentPack(original, preview.previewFingerprint, db(Z))).rejects.toThrow(/different Keyword Category/);
    expect(await stateOf(Z)).toEqual(before); // atomic: no Release, no receipt, no Keyword
  });

  it("a Category present in the pack but uncategorized locally is a conflict too (the Category is part of the Keyword's meaning)", async () => {
    const fresh = `prowess_rw2kw_${run}_v_test`;
    await withClient("postgres", (c) => c.query(`CREATE DATABASE "${fresh}"`));
    try {
      await withClient(fresh, async (c) => { for (const m of ALL) await c.query(readFileSync(path.join(MIGRATIONS, m, "migration.sql"), "utf8")); });
      const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlFor(fresh) }) });
      try {
        await localKeywords(fresh, "none");
        const before = await stateOf(fresh);
        const preview = await previewContentPack(original, client);
        expect(preview.state).toBe("Conflict");
        await expect(installContentPack(original, preview.previewFingerprint, client)).rejects.toThrow(/different Keyword Category/);
        expect(await stateOf(fresh)).toEqual(before);
      } finally { await client.$disconnect(); }
    } finally { await withClient("postgres", (c) => c.query(`DROP DATABASE IF EXISTS "${fresh}" WITH (FORCE)`)); }
  });

  it("onward transfer: the Release re-exported from the reusing workspace installs elsewhere, and both packs are checked against every existing receipt", async () => {
    // W installed P with its own Keywords (first test). Its re-export carries W's Keyword ids.
    const reExported = await exportContentPack(releaseId, { producerId: randomUUID(), label: "RULES-WO2 onward", provenance: { claimedCreator: "RULES-WO2 test", category: "sample" } }, db(W));
    expect(readContentPack(reExported).manifest.contentDigest).not.toBe(readContentPack(original).manifest.contentDigest);
    const wIds = new Set((await keywordRows(W)).keywords.map((k) => k.id));
    for (const k of recordsOf(reExported, "keyword-definitions")) expect(wIds.has(k.id)).toBe(true);
    // Only the Keyword record files differ from the original pack.
    const files = (b: Uint8Array) => Object.fromEntries(readContentPack(b).manifest.files.filter((f) => f.type === "records").map((f) => [f.kind, f.sha256]));
    const differing = Object.keys({ ...files(original), ...files(reExported) }).filter((k) => files(original)[k] !== files(reExported)[k]).sort();
    expect(differing.every((k) => ["entity-keywords", "entity-version-keywords", "keyword-categories", "keyword-definitions"].includes(k)), differing.join()).toBe(true);

    // W itself: the re-export of its own Release is already installed (no false conflict against its original receipt).
    const wBefore = await stateOf(W);
    const own = await previewContentPack(reExported, db(W));
    expect(own.state, JSON.stringify(own.conflicts)).toBe("Already installed");
    expect(await stateOf(W)).toEqual(wBefore);

    // X (empty) installs the re-export; then the ORIGINAL pack arrives: same Release, already installed — nothing written.
    expect((await installContentPack(reExported, (await previewContentPack(reExported, db(X))).previewFingerprint, db(X))).state).toBe("Installed");
    const xInstalled = await stateOf(X);
    const later = await previewContentPack(original, db(X));
    expect(later.state, JSON.stringify(later.conflicts)).toBe("Already installed");
    expect((await installContentPack(original, later.previewFingerprint, db(X))).state).toBe("Already installed");
    expect(await stateOf(X)).toEqual(xInstalled);
    // And X can export the Release again for a further transfer: identical records to the one it received.
    const fromX = await exportContentPack(releaseId, { producerId: randomUUID(), label: "RULES-WO2 onward 2", provenance: { claimedCreator: "RULES-WO2 test", category: "sample" } }, db(X));
    expect(Object.values(files(fromX))).toEqual(Object.values(files(reExported)));

    // Y (empty) installs the ORIGINAL; then the re-export arrives: already installed as well.
    expect((await installContentPack(original, (await previewContentPack(original, db(Y))).previewFingerprint, db(Y))).state).toBe("Installed");
    const yInstalled = await stateOf(Y);
    const onward = await previewContentPack(reExported, db(Y));
    expect(onward.state, JSON.stringify(onward.conflicts)).toBe("Already installed");
    expect(await stateOf(Y)).toEqual(yInstalled);
  });

  it("genuine conflicts are still refused against an existing receipt: changed Definition content, a changed non-Keyword record, a re-categorized Keyword", async () => {
    // Y holds the original receipt. Each variant below has another digest AND a real difference.
    const yInstalled = await stateOf(Y);
    const changedDefinition = withRecords(original, { "entity-versions": (rows) => rows.map((r, i) => (i === 0 ? { ...r, displayName: `${String(r.displayName)} (changed)` } : r)) });
    const changedRuleset = withRecords(original, { rulesets: (rows) => rows.map((r) => ({ ...r, name: `${String(r.name)} (renamed)` })) });
    const recategorized = withRecords(original, { "keyword-categories": () => [], "keyword-definitions": (rows) => rows.map((r) => ({ ...r, categoryId: null })) });
    for (const [label, bytes] of [["definition", changedDefinition], ["ruleset", changedRuleset], ["keyword category", recategorized]] as const) {
      const preview = await previewContentPack(bytes, db(Y));
      expect(preview.state, label).toBe("Conflict");
      expect(preview.conflicts[0], label).toMatch(/already has a different pack receipt/);
      await expect(installContentPack(bytes, preview.previewFingerprint, db(Y)), label).rejects.toThrow();
      expect(await stateOf(Y), label).toEqual(yInstalled);
    }
  });
});

/** A scratch workspace for one test, migrated like the others. */
async function scratch<T>(suffix: string, fn: (client: PrismaClient, name: string) => Promise<T>): Promise<T> {
  const name = `prowess_rw2kw_${run}_${suffix}_test`;
  await withClient("postgres", (c) => c.query(`CREATE DATABASE "${name}"`));
  try {
    await withClient(name, async (c) => { for (const m of ALL) await c.query(readFileSync(path.join(MIGRATIONS, m, "migration.sql"), "utf8")); });
    const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlFor(name) }) });
    try { return await fn(client, name); } finally { await client.$disconnect(); }
  } finally { await withClient("postgres", (c) => c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)); }
}
const AA = "keyword_category.affinity_alignment";
const DEMO_DAMAGE = { id: "8a82e18b-e2be-480d-97d3-29fedeba285a", createdAt: "2026-11-24T06:39:00.218Z" }; // the released 0.1.3 Demo record
/** The pack's Keywords in a workspace with other ids (uncategorized), except `damage`: given exactly. */
async function seedWith(name: string, damage: { id?: string; createdAt?: string; categoryKey: string | null }) {
  await withClient(name, async (c) => {
    let category: string | null = null;
    if (damage.categoryKey !== null) {
      category = randomUUID();
      await c.query("insert into keyword_categories (id, canonical_key, name) values ($1, $2, $3)", [category, damage.categoryKey, "Local"]);
    }
    for (const k of packKeywords) {
      if (k.canonicalKey === "keyword.damage") await c.query("insert into keyword_definitions (id, canonical_key, name, category_id, deprecated, created_at) values ($1, $2, $3, $4, false, $5)", [damage.id ?? randomUUID(), k.canonicalKey, "damage", category, damage.createdAt ?? new Date().toISOString()]);
      else await c.query("insert into keyword_definitions (id, canonical_key, name, category_id, deprecated) values ($1, $2, $3, null, false)", [randomUUID(), k.canonicalKey, `Local ${String(k.name)}`]);
    }
  });
}
/** The source pack with every Keyword uncategorized (its test Category dropped), keyword.damage replaced by `damage`, plus the Affinity Alignment Category when asked. */
function packWithDamage(damage: Row, category: Row | null): Buffer {
  return withRecords(original, {
    "keyword-categories": () => (category === null ? [] : [category]),
    "keyword-definitions": (rows) => rows.map((r) => (r.canonicalKey === "keyword.damage" ? { ...r, ...damage } : { ...r, categoryId: null })),
  });
}

describe("RULES-WO2 P-03 (provisional, W2-C21) — only the released Demo Keyword records are compatible across a missing Category", { timeout: TIMEOUT }, () => {
  it("the source world has keyword.damage (the Demo Keyword key)", () => {
    expect(packKeywords.some((k) => k.canonicalKey === "keyword.damage" && k.categoryId === null)).toBe(true);
  });
  it("a local uncategorized keyword.damage that merely CLAIMS the released Demo id, without the Demo receipt, still conflicts", async () => {
    await scratch("p1", async (client, name) => {
      await seedWith(name, { ...DEMO_DAMAGE, categoryKey: null });
      const categoryId = randomUUID();
      const pack = packWithDamage({ id: randomUUID(), categoryId }, { id: categoryId, canonicalKey: AA, name: "Affinity Alignment", description: null, createdAt: "2026-11-27T00:00:00.000Z" });
      const before = await stateOf(name);
      const preview = await previewContentPack(pack, client);
      expect(preview.state).toBe("Conflict");
      expect(preview.conflicts.join("\n")).toMatch(/keyword\.damage already exists here with a different Keyword Category/);
      await expect(installContentPack(pack, preview.previewFingerprint, client)).rejects.toThrow();
      expect(await stateOf(name)).toEqual(before);
    });
  });
  it("a re-export carrying the released Demo record into a workspace whose keyword.damage is in Affinity Alignment: reused, the local record kept", async () => {
    await scratch("p2", async (client, name) => {
      await seedWith(name, { categoryKey: AA });
      const local = await keywordRows(name);
      const pack = packWithDamage({ ...DEMO_DAMAGE, categoryId: null, name: "damage" }, null);
      const preview = await previewContentPack(pack, client);
      expect(preview.state, JSON.stringify(preview.conflicts)).toBe("Ready");
      expect((await installContentPack(pack, preview.previewFingerprint, client)).state).toBe("Installed");
      expect(await keywordRows(name)).toEqual(local); // no second keyword.damage, the Category untouched
      const again = await previewContentPack(pack, client);
      expect(again.state).toBe("Already installed");
    });
  });
  it("…but into a workspace whose keyword.damage is in ANOTHER Category, or uncategorized without provenance: a conflict, nothing written", async () => {
    for (const [suffix, categoryKey] of [["p3", "keyword_category.damage_type"], ["p4", null]] as const) {
      await scratch(suffix, async (client, name) => {
        await seedWith(name, { categoryKey });
        const before = await stateOf(name);
        const categoryId = randomUUID();
        // p3: the released record incoming; p4: an Affinity Alignment keyword.damage incoming over a plain uncategorized one.
        const pack = suffix === "p3" ? packWithDamage({ ...DEMO_DAMAGE, categoryId: null, name: "damage" }, null)
          : packWithDamage({ id: randomUUID(), categoryId }, { id: categoryId, canonicalKey: AA, name: "Affinity Alignment", description: null, createdAt: "2026-11-27T00:00:00.000Z" });
        const preview = await previewContentPack(pack, client);
        expect(preview.state, suffix).toBe("Conflict");
        await expect(installContentPack(pack, preview.previewFingerprint, client), suffix).rejects.toThrow();
        expect(await stateOf(name), suffix).toEqual(before);
      });
    }
  });
});

/** A pack re-sealed with a manifest field changed (here: the provenance statements). */
function withManifest(bytes: Uint8Array, edit: (manifest: Record<string, unknown>) => void): Buffer {
  const { manifest: { contentDigest: _digest, ...manifest }, files } = readContentPack(bytes);
  void _digest;
  edit(manifest as unknown as Record<string, unknown>);
  return writeContentPack(manifest as never, files);
}
const DEMO = LEGACY_DEMO_KEYWORDS.find((k) => k.id === DEMO_DAMAGE.id)!;
const statement = [legacyClaimOf(DEMO)];

describe("RULES-WO2 P-03 (provisional) — a released Demo record transferred WITH its provenance stays recognised on LATER Releases", { timeout: TIMEOUT }, () => {
  let later: Buffer; // another Release (a second world), keyword.damage in Affinity Alignment — the "categorized R2"
  let reExport: Buffer; // the source pack as a Demo workspace re-exports it: the released record, with its statement
  let plainReExport: Buffer; // the same without the statement (unverified provenance)
  beforeAll(async () => {
    const { world } = await preparePlaytestRelease(`${run}b`);
    const second = await exportContentPack(world.release.id, { producerId: randomUUID(), label: "RULES-WO2 later Release", provenance: { claimedCreator: "RULES-WO2 test", category: "sample" } });
    const categoryId = randomUUID();
    later = withRecords(second, {
      "keyword-categories": () => [{ id: categoryId, canonicalKey: AA, name: "Affinity Alignment", description: null, createdAt: "2026-11-27T00:00:00.000Z" }],
      "keyword-definitions": (rows) => rows.map((r) => (r.canonicalKey === "keyword.damage" ? { ...r, categoryId } : { ...r, categoryId: null })),
    });
    plainReExport = packWithDamage({ ...DEMO_DAMAGE, categoryId: null, name: "damage" }, null);
    reExport = withManifest(plainReExport, (m) => { m.keywordProvenance = statement; });
  }, TIMEOUT);
  afterAll(async () => { await cleanupPlaytestWorlds(`${run}b`); }, TIMEOUT);

  it("fresh workspace: the re-export (with its statement), then a later categorized Release installs; the local record is kept; replay and onward export keep it", async () => {
    await scratch("q1", async (client, name) => {
      expect((await installContentPack(reExport, (await previewContentPack(reExport, client)).previewFingerprint, client)).state).toBe("Installed");
      const local = await keywordRows(name);
      const preview = await previewContentPack(later, client);
      expect(preview.state, JSON.stringify(preview.conflicts)).toBe("Ready");
      expect((await installContentPack(later, preview.previewFingerprint, client)).state).toBe("Installed");
      expect((await keywordRows(name)).keywords.filter((k) => k.canonical_key === "keyword.damage")).toEqual(local.keywords.filter((k) => k.canonical_key === "keyword.damage"));
      expect((await previewContentPack(later, client)).state).toBe("Already installed");
      // Onward: the later Release exported from here carries the record WITH its statement.
      const releaseId = readContentPack(later).manifest.release.releaseId;
      const onward = await exportContentPack(releaseId, { producerId: randomUUID(), label: "onward", provenance: { claimedCreator: "RULES-WO2 test", category: "sample" } }, client);
      expect(readContentPack(onward).manifest.keywordProvenance).toEqual(statement);
      expect(recordsOf(onward, "keyword-definitions").find((k) => k.canonicalKey === "keyword.damage")).toMatchObject({ id: DEMO_DAMAGE.id, categoryId: null });
    });
  });
  it("missing provenance: the same record transferred WITHOUT a statement does not make a later Release compatible", async () => {
    await scratch("q2", async (client, name) => {
      expect((await installContentPack(plainReExport, (await previewContentPack(plainReExport, client)).previewFingerprint, client)).state).toBe("Installed");
      const before = await stateOf(name);
      const preview = await previewContentPack(later, client);
      expect(preview.state).toBe("Conflict");
      expect(preview.conflicts.join("\n")).toMatch(/keyword\.damage already exists here with a different Keyword Category/);
      await expect(installContentPack(later, preview.previewFingerprint, client)).rejects.toThrow();
      expect(await stateOf(name)).toEqual(before);
      // Exported from here, the record carries no statement either (nothing verified to pass on).
      const releaseId = readContentPack(plainReExport).manifest.release.releaseId;
      const onward = await exportContentPack(releaseId, { producerId: randomUUID(), label: "onward", provenance: { claimedCreator: "RULES-WO2 test", category: "sample" } }, client);
      expect(readContentPack(onward).manifest.keywordProvenance).toBeUndefined();
    });
  });
  it("wrong Category: with its statement, the record still conflicts with a later Release that puts keyword.damage in another Category", async () => {
    await scratch("q3", async (client, name) => {
      await installContentPack(reExport, (await previewContentPack(reExport, client)).previewFingerprint, client);
      const before = await stateOf(name);
      const wrong = withRecords(later, { "keyword-categories": (rows) => rows.map((r) => ({ ...r, canonicalKey: "keyword_category.damage_type" })) });
      const preview = await previewContentPack(wrong, client);
      expect(preview.state).toBe("Conflict");
      await expect(installContentPack(wrong, preview.previewFingerprint, client)).rejects.toThrow();
      expect(await stateOf(name)).toEqual(before);
    });
  });
  it("inconsistent or unrecognized statements refuse the pack before anything is planned or written", async () => {
    await scratch("q4", async (client, name) => {
      const before = await stateOf(name);
      const variants: Array<[string, Buffer]> = [
        ["another release's source", withManifest(plainReExport, (m) => { m.keywordProvenance = [{ ...statement[0], source: LEGACY_DEMO_KEYWORDS.find((k) => k.source.appVersion === "0.1.2")!.source }]; })],
        ["an unrecognized Keyword", withManifest(plainReExport, (m) => { m.keywordProvenance = [{ ...statement[0], keywordId: randomUUID() }]; })],
        ["a record the pack does not carry", withManifest(original, (m) => { m.keywordProvenance = statement; })],
        ["a record carried in another form", withManifest(packWithDamage({ ...DEMO_DAMAGE, createdAt: "2026-11-24T06:39:00.219Z", categoryId: null, name: "damage" }, null), (m) => { m.keywordProvenance = statement; })],
      ];
      for (const [label, bytes] of variants) {
        await expect(previewContentPack(bytes, client), label).rejects.toThrow(/Keyword provenance/);
        await expect(installContentPack(bytes, "0".repeat(64), client), label).rejects.toThrow(/Keyword provenance/);
      }
      expect(await stateOf(name)).toEqual(before);
    });
  });
});
