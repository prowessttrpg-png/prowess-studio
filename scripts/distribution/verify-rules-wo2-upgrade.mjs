import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

/**
 * RULES-WO2 — the candidate pack after upgrading from the RELEASED application (local proof; the installed Windows
 * proof is the CI job windows-upgrade).
 *
 *   PROWESS_PREVIOUS_BUILD_DIR  a checkout of the released build named by scripts/distribution/upgrade-baseline.json
 *                               (main 46ec828, app 0.1.3), dependencies installed and packages built
 *   PROWESS_RW2_PACK            the candidate .prowesspack (from verify-rules-wo2-pack.mjs)
 *
 *   one fresh DB, migrated with the RELEASED build's migrations
 *     → released build: an EQUIVALENT-KEYWORD workspace (constructed; not the released Demo workspace — see
 *       verify-rules-wo2-demo-upgrade.mjs): the shared Keywords as the Core module defines them, older Release, Character,
 *       play state, encounter; the pack is refused, nothing written
 *     → upgrade: this build's migrations are applied to the same DB (RULES-WO2 adds the empty worn-armor and Saving Throw
 *       choice tables), this build's code runs
 *     → candidate: everything recorded reads identically; the pack installs; replay writes nothing; Dwarf Armor + 2, + 4 worn;
 *       a recorded Athletics Save choice adds +1 to that Save
 *     → restart: a new process reads everything identically
 *
 * Only a disposable `*_test` database on a loopback host is created and dropped here.
 */
const root = path.resolve(import.meta.dirname, "../..");
const previous = path.resolve(process.env.PROWESS_PREVIOUS_BUILD_DIR ?? "");
assert(process.env.PROWESS_PREVIOUS_BUILD_DIR, "Set PROWESS_PREVIOUS_BUILD_DIR to a checkout of the released build");
const pack = path.resolve(process.env.PROWESS_RW2_PACK ?? "");
assert(process.env.PROWESS_RW2_PACK, "Set PROWESS_RW2_PACK to the candidate pack");
const baseline = JSON.parse(await readFile(path.join(root, "scripts/distribution/upgrade-baseline.json"), "utf8"));
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
assert.equal(git(previous, "rev-parse", "HEAD"), baseline.commit, "the previous checkout is the released build named by upgrade-baseline.json");
const requireDb = createRequire(path.join(root, "packages/prowess-db/package.json"));
const { Client } = requireDb("pg");
const expected = new URL(process.env.DATABASE_URL ?? "");
assert(["127.0.0.1", "localhost", "[::1]"].includes(expected.hostname) && /^\/[a-z][a-z0-9_]*_test$/.test(expected.pathname), "Requires a disposable local test database connection");
const output = path.resolve(process.env.PROWESS_RW2_EVIDENCE_DIR ?? path.join(root, "test-results", "rules-wo2-upgrade"));
const run = "rw2u" + randomBytes(4).toString("hex");
const name = `prowess_${run}_test`;
const url = new URL(expected);
url.pathname = "/" + name;
const admin = new URL(expected);
admin.pathname = "/postgres";
const client = new Client(admin.toString());
const records = [];

/** Applies one checkout's migration chain (`prisma migrate deploy`, or PROWESS_MIGRATE_SCRIPT <db> <checkout>). */
function migrate(dir) {
  const result = process.env.PROWESS_MIGRATE_SCRIPT
    ? spawnSync("bash", [process.env.PROWESS_MIGRATE_SCRIPT, name, dir], { cwd: dir, stdio: "inherit", timeout: 300_000 })
    : spawnSync(process.execPath, [path.join(dir, "packages/prowess-db/node_modules/prisma/build/index.js"), "migrate", "deploy"], { cwd: path.join(dir, "packages/prowess-db"), env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "inherit", timeout: 180_000 });
  assert.equal(result.status, 0, `Migrations of ${dir} failed`);
}
/** Runs the stage with one checkout's own code and TypeScript loader. */
function stage(dir, role) {
  const result = spawnSync(process.execPath, ["--experimental-transform-types", "--no-warnings", "--import", path.join(dir, "scripts/playtest/register.mjs"), path.join(root, "scripts/playtest/rules-wo2-upgrade.ts"), role, run, output, pack], {
    cwd: dir, encoding: "utf8", env: { ...process.env, DATABASE_URL: url.toString(), NODE_ENV: "test", PROWESS_CODE_ROOT: dir }, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 8_000_000, timeout: 600_000,
  });
  process.stdout.write(result.stdout ?? "");
  if (result.status !== 0) throw result.error ?? new Error(`RULES-WO2 upgrade stage ${role} failed`);
  for (const line of (result.stdout ?? "").split("\n")) if (/^\{"stage":/.test(line)) records.push(JSON.parse(line));
}

const start = Date.now();
await mkdir(output, { recursive: true });
await client.connect();
try {
  await client.query(`CREATE DATABASE "${name}"`);
  migrate(previous);
  stage(previous, "previous");
  migrate(root); // the upgrade: this build's migration chain over the released build's database
  stage(root, "candidate");
  stage(root, "resume");
  assert(records.some((r) => r.stage === "previous" && r.refused), "Missing the released build's refusal");
  assert(records.some((r) => r.stage === "candidate" && r.installed && r.dwarf.stoneBuild === 2 && r.dwarf.wornArmor === 4 && r.dwarf.conSaveChosen === r.dwarf.conSaveBefore + 1 && r.olderUnchanged), "Missing the upgraded install");
  assert(records.some((r) => r.stage === "resume" && r.unchanged), "Missing the restart");
  const evidence = { gate: "RULES-WO2", proof: "pack after upgrade from the released build (equivalent-Keyword workspace; not the released Demo workspace)", previous: { commit: baseline.commit, appVersion: baseline.appVersion }, candidate: git(root, "rev-parse", "HEAD"), elapsedMilliseconds: Date.now() - start, records };
  await writeFile(path.join(output, "rules-wo2-upgrade-evidence.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({ stage: "done", output, elapsedMilliseconds: Date.now() - start }));
} finally {
  try {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } finally {
    await client.end();
  }
}
