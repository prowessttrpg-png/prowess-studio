// DEV-WO1 packaging: unique, checksummed delivery; incremental bundle recovered in a repository holding only the base;
// an empty repository refuses it; an earlier delivery is never overwritten; coverage after the verified commit is stated.
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { devtools, fixtureRepo, runIdOf, sh } from "./helpers.mjs";

const commit = (fx, file, text, msg) => { mkdirSync(path.dirname(path.join(fx.repo, file)), { recursive: true }); writeFileSync(path.join(fx.repo, file), text); sh(fx.repo, "git", ["add", file]); sh(fx.repo, "git", ["-c", "user.email=f@example.invalid", "-c", "user.name=F", "commit", "-q", "-m", msg]); return sh(fx.repo, "git", ["rev-parse", "HEAD"]); };

test("package: manifest, checksums, explicit head ref, verified recovery, no overwrite", (t) => {
  const fx = fixtureRepo(t);
  const base = sh(fx.repo, "git", ["rev-parse", "HEAD"]);
  const work = commit(fx, "feature.mjs", "export const x = 1;\n", "feature");
  const verified = devtools(fx, ["verify", "--recipes", "recipes.json", "--check", "ok"]);
  assert.equal(verified.status, 0, verified.stderr);
  const runId = runIdOf(verified.stdout);
  const head = commit(fx, "docs/handoff.md", "# handoff\n", "documentation after the run");
  const out = path.join(fx.base, "livraison ✓");
  const pack = path.join(fx.base, "candidate.prowesspack");
  writeFileSync(pack, "pack bytes");
  const r = devtools(fx, ["package", "--run", runId, "--out", out, "--base", base, "--name", "fixture-delivery", "--pack", pack, "--pack-origin", "fixture"]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const dir = path.join(out, "fixture-delivery");
  const manifest = JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8"));
  assert.equal(manifest.delivery.head, head);
  assert.equal(manifest.run.commit, work);
  assert.deepEqual(manifest.delivery.changesAfterVerifiedCommit, ["docs/handoff.md"]);
  assert.deepEqual(manifest.delivery.executableChangesNotCovered, []);
  assert.equal(manifest.recovery.ok, true, manifest.recovery.steps.join("\n"));
  assert.ok(manifest.recovery.steps.some((s) => /empty repository refuses/.test(s)));
  assert.equal(manifest.pack.sha256, createHash("sha256").update("pack bytes").digest("hex"));
  for (const line of readFileSync(path.join(dir, "SHA256SUMS"), "utf8").trim().split("\n")) {
    const [sum, file] = line.split(/ {2}/);
    assert.equal(createHash("sha256").update(readFileSync(path.join(dir, file))).digest("hex"), sum, file);
  }
  const extracted = path.join(fx.base, "evidence extraite ✓");
  mkdirSync(extracted);
  const untar = spawnSync("tar", ["-xzf", "-"], { cwd: extracted, input: readFileSync(path.join(dir, "evidence.tar.gz")), encoding: "utf8" });
  assert.equal(untar.status, 0, untar.stderr);
  assert.deepEqual(readFileSync(path.join(extracted, "run.json")), readFileSync(path.join(fx.state, "runs", runId, "run.json")), "archive preserves exact evidence bytes through Unicode paths");
  const bundleRefs = sh(fx.repo, "git", ["bundle", "list-heads", path.join(dir, "fixture-delivery.bundle")]);
  assert.match(bundleRefs, new RegExp(`^${head} refs/heads/main$`, "m"), "the delivery head is an explicit ref");
  assert.match(readFileSync(path.join(dir, "verification-report.md"), "utf8"), /documentation-only changes after the verified commit/);
  // A second, different delivery into the same name is refused; the first stays intact.
  commit(fx, "feature.mjs", "export const x = 2;\n", "more code");
  const again = devtools(fx, ["package", "--run", runId, "--out", out, "--base", base, "--name", "fixture-delivery"]);
  assert.equal(again.status, 2);
  assert.match(again.stderr, /refusing to reuse/);
  assert.equal(JSON.parse(readFileSync(path.join(dir, "manifest.json"), "utf8")).delivery.head, head);
});

test("package states executable changes after the verified commit as NOT covered", (t) => {
  const fx = fixtureRepo(t);
  const base = sh(fx.repo, "git", ["rev-parse", "HEAD"]);
  commit(fx, "a.mjs", "1\n", "a");
  const runId = runIdOf(devtools(fx, ["verify", "--recipes", "recipes.json", "--check", "ok"]).stdout);
  commit(fx, "b.mjs", "2\n", "b (after the run)");
  const out = path.join(fx.base, "out");
  const r = devtools(fx, ["package", "--run", runId, "--out", out, "--base", base, "--name", "d"]);
  assert.equal(r.status, 0, r.stderr);
  const m = JSON.parse(readFileSync(path.join(out, "d", "manifest.json"), "utf8"));
  assert.deepEqual(m.delivery.executableChangesNotCovered, ["b.mjs"]);
  assert.match(readFileSync(path.join(out, "d", "verification-report.md"), "utf8"), /does NOT cover them:\*\* b\.mjs/);
  assert.ok(existsSync(path.join(out, "d", "evidence.tar.gz")));
});
