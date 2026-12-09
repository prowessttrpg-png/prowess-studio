// DEV-WO1 runner fault tests: failing children, interruption, crash + orphan, stale inputs, missing logs, recipe change,
// dirty control worktree, lock contention, and paths with spaces / Unicode. Automation correctness only.
import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { alive, devtools, devtoolsAsync, fixtureRepo, interrupt, runIdOf, sh, waitFor } from "./helpers.mjs";

const RECIPES = "recipes.json";
const runJson = (fx, id) => JSON.parse(readFileSync(path.join(fx.state, "runs", id, "run.json"), "utf8"));

test("a failing child fails the run (exit 1); its dependant is SKIPPED; the log is kept", (t) => {
  const fx = fixtureRepo(t);
  const r = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok,fail,after-fail"]);
  assert.equal(r.status, 1, r.stderr);
  const run = runJson(fx, runIdOf(r.stdout));
  assert.equal(run.result, "FAILED");
  assert.equal(run.checks.ok.status, "PASSED");
  assert.equal(run.checks.fail.status, "FAILED");
  assert.equal(run.checks.fail.attempts[0].steps[0].exitCode, 3);
  assert.equal(run.checks["after-fail"].status, "SKIPPED");
  const log = path.join(run.dir, run.checks.fail.attempts[0].log.path);
  assert.match(readFileSync(log, "utf8"), /fixture deliberate failure/);
  assert.equal(run.source.commit, sh(fx.repo, "git", ["rev-parse", "HEAD"]));
  assert.ok(existsSync(path.join(run.dir, "report.md")));
});

test("a retry is a new attempt: the original failure and its log stay visible", (t) => {
  const fx = fixtureRepo(t);
  const marker = path.join(fx.base, "marker");
  const first = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "flaky"], { FIXTURE_MARKER: marker });
  assert.equal(first.status, 1);
  const id = runIdOf(first.stdout);
  writeFileSync(marker, "now");
  const again = devtools(fx, ["resume", "--run", id], { FIXTURE_MARKER: marker });
  assert.equal(again.status, 0, again.stderr);
  const run = runJson(fx, id);
  assert.deepEqual(run.checks.flaky.attempts.map((a) => a.status), ["FAILED", "PASSED"]);
  assert.ok(existsSync(path.join(run.dir, run.checks.flaky.attempts[0].log.path)), "the failed attempt's log is kept");
  assert.equal(run.result, "PASSED");
  assert.match(readFileSync(path.join(run.dir, "report.md"), "utf8"), /attempt 1: FAILED/);
});

test("graceful interruption: the whole child tree is terminated and the check is INTERRUPTED, never PASSED", async (t) => {
  const fx = fixtureRepo(t);
  const pidfile = path.join(fx.base, "pids.json");
  const child = devtoolsAsync(fx, ["verify", "--recipes", RECIPES, "--check", "sleep"], { FIXTURE_PIDFILE: pidfile });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  assert.ok(await waitFor(() => existsSync(pidfile)), "the check started");
  const pids = JSON.parse(readFileSync(pidfile, "utf8"));
  interrupt(child);
  const code = await new Promise((r) => child.on("close", r));
  assert.equal(code, 130, out);
  assert.ok(await waitFor(() => !alive(pids.child) && !alive(pids.grandchild), 10_000), "child and grandchild terminated");
  const run = runJson(fx, runIdOf(out));
  assert.equal(run.state, "INTERRUPTED");
  assert.equal(run.result, "INTERRUPTED");
  assert.equal(run.checks.sleep.status, "INTERRUPTED");
  assert.equal(run.checks.sleep.attempts[0].status, "INTERRUPTED");
  assert.ok(!existsSync(path.join(fx.state, "locks", `${encodeURIComponent("res:shared")}.lock`)), "lock released");
});

test("a crashed runner leaves an orphan: resume refuses, then terminates it on request and records uncertain cleanup", async (t) => {
  const fx = fixtureRepo(t);
  const pidfile = path.join(fx.base, "pids.json");
  const child = devtoolsAsync(fx, ["verify", "--recipes", RECIPES, "--check", "sleep"], { FIXTURE_PIDFILE: pidfile });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  assert.ok(await waitFor(() => existsSync(pidfile)));
  const pids = JSON.parse(readFileSync(pidfile, "utf8"));
  child.kill("SIGKILL"); // no handler runs: the children survive
  await new Promise((r) => child.on("close", r));
  assert.ok(alive(pids.child), "orphan still running");
  const id = runIdOf(out);
  const refused = devtools(fx, ["resume", "--run", id]);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /live process group/);
  const resumed = devtools(fx, ["resume", "--run", id, "--terminate-orphans"], { FIXTURE_SLEEP: "0", FIXTURE_PIDFILE: pidfile });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.ok(!alive(pids.child) && !alive(pids.grandchild));
  const run = runJson(fx, id);
  const [first, second] = run.checks.sleep.attempts;
  assert.equal(first.status, "INTERRUPTED");
  assert.match(first.reason, /UNCERTAIN/);
  assert.match(first.cleanup, /terminated orphan/);
  assert.equal(second.status, "PASSED");
  assert.ok(run.resumes[0].findings.some((f) => /left RUNNING/.test(f)));
});

