// DEV-WO1: interruption restores a mutation byte-for-byte and records INTERRUPTED. POSIX uses the harness
// signal handler; Windows hard-stops the check tree and the runner records its snapshot restoration.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { DEVTOOLS, REPO, devtools, devtoolsAsync, runIdOf, sh, interrupt, tempDir, trace, waitFor } from "./helpers.mjs";

function controlsRepo(t) {
  const base = tempDir(t);
  const repo = path.join(base, "contrôles");
  mkdirSync(path.join(repo, "lib"), { recursive: true });
  // Preserve all files and Unicode paths; avoid Node's native copyDir crash (#59636).
  trace("copy controls fixture");
  cpSync(path.join(DEVTOOLS, "test/fixtures/controls"), repo, { recursive: true, filter: () => true });
  trace("copied controls fixture");
  cpSync(path.join(REPO, "scripts/lib/control-harness.mjs"), path.join(repo, "lib/control-harness.mjs"));
  writeFileSync(path.join(repo, ".gitattributes"), "* text eol=lf\n");
  writeFileSync(path.join(repo, "rule.txt"), "strict\n");
  writeFileSync(path.join(repo, "package.json"), JSON.stringify({ name: "fixture", private: true }));
  sh(repo, "git", ["init", "-q", "-b", "main"]);
  sh(repo, "git", ["add", "-A"]);
  sh(repo, "git", ["-c", "user.email=f@example.invalid", "-c", "user.name=F", "commit", "-q", "-m", "fixture"]);
  const state = path.join(base, "état");
  return { base, repo, state, env: { ...process.env, PROWESS_DEVTOOLS_HOME: state, PROWESS_DEVTOOLS_MACHINE_LOCKS: path.join(base, "verrous machine"), PROWESS_DEVTOOLS_NO_DERIVE: "1", PROWESS_DEVTOOLS_GRACE_MS: "20000" } };
}

test("the control passes normally and leaves the tree as it was", (t) => {
  const fx = controlsRepo(t);
  const r = devtools(fx, ["verify", "--recipes", "recipes.json", "--check", "controls:fixture"], { FIXTURE_MUTATION_MARKER: path.join(fx.base, "m") });
  assert.equal(r.status, 0, r.stderr + r.stdout);
});

test("interruption during a mutation restores the file and exits 130; the run is INTERRUPTED", async (t) => {
  const fx = controlsRepo(t);
  const marker = path.join(fx.base, "mutation-running");
  const child = devtoolsAsync(fx, ["verify", "--recipes", "recipes.json", "--check", "controls:fixture"], { FIXTURE_MUTATION_MARKER: marker });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  assert.ok(await waitFor(() => existsSync(marker), 60_000), "the mutation guard is running");
  interrupt(child);
  const code = await new Promise((r) => child.on("close", r));
  assert.equal(code, 130, out);
  const run = JSON.parse(readFileSync(path.join(fx.state, "runs", runIdOf(out), "run.json"), "utf8"));
  const attempt = run.checks["controls:fixture"].attempts[0];
  assert.equal(attempt.status, "INTERRUPTED");
  if (process.platform === "win32") {
    assert.ok(attempt.restoredFiles.some((f) => f.includes("rule.txt")), "hard-stopped Windows control is restored by the runner");
    assert.match(attempt.reason, /interrupted by IPC/);
  } else {
    assert.deepEqual(attempt.restoredFiles, [], "the harness restored the file itself; the runner had nothing to restore");
  }
  assert.equal(readFileSync(path.join(run.snapshot.path, "rule.txt"), "utf8"), "strict\n");
  const log = readFileSync(path.join(run.dir, attempt.log.path), "utf8");
  if (process.platform !== "win32") assert.match(log, /interrupted by SIGTERM; every mutated file restored/);
  assert.equal(readFileSync(path.join(fx.repo, "rule.txt"), "utf8"), "strict\n", "the developer checkout never changed");
});

test("anchor audit: every stale or no-op mutation is reported (not only the first), nothing is written, no guard runs", (t) => {
  const fx = controlsRepo(t);
  const script = path.join(fx.repo, "audit-controls.mjs");
  writeFileSync(script, [
    'import path from "node:path";',
    'import { fileURLToPath } from "node:url";',
    'import { keyedGuard, runControls } from "./lib/control-harness.mjs";',
    'const root = path.dirname(fileURLToPath(import.meta.url));',
    'const guard = keyedGuard("never", () => { throw new Error("a guard ran during the audit"); });',
    'const once = (from, to) => (t) => { if (t.split(from).length !== 2) throw new Error(`stale anchor: ${from}`); return t.replace(from, to); };',
    'runControls({ root, title: "Audit", controls: [',
    '  { name: "a applies", file: "rule.txt", mutate: once("strict", "lenient"), guard },',
    '  { name: "b stale", file: "rule.txt", mutate: once("gone", "x"), guard },',
    '  { name: "c no-op", file: "rule.txt", mutate: (t) => t, guard },',
    '  { name: "d stale", file: "rule.txt", mutate: once("missing", "x"), guard },',
    '] });',
  ].join("\n"));
  const r = spawnSync(process.execPath, [script], { cwd: fx.repo, encoding: "utf8", env: { ...process.env, PROWESS_CONTROLS_ANCHOR_AUDIT: "1" } });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  for (const line of ["ANCHOR b stale: stale anchor: gone", "ANCHOR c no-op: mutation changed nothing", "ANCHOR d stale: stale anchor: missing", "Audit anchor audit: 1 of 4 mutations apply"]) assert.match(r.stdout, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  assert.equal(readFileSync(path.join(fx.repo, "rule.txt"), "utf8"), "strict\n");
});
