// DEV-WO1 content pilot: deterministic generation of REVIEWED Maneuver Condition records through the existing reader.
// The expectations below are written from the source tables (s2020, s2097, s2099, s2100, s2102) and the shipped
// records — NOT from the generator's own output.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { evaluateBatch } from "../content/index.mjs";
import * as adapter from "../content/adapters/maneuver-condition.mjs";
import { CLI, REPO, tempDir } from "./helpers.mjs";
import { spawnSync } from "node:child_process";

const BATCH = path.join(REPO, "docs/work-registry/content/maneuver-conditions-pilot.batch.json");
const batch = () => JSON.parse(readFileSync(BATCH, "utf8"));
const shipped = (key) => JSON.parse(readFileSync(path.join(REPO, "content/core-playtest/b3-maneuver.json"), "utf8")).definitions.find((d) => d.canonicalKey === key);
const cli = (args) => spawnSync(process.execPath, [CLI, ...args], { cwd: REPO, encoding: "utf8" });
const built = existsSync(path.join(REPO, "packages/prowess-game/dist/index.js"));
if (!built && process.env.PROWESS_DEVTOOLS_REQUIRE_BUILD) throw new Error("the workspace packages must be built for the content pilot tests (the existing reader is used)");
const apReduction = (def) => def.payload.costContributions.filter((c) => c.data.modifier === "AP_REDUCTION").map((c) => c.data.amount);

test("independent scenarios: the source values hold for the shipped records AND the generated ones", { skip: !built && "workspace packages not built" }, async () => {
  const result = await evaluateBatch(REPO, batch());
  assert.deepEqual(result.problems, []);
  const gen = Object.fromEntries(result.generated.map((d) => [d.canonicalKey, d]));
  for (const def of [shipped("maneuver.condition.target_unaware"), gen["maneuver.condition.target_unaware"]]) {
    assert.deepEqual(apReduction(def), [2], "Target Must Be Unaware: −2 AP (s2102 t1r3)");
    assert.equal(def.payload.rules.condition.applicability.member, "CREATURE", "it targets creatures");
  }
  for (const def of [shipped("maneuver.condition.must_move_first"), gen["maneuver.condition.must_move_first"]]) {
    const req = def.payload.rules.condition.runtimeRequirements[0].requirement;
    assert.deepEqual([req.operator, req.expected], [">=", 10], "Must Move First: at least 10 ft (s2099 t1r1)");
    assert.deepEqual(apReduction(def), [1]);
  }
  for (const def of [shipped("maneuver.condition.no_counter_action"), gen["maneuver.condition.no_counter_action"]]) {
    assert.deepEqual(def.payload.costContributions.map((c) => [c.data.option, c.currency, c.data.amount]), [["AP", "AP", 1], ["MP", "MP", 3]], "s2020: −1 AP or −3 MP, chosen (not both)");
    assert.equal(def.payload.rules.condition.choice.kind, "CHOOSE_ONE");
  }
  for (const def of [shipped("maneuver.condition.stationary"), gen["maneuver.condition.stationary"]]) assert.ok(def.payload.rules.condition.incompatibleRestrictions.includes("MUST_MOVE_FIRST"), "standing still contradicts moving first");
  // Reproduction: every generated record equals the shipped one (no mechanic changed).
  for (const d of result.diff.filter((x) => gen[x.key])) assert.equal(d.state, "identical", `${d.key}: ${d.changes.join("; ")}`);
});

test("UNRESOLVED records are held: never generated, never publishable", { skip: !built && "workspace packages not built" }, async () => {
  const result = await evaluateBatch(REPO, batch());
  assert.ok(!result.generated.some((d) => d.canonicalKey === "maneuver.condition.cannot_move_this_turn"));
  assert.deepEqual(result.held, [{ key: "maneuver.condition.cannot_move_this_turn", name: "Cannot Move This Turn", source: { section: "s2099", entry: "s2099.t1r5" }, decision: "M5-SC-043", publishable: false }]);
});