test("stale inputs, an altered recipe and a missing log prevent reuse; unchanged evidence is reused", (t) => {
  const fx = fixtureRepo(t);
  const input = path.join(fx.base, "entrée.txt");
  writeFileSync(input, "v1");
  const first = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "input,ok"], { FIXTURE_INPUT: input });
  assert.equal(first.status, 0, first.stderr);
  const id1 = runIdOf(first.stdout);
  const reused = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "input,ok", "--reuse-from", id1], { FIXTURE_INPUT: input });
  const r2 = runJson(fx, runIdOf(reused.stdout));
  assert.equal(r2.checks.input.status, "REUSED");
  assert.equal(r2.checks.input.reusedFrom.runId, id1);
  assert.match(readFileSync(path.join(r2.dir, "report.md"), "utf8"), /Reused \(earlier evidence\)/);
  writeFileSync(input, "v2");
  const stale = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "input,ok", "--reuse-from", id1], { FIXTURE_INPUT: input });
  const r3 = runJson(fx, runIdOf(stale.stdout));
  assert.equal(r3.checks.input.status, "PASSED");
  assert.equal(r3.checks.input.reuseRefused, "inputs changed");
  assert.equal(r3.checks.ok.status, "REUSED");
  // An external recipe file whose check definition changed.
  const external = path.join(fx.base, "recettes externes.json");
  const recipes = JSON.parse(readFileSync(path.join(fx.repo, RECIPES), "utf8"));
  writeFileSync(external, JSON.stringify(recipes));
  const ext1 = devtools(fx, ["verify", "--recipes", external, "--check", "ok"]);
  recipes.checks.find((c) => c.id === "ok").timeoutSec = 61;
  writeFileSync(external, JSON.stringify(recipes));
  const ext2 = devtools(fx, ["verify", "--recipes", external, "--check", "ok", "--reuse-from", runIdOf(ext1.stdout)]);
  assert.equal(runJson(fx, runIdOf(ext2.stdout)).checks.ok.reuseRefused, "recipe changed");
  // Missing log.
  const okLog = path.join(fx.state, "runs", id1, runJson(fx, id1).checks.ok.attempts[0].log.path);
  rmSync(okLog);
  const noLog = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok", "--reuse-from", id1]);
  const r4 = runJson(fx, runIdOf(noLog.stdout));
  assert.equal(r4.checks.ok.status, "PASSED");
  assert.equal(r4.checks.ok.reuseRefused, "log missing");
});

test("a new commit is never covered by its ancestor's evidence", (t) => {
  const fx = fixtureRepo(t);
  const first = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok"]);
  writeFileSync(path.join(fx.repo, "notes.md"), "documentation only\n");
  sh(fx.repo, "git", ["add", "notes.md"]);
  sh(fx.repo, "git", ["-c", "user.email=f@example.invalid", "-c", "user.name=F", "commit", "-q", "-m", "docs"]);
  const second = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok", "--reuse-from", runIdOf(first.stdout)]);
  const run = runJson(fx, runIdOf(second.stdout));
  assert.equal(run.checks.ok.reuseRefused, "source changed");
  assert.equal(run.checks.ok.status, "PASSED");
  assert.equal(run.source.commit, sh(fx.repo, "git", ["rev-parse", "HEAD"]));
});

test("a check that leaves the snapshot dirty fails and is restored; a dirty snapshot is refused; the developer checkout is untouched", (t) => {
  const fx = fixtureRepo(t);
  const r = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "mutate"]);
  assert.equal(r.status, 1);
  const run = runJson(fx, runIdOf(r.stdout));
  assert.equal(run.checks.mutate.status, "FAILED");
  assert.match(run.checks.mutate.reason, /left the snapshot/);
  assert.ok(run.checks.mutate.attempts[0].restoredFiles.some((f) => f.includes("tracked.txt")));
  assert.equal(readFileSync(path.join(run.snapshot.path, "tracked.txt"), "utf8"), "pristine\n");
  assert.equal(readFileSync(path.join(fx.repo, "tracked.txt"), "utf8"), "pristine\n");
  assert.equal(sh(fx.repo, "git", ["status", "--porcelain"]), "");
  // Dirty the snapshot by hand (an interrupted control that could not restore).
  writeFileSync(path.join(run.snapshot.path, "tracked.txt"), "residue\n");
  const refused = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok"]);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /snapshot .* is dirty/s);
  const restored = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok", "--restore-snapshot"]);
  assert.equal(restored.status, 0, restored.stderr);
  assert.ok(runJson(fx, runIdOf(restored.stdout)).snapshot.restoredBeforeRun.some((f) => f.includes("tracked.txt")));
});

