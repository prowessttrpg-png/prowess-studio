#!/usr/bin/env node
/**
 * DEV-WO1 — platform verification of the devtools workflow itself (for native Windows; rehearsable on Linux).
 *
 * Bounded to the promised platform support (docs/devtools/README.md): the devtools self-tests, the documented command
 * sequence, process termination, resource locks, interrupted-run recovery and paths with spaces / Unicode. It does NOT
 * replace the hosted CI jobs (installer, installed artifact, upgrade) and installs nothing system-wide.
 *
 *   node scripts/devtools/platform-verify.mjs --bundle <dev-wo1-….bundle> --base-repo <git URL or path holding 46ec828>
 *        [--expect-head <sha>] [--expect-tree <sha>] [--work <directory>] [--unverified-toolchain]
 *
 * Everything is created under --work (default: <temp>/prowess dévtools ✓ <timestamp>): the clone, the devtools state
 * home, machine locks, runs, logs, results.json, summary.md and SHA256SUMS. Exit 0 only when every expectation holds;
 * 1 when any does not; 3 when a prerequisite is missing (BLOCKED, nothing concluded).
 * Toolchain: the verified acceptance toolchain is Node 22.23.5 with pnpm 9.15.9 (the repository's packageManager pin).
 * Any other Node version FAILS the toolchain check unless --unverified-toolchain is given, and then the summary says the
 * result is for an unverified toolchain; no broader Node compatibility is claimed. Also needed: git, and network access
 * to the npm registry unless the pnpm store already holds the dependencies. PostgreSQL is NOT needed (no database check
 * is selected).
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = "46ec828b582ff08c408be47c287b9ac978635224";
const VERIFIED_NODE = "22.23.5";
const VERIFIED_PNPM = "9.15.9";
const WIN = process.platform === "win32";
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]] : acc), []));
if (!args.bundle || !args["base-repo"]) { console.error("usage: node scripts/devtools/platform-verify.mjs --bundle <file> --base-repo <url|path> [--expect-head sha] [--expect-tree sha] [--work dir]"); process.exit(2); }
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "");
const work = path.resolve(args.work ?? path.join(os.tmpdir(), `prowess dévtools ✓ ${stamp}`));
const repo = path.join(work, "dépôt avec espaces", "prowess studio");
const logs = path.join(work, "journaux");
mkdirSync(logs, { recursive: true });
const env = { ...process.env, PROWESS_DEVTOOLS_HOME: path.join(work, "état devtools"), PROWESS_DEVTOOLS_MACHINE_LOCKS: path.join(work, "verrous machine") };
for (const k of Object.keys(env)) if (/^(DATABASE_URL|PROWESS_(?!DEVTOOLS_))/.test(k)) delete env[k];

const results = [];
let pnpm = null;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const slug = (s) => s.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 60);

/** Runs one command; pnpm / corepack go through the shell on Windows (.cmd shims), everything else is an argv. */
function run(name, cmd, argv, { cwd = repo, expect = (r) => r.status === 0, describe = "exit 0", timeout = 3_600_000 } = {}) {
  const shell = WIN && /^(pnpm|corepack)$/.test(cmd);
  const t0 = Date.now();
  const r = spawnSync(cmd, argv, { cwd, env, encoding: "utf8", shell, timeout, maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ? `\n[spawn error] ${r.error.message}` : ""}`;
  const log = path.join(logs, `${String(results.length + 1).padStart(2, "0")}-${slug(name)}.log`);
  writeFileSync(log, `$ ${cmd} ${argv.join(" ")}\n[cwd] ${cwd}\n\n${out}\n[exit] ${r.status} ${r.signal ?? ""}\n`);
  const rec = { name, command: [cmd, ...argv].join(" "), exit: r.status, seconds: Math.round((Date.now() - t0) / 100) / 10, expected: describe, ok: Boolean(expect({ ...r, out })), log: path.relative(work, log) };
  results.push(rec);
  console.log(`${rec.ok ? "OK  " : "FAIL"} ${name} (exit ${r.status}, ${rec.seconds}s)`);
  return { ...r, out, rec };
}
const devtools = (name, a, opts = {}) => run(name, "node", [path.join(repo, "scripts", "devtools", "cli.mjs"), ...a], opts);
const note = (name, ok, detail) => { results.push({ name, ok, expected: detail }); console.log(`${ok ? "OK  " : "FAIL"} ${name}: ${detail}`); };
const runIdOf = (text) => (text.match(/run (run-\d{8}T\d{6}Z-[0-9a-f]{6})/) ?? [])[1] ?? null;
const runJson = (id) => JSON.parse(readFileSync(path.join(env.PROWESS_DEVTOOLS_HOME, "runs", id, "run.json"), "utf8"));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms, step = 1000) { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(step); } return null; }

function finish(code, blocked = null) {
  const platform = { verifiedToolchain: process.versions.node === VERIFIED_NODE && Boolean(pnpm), platform: process.platform, release: os.release(), arch: process.arch, version: typeof os.version === "function" ? os.version() : null, node: process.version, nativeWindows: WIN };
  const summary = { schema: "prowess-devtools-platform-verification/1", at: new Date().toISOString(), work, repo, platform, blocked, pnpm, results, outcome: blocked ? "BLOCKED" : results.every((r) => r.ok) ? "PASSED" : "FAILED" };
  writeFileSync(path.join(work, "results.json"), `${JSON.stringify(summary, null, 2)}\n`);
  const md = [`# devtools platform verification — ${summary.outcome}`, "", `Platform: ${platform.version ?? platform.platform} ${platform.release} ${platform.arch} · Node ${platform.node} · pnpm ${pnpm ?? "—"} · native Windows: **${WIN ? "yes" : "NO (rehearsal only; proves nothing about Windows)"}** · verified toolchain (Node ${VERIFIED_NODE}, pnpm ${VERIFIED_PNPM}): **${platform.verifiedToolchain ? "yes" : "NO"}**`, `Work directory: \`${work}\``, blocked ? `\n**BLOCKED:** ${blocked}` : "", "", "| # | Check | Expected | Result | Log |", "|---|---|---|---|---|",
    ...results.map((r, i) => `| ${i + 1} | ${r.name} | ${r.expected} | ${r.ok ? "PASS" : "**FAIL**"}${r.exit !== undefined ? ` (exit ${r.exit})` : ""} | ${r.log ?? ""} |`), ""].join("\n");
  writeFileSync(path.join(work, "summary.md"), md);
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (p === repo || f === "node_modules" || f === "snapshots") continue; statSync(p).isDirectory() ? walk(p) : files.push(p); } };
  walk(work);
  writeFileSync(path.join(work, "SHA256SUMS"), files.filter((f) => !f.endsWith("SHA256SUMS")).map((f) => `${sha(readFileSync(f))}  ${path.relative(work, f).split(path.sep).join("/")}`).join("\n") + "\n");
  console.log(`\n${summary.outcome} — summary: ${path.join(work, "summary.md")}`);
  process.exit(code);
}