test("refusals: duplicate key, unsupported field, missing or excessive discount, unresolved without decision, conflicting identifier", { skip: !built && "workspace packages not built" }, async () => {
  const cases = [
    [(b) => b.records.push({ ...b.records[0] }), /duplicate key/],
    [(b) => { b.records[0].colour = "red"; }, /unsupported field "colour"/],
    [(b) => { delete b.records[0].discount; }, /discount is required/],
    [(b) => { b.records[0].discount = { ap: 4 }; }, /integer 1\.\.3 \(s2097\)/],
    [(b) => { b.records[4].review = { status: "UNRESOLVED" }; }, /names its open decision/],
    [(b) => { b.records.push({ ...b.records[0], key: "maneuver.condition.stand_still", name: "Stand Still" }); }, /conflicting identifier/],
    [(b) => { b.records = [{ ...b.records[0], key: "maneuver.condition.rooted", name: "Rooted", restriction: "TARGET_FLANKED" }]; }, /already belongs to existing record maneuver.condition.target_flanked/],
    [(b) => { b.kind = "spell-trait"; }, /unknown kind/],
  ];
  for (const [mutate, re] of cases) {
    const b = batch();
    mutate(b);
    const r = await evaluateBatch(REPO, b);
    assert.ok(r.problems.some((p) => re.test(p)), `${re}: ${r.problems.join(" | ")}`);
    assert.deepEqual(r.generated, []);
  }
});

test("the existing stored-definition reader refuses an invalid generated record", { skip: !built && "workspace packages not built" }, async () => {
  const game = await import(pathToFileURL(path.join(REPO, "packages/prowess-game/dist/index.js")).href);
  const good = adapter.generate(batch().records[3]);
  assert.deepEqual(adapter.validate(game, good), []);
  const bad = JSON.parse(JSON.stringify(good));
  bad.payload.rules.condition.runtimeRequirements = [];
  assert.match(adapter.validate(game, bad).join("\n"), /runtime restriction contract/);
});

test("deterministic: identical input (in any record order) gives identical bytes; existing different output is never overwritten; published content is refused", { skip: !built && "workspace packages not built" }, (t) => {
  const dir = tempDir(t, "pilot sortie ✓");
  const reordered = path.join(dir, "lot réordonné.json");
  const b = batch();
  b.records.reverse();
  writeFileSync(reordered, JSON.stringify(b));
  const one = cli(["content", "generate", "--batch", BATCH, "--out", path.join(dir, "un")]);
  const two = cli(["content", "generate", "--batch", BATCH, "--out", path.join(dir, "deux")]);
  const three = cli(["content", "generate", "--batch", reordered, "--out", path.join(dir, "trois")]);
  assert.equal(one.status, 0, one.stderr);
  const read = (d, f) => readFileSync(path.join(dir, d, f));
  assert.ok(read("un", "maneuver-condition.generated.json").equals(read("deux", "maneuver-condition.generated.json")));
  const defs = (d) => JSON.parse(read(d, "maneuver-condition.generated.json")).definitions;
  assert.deepEqual(defs("trois"), defs("un"), "record order in the input does not change the output");
  assert.equal(three.status, 0, three.stderr);
  mkdirSync(path.join(dir, "quatre"));
  writeFileSync(path.join(dir, "quatre", "maneuver-condition.generated.json"), "something else");
  const four = cli(["content", "generate", "--batch", BATCH, "--out", path.join(dir, "quatre")]);
  assert.equal(four.status, 2);
  assert.match(four.stderr, /refusing to overwrite/);
  assert.equal(readFileSync(path.join(dir, "quatre", "maneuver-condition.generated.json"), "utf8"), "something else");
  const five = cli(["content", "generate", "--batch", BATCH, "--out", path.join(REPO, "content", "staging-test")]);
  assert.equal(five.status, 2);
  assert.ok(!existsSync(path.join(REPO, "content", "staging-test")));
});
