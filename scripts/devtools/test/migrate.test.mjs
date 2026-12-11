// DEV-WO1: the offline migration stand-in applies the chain of the checkout it is given (an upgrade proof passes the
// RELEASED checkout) and refuses anything but a *_test database through the existing safety guard.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { DEVTOOLS, REPO, tempDir } from "./helpers.mjs";

const script = path.join(DEVTOOLS, "migrate-test-db.mjs");
const run = (args) => spawnSync(process.execPath, [script, ...args], { cwd: REPO, encoding: "utf8", env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "DATABASE_URL")) });

test("the chain comes from the given checkout, not from this one", (t) => {
  const dir = tempDir(t, "ancienne version ✓");
  for (const m of ["20260101000000_a", "20260102000000_b"]) { mkdirSync(path.join(dir, "packages/prowess-db/prisma/migrations", m), { recursive: true }); writeFileSync(path.join(dir, "packages/prowess-db/prisma/migrations", m, "migration.sql"), "SELECT 1;"); }
  const r = run(["--print-plan", "x_test", dir]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).migrations, ["20260101000000_a", "20260102000000_b"]);
  const own = JSON.parse(run(["--print-plan", "x_test"]).stdout);
  assert.equal(own.checkout, REPO);
  assert.ok(own.migrations.length > 2);
});

test("a non-test database is refused by the existing guard", { skip: !existsSync(path.join(REPO, "packages/prowess-db/dist/src/testDatabaseGuard.js")) && "packages not built" }, () => {
  const r = run(["prowess_studio_dev"]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Refusing to run a destructive operation/);
});