// ---- 1. prerequisites (nothing is installed) --------------------------------------------------------------------------
note("toolchain: Node", process.versions.node === VERIFIED_NODE || args["unverified-toolchain"] === true, process.versions.node === VERIFIED_NODE ? `${process.version} (the verified toolchain)` : `${process.version} is NOT the verified Node ${VERIFIED_NODE}${args["unverified-toolchain"] ? " — accepted with --unverified-toolchain; this result does not establish support for it" : ""}`);
if (spawnSync("git", ["--version"], { encoding: "utf8" }).status !== 0) finish(3, "git is not on PATH");
for (const [cmd, a] of [["pnpm", ["--version"]], ["corepack", ["pnpm", "--version"]]]) {
  const r = spawnSync(cmd, a, { encoding: "utf8", shell: WIN, env });
  if (r.status === 0 && r.stdout.trim() === VERIFIED_PNPM) { pnpm = `${r.stdout.trim()} (${cmd})`; break; }
}
if (!pnpm) finish(3, `pnpm ${VERIFIED_PNPM} is not available (directly or through \`corepack pnpm\`); the repository pins packageManager pnpm@${VERIFIED_PNPM}`);
const pnpmCmd = pnpm.includes("(corepack)") ? ["corepack", ["pnpm"]] : ["pnpm", []];
const pn = (name, a, opts) => run(name, pnpmCmd[0], [...pnpmCmd[1], ...a], opts);

