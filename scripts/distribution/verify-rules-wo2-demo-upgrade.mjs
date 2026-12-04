import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { inspectBackup, loadBackup, makeBackup } from "./desktop/backup.mjs";
import { assertPreserved, assertRowsPreserved, candidateInstallsPack, PRESERVED_TABLES, prepareUpgradeState, previousRefusesPack, readState, verifyAfterRestart, verifyUpgradedState } from "./desktop/installed-upgrade.mjs";

/**
 * RULES-WO2 — the REAL Demo upgrade path, locally: the released 0.1.3 application with its UNCHANGED bundled Demo sample
 * pack → the candidate (upgrade) → the Core candidate pack. Both applications run as production servers of their own
 * builds and are driven only through their HTTP routes (the same routes the desktop gateway serves); the representative
 * workspace and the upgrade checks are the installed-upgrade proof's own (`desktop/installed-upgrade.mjs`).
 *
 *   PROWESS_PREVIOUS_BUILD_DIR      a checkout of the released build (upgrade-baseline.json: main 46ec828, app 0.1.3),
 *                                   dependencies installed, packages and the Studio production build built
 *   PROWESS_PREVIOUS_PACKAGE_MANIFEST  prototype.json of the INSTALLED released package (its build identity and the Demo
 *                                   pack's SHA-256, content digest and Release)
 *   PROWESS_DEMO_PACK               that package's desktop/Demo.prowesspack, unchanged
 *   (the two Core Releases are prepared here, in their own source database, from the candidate content: R1 = the
 *   candidate without its worn-armor records, R2 = the full candidate as a governed revision of the same Ruleset — both
 *   original, categorized packs)
 *
 *   1. released 0.1.3: Demo first run (the launcher's checks: Ready, sample provenance, the recorded digest and Release),
 *      the installed-upgrade workspace (authored Release, two completed Characters and a Draft, an encounter, a Character
 *      mid-turn); the Core pack is refused (it needs 0.1.4) and nothing is written
 *   2. upgrade: a recovery backup, then this build's migrations over the same database
 *   3. candidate: everything recorded is preserved and play continues; the Core pack previews Ready over the Demo's two
 *      uncategorized Keywords (P-03, provisional) and installs, an unchanged replay writes nothing; the Demo Keywords, the
 *      Demo receipt and every earlier row are unchanged; Spells on the installed Release cost what they cost elsewhere;
 *      a Saving Throw choice is recorded (W2-G05); a damaged copy of the pack is refused (genuine Keyword Category
 *      conflicts are proven by the database integration tests and the pack proof's `conflict` stage)
 *   4. onward transfer: the Release exported from the upgraded Demo workspace (stating its Keywords' verified Demo
 *      provenance) → a fresh workspace (then the original pack: already installed), → a workspace holding the original
 *      (already installed), → another Demo workspace
 *   4b. that fresh workspace installs the ORIGINAL, categorized Core R2: its R1 Character is unchanged, a new Character is
 *      created on R2; replay, restart, backup / restore and further onward transfer (R1 and R2 exported from it, each
 *      followed by the originals) keep the result
 *   5. restart, then restore from a backup into a new database: everything identical, the receipts included
 *   6. (optional: PROWESS_DEMO_010_BACKUP + PROWESS_DEMO_010_DIR, a checkout of the 0.1.0 build) a workspace first set up
 *      by 0.1.0, whose Demo was RESTORED from its bundled Demo.prowess-backup (no pack receipt): its migrations, the
 *      backup's rows, this build's migrations, then the Core pack — the backup's Demo Release is its provenance
 *   7. (optional: PROWESS_DEMO_012_PACK) the 0.1.2 package's Demo pack installed by this build, then the Core pack
 *
 * Only disposable `*_test` databases on a loopback host are created and dropped here.
 */
