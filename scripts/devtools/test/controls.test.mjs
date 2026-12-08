// DEV-WO1: a negative control interrupted while its mutation is on disk restores the file itself (the shared harness),
// exits non-zero, and the runner records INTERRUPTED — the snapshot is clean without the runner having to restore it.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { DEVTOOLS, REPO, devtools, devtoolsAsync, runIdOf, sh, tempDir, waitFor } from "./helpers.mjs";

function controlsRepo(t) {
  const base = tempDir(t);
  const repo = path.join(base, "contrôles");
  mkdirSync(path.join(repo, "lib"), { recursive: true });
  cpSync(path.join(DEVTOOLS, "test/fixtures/controls"), repo, { recursive: true });
  cpSync(path.join(REPO, "scripts/lib/control-harness.mjs"), path.join(repo, "lib/control-harness.mjs"));
  writeFileSync(path.join(repo, "rule.txt"), "strict\n");
  writeFileSync(path.join(repo, "package.json"), JSON.stringify({ name: "fixture", private: true }));
  sh(repo, "git", ["init", "-q", "-b", "main"]);
  sh(repo, "git", ["add", "-A"]);
  sh(repo, "git", ["-c", "user.email=f@example.invalid", "-c", "user.name=F", "commit", "-q", "-m", "fixture"]);
  const state = path.join(base, "état");
  return { base, repo, state, env: { ...process.env, PROWESS_DEVTOOLS_HOME: state, PROWESS_DEVTOOLS_NO_DERIVE: "1", PROWESS_DEVTOOLS_GRACE_MS: "20000" } };
}

test("the control passes normally and leaves the tree as it was", (t) => {
  const fx = controlsRepo(t);
  const r = devtools(fx, ["verify", "--recipes", "recipes.json", "--check", "controls:fixture"], { FIXTURE_MUTATION_MARKER: path.join(fx.base, "m") });
  assert.equal(r.status, 0, r.stderr + r.stdout);
});

test("SIGTERM during a mutation: the harness restores the file and exits 130; the run is INTERRUPTED", async (t) => {
  const fx = controlsRepo(t);
  const marker = path.join(fx.base, "mutation-running");
  const child = devtoolsAsync(fx, ["verify", "--recipes", "recipes.json", "--check", "controls:fixture"], { FIXTURE_MUTATION_MARKER: marker });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  assert.ok(await waitFor(() => existsSync(marker), 60_000), "the mutation guard is running");
  child.kill("SIGTERM");
  const code = await new Promise((r) => child.on("close", r));
  assert.equal(code, 130, out);
  const run = JSON.parse(readFileSync(path.join(fx.state, "runs", runIdOf(out), "run.json"), "utf8"));
  const attempt = run.checks["controls:fixture"].attempts[0];
  assert.equal(attempt.status, "INTERRUPTED");
  assert.deepEqual(attempt.restoredFiles, [], "the harness restored the file itself; the runner had nothing to restore");
  assert.equal(readFileSync(path.join(run.snapshot.path, "rule.txt"), "utf8"), "strict\n");
  const log = readFileSync(path.join(run.dir, attempt.log.path), "utf8");
  assert.match(log, /interrupted by SIGTERM; every mutated file restored/);
  assert.equal(readFileSync(path.join(fx.repo, "rule.txt"), "utf8"), "strict\n", "the developer checkout never changed");
});