// ---- 2. the candidate from the bundle, under a path with spaces and Unicode ----------------------------------------------
mkdirSync(repo, { recursive: true });
run("git init", "git", ["init", "-q"]);
run("fetch the preserved base 46ec828", "git", ["fetch", "-q", args["base-repo"], `${BASE}:refs/heads/baseline`]);
run("git bundle verify", "git", ["bundle", "verify", path.resolve(args.bundle)]);
run("fetch dev-wo1-automation from the bundle", "git", ["fetch", "-q", path.resolve(args.bundle), "refs/heads/dev-wo1-automation:refs/heads/dev-wo1-automation"]);
run("checkout", "git", ["checkout", "-q", "dev-wo1-automation"]);
const head = spawnSync("git", ["rev-parse", "HEAD", "HEAD^{tree}"], { cwd: repo, encoding: "utf8" }).stdout.trim().split("\n");
note("candidate identity", (!args["expect-head"] || head[0] === args["expect-head"]) && (!args["expect-tree"] || head[1] === args["expect-tree"]), `HEAD ${head[0]} tree ${head[1]}${args["expect-head"] ? ` (expected ${args["expect-head"]} / ${args["expect-tree"] ?? "any"})` : ""}`);
if (results.some((r) => !r.ok)) finish(1);
pn("pnpm install (frozen lockfile)", ["install", "--frozen-lockfile", "--prefer-offline"]);
if (results.at(-1).exit !== 0) finish(3, "dependencies could not be installed (see the install log); nothing about devtools was concluded");

// ---- 3. the documented workflow ----------------------------------------------------------------------------------------
devtools("doctor", ["doctor"]);
devtools("status --work-order RULES-WO2 (B3 2,122 of 5,196)", ["status", "--work-order", "RULES-WO2"], { expect: (r) => r.status === 0 && /\| B3 \| 5196 \| 2122 \|/.test(r.out), describe: "exit 0 and B3 5196 / 2122" });
devtools("registry validate", ["registry", "validate"], { expect: (r) => r.status === 0 && /registry valid/.test(r.out), describe: "registry valid" });
devtools("plan full-local (Windows jobs runnable only on Windows)", ["plan", "--work-order", "DEV-WO1", "--profile", "full-local"], { expect: (r) => r.status === 0 && /^Selected 120/m.test(r.out), describe: "exit 0, 120 selected" });
// The self-tests, through the runner: install + build in a fixed snapshot, then every self-test with the packages built.
const st = devtools("verify --check devtools:self-test (all self-tests, in a snapshot)", ["verify", "--check", "devtools:self-test"], { describe: "exit 0 (PASSED)" });
const stId = runIdOf(st.out);
if (stId) {
  const check = runJson(stId).checks["devtools:self-test"];
  const attempt = check?.attempts?.at(-1);
  if (!attempt?.log?.path) {
    finish(st.status === 3 ? 3 : 1, st.status === 3
      ? `self-tests did not start (${check?.status ?? "unknown"}); see the verify log for unavailable prerequisites`
      : null);
  }
  const log = attempt.log.path;
  const text = readFileSync(path.join(env.PROWESS_DEVTOOLS_HOME, "runs", stId, log), "utf8");
  // The workflow uploads journals, not the entire state home. Keep the actual
  // assertions/stacks there so a hosted failure can be diagnosed after cleanup.
  const selfTestLog = path.join(logs, "self-tests.tap.log");
  writeFileSync(selfTestLog, text);
  const failed = [...text.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1]);
  const passed = [...text.matchAll(/^ok \d+ - (.*)$/gm)].length;
  note("self-tests: per-test result", failed.length === 0 && passed > 0, `${passed} passed${failed.length ? `; FAILED: ${failed.join(" | ")}` : ""}`);
  results.at(-1).log = path.relative(work, selfTestLog);
}
// A failed self-test already prevents acceptance. Preserve its evidence rather
// than starting the long crash/recovery exercise on a known failing baseline.
if (!st.rec.ok || !stId || results.some((r) => !r.ok)) finish(1);

