// DEV-WO1: recipe validation and CI coverage, profile selection, registry validation, and the RULES-WO2 accounting.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ciCoverage, findCycles, loadRecipes, selectProfile, validateRecipes } from "../lib/recipes.mjs";
import { loadRegistry, validateRegistry, wo2Accounting } from "../lib/registry.mjs";
import { REPO } from "./helpers.mjs";

const recipes = loadRecipes(REPO);
const gates = JSON.parse(readFileSync(path.join(REPO, "scripts/ci/gates.json"), "utf8"));

test("the real recipes are valid and every ci.yml command is represented", () => {
  assert.deepEqual(recipes.problems, []);
  const cov = ciCoverage(REPO, recipes);
  assert.ok(cov.commands > 100);
  assert.deepEqual(cov.unmapped, []);
});

test("full-local contains every gates.json suite, gate, control script and non-vitest check", () => {
  const ids = new Set(selectProfile(recipes, "full-local").ids);
  for (const [id, s] of Object.entries(gates.suites)) for (let i = 1; i <= (s.shards ?? 1); i += 1) assert.ok(ids.has(s.shards > 1 ? `suite:${id}#${i}` : `suite:${id}`), id);
  for (const g of gates.gates) {
    assert.ok(ids.has(`gate:${g.id}`), g.id);
    if (g.controls) {
      assert.ok(ids.has(`controls:${g.id}`), `${g.id} controls`);
      assert.deepEqual(recipes.byId.get(`controls:${g.id}`).steps[0].env, { PROWESS_EXPECT_CONTROLS: String(g.controls.count) });
    }
  }
  for (const id of ["static:lint", "static:typecheck", "static:architecture", "e2e:playwright", "e2e:build-production", "db:schema-drift", "windows:package"]) assert.ok(ids.has(id), id);
  assert.equal(recipes.byId.get("e2e:playwright").steps[0].argv.join(" "), "pnpm run test:e2e", "the COMPLETE browser suite, not a selection");
});

test("controls and database checks are exclusive and own their resources", () => {
  for (const c of recipes.checks) {
    if (c.id.startsWith("controls:")) { assert.equal(c.concurrency, "exclusive", c.id); assert.ok(c.resources.includes("fs:source-mutation"), c.id); }
    if (c.resources.includes("db:prowess_studio_test")) assert.equal(c.concurrency, "exclusive", c.id);
  }
});

test("recipe validation refuses unknown fields, placeholders, dangling needs and cycles", () => {
  const base = { placeholders: ["reportsDir"], resources: { r: "x" }, environments: {} };
  const c = (id, extra = {}) => ({ id, steps: [{ argv: ["node", "x"] }], needs: [], tools: [], platforms: ["linux"], availability: "local", effect: "read-only", resources: [], concurrency: "parallel-safe", timeoutSec: 5, profiles: ["focused"], impact: [], ci: [], artifacts: [], inputs: [], freshDatabase: false, ...extra });
  const problems = validateRecipes({ ...base, checks: [c("a", { needs: ["b"] }), c("b", { needs: ["a"] }), c("c", { shell: "rm -rf /" }), c("d", { steps: [{ argv: ["node", "{secret}"] }] }), c("e", { needs: ["nope"] }), c("a")] });
  const text = problems.join("\n");
  assert.match(text, /duplicate check id a/);
  assert.match(text, /dependency cycle: a → b → a|dependency cycle: b → a → b/);
  assert.match(text, /c: unsupported field "shell"/);
  assert.match(text, /unknown placeholder \{secret\}/);
  assert.match(text, /needs unknown check nope/);
});