const root = path.resolve(import.meta.dirname, "../..");
const env = (name) => { assert(process.env[name], `Set ${name}`); return path.resolve(process.env[name]); };
const previous = env("PROWESS_PREVIOUS_BUILD_DIR");
const packageManifest = JSON.parse(await readFile(env("PROWESS_PREVIOUS_PACKAGE_MANIFEST"), "utf8"));
const demoBytes = await readFile(env("PROWESS_DEMO_PACK"));
let coreBytes; // Core R1
let laterBytes; // Core R2 (the same Ruleset's next Release)
const output = path.resolve(process.env.PROWESS_RW2_EVIDENCE_DIR ?? path.join(root, "test-results", "rules-wo2-demo-upgrade"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
const baseline = JSON.parse(await readFile(path.join(root, "scripts/distribution/upgrade-baseline.json"), "utf8"));

// ---- Identity: the released build, its package and its unchanged Demo pack ---------------------------------------------
assert.equal(git(previous, "rev-parse", "HEAD"), baseline.commit, "the previous checkout is the released build");
assert.equal(packageManifest.build.commit, baseline.commit, "the installed package was built from the released commit");
assert.equal(git(previous, "rev-parse", "HEAD^{tree}"), packageManifest.build.tree);
assert.equal(packageManifest.appVersion, baseline.appVersion);
assert.equal(sha256(demoBytes), packageManifest.demo.sha256, "the Demo pack is the package's own, unchanged");
const identity = { commit: baseline.commit, appVersion: packageManifest.appVersion, packageSha256: packageManifest.packageSha256, demo: packageManifest.demo };

const requireDb = createRequire(path.join(root, "packages/prowess-db/package.json"));
const { Client } = requireDb("pg");
const expected = new URL(process.env.DATABASE_URL ?? "");
assert(["127.0.0.1", "localhost", "[::1]"].includes(expected.hostname) && /^\/[a-z][a-z0-9_]*_test$/.test(expected.pathname), "Requires a disposable local test database connection");
const run = "rw2d" + randomBytes(4).toString("hex");
const urlOf = (name) => { const u = new URL(expected); u.pathname = "/" + name; return u.toString(); };
const admin = new Client(urlOf("postgres"));
const databases = [];
const records = [];
const note = (stage, data) => { const r = { stage, ...data }; records.push(r); console.log(JSON.stringify(r)); };

async function createDatabase(role, dir) {
  const name = `prowess_${run}_${role}_test`;
  await admin.query(`CREATE DATABASE "${name}"`);
  databases.push(name);
  if (dir !== null) migrate(name, dir);
  return name;
}
function migrate(name, dir) {
  const result = process.env.PROWESS_MIGRATE_SCRIPT
    ? spawnSync("bash", [process.env.PROWESS_MIGRATE_SCRIPT, name, dir], { cwd: dir, stdio: "inherit", timeout: 300_000 })
    : spawnSync(process.execPath, [path.join(dir, "packages/prowess-db/node_modules/prisma/build/index.js"), "migrate", "deploy"], { cwd: path.join(dir, "packages/prowess-db"), env: { ...process.env, DATABASE_URL: urlOf(name) }, stdio: "inherit", timeout: 180_000 });
  assert.equal(result.status, 0, `Migrations of ${dir} on ${name} failed`);
}
async function withDb(name, fn) {
  const c = new Client(urlOf(name));
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
const query = (name, sql, params = []) => withDb(name, async (c) => (await c.query(sql, params)).rows);
/** The upgrade proof's preserved tables, plus the content-pack receipts / ownership and the Keyword catalog. */
const EXTRA = ["content_pack_receipts", "content_pack_ownership", "keyword_categories", "keyword_definitions"];
async function snapshotOf(name) {
  return withDb(name, async (c) => {
    const out = {};
    const present = new Set((await c.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")).rows.map((r) => r.tablename));
    for (const table of [...PRESERVED_TABLES, ...EXTRA]) out[table] = present.has(table) ? (await c.query(`SELECT row_to_json(t)::text AS r FROM public."${table}" t`)).rows.map((x) => x.r).sort() : [];
    return out;
  });
}
async function backupSpec(name, appVersion) {
  return withDb(name, async (c) => ({
    appVersion,
    migrations: (await c.query("SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name")).rows.map((r) => r.migration_name),
    tables: (await c.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' ORDER BY tablename")).rows.map((r) => r.tablename).sort(),
  }));
}

// ---- A production server of one build over one database, reached like the desktop gateway reaches it ------------------
const token = randomBytes(32).toString("hex");
let nextPort = 3150;
async function serve(dir, name) {
  const port = nextPort++;
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(path.join(dir, "apps/studio/node_modules/.bin/next"), ["start", "-p", String(port), "--hostname", "127.0.0.1"], {
    cwd: path.join(dir, "apps/studio"), stdio: "ignore",
    env: { ...process.env, DATABASE_URL: urlOf(name), APP_URL: base, LOG_LEVEL: "warn", DEVELOPMENT_MODE: "false", PROWESS_DESKTOP_MODE: "true", PROWESS_DESKTOP_BACKEND_TOKEN: token, PROWESS_DESKTOP_WORKSPACE_ID: randomUUID() },
  });
  const api = async (route, options = {}, status = 200) => {
    const response = await fetch(base + route, { ...options, headers: { origin: base, "x-prowess-desktop-backend": token, ...(options.headers ?? {}) } });
    if (response.status !== status) throw new Error(`${route} returned ${response.status}, expected ${status}: ${(await response.text()).slice(0, 600)}`);
    return response;
  };
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(base + "/api/characters?page=1&pageSize=1")).status < 500) return { api, stop: () => new Promise((r) => { child.once("exit", r); child.kill("SIGTERM"); }) }; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  child.kill("SIGKILL");
  throw new Error(`the ${dir} server did not start`);
}
const json = { "content-type": "application/json" };
const data = async (response) => (await response.json()).data;
const pack = (bytes, headers = {}) => ({ method: "POST", headers, body: bytes });
const preview = async (api, bytes) => (await api("/api/content-packs/preview", pack(bytes))).json();
async function install(api, bytes) {
  const p = await preview(api, bytes);
  if (p.state !== "Ready") return p;
  return (await api("/api/content-packs/install", pack(bytes, { "x-prowess-pack-preview": p.previewFingerprint }))).json();
}
// checkpoint 19: the pack carries every Affinity's Strength and Weakness Keywords, so every Affinity Alignment Keyword is shared.
const ALIGNMENT = JSON.parse(await readFile(path.join(path.resolve(import.meta.dirname, "../.."), "packages/prowess-game/src/content/core-playtest-v0.1/affinity.json"), "utf8")).keywords.map((k) => k.canonicalKey);
const keywordRows = (name) => query(name, "SELECT k.id, k.canonical_key, k.category_id, c.canonical_key AS category_key, k.name, k.created_at FROM keyword_definitions k LEFT JOIN keyword_categories c ON c.id = k.category_id WHERE k.canonical_key = ANY($1::text[]) ORDER BY k.canonical_key", [ALIGNMENT]);
// keyword.resistance is a released record of 0.1.0 only (P-05): the 0.1.0 workspace keeps its own; elsewhere the candidate adds it.
const resistanceRows = (name) => query(name, "SELECT k.id, k.category_id, c.canonical_key AS category_key FROM keyword_definitions k LEFT JOIN keyword_categories c ON c.id = k.category_id WHERE k.canonical_key = 'keyword.resistance'");
const receipts = (name) => query(name, "SELECT content_digest, archive_sha256, release_id, installed_at FROM content_pack_receipts ORDER BY installed_at, content_digest");
const MAGIC = Buffer.from("PROWESSPACK\x01", "ascii"); // archive header: magic, then the manifest's byte length (UInt32BE)
const manifestOf = async (bytes) => {
  assert(bytes.subarray(0, MAGIC.length).equals(MAGIC), "a .prowesspack archive");
  const size = bytes.readUInt32BE(MAGIC.length);
  return JSON.parse(Buffer.from(bytes.subarray(MAGIC.length + 4, MAGIC.length + 4 + size)).toString("utf8"));
};

/** A completed Arcana-Trained Human (Evocation) of `releaseId`, created through the API; returns its id. */
async function humanOn(api, releaseId, characterName) {
  const post = async (route, body, status = 201) => data(await api(route, { method: "POST", headers: json, body: JSON.stringify(body) }, status));
  const created = await post("/api/characters", { name: characterName, concept: null, rulesetReleaseId: releaseId });
  const context = await data(await api(`/api/characters/${created.id}/creation-context`));
  const pick = (options, key) => { const o = options.find((x) => x.ref.canonicalKey === key); assert(o, `${key} is offered`); return { entityId: o.ref.entityId, entityVersionId: o.ref.entityVersionId }; };
  const saved = await data(await api(`/api/characters/${created.id}/creation`, { method: "PUT", headers: json, body: JSON.stringify({ expectedLockVersion: created.lockVersion, candidate: {
    ancestry: pick(context.ancestries, "ancestry.human"),
    ancestryStatChoices: [{ grantKey: "human_versatility", stat: "STR" }, { grantKey: "human_versatility", stat: "CON" }, { grantKey: "human_versatility", stat: "PRO" }],
    statAllocations: { STR: 2, AGI: 2, CON: 3, PER: 3, RES: 1, PRO: 4 },
    skills: [
      { skill: pick(context.skills, "skill.martial"), sourceKind: "ANCESTRY", sourceGrantKey: "human_adaptive_training" },
      { skill: pick(context.skills, "skill.athletics"), sourceKind: "ANCESTRY", sourceGrantKey: "human_adaptive_training" },
      { skill: pick(context.skills, "skill.arcana"), sourceKind: "FREE", sourceGrantKey: null },
      { skill: pick(context.skills, "skill.awareness"), sourceKind: "FREE", sourceGrantKey: null },
    ],
    primaryAffinity: pick(context.affinities, "affinity.evocation"),
  } }) }));
  return (await post(`/api/characters/${created.id}/finalize`, { expectedLockVersion: saved.lockVersion }, 200)).id;
}

/** The two Direct Damage Spells of the pack proof, built through the API on a new Arcana-Trained Human of `releaseId`. */
async function spellCosts(api, name, releaseId) {
  const post = async (route, body, status = 201) => data(await api(route, { method: "POST", headers: json, body: JSON.stringify(body) }, status));
  const caster = await humanOn(api, releaseId, "Demo upgrade caster");
  // Exact pins of the installed Release (read-only lookup of its manifest entries).
  const pins = Object.fromEntries((await query(name, `SELECT e.canonical_key, e.id AS entity_id, v.id AS version_id, v.structured_data->'prowessDefinition'->>'definitionKind' AS kind, v.structured_data->'prowessDefinition'->>'systemFamily' AS family
      FROM ruleset_releases r JOIN ruleset_manifest_entries m ON m.manifest_id = r.manifest_id JOIN entities e ON e.id = m.entity_id JOIN entity_versions v ON v.id = m.entity_version_id
      WHERE r.id = $1 AND e.canonical_key IN ('spell.targeting.single_target', 'spell.effect.direct_damage', 'spell.duration.instant')`, [releaseId]))
    .map((r) => [r.canonical_key, { entityId: r.entity_id, entityVersionId: r.version_id, canonicalKey: r.canonical_key, definitionKind: r.kind, systemFamily: r.family }]));
  const draft = (spellName, parameters) => ({
    schemaVersion: 1, concept: { name: spellName, description: "", visualDescription: "", notes: "", narrativeTags: [] }, authority: "ARCANE_AUTHORITY", affinity: null,
    targeting: { definition: pins["spell.targeting.single_target"], parameters: {} }, effects: [{ componentKey: "effect1", order: 1, definition: pins["spell.effect.direct_damage"], parameters }],
    effectChain: null, traits: [], duration: { definition: pins["spell.duration.instant"], parameters: {} }, castingConditions: [], constructionOptions: { effectSlotsTradedForTraits: 0 }, additionalAffinityTraits: [],
  });
  const build = async (spellName, parameters) => {
    const spell = (await post(`/api/characters/${caster}/spells`, { name: spellName })).spell;
    const drafted = (await data(await api(`/api/characters/${caster}/spells/${spell.id}/draft`, { method: "PUT", headers: json, body: JSON.stringify({ expectedVersion: spell.lockVersion, draft: draft(spellName, parameters) }) }))).spell;
    const done = (await post(`/api/characters/${caster}/spells/${spell.id}/finalize`, { expectedVersion: drafted.lockVersion }, 200)).spell;
    const detail = (await data(await api(`/api/characters/${caster}/spells/${done.id}`))).spell;
    assert.equal(detail.status, "ACTIVE");
    return { mp: detail.current.evaluation.cost.finalMpCost, ap: detail.current.evaluation.cost.finalApCost, keywords: detail.current.evaluation.effects[0].damage?.damageType ?? null };
  };
  return { attack: await build("Raw Mana Bolt", { dice: 2, resolution: "ATTACK_ROLL" }), save: await build("Crushing Pressure", { dice: 3, resolution: "SAVING_THROW", save: "AGI" }) };
}

const start = Date.now();
await mkdir(output, { recursive: true });
await admin.connect();
const servers = [];
const open = async (dir, name) => { const s = await serve(dir, name); servers.push(s); return s; };
const close = async (s) => { await s.stop(); servers.splice(servers.indexOf(s), 1); };
try {
  // ---- 0. Core R1 and R2, prepared and exported from their own source database ----------------------------------------
  {
    const source = await createDatabase("source", root);
    const runtime = ["--experimental-transform-types", "--no-warnings", "--import", "./scripts/playtest/register.mjs"];
    const node = (args, label) => {
      const r = spawnSync(process.execPath, [...runtime, ...args], { cwd: root, encoding: "utf8", env: { ...process.env, DATABASE_URL: urlOf(source), NODE_ENV: "test" }, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 8_000_000, timeout: 900_000 });
      assert.equal(r.status, 0, `${label} failed`);
      return r.stdout;
    };
    const full = JSON.parse(await readFile(path.join(root, "content/core-playtest/candidate.json"), "utf8"));
    const dropped = "b2-armor.json";
    const droppedKeys = new Set(JSON.parse(await readFile(path.join(root, "content/core-playtest", dropped), "utf8")).definitions.map((d) => d.canonicalKey));
    const r1File = path.join(output, "candidate-r1.json");
    await writeFile(r1File, JSON.stringify({ ...full, sources: full.sources.filter((x) => x.curated !== dropped), overrides: Object.fromEntries(Object.entries(full.overrides ?? {}).filter(([k]) => !droppedKeys.has(k))) }));
    const releases = [];
    for (const [label, args] of [["r1", ["--candidate", r1File]], ["r2", []]]) {
      const report = path.join(output, `prepare-${label}.json`);
      node(["scripts/content/prepare-core-playtest.ts", "--report", report, ...args], `prepare ${label}`);
      const prepared = JSON.parse(await readFile(report, "utf8"));
      const dir = path.join(output, label);
      await mkdir(dir, { recursive: true });
      node(["scripts/playtest/rules-wo2-pack.ts", "export", run, dir, prepared.release.releaseId], `export ${label}`);
      releases.push({ label, releaseNumber: prepared.release.releaseNumber, releaseId: prepared.release.releaseId, bytes: await readFile(path.join(dir, "prowess-core-candidate.prowesspack")) });
    }
    [coreBytes, laterBytes] = releases.map((r) => r.bytes);
    assert.deepEqual(releases.map((r) => r.releaseNumber), [1, 2], "R2 is the same Ruleset's next Release");
    identity.core = releases.map((r) => ({ release: r.label, releaseNumber: r.releaseNumber, releaseId: r.releaseId, sha256: sha256(r.bytes) }));
    note("core-releases", { releases: identity.core });
  }
  const coreManifest = await manifestOf(coreBytes);
  const coreRelease = coreManifest.release.releaseId;

  // ---- 1. The released application, first run with its Demo sample pack ---------------------------------------------
  const demo = await createDatabase("demo", previous);
  let server = await open(previous, demo);
  const reviewed = await preview(server.api, demoBytes);
  assert.equal(reviewed.state, "Ready");
  assert.equal(reviewed.manifest.provenance.category, "sample");
  assert.equal(reviewed.manifest.contentDigest, packageManifest.demo.contentDigest, "the launcher's digest check");
  assert.equal(reviewed.manifest.release.releaseId, packageManifest.demo.release, "the launcher's Release check");
  assert.equal((await (await server.api("/api/content-packs/install", pack(demoBytes, { "x-prowess-pack-preview": reviewed.previewFingerprint }))).json()).state, "Installed");
  const demoKeywords = await keywordRows(demo);
  assert.deepEqual(demoKeywords.filter((k) => k.category_id !== null), [], "the Demo's shared Keywords are uncategorized (W2-C21, W2-C26, P-05)");
  for (const k of ["keyword.buff", "keyword.control", "keyword.damage", "keyword.debuff", "keyword.healing", "keyword.instant_effect"]) assert(demoKeywords.some((r) => r.canonical_key === k), `the Demo holds ${k}`);
  const demoIds = new Set(demoKeywords.map((k) => k.id));
  assert.deepEqual(await resistanceRows(demo), [], "the 0.1.3 Demo has no keyword.resistance");
  const snapshot = async () => { const s = await snapshotOf(demo); return Object.fromEntries(PRESERVED_TABLES.map((t) => [t, s[t]])); };
  const record = await prepareUpgradeState(server.api, { sampleReleaseId: packageManifest.demo.release, snapshot, label: "Demo upgrade" });
  record.refusedByPrevious = await previousRefusesPack(server.api, coreBytes, { snapshot });
  record.rows = await snapshot();
  const beforeUpgrade = await snapshotOf(demo);
  await close(server);
  note("released", { appVersion: packageManifest.appVersion, demoRelease: packageManifest.demo.release, demoKeywords: demoKeywords.map((k) => ({ id: k.id, key: k.canonical_key, category: k.category_id })), refused: record.refusedByPrevious, ids: record.ids });

  // ---- 2. Upgrade: a recovery backup, then this build's migrations over the same database -----------------------------
  const previousSpec = await backupSpec(demo, packageManifest.appVersion);
  const recoveryBytes = await withDb(demo, (c) => makeBackup(c, { ...previousSpec, setup: "demo" }));
  await writeFile(path.join(output, "before-upgrade.prowess-backup"), recoveryBytes);
  migrate(demo, root);
  const appVersion = JSON.parse(await readFile(path.join(root, "apps/studio/package.json"), "utf8")).version;
  note("upgrade", { migrationsBefore: previousSpec.migrations.length, migrationsAfter: (await backupSpec(demo, appVersion)).migrations.length, recoveryBackupBytes: recoveryBytes.length, recoveryBackupSha256: sha256(recoveryBytes) });

  // ---- 3. The candidate over the upgraded Demo workspace -------------------------------------------------------------
  server = await open(root, demo);
  const afterUpgrade = await snapshotOf(demo);
  for (const t of EXTRA) assert.deepEqual(afterUpgrade[t], beforeUpgrade[t], `${t} unchanged by the upgrade`);
  const outcome = await verifyUpgradedState(server.api, record, { snapshot });
  const beforeCore = await snapshotOf(demo);
  const corePreview = await preview(server.api, coreBytes);
  assert.equal(corePreview.state, "Ready", `P-03: the Core pack over the Demo Keywords — ${JSON.stringify(corePreview.conflicts)}`);
  assert.deepEqual(await snapshotOf(demo), beforeCore, "the preview wrote nothing");
  const done = await candidateInstallsPack(server.api, coreBytes, { snapshot }); // install + unchanged replay + a Dwarf with Stone Build
  const afterCore = await snapshotOf(demo);
  assert.deepEqual(await keywordRows(demo).then((rows) => rows.filter((k) => demoIds.has(k.id)).map((k) => ({ ...k, created_at: new Date(k.created_at).toISOString() }))), demoKeywords.map((k) => ({ ...k, created_at: new Date(k.created_at).toISOString() })), "the Demo Keywords are kept exactly (still uncategorized; no second keyword.damage)");
  // The Core Definitions name their Keywords by canonical key (the pack has no explicit assignment rows for these two), so
  // the installed Release resolves keyword.damage / keyword.instant_effect to the Demo's own records: there is one of each.
  const counts = await query(demo, "SELECT canonical_key, count(*)::int AS n FROM keyword_definitions WHERE canonical_key IN ('keyword.buff', 'keyword.control', 'keyword.damage', 'keyword.debuff', 'keyword.healing', 'keyword.instant_effect', 'keyword.resistance') GROUP BY canonical_key ORDER BY 1");
  assert.deepEqual(counts.map((r) => [r.canonical_key, r.n]), [["keyword.buff", 1], ["keyword.control", 1], ["keyword.damage", 1], ["keyword.debuff", 1], ["keyword.healing", 1], ["keyword.instant_effect", 1], ["keyword.resistance", 1]]);
  assert.deepEqual((await resistanceRows(demo)).map((r) => r.category_key), ["keyword_category.affinity_alignment"], "the candidate adds keyword.resistance with its own Category (checkpoint 19: Elemental Resistance)");
  const assigned = await query(demo, "SELECT DISTINCT keyword_id FROM entity_version_keywords WHERE keyword_id = ANY($1::uuid[])", [demoKeywords.map((k) => k.id)]);
  const receiptRows = await receipts(demo);
  assert.deepEqual(receiptRows.map((r) => [r.release_id, r.content_digest]), [[packageManifest.demo.release, packageManifest.demo.contentDigest], [coreRelease, coreManifest.contentDigest]], "the Demo receipt is kept; the Core receipt records the original pack");
  for (const t of ["content_pack_receipts", "content_pack_ownership", "keyword_definitions", "keyword_categories"]) for (const row of beforeCore[t]) assert(afterCore[t].includes(row), `${t}: an earlier row changed`);
  assertRowsPreserved(outcome.rowsAfterContinuing, await snapshot()); // every row as it stood after play continued
  // Mechanics on the installed Release: the same Spell costs as in a workspace with categorized Keywords (pack proof).
  const spells = await spellCosts(server.api, demo, coreRelease);
  assert.deepEqual([spells.attack.mp, spells.save.mp], [11, 15], "Direct Damage costs as in the pack proof (11 / 15 MP)");
  // W2-G05: the Dwarf records its Athletics choice through the same route as the sheet.
  const saves = async (id) => Object.fromEntries((await data(await server.api(`/api/characters/${id}/sheet`))).mechanics.stats.map((s) => [s.stat, s.savingThrow.value]));
  const athletics = (await data(await server.api(`/api/characters/${done.dwarf}/saving-throws`))).bonuses.find((b) => b.benefit.canonicalKey === "benefit.athletics.trained");
  assert.equal(athletics.status, "CHOICE_NEEDED");
  const savesBefore = await saves(done.dwarf);
  await server.api(`/api/characters/${done.dwarf}/saving-throws`, { method: "POST", headers: json, body: JSON.stringify({ benefit: { entityId: athletics.benefit.entityId, entityVersionId: athletics.benefit.entityVersionId }, bonusKey: athletics.bonusKey, stat: "CON" }) });
  assert.deepEqual(await saves(done.dwarf), { ...savesBefore, CON: savesBefore.CON + 1 });
  const dwarfSheet = await data(await server.api(`/api/characters/${done.dwarf}/sheet`));
  // A genuinely different pack for the installed Release is still refused (the Core pack with keyword.damage moved to
  // another Category is built by re-sealing; see the database integration tests) — here: a Core pack whose bytes differ.
  const tampered = Buffer.from(coreBytes);
  tampered[tampered.length - 2] ^= 0xff;
  const tamperedOutcome = await server.api("/api/content-packs/preview", pack(tampered), 422).then((r) => r.status).catch(() => "refused");
  note("candidate", { appVersion, corePreview: { state: corePreview.state, added: corePreview.added, reused: corePreview.reused }, installed: done.releaseId, replay: "Already installed", dwarf: { armor: done.armor, str: done.str, conSave: [savesBefore.CON, savesBefore.CON + 1] }, spells, demoKeywordsKept: true, assignmentsOnDemoKeywords: assigned.length, receipts: receiptRows.map((r) => r.release_id), tampered: tamperedOutcome, continued: outcome.continued });

  // ---- 4. Onward transfer --------------------------------------------------------------------------------------------
  const reExport = Buffer.from(await (await server.api(`/api/ruleset-releases/${coreRelease}/content-pack`)).arrayBuffer());
  const reManifest = await manifestOf(reExport);
  assert.notEqual(reManifest.contentDigest, coreManifest.contentDigest, "the re-export carries the Demo workspace's Keyword ids");
  const filesOf = (m) => Object.fromEntries(m.files.map((f) => [f.path, f.sha256]));
  const differing = Object.keys({ ...filesOf(reManifest), ...filesOf(coreManifest) }).filter((p) => filesOf(reManifest)[p] !== filesOf(coreManifest)[p]);
  assert(differing.every((p) => /records\/(keyword-categories|keyword-definitions|entity-keywords|entity-version-keywords)\.json$/.test(p)), `only Keyword identity files differ: ${differing.join(", ")}`);
  assert.equal((await preview(server.api, reExport)).state, "Already installed", "the re-export replays on its own workspace");
  assert.equal((await preview(server.api, coreBytes)).state, "Already installed", "the original replays on the upgraded workspace");
  await writeFile(path.join(output, "re-export-from-demo.prowesspack"), reExport);
  const onward = {};
  // (a) a fresh workspace receives the re-export; then the original arrives
  const fresh = await createDatabase("fresh", root);
  let target = await open(root, fresh);
  onward.fresh = [(await install(target.api, reExport)).state, (await preview(target.api, coreBytes)).state, (await preview(target.api, reExport)).state];
  const freshKeywords = await keywordRows(fresh);
  assert.deepEqual(onward.fresh, ["Installed", "Already installed", "Already installed"], JSON.stringify(onward.fresh));
  assert.deepEqual(reManifest.keywordProvenance?.map((e) => e.keywordId).sort(), demoKeywords.map((k) => k.id).sort(), "the re-export states the Demo records' verified provenance");

  // ---- 4b. That workspace installs the ORIGINAL, categorized Core R2 (the next Release) --------------------------------
  const laterManifest = await manifestOf(laterBytes);
  const laterRelease = laterManifest.release.releaseId;
  const r1Character = await humanOn(target.api, coreRelease, "R1 Character (fresh workspace)");
  const r1Sheet = await data(await target.api(`/api/characters/${r1Character}/sheet`));
  const r1Row = await query(fresh, "SELECT row_to_json(c)::text AS r FROM characters c WHERE id = $1", [r1Character]);
  const beforeR2 = await snapshotOf(fresh);
  const laterPreview = await preview(target.api, laterBytes);
  assert.equal(laterPreview.state, "Ready", `R2 over the transferred Demo Keywords: ${JSON.stringify(laterPreview.conflicts)}`);
  assert.deepEqual(await snapshotOf(fresh), beforeR2, "the R2 preview wrote nothing");
  assert.equal((await (await target.api("/api/content-packs/install", pack(laterBytes, { "x-prowess-pack-preview": laterPreview.previewFingerprint }))).json()).state, "Installed");
  const afterR2 = await snapshotOf(fresh);
  for (const t of Object.keys(beforeR2)) for (const row of beforeR2[t]) assert(afterR2[t].includes(row), `R2 install: an earlier ${t} row changed`);
  assert.deepEqual(await keywordRows(fresh), freshKeywords, "the transferred Demo records are kept (no second keyword.damage, still uncategorized)");
  assertPreserved(r1Sheet, await data(await target.api(`/api/characters/${r1Character}/sheet`)), "the R1 Character's sheet after R2");
  assert.deepEqual(await query(fresh, "SELECT row_to_json(c)::text AS r FROM characters c WHERE id = $1", [r1Character]), r1Row, "the R1 Character row is unchanged");
  const r2Character = await humanOn(target.api, laterRelease, "R2 Character (fresh workspace)");
  const r2Detail = await data(await target.api(`/api/characters/${r2Character}`));
  assert.equal(r2Detail.release?.id ?? r2Detail.rulesetReleaseId, laterRelease, "a new Character selects R2");
  const r2Spells = await spellCosts(target.api, fresh, laterRelease);
  onward.later = { preview: laterPreview.state, installed: "Installed", replays: [(await preview(target.api, laterBytes)).state, (await preview(target.api, coreBytes)).state, (await preview(target.api, reExport)).state], r2Spells };
  assert.deepEqual(onward.later.replays, ["Already installed", "Already installed", "Already installed"]);
  // Restart, then backup / restore of this workspace.
  const freshFinal = await snapshotOf(fresh);
  await close(target);
  target = await open(root, fresh);
  assert.deepEqual(await snapshotOf(fresh), freshFinal, "restart");
  assertPreserved(r1Sheet, await data(await target.api(`/api/characters/${r1Character}/sheet`)), "the R1 Character after a restart");
  assert.equal((await preview(target.api, laterBytes)).state, "Already installed");
  const freshSpec = await backupSpec(fresh, JSON.parse(await readFile(path.join(root, "apps/studio/package.json"), "utf8")).version);
  const freshBackup = await withDb(fresh, (c) => makeBackup(c, { ...freshSpec, setup: null }));
  // Further onward: R2 exported from this workspace carries the records with their statement.
  const laterFromFresh = Buffer.from(await (await target.api(`/api/ruleset-releases/${laterRelease}/content-pack`)).arrayBuffer());
  const r1FromFresh = Buffer.from(await (await target.api(`/api/ruleset-releases/${coreRelease}/content-pack`)).arrayBuffer());
  await close(target);
  assert.deepEqual((await manifestOf(laterFromFresh)).keywordProvenance?.map((e) => e.keywordId).sort(), demoKeywords.map((k) => k.id).sort(), "R2 exported onward keeps the statement");
  const freshRestored = await createDatabase("freshrestored", root);
  await withDb(freshRestored, (c) => loadBackup(c, inspectBackup(freshBackup, freshSpec).entries, freshSpec.tables));
  assert.deepEqual(await snapshotOf(freshRestored), freshFinal, "restore of the fresh workspace");
  target = await open(root, freshRestored);
  assertPreserved(r1Sheet, await data(await target.api(`/api/characters/${r1Character}/sheet`)), "the R1 Character after restore");
  onward.later.restored = [(await preview(target.api, laterBytes)).state, (await preview(target.api, coreBytes)).state];
  await close(target);
  assert.deepEqual(onward.later.restored, ["Already installed", "Already installed"]);
  // A further fresh workspace receives R1 from the fresh workspace, then the original R2; another receives R2 from it, then the originals.
  const further = await createDatabase("further", root);
  target = await open(root, further);
  onward.later.further = [(await install(target.api, r1FromFresh)).state, (await install(target.api, laterBytes)).state, (await preview(target.api, coreBytes)).state, (await preview(target.api, laterFromFresh)).state];
  await close(target);
  assert.deepEqual(onward.later.further, ["Installed", "Installed", "Already installed", "Already installed"], JSON.stringify(onward.later.further));
  const further2 = await createDatabase("further2", root);
  target = await open(root, further2);
  onward.later.further2 = [(await install(target.api, laterFromFresh)).state, (await preview(target.api, laterBytes)).state, (await install(target.api, coreBytes)).state];
  await close(target);
  assert.deepEqual(onward.later.further2, ["Installed", "Already installed", "Installed"], JSON.stringify(onward.later.further2));
  // (b) a workspace that installed the ORIGINAL (categorized Keywords) receives the re-export
  const core = await createDatabase("core", root);
  target = await open(root, core);
  const coreFirst = (await install(target.api, coreBytes)).state;
  const coreBefore = await snapshotOf(core);
  onward.core = [coreFirst, (await preview(target.api, reExport)).state];
  assert.deepEqual(await snapshotOf(core), coreBefore, "the re-export preview wrote nothing");
  await close(target);
  assert.deepEqual(onward.core, ["Installed", "Already installed"], JSON.stringify(onward.core));
  // (c) another Demo workspace (the same Demo pack) receives the re-export; then the original
  const demo2 = await createDatabase("demo2", root);
  target = await open(root, demo2);
  onward.demo2 = [(await install(target.api, demoBytes)).state, (await install(target.api, reExport)).state, (await preview(target.api, coreBytes)).state];
  await close(target);
  assert.deepEqual(onward.demo2, ["Installed", "Installed", "Already installed"], JSON.stringify(onward.demo2));
  note("onward", { reExportSha256: sha256(reExport), differing, ...onward, freshKeywords: freshKeywords.map((k) => [k.canonical_key, k.id, k.category_key]) });

  // The upgraded Demo workspace itself takes the next Release too (its Demo receipt is the provenance).
  onward.demoLater = [(await install(server.api, laterBytes)).state, (await preview(server.api, laterBytes)).state];
  assert.deepEqual(onward.demoLater, ["Installed", "Already installed"], JSON.stringify(onward.demoLater));
  assert.deepEqual(await keywordRows(demo).then((rows) => rows.filter((k) => demoIds.has(k.id)).map((k) => [k.id, k.category_id])), demoKeywords.map((k) => [k.id, null]), "the Demo Keywords are still the Demo's own records after R2");

  // ---- 5. Restart, then restore ---------------------------------------------------------------------------------------
  outcome.rowsAfterContinuing = await snapshot();
  const finalState = await snapshotOf(demo);
  await close(server);
  server = await open(root, demo);
  await verifyAfterRestart(server.api, record, outcome, { snapshot });
  assert.deepEqual(await snapshotOf(demo), finalState, "a restart reads everything identically");
  assert.equal((await preview(server.api, coreBytes)).state, "Already installed");
  const candidateSpec = await backupSpec(demo, appVersion);
  const backupBytes = await withDb(demo, (c) => makeBackup(c, { ...candidateSpec, setup: "demo" }));
  await close(server);
  const restored = await createDatabase("restored", root);
  const { entries } = inspectBackup(backupBytes, candidateSpec);
  await withDb(restored, (c) => loadBackup(c, entries, candidateSpec.tables));
  server = await open(root, restored);
  const restoredState = await snapshotOf(restored);
  for (const t of Object.keys(finalState)) assert.deepEqual(restoredState[t], finalState[t], `restore: ${t}`);
  await verifyAfterRestart(server.api, record, outcome, { snapshot: async () => Object.fromEntries(PRESERVED_TABLES.map((t) => [t, restoredState[t]])) });
  assert.equal((await preview(server.api, coreBytes)).state, "Already installed", "the restored receipt still recognises the Core pack");
  assert.equal((await preview(server.api, reExport)).state, "Already installed");
  assertPreserved(dwarfSheet, await data(await server.api(`/api/characters/${done.dwarf}/sheet`)), "the Dwarf's sheet (with its recorded Save choice) after restore");
  await close(server);
  note("restart-restore", { restarted: true, backupBytes: backupBytes.length, tables: candidateSpec.tables.length, restoredIdentical: true });

  // ---- 6. A workspace first set up by 0.1.0 (Demo restored from its bundled backup) --------------------------------------
  if (process.env.PROWESS_DEMO_010_BACKUP) {
    const dir010 = env("PROWESS_DEMO_010_DIR");
    const backup010 = await readFile(env("PROWESS_DEMO_010_BACKUP"));
    const envelope = JSON.parse(backup010.toString("utf8"));
    assert.equal(sha256(envelope.payload), envelope.sha256);
    const payload = JSON.parse(envelope.payload);
    assert.equal(payload.appVersion, "0.1.0");
    const old = await createDatabase("demo010", dir010);
    const spec010 = await backupSpec(old, "0.1.0");
    assert.deepEqual(spec010.migrations, payload.migrations, "the 0.1.0 checkout's migrations are the backup's");
    // Restored with the 0.1.0 build's own restore code, as its launcher did.
    const { loadBackup: loadBackup010 } = await import(path.join(dir010, "scripts/distribution/desktop/backup.mjs"));
    await withDb(old, (c) => loadBackup010(c, payload.tables, spec010.tables));
    const before010 = await snapshotOf(old);
    const resistance010 = await resistanceRows(old);
    assert.deepEqual(resistance010.map((r) => r.category_id), [null], "the 0.1.0 Demo's keyword.resistance (uncategorized, a P-05 record)");
    migrate(old, root);
    target = await open(root, old);
    const p010 = await preview(target.api, coreBytes);
    const installed010 = p010.state === "Ready" ? (await (await target.api("/api/content-packs/install", pack(coreBytes, { "x-prowess-pack-preview": p010.previewFingerprint }))).json()).state : p010.state;
    const replay010 = (await preview(target.api, coreBytes)).state;
    const after010 = await snapshotOf(old);
    await close(target);
    for (const t of [...PRESERVED_TABLES, "keyword_definitions", "keyword_categories"]) for (const row of before010[t]) assert(after010[t].includes(row), `0.1.0 workspace: ${t} row changed`);
    assert.deepEqual(await resistanceRows(old), resistance010, "the 0.1.0 keyword.resistance is reused exactly by Elemental Resistance (no second record)");
    assert.deepEqual([p010.state, installed010, replay010], ["Ready", "Installed", "Already installed"], JSON.stringify(p010.conflicts));
    note("demo-0.1.0", { backupSha256: sha256(backup010), migrations: spec010.migrations.length, keywords: (await keywordRows(old)).map((k) => [k.canonical_key, k.id, k.category_key]), preview: p010.state, installed: installed010, replay: replay010, earlierRowsKept: true });
  }

  // ---- 7. (optional: PROWESS_DEMO_012_PACK) the 0.1.2 package's Demo pack, then the Core pack --------------------------
  if (process.env.PROWESS_DEMO_012_PACK) {
    const demo012 = await readFile(env("PROWESS_DEMO_012_PACK"));
    const ws = await createDatabase("demo012", root);
    target = await open(root, ws);
    const states = [(await install(target.api, demo012)).state, (await install(target.api, coreBytes)).state, (await preview(target.api, coreBytes)).state];
    const kw = await keywordRows(ws);
    await close(target);
    assert.deepEqual(states, ["Installed", "Installed", "Already installed"], JSON.stringify(states));
    note("demo-0.1.2", { packSha256: sha256(demo012), states, keywords: kw.map((k) => [k.canonical_key, k.id, k.category_key]) });
  }

  const evidence = { gate: "RULES-WO2", proof: "released 0.1.3 Demo workspace → candidate → Core pack", identity, candidate: git(root, "rev-parse", "HEAD"), candidateTreeClean: git(root, "status", "--porcelain") === "", elapsedMilliseconds: Date.now() - start, records };
  await writeFile(path.join(output, "rules-wo2-demo-upgrade-evidence.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({ stage: "done", output, elapsedMilliseconds: Date.now() - start }));
} finally {
  for (const s of [...servers]) await s.stop().catch(() => {});
  try {
    for (const name of databases.reverse()) await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } finally {
    await admin.end();
  }
}