// ---- 4. locks, process termination and interrupted-run recovery (real runs, this platform) -----------------------------
// Run A holds the snapshot and runs the self-tests (minutes). While it runs: a second run on the same commit is refused;
// then the RUNNER alone is killed hard (as a crash), leaving its check's process tree behind; resume must refuse while
// that tree is alive, terminate it on request, record the attempt INTERRUPTED (cleanup uncertain) and re-run it.
const a = spawn("node", [path.join(repo, "scripts", "devtools", "cli.mjs"), "verify", "--check", "devtools:self-test"], { cwd: repo, env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
let aOut = ""; a.stdout.on("data", (d) => { aOut += d; }); a.stderr.on("data", (d) => { aOut += d; });
const aId = await waitFor(() => runIdOf(aOut), 120_000);
const running = aId && await waitFor(() => { try { const c = runJson(aId).checks["devtools:self-test"]; const at = c.attempts.at(-1); return at && at.status === "RUNNING" && at.pgids.length ? at : null; } catch { return null; } }, 1_200_000);
note("run A reaches its self-test check", Boolean(running), running ? `run ${aId}, check pid ${running.pgids.at(-1)}` : "timed out");
if (running) {
  const b = devtools("lock: a second run on the same commit while A holds it", ["verify", "--check", "devtools:self-test"], { expect: (r) => r.status === 2 && /in use by run/.test(r.out), describe: "exit 2, holder named" });
  void b;
  const childPid = running.pgids.at(-1);
  // Crash: kill only the runner process (no handlers run). Windows: TerminateProcess; POSIX: SIGKILL.
  process.kill(a.pid, WIN ? undefined : "SIGKILL");
  await new Promise((r) => a.on("close", r));
  note("crash: runner killed, its check left running", alive(childPid), `runner pid ${a.pid} killed; check process ${childPid} ${alive(childPid) ? "still alive (orphan)" : "already gone"}`);
  devtools("resume refuses while the orphan is alive", ["resume", "--run", aId], { expect: (r) => (alive(childPid) ? r.status === 2 && /still has live process group/.test(r.out) : true), describe: "exit 2 naming the live process (when the orphan survived)" });
  const res = devtools("resume --terminate-orphans", ["resume", "--run", aId, "--terminate-orphans"], { describe: "exit 0" });
  void res;
  const after = runJson(aId).checks["devtools:self-test"].attempts;
  note("recovery recorded", after.length >= 2 && after[0].status === "INTERRUPTED" && /UNCERTAIN/i.test(after[0].reason ?? "") && after.at(-1).status === "PASSED" && !alive(childPid), `attempts: ${after.map((x) => `${x.status}${x.reason ? ` (${x.reason})` : ""}`).join(" | ")}; orphan ${alive(childPid) ? "STILL ALIVE" : "terminated"}`);
  // Packaging and recovery verification under Unicode paths, from the recovered run.
  devtools("package + automated recovery verification", ["package", "--run", aId, "--out", path.join(work, "livraison ✓"), "--base", BASE, "--branch", "dev-wo1-automation"], { expect: (r) => r.status === 0 && /^VERIFIED /m.test(r.out), describe: "VERIFIED" });
} else {
  a.kill();
}
finish(results.every((r) => r.ok) ? 0 : 1);