test("focused selection follows impact; an unclaimed file broadens to every suite and gate (reported)", () => {
  const dev = selectProfile(recipes, "focused", { changedFiles: ["scripts/devtools/lib/runner.mjs"] });
  assert.ok(dev.ids.includes("devtools:self-test"));
  assert.deepEqual(dev.unknown, []);
  assert.ok(!dev.ids.includes("suite:game-unit"));
  const unknown = selectProfile(recipes, "focused", { changedFiles: ["some/new/place.txt"] });
  assert.deepEqual(unknown.unknown, ["some/new/place.txt"]);
  assert.ok(unknown.ids.includes("suite:game-unit") && unknown.ids.includes("gate:RULES-WO2"));
  const game = selectProfile(recipes, "focused", { changedFiles: ["packages/prowess-game/src/ability/compile.ts"] });
  assert.ok(game.ids.includes("suite:game-unit") && game.ids.includes("prep:build-packages"));
});

test("cycle detection", () => {
  assert.deepEqual(findCycles([["x", ["y"]], ["y", []]]), []);
  assert.equal(findCycles([["x", ["y"]], ["y", ["z"]], ["z", ["x"]]]).length, 1);
});

test("the real registry is valid", () => {
  const problems = validateRegistry(REPO, loadRegistry(REPO), { recipeIds: new Set(recipes.checks.map((c) => c.id)) }).filter((p) => p.severity === "error");
  assert.deepEqual(problems, []);
});

test("registry validation catches duplicate IDs, dangling dependencies and decisions, missing files and cycles", () => {
  const status = { authoring: "missing", validation: "missing", calculation: "missing", livePlay: "missing", distribution: "missing" };
  const reg = {
    workOrders: [{ id: "WO-X", dependsOn: ["WO-Y"], authoritative: { ledger: "docs/does-not-exist.csv" } }, { id: "WO-Y", dependsOn: ["WO-X"] }],
    items: [
      { id: "A", title: "a", kind: "authoring", status, dependsOn: ["B"], __file: "f" },
      { id: "B", title: "b", kind: "authoring", status, dependsOn: ["A"], __file: "f" },
      { id: "A", title: "dup", kind: "authoring", status, __file: "f" },
      { id: "C", title: "c", kind: "ruling", status: { ...status, authoring: "blocked" }, decisions: ["W2-C99"], dependsOn: ["NOPE"], locations: { content: ["content/nowhere.json"] }, __file: "f" },
      { id: "D", title: "d", kind: "weird", status: { ...status, livePlay: "maybe" }, sources: { entries: ["s9999.b9"] }, __file: "f" },
    ],
  };
  const text = validateRegistry(REPO, reg).map((p) => p.message).join("\n");
  for (const re of [/duplicate item id A/, /item dependency cycle/, /work-order dependency cycle/, /depends on unknown item NOPE/, /decision W2-C99 is not defined/, /content\/nowhere.json does not exist/, /docs\/does-not-exist.csv does not exist/, /blocked status needs a blocker/, /unknown kind weird/, /status.livePlay/, /s9999.b9 is not in the entry ledger/]) assert.match(text, re);
});

test("RULES-WO2 accounting reproduces checkpoint 23 exactly (B3 2,122 of 5,196; every category)", () => {
  const acc = wo2Accounting(REPO);
  assert.deepEqual(acc.problems, []);
  assert.equal(acc.entries, 16129);
  const b3 = acc.byBatch.B3;
  // Independently recorded at checkpoint 23 (rules-wo2-checkpoint-23-capability-ledger.md), not read from the summary.
  assert.equal(b3.entries, 5196);
  assert.equal(b3.resolved, 2122);
  assert.deepEqual(b3.entryStatus, { POPULATED: 1281, REFERENCE_ONLY: 739, DUPLICATE: 55, RULED: 31, TABLE_JUDGMENT: 16, UNIMPLEMENTED: 2173, UNRESOLVED_CANON: 425, APPLICATION_GAP: 292, PROVISIONAL_REFERENCE_ONLY: 124, PROVISIONAL_DUPLICATE: 47, UNIMPLEMENTED_LATER_BATCH: 13 });
  // Unresolved and provisional statuses never count as resolved.
  assert.deepEqual(acc.definitions.resolved, ["POPULATED", "RULED", "TABLE_JUDGMENT", "REFERENCE_ONLY", "DUPLICATE"]);
  assert.equal(b3.unresolved, 292 + 425 + 2173 + 13 + 124 + 47);
});
