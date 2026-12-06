import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { inspectBackup, loadBackup, makeBackup } from "./desktop/backup.mjs";

/**
 * RULES-WO2 — the Core Playtest candidate Release, prepared reproducibly and delivered as a .prowesspack, on DISPOSABLE
 * local databases only.
 *
 *   source DB   → scripts/content/prepare-core-playtest.ts (first run publishes the candidate Release) → the SAME
 *                 script again (an unchanged replay must create nothing and keep the same Release) → export the pack
 *   receiver DB → an older Release with a Character, play state and encounter; then the pack: preview writes nothing,
 *                 a tampered copy is refused, install, unchanged replay; Human and Dwarf Characters (Stone Build +2
 *                 Armor; recorded Saving Throw choices, W2-G05); the older Release, Character, play state and
 *                 encounter unchanged
 *   receiver is an EQUIVALENT-KEYWORD workspace (constructed; not the released Demo workspace — that path is
 *               verify-rules-wo2-demo-upgrade.mjs)
 *   conflict    → a workspace whose shared Keywords are uncategorized test-world records (no released Demo provenance): the
 *                 pack is refused, nothing written
 *   restart     → a new process re-reads the receiver: identical
 *   restore     → the receiver's workspace backup (this build's backup code) loaded into a third fresh DB: identical
 *
 * Every database is created and dropped here; names must end in `_test` on a loopback host.
 */
const root = path.resolve(import.meta.dirname, "../..");
const requireDb = createRequire(path.join(root, "packages/prowess-db/package.json"));
const { Client } = requireDb("pg");
const expected = new URL(process.env.DATABASE_URL ?? "");
assert(["127.0.0.1", "localhost", "[::1]"].includes(expected.hostname) && /^\/[a-z][a-z0-9_]*_test$/.test(expected.pathname), "Pack proof requires a disposable local test database connection");
const evidence = process.env.PROWESS_RW2_EVIDENCE_DIR;
const output = evidence ? path.resolve(evidence) : await mkdtemp(path.join(os.tmpdir(), "prowess-rw2-"));
const run = "rw2" + randomBytes(5).toString("hex");
const admin = new URL(expected);
admin.pathname = "/postgres";
const client = new Client(admin.toString());
const runtime = ["--experimental-transform-types", "--no-warnings", "--import", "./scripts/playtest/register.mjs"];
const prismaCli = path.join(root, "packages/prowess-db/node_modules/prisma/build/index.js");
const records = [];
const databases = [];
const urls = {};

