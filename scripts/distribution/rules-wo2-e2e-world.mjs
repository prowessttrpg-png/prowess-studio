import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

/**
 * RULES-WO2 — the workspace behind the Spell browser journey (apps/studio/tests/e2e/rules-wo2-spells.spec.ts), on
 * DISPOSABLE local databases only:
 *
 *   up    source DB   → scripts/content/prepare-core-playtest.ts publishes the candidate Release → export the .prowesspack
 *         workspace DB → a fresh workspace installs that pack (preview, then install) and gets one Arcana-Trained Human
 *         prints { workspaceUrl, releaseId, casterId, draftId, advancerId, healerId, pro, archiveSha256 } as one JSON line
 *   down  drops both databases
 *
 * Database names derive from DATABASE_URL's and end in `_test` on a loopback host.
 */
const root = path.resolve(import.meta.dirname, "../..");
const requireDb = createRequire(path.join(root, "packages/prowess-db/package.json"));
const { Client } = requireDb("pg");
const [command] = process.argv.slice(2);
assert(command === "up" || command === "down", "Usage: rules-wo2-e2e-world.mjs up|down");
const expected = new URL(process.env.DATABASE_URL ?? "");
assert(["127.0.0.1", "localhost", "[::1]"].includes(expected.hostname) && /^\/[a-z][a-z0-9_]*_test$/.test(expected.pathname), "The Spell journey requires a disposable local test database connection");
const base = expected.pathname.slice(1).replace(/_test$/, "");
const names = { source: `${base}_rw2spell_source_test`, workspace: `${base}_rw2spell_workspace_test` };
const url = (name) => { const u = new URL(expected); u.pathname = "/" + name; return u.toString(); };
const admin = new URL(expected);
admin.pathname = "/postgres";
const runtime = ["--experimental-transform-types", "--no-warnings", "--import", "./scripts/playtest/register.mjs"];
const prismaCli = path.join(root, "packages/prowess-db/node_modules/prisma/build/index.js");

function node(args, databaseUrl, label) {
  const result = spawnSync(process.execPath, [...runtime, ...args], { cwd: root, encoding: "utf8", env: { ...process.env, DATABASE_URL: databaseUrl, NODE_ENV: "test" }, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 8_000_000, timeout: 900_000 });
  if (result.status !== 0) throw result.error ?? new Error(`RULES-WO2 Spell journey: ${label} failed\n${result.stdout ?? ""}`);
  return result.stdout ?? "";
}
async function drop(client) {
  for (const name of Object.values(names)) await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
}

const client = new Client(admin.toString());
await client.connect();
try {
  await drop(client);
  if (command === "up") {
    for (const name of Object.values(names)) {
      await client.query(`CREATE DATABASE "${name}"`);
      // PROWESS_MIGRATE_SCRIPT (optional): a local script applying the same migration chain, for environments without the
      // Prisma schema engine. CI uses `prisma migrate deploy`.
      const deploy = process.env.PROWESS_MIGRATE_SCRIPT
        ? spawnSync("bash", [process.env.PROWESS_MIGRATE_SCRIPT, name], { cwd: root, stdio: ["ignore", "ignore", "inherit"], timeout: 300_000 })
        : spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], { cwd: path.join(root, "packages/prowess-db"), env: { ...process.env, DATABASE_URL: url(name) }, stdio: ["ignore", "ignore", "inherit"], timeout: 180_000 });
      assert.equal(deploy.status, 0, `Migrations failed for ${name}`);
    }
    const directory = await mkdtemp(path.join(os.tmpdir(), "prowess-rw2-spell-"));
    try {
      const report = path.join(directory, "prepare.json");
      node(["scripts/content/prepare-core-playtest.ts", "--report", report], url(names.source), "prepare");
      const prepared = JSON.parse(await readFile(report, "utf8"));
      node(["scripts/playtest/rules-wo2-pack.ts", "export", "e2e", directory, prepared.release.releaseId], url(names.source), "export");
      const out = node(["scripts/playtest/rules-wo2-pack.ts", "e2e-install", "e2e", directory], url(names.workspace), "install");
      const line = out.split("\n").find((l) => l.startsWith('{"stage":"e2e-install"'));
      assert(line, "the install stage reports the installed Release");
      console.log(JSON.stringify({ ...JSON.parse(line), workspaceUrl: url(names.workspace) }));
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
} finally {
  await client.end();
}
