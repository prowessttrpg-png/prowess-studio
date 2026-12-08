#!/usr/bin/env node
/**
 * DEV-WO1 — applies this checkout's migration chain to a DISPOSABLE *_test database on a loopback host.
 *
 *   node scripts/devtools/migrate-test-db.mjs [--reset] [--print-plan] <database name ending in _test> [<checkout dir>]
 *
 * <checkout dir> (optional; the PROWESS_MIGRATE_SCRIPT hook passes it for an upgrade proof) is the checkout whose
 * migration chain is applied — for example the RELEASED build's — default this checkout. --print-plan prints the chain
 * that would be applied and touches no database.
 *
 * The base connection comes from DATABASE_URL (or apps/studio/.env.test); only the database name is replaced. Every
 * call passes the existing safety guard (packages/prowess-db testDatabaseGuard: loopback host, `_test` name, explicit
 * permission) — the same guard `pnpm db:reset:test` uses.
 *
 * Engine:
 *   PROWESS_DEVTOOLS_SCHEMA_ENGINE=available  → `prisma migrate deploy` (what CI runs)
 *   otherwise (offline adaptation)            → each prisma/migrations/<name>/migration.sql in order, recorded in
 *                                               _prisma_migrations with its SHA-256 checksum exactly as Prisma records
 *                                               it, so a later `prisma migrate deploy` sees the same history.
 * The path taken is printed; the devtools evidence records it.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const reset = args.includes("--reset");
const [name, checkoutArg] = args.filter((a) => !a.startsWith("--"));
if (!name) { console.error("usage: migrate-test-db.mjs [--reset] [--print-plan] <database name ending in _test> [<checkout dir>]"); process.exit(2); }
const checkout = path.resolve(checkoutArg ?? root);
const dir = path.join(checkout, "packages/prowess-db/prisma/migrations");
if (!existsSync(dir)) { console.error(`no migration chain at ${dir}`); process.exit(2); }
const migrations = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
if (args.includes("--print-plan")) { console.log(JSON.stringify({ database: name, checkout, migrations })); process.exit(0); }

process.env.NODE_ENV ??= "test";
const { loadStudioEnv } = await import(pathToFileURL(path.join(root, "scripts/load-studio-env.mjs")).href);
const previous = process.env.NODE_ENV;
process.env.NODE_ENV = "test";
loadStudioEnv();
process.env.NODE_ENV = previous;
const base = new URL(process.env.DATABASE_URL);
const target = new URL(base); target.pathname = `/${name}`;

const guardModule = path.join(root, "packages/prowess-db/dist/src/testDatabaseGuard.js");
if (!existsSync(guardModule)) { console.error(`the safety guard is not built (${path.relative(root, guardModule)}); build @prowess/db first`); process.exit(2); }
const { assertSafeToResetTestDatabase } = await import(pathToFileURL(guardModule).href);
assertSafeToResetTestDatabase({ databaseUrl: target.toString(), explicitlyAllowed: true });

const { Client } = createRequire(path.join(root, "packages/prowess-db/package.json"))("pg");
const admin = new URL(base); admin.pathname = "/postgres";
if (reset) {
  const c = new Client(admin.toString());
  await c.connect();
  try {
    await c.query(`DROP DATABASE IF EXISTS "${name.replace(/"/g, "")}" WITH (FORCE)`);
    await c.query(`CREATE DATABASE "${name.replace(/"/g, "")}"`);
  } finally { await c.end(); }
  console.log(`reset ${name}`);
}

if (process.env.PROWESS_DEVTOOLS_SCHEMA_ENGINE === "available") {
  console.log(`migrate ${name}: prisma migrate deploy`);
  const r = spawnSync(process.execPath, [path.join(checkout, "packages/prowess-db/node_modules/prisma/build/index.js"), "migrate", "deploy"], { cwd: path.join(checkout, "packages/prowess-db"), env: { ...process.env, DATABASE_URL: target.toString() }, stdio: "inherit" });
  process.exit(r.status ?? 1);
}

const c = new Client(target.toString());
await c.connect();
let applied = 0;
try {
  await c.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (id varchar(36) PRIMARY KEY, checksum varchar(64) NOT NULL, finished_at timestamptz, migration_name varchar(255) NOT NULL, logs text, rolled_back_at timestamptz, started_at timestamptz NOT NULL DEFAULT now(), applied_steps_count integer NOT NULL DEFAULT 0)`);
  for (const m of migrations) {
    const sql = readFileSync(path.join(dir, m, "migration.sql"));
    const checksum = createHash("sha256").update(sql).digest("hex");
    const done = await c.query(`SELECT checksum FROM "_prisma_migrations" WHERE migration_name = $1 AND rolled_back_at IS NULL`, [m]);
    if (done.rowCount > 0) {
      if (done.rows[0].checksum !== checksum) throw new Error(`migration ${m} was applied with a different checksum`);
      continue;
    }
    await c.query("BEGIN");
    try {
      await c.query(sql.toString("utf8"));
      await c.query(`INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count) VALUES (gen_random_uuid()::text, $1, now(), $2, 1)`, [checksum, m]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK"); throw new Error(`migration ${m} failed: ${e.message}`); }
    applied += 1;
  }
} finally { await c.end(); }
console.log(`migrate ${name}: offline SQL adaptation — ${applied} applied, ${migrations.length} in the chain of ${checkout === root ? "this checkout" : checkout}`);