function node(args, url, label) {
  const result = spawnSync(process.execPath, [...runtime, ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, DATABASE_URL: url, NODE_ENV: "test" }, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 8_000_000, timeout: 2_700_000, // checkpoint 22: 45 min (39 Spell Effects and the Maneuver builds); the receiver builds many Characters (checkpoint 19: the Buff and W2-C28 / W2-C29 cases)
  });
  process.stdout.write(result.stdout ?? "");
  if (result.status !== 0) throw result.error ?? new Error(`RULES-WO2 ${label} failed`);
  return result.stdout ?? "";
}
const stage = (roleName, url, extra = []) => {
  for (const line of node(["scripts/playtest/rules-wo2-pack.ts", roleName, run, output, ...extra], url, roleName).split("\n")) if (/^\{"stage":/.test(line)) records.push(JSON.parse(line));
};
const prepare = (n, candidate = null) => {
  const report = path.join(output, `prepare-${n}.json`);
  node(["scripts/content/prepare-core-playtest.ts", "--report", report, ...(candidate ? ["--candidate", candidate] : [])], urls.source, `prepare run ${n}`);
  return readFile(report, "utf8").then(JSON.parse);
};

async function withDb(url, fn) {
  const c = new Client(url);
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

const start = Date.now();
await mkdir(output, { recursive: true });
await client.connect();
try {
  for (const role of ["source", "receiver", "restored", "conflict", "fresh"]) {
    const name = `prowess_${run}_${role}_test`;
    await client.query(`CREATE DATABASE "${name}"`);
    databases.push(name);
    const url = new URL(expected);
    url.pathname = "/" + name;
    urls[role] = url.toString();
    // PROWESS_MIGRATE_SCRIPT (optional): a local script that applies the same migration chain to a database name, for
    // environments without the Prisma schema engine. CI uses `prisma migrate deploy`.
    const deploy = process.env.PROWESS_MIGRATE_SCRIPT
      ? spawnSync("bash", [process.env.PROWESS_MIGRATE_SCRIPT, name], { cwd: root, stdio: "inherit", timeout: 300_000 })
      : spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], { cwd: path.join(root, "packages/prowess-db"), env: { ...process.env, DATABASE_URL: urls[role] }, stdio: "inherit", timeout: 180_000 });
    assert.equal(deploy.status, 0, `Migrations failed for ${role}`);
  }
  // An EARLIER candidate (without the last curated source) is published first, so the full candidate must arrive as a
  // governed revision (a ChangeSet and Release 2) that leaves Release 1 exactly as it was.
  const full = JSON.parse(await readFile(path.join(root, "content/core-playtest/candidate.json"), "utf8"));
  const earlierFile = path.join(output, "candidate-earlier.json");
  // The earlier candidate drops the last curated source; overrides that source provided go with it.
  const dropped = full.sources.at(-1).curated;
  const droppedKeys = new Set(JSON.parse(await readFile(path.join(root, "content/core-playtest", dropped), "utf8")).definitions.map((d) => d.canonicalKey));
  const overrides = Object.fromEntries(Object.entries(full.overrides ?? {}).filter(([k]) => !droppedKeys.has(k)));
  await writeFile(earlierFile, JSON.stringify({ ...full, sources: full.sources.slice(0, -1), overrides }));
  const earlier = await prepare(0, earlierFile);
  assert.equal(earlier.release.releaseNumber, 1);
  const release1 = await withDb(urls.source, async (c) => (await c.query('SELECT * FROM ruleset_releases WHERE id = $1', [earlier.release.releaseId])).rows[0]);
  const first = await prepare(1);
  assert.equal(first.created.releases, 1, "the full candidate is published as a new Release");
  assert.equal(first.release.releaseNumber, 2, "the full candidate is Release 2");
  assert.deepEqual(await withDb(urls.source, async (c) => (await c.query('SELECT * FROM ruleset_releases WHERE id = $1', [earlier.release.releaseId])).rows[0]), release1, "Release 1 is unchanged by the revision");
  records.push({ stage: "revision", release1: earlier.release, release2: first.release, created: first.created, release1Unchanged: true });
  const second = await prepare(2);
  assert.deepEqual(second.created, { entities: 0, versions: 0, keywords: 0, keywordCategories: 0, releases: 0 }, "an unchanged replay creates nothing");
  assert.equal(second.release.releaseId, first.release.releaseId, "an unchanged replay keeps the same Release");
  assert.equal(second.contentDigest, first.contentDigest, "an unchanged replay pins the same revisions");
  records.push({ stage: "prepare", definitions: first.definitions, created: first.created, replayCreated: second.created, release: first.release, contentDigest: first.contentDigest });
  stage("export", urls.source, [first.release.releaseId]);
  stage("receiver", urls.receiver);
  stage("conflict", urls.conflict); // a genuine Keyword Category conflict on the same pack: refused, nothing written
  stage("fresh", urls.fresh); // checkpoint 19: a genuinely empty workspace prices Affinity Strength and Weakness
  stage("resume", urls.receiver); // restart: a new process, same database

  const spec = await withDb(urls.receiver, async (c) => ({
    appVersion: JSON.parse(await readFile(path.join(root, "apps/studio/package.json"), "utf8")).version,
    migrations: (await c.query("SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name")).rows.map((r) => r.migration_name),
    tables: (await c.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename")).rows.map((r) => r.tablename).sort(),
  }));
  const bytes = await withDb(urls.receiver, (c) => makeBackup(c, { ...spec, setup: null }));
  const { entries } = inspectBackup(bytes, spec);
  await withDb(urls.restored, (c) => loadBackup(c, entries, spec.tables));
  records.push({ stage: "backup", bytes: bytes.length, tables: spec.tables.length });
  stage("resume", urls.restored);

  assert(records.some((r) => r.stage === "receiver" && r.dwarf.stoneBuild === 2 && r.replayUnchanged && r.olderUnchanged), "Missing receiver proof");
  // W2-G05: recorded Saving Throw choices add exactly +1 to the chosen Save (and survive restart and restore via resume).
  assert(records.some((r) => r.stage === "receiver" && r.savingThrows && r.savingThrows.dwarf.recorded.CON === r.savingThrows.dwarf.pending.CON + 1 && r.savingThrows.human.recorded.AGI === r.savingThrows.human.pending.AGI + 1), "Missing Saving Throw choice proof");
  assert.equal(records.filter((r) => r.stage === "resume" && r.unchanged).length, 2, "Missing restart and restore proofs");
  assert(records.some((r) => r.stage === "conflict" && r.state === "Conflict" && r.refused && r.unchanged), "Missing Keyword conflict proof");
  assert(records.some((r) => r.stage === "fresh" && r.emptyBefore && r.strength.finalMp === 17 && r.weakness.finalMp === 23), "Missing fresh-workspace Affinity pricing proof");
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  await writeFile(path.join(output, "rules-wo2-pack-evidence.json"), JSON.stringify({ gate: "RULES-WO2", commit, elapsedMilliseconds: Date.now() - start, databases, records }, null, 2) + "\n");
  console.log(JSON.stringify({ stage: "done", output, elapsedMilliseconds: Date.now() - start }));
} finally {
  try {
    for (const name of databases.reverse()) await client.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  } finally {
    await client.end();
    if (!evidence) await rm(output, { force: true, recursive: true });
  }
}