test("unavailable prerequisites make the run INCOMPLETE (exit 3); Windows checks are PENDING, not passed", (t) => {
  const fx = fixtureRepo(t);
  const r = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok,needs-tool,windows"]);
  const run = runJson(fx, runIdOf(r.stdout));
  assert.equal(run.checks.ok.status, "PASSED");
  assert.equal(run.checks["needs-tool"].status, "UNAVAILABLE");
  assert.equal(run.checks.windows.status, process.platform === "win32" ? "PASSED" : "PENDING_WINDOWS");
  assert.equal(r.status, 3);
  assert.equal(run.result, "INCOMPLETE");
});

test("a second run cannot take a snapshot or resource another live run holds", async (t) => {
  const fx = fixtureRepo(t);
  const pidfile = path.join(fx.base, "pids.json");
  const child = devtoolsAsync(fx, ["verify", "--recipes", RECIPES, "--check", "sleep"], { FIXTURE_PIDFILE: pidfile });
  assert.ok(await waitFor(() => existsSync(pidfile)));
  const second = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok"]);
  assert.equal(second.status, 2);
  assert.match(second.stderr, /in use by run/);
  interrupt(child);
  await new Promise((r) => child.on("close", r));
});

test("supersede: invalid evidence is marked append-only beside the run, named with its valid replacement, reported, and never reused", (t) => {
  const fx = fixtureRepo(t);
  const first = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok"]);
  const second = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok"]);
  const [id1, id2] = [runIdOf(first.stdout), runIdOf(second.stdout)];
  const before = readFileSync(path.join(fx.state, "runs", id1, "run.json"), "utf8");
  // Refusals: no replacement, the run itself, an unknown check.
  assert.equal(devtools(fx, ["supersede", "--run", id1, "--check", "ok", "--by", id1, "--reason", "x"]).status, 2);
  assert.equal(devtools(fx, ["supersede", "--run", id1, "--check", "nope", "--by", id2, "--reason", "x"]).status, 2);
  assert.equal(devtools(fx, ["supersede", "--run", id1, "--check", "ok", "--by", id2]).status, 2);
  const s = devtools(fx, ["supersede", "--run", id1, "--check", "ok", "--by", id2, "--reason", "the proof ran the wrong migration chain"]);
  assert.equal(s.status, 0, s.stderr);
  assert.equal(devtools(fx, ["supersede", "--run", id1, "--check", "ok", "--by", id2, "--reason", "again"]).status, 2, "recorded once");
  assert.equal(readFileSync(path.join(fx.state, "runs", id1, "run.json"), "utf8"), before, "the run record itself is never edited");
  const report = devtools(fx, ["report", "--run", id1]).stdout;
  assert.match(report, new RegExp(`SUPERSEDED.*the proof ran the wrong migration chain.*${id2}`));
  const reuse = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok", "--reuse-from", id1]);
  const r = runJson(fx, runIdOf(reuse.stdout));
  assert.equal(r.checks.ok.status, "PASSED");
  assert.match(r.checks.ok.reuseRefused, /^superseded: the proof ran the wrong migration chain/);
});

test("machine-wide resources: runs from two different checkouts and state homes exclude each other on the shared database; per-checkout snapshots do not", async (t) => {
  const a = fixtureRepo(t);
  const b = fixtureRepo(t);
  const machine = path.join(a.base, "verrous partagés ü");
  for (const fx of [a, b]) fx.env.PROWESS_DEVTOOLS_MACHINE_LOCKS = machine;
  assert.notEqual(a.state, b.state);
  const pidfile = path.join(a.base, "pids.json");
  const holder = devtoolsAsync(a, ["verify", "--recipes", RECIPES, "--check", "hold-db"], { FIXTURE_PIDFILE: pidfile });
  t.after(() => holder.kill("SIGKILL"));
  assert.ok(await waitFor(() => existsSync(pidfile)));
  // Another checkout: its own snapshot and state home are free, the machine-wide database is not.
  const free = devtools(b, ["verify", "--recipes", RECIPES, "--check", "ok"]);
  assert.equal(free.status, 0, free.stderr);
  const blocked = devtools(b, ["verify", "--recipes", RECIPES, "--check", "use-db"]);
  assert.equal(blocked.status, 3, blocked.stdout + blocked.stderr); // INCOMPLETE: it could not run, never PASSED
  const rb = runJson(b, runIdOf(blocked.stdout));
  assert.match(rb.error, /resource db:fixture_test is in use by run run-\S+ \(pid \d+/);
  assert.notEqual(rb.checks["use-db"].status, "PASSED");
  const doctor = JSON.parse(devtools(b, ["doctor", "--json"]).stdout);
  assert.ok(doctor.state.locks.some((l) => l.resource === "db:fixture_test" && l.scope === "machine" && l.alive), JSON.stringify(doctor.state.locks));
  interrupt(holder);
  await new Promise((r) => holder.on("close", r));
  const after = devtools(b, ["verify", "--recipes", RECIPES, "--check", "use-db"]);
  assert.equal(after.status, 0, after.stderr);
});

test("reports state the scope: a selected run says it is not the acceptance profile", (t) => {
  const fx = fixtureRepo(t);
  const r = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok"]);
  const report = readFileSync(path.join(runJson(fx, runIdOf(r.stdout)).dir, "report.md"), "utf8");
  assert.match(report, /Scope: \*\*SELECTED\*\* — 1 check\(s\) chosen by explicit --check\. This is NOT the acceptance profile/);
});

test("a new attempt never writes over an earlier attempt's evidence: it is moved aside, recorded, and the retry starts clean", (t) => {
  const fx = fixtureRepo(t);
  const marker = path.join(fx.base, "marker");
  const first = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "evidence"], { FIXTURE_MARKER: marker });
  assert.equal(first.status, 1, first.stderr);
  const id = runIdOf(first.stdout);
  writeFileSync(marker, "now");
  const again = devtools(fx, ["resume", "--run", id], { FIXTURE_MARKER: marker });
  assert.equal(again.status, 0, again.stdout + again.stderr);
  const run = runJson(fx, id);
  const [a1, a2] = run.checks.evidence.attempts;
  assert.deepEqual([a1.status, a2.status], ["FAILED", "PASSED"]);
  assert.deepEqual(a2.preservedEarlierArtifacts, [{ from: path.join("artifacts", "fixture-evidence"), to: path.join("artifacts", "_attempts", "evidence", "attempt-1", "fixture-evidence") }]);
  assert.equal(readFileSync(path.join(run.dir, "artifacts/_attempts/evidence/attempt-1/fixture-evidence/out.txt"), "utf8"), "first attempt (partial)\n");
  assert.equal(readFileSync(path.join(run.dir, "artifacts/fixture-evidence/out.txt"), "utf8"), "second attempt\n");
});

test("--commit given as an abbreviation or a ref is recorded as the full SHA, and its evidence is reusable", (t) => {
  const fx = fixtureRepo(t);
  const full = sh(fx.repo, "git", ["rev-parse", "HEAD"]);
  const first = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok", "--commit", full.slice(0, 7)]);
  const r1 = runJson(fx, runIdOf(first.stdout));
  assert.equal(r1.source.commit, full);
  assert.equal(r1.checks.ok.attempts[0].fingerprint.commit, full);
  const second = devtools(fx, ["verify", "--recipes", RECIPES, "--check", "ok", "--commit", "main", "--reuse-from", r1.runId]);
  const r2 = runJson(fx, runIdOf(second.stdout));
  assert.equal(r2.source.commit, full);
  assert.equal(r2.checks.ok.status, "REUSED");
});


test("supervisor IPC: malformed requests are ignored; a valid request interrupts and cleans the child tree", async (t) => {
  const fx = fixtureRepo(t);
  const pidfile = path.join(fx.base, "pids.json");
  const child = devtoolsAsync(fx, ["verify", "--recipes", RECIPES, "--check", "sleep"], { FIXTURE_PIDFILE: pidfile });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  assert.ok(await waitFor(() => existsSync(pidfile)), "the child tree is running");
  const pids = JSON.parse(readFileSync(pidfile, "utf8"));
  child.send({ type: "prowess-devtools:interrupt", pid: pids.child });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.ok(alive(child.pid) && alive(pids.child), "extra fields cannot trigger cleanup");
  child.send({ type: "prowess-devtools:interrupt" });
  assert.equal(await new Promise((resolve) => child.on("close", resolve)), 130, out);
  assert.ok(await waitFor(() => !alive(pids.child) && !alive(pids.grandchild), 10_000));
  const record = runJson(fx, runIdOf(out));
  assert.equal(record.result, "INTERRUPTED");
  assert.equal(record.checks.sleep.attempts[0].status, "INTERRUPTED");
  assert.match(record.checks.sleep.attempts[0].reason, /IPC/);
});
