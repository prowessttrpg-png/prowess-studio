/**
 * DEV-WO1 — the verification runner.
 *
 * Every run executes against a FIXED commit checked out in a dedicated snapshot worktree (never the developer's
 * checkout): <state>/snapshots/<commit>. Dependencies and build output are produced there (ignored paths only); the
 * snapshot's tracked tree is identified before and after every check, and a check that leaves it dirty fails and is
 * restored. Mutating database checks use the existing guarded test database or their own disposable *_test databases;
 * shared resources are serialized by lock files that also coordinate concurrent runs.
 *
 * Evidence: <state>/runs/<run id>/run.json (atomic writes) with one append-only attempt record per execution, the log of
 * every attempt, the collected suite reports and artifacts. A failure never erases an earlier attempt; a retry is a new
 * attempt. Statuses: PASSED, FAILED, INTERRUPTED, UNAVAILABLE, PENDING_WINDOWS, PENDING_HOSTED, BLOCKED, SKIPPED,
 * REUSED, NOT_RUN.
 *
 * Interruption: SIGINT / SIGTERM / SIGHUP terminate every running child process tree (TERM, then KILL after a grace
 * period), record the attempts as INTERRUPTED, restore the snapshot if a check left it dirty, release locks and exit 130.
 * `resume` refuses while the runner or any recorded child process group is alive, marks attempts a crashed runner left
 * RUNNING as INTERRUPTED with uncertain cleanup, and re-runs everything that is not provably reusable.
 */
import { spawn } from "node:child_process";
import { closeSync, createWriteStream, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { doctor as runDoctor } from "./doctor.mjs";
import { buildPlan } from "./plan.mjs";
import { checkHash, loadRecipes, recipeIdentity, substitute } from "./recipes.mjs";
import { DEVTOOLS_VERSION, MACHINE_RESOURCE, lockDirs, machineLockDir, fingerprint, git, gitStatus, groupAlive, killTree, newRunId, platformInfo, processAlive, readJson, run, sha256, sha256File, stateHome, writeJsonAtomic } from "./util.mjs";

export const RUN_SCHEMA = "prowess-devtools-run/1";
/** Project configuration a check must not inherit from the developer's shell. */
export const SCRUBBED = /^(DATABASE_URL|APP_URL|LOG_LEVEL|DEVELOPMENT_MODE|NODE_ENV|TEST_DATABASE_ALLOWED|CI|GITHUB_[A-Z_]+|PROWESS_[A-Z0-9_]+|PRISMA_[A-Z_]+)$/;
const TERMINAL_OK = new Set(["PASSED", "REUSED"]);
const GRACE_MS = Number(process.env.PROWESS_DEVTOOLS_GRACE_MS ?? 15_000);

// ---- snapshots ----------------------------------------------------------------------------------------------------------

export function snapshotPath(home, commit) { return path.join(home, "snapshots", commit.slice(0, 16), "src"); }

/** Creates (or verifies) the clean snapshot worktree of `commit`. Refuses a dirty or foreign snapshot unless restore. */
export function ensureSnapshot(repo, home, commit, { restore = false } = {}) {
  const dir = snapshotPath(home, commit);
  if (!existsSync(dir)) {
    mkdirSync(path.dirname(dir), { recursive: true });
    git(repo, ["worktree", "add", "--detach", dir, commit]);
    return { dir, created: true, restored: [] };
  }
  const head = git(dir, ["rev-parse", "HEAD"]);
  if (head !== commit) throw new Error(`snapshot ${dir} is at ${head}, expected ${commit}; remove it with \`git worktree remove\` and retry`);
  const status = gitStatus(dir);
  if (status) {
    if (!restore) throw new Error(`snapshot ${dir} is dirty (a check or an interrupted control left changes):\n${status}\nRe-run with --restore-snapshot to restore it from ${commit.slice(0, 12)} (recorded in the evidence).`);
    return { dir, created: false, restored: restoreSnapshot(dir) };
  }
  return { dir, created: false, restored: [] };
}

/** Restores tracked files and removes untracked (not ignored) files in a SNAPSHOT worktree; returns what changed. */
export function restoreSnapshot(dir) {
  const status = gitStatus(dir);
  if (!status) return [];
  git(dir, ["checkout", "--", "."]);
  git(dir, ["clean", "-fd"]);
  const after = gitStatus(dir);
  if (after) throw new Error(`snapshot ${dir} could not be restored:\n${after}`);
  return status.split("\n").filter(Boolean);
}

const snapshotIdentity = (dir) => ({ head: git(dir, ["rev-parse", "HEAD"]), tree: git(dir, ["rev-parse", "HEAD^{tree}"]), statusSha256: sha256(gitStatus(dir)), clean: gitStatus(dir) === "" });

// ---- locks ----------------------------------------------------------------------------------------------------------------

const lockFile = (home, resource) => path.join(MACHINE_RESOURCE.test(resource) ? machineLockDir() : path.join(home, "locks"), `${encodeURIComponent(resource)}.lock`);
export function acquireLock(home, resource, holder) {
  const file = lockFile(home, resource);
  mkdirSync(path.dirname(file), { recursive: true });
  try {
    const fd = openSync(file, "wx");
    writeFileSync(fd, `${JSON.stringify({ ...holder, resource, host: os.hostname(), acquiredAt: new Date().toISOString() })}\n`);
    closeSync(fd);
    return { ok: true };
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    let current = null;
    try { current = JSON.parse(readFileSync(file, "utf8")); } catch { /* unreadable */ }
    const alive = current && current.host === os.hostname() && processAlive(current.pid);
    return { ok: false, holder: current, alive };
  }
}
export function releaseLock(home, resource, runId) {
  const file = lockFile(home, resource);
  try { const h = JSON.parse(readFileSync(file, "utf8")); if (h.runId === runId) rmSync(file); } catch { /* gone */ }
}
/** Removes locks whose holder process is gone (same host only); returns what was removed. */
export function clearStaleLocks(home, { runId = null } = {}) {
  const removed = [];
  for (const dir of lockDirs(home)) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".lock"))) {
      let h = null;
      try { h = JSON.parse(readFileSync(path.join(dir, f), "utf8")); } catch { /* unreadable */ }
      const stale = h && h.host === os.hostname() && !processAlive(h.pid);
      if (stale && (runId === null || h.runId === runId)) { rmSync(path.join(dir, f)); removed.push({ resource: h.resource, runId: h.runId, pid: h.pid }); }
    }
  }
  return removed;
}

// ---- inputs and reuse -------------------------------------------------------------------------------------------------------

function inputFingerprint(check, env) {
  return check.inputs.map((i) => {
    const value = env[i.name];
    if (!value || !existsSync(value)) return { name: i.name, missing: true };
    if (i.fingerprint === "git-head") { const r = run("git", ["rev-parse", "HEAD"], { cwd: value }); return { name: i.name, path: value, head: r.status === 0 ? r.stdout.trim() : null }; }
    if (i.fingerprint === "sha256" && statSync(value).isFile()) return { name: i.name, path: value, sha256: sha256File(value) };
    return { name: i.name, path: value, tree: treeHash(value) };
  });
}
function treeHash(dir) {
  const files = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.isFile()) files.push(`${path.relative(dir, p)}:${sha256File(p)}`); } };
  walk(dir);
  return sha256(files.join("\n"));
}

/** The identity an attempt's result depends on: source, the check definition, inputs, environment requirements. */
function attemptFingerprint(runRecord, check, env) {
  return {
    commit: runRecord.source.commit, tree: runRecord.source.tree, checkHash: checkHash(check),
    inputs: inputFingerprint(check, env), adaptations: runRecord.environment.adaptations.map((a) => a.id).sort(),
    node: runRecord.environment.node, pnpm: runRecord.environment.pnpm, lockfileSha256: runRecord.environment.lockfileSha256,
    platform: `${runRecord.environment.platform}-${runRecord.environment.arch}`,
  };
}

/** Whether `previous` (an attempt record of `prevRun`) still proves `check` under `current` (null = reusable). */
export function reuseRefusal(prevRun, previous, check, currentFingerprint) {
  if (!previous || previous.status !== "PASSED") return "no passing attempt";
  const superseded = (prevRun.supersessions ?? []).find((s) => s.checkId === check.id);
  if (superseded) return `superseded: ${superseded.reason}`;
  if (previous.fingerprint?.commit !== currentFingerprint.commit || previous.fingerprint?.tree !== currentFingerprint.tree) return "source changed";
  if (previous.fingerprint?.checkHash !== currentFingerprint.checkHash) return "recipe changed";
  if (fingerprint(previous.fingerprint.inputs) !== fingerprint(currentFingerprint.inputs)) return "inputs changed";
  for (const k of ["adaptations", "node", "pnpm", "lockfileSha256", "platform"]) if (fingerprint(previous.fingerprint[k]) !== fingerprint(currentFingerprint[k])) return `environment changed (${k})`;
  const log = previous.log && path.join(prevRun.dir, previous.log.path);
  if (!log || !existsSync(log)) return "log missing";
  if (sha256File(log) !== previous.log.sha256) return "log altered";
  for (const a of previous.artifacts ?? []) if (!existsSync(a.absolute) || (a.sha256 && sha256File(a.absolute) !== a.sha256)) return `artifact missing or altered: ${a.path}`;
  if (check.resources.includes("db:prowess_studio_test") && prevRun.runId !== currentFingerprint.runId) return "database state cannot be proven across runs";
  if (check.resources.includes("fs:build-output") && prevRun.runId !== currentFingerprint.runId) return "build output belongs to another run";
  return null;
}

// ---- execution -------------------------------------------------------------------------------------------------------------

function resolveCommand(argv) {
  if (process.platform !== "win32") return argv;
  if (["pnpm", "npx", "npm"].includes(argv[0])) return ["cmd.exe", "/d", "/s", "/c", `${argv[0]}.cmd`, ...argv.slice(1)];
  return argv;
}

function stepEnv(runRecord, check, step, values, recipes) {
  // The developer's shell must not leak project configuration into a check (a CI job starts without it): project
  // variables are removed unless the recipe sets them explicitly. Devtools' own and fixture variables pass through.
  const base = Object.fromEntries(Object.entries(process.env).filter(([k]) => !SCRUBBED.test(k) || /^PROWESS_DEVTOOLS_/.test(k)));
  const job = check.environment ? recipes.environments[check.environment] : {};
  const adapt = {};
  for (const a of runRecord.environment.adaptations) if (a.id === "offline-schema-engine") Object.assign(adapt, {
    PRISMA_SCHEMA_ENGINE_BINARY: path.join(runRecord.snapshot.path, "scripts/devtools/bin/no-schema-engine"),
    PROWESS_MIGRATE_SCRIPT: path.join(runRecord.snapshot.path, "scripts/devtools/bin/migrate-test-db.sh"),
  });
  const own = Object.fromEntries(Object.entries(step.env ?? {}).map(([k, v]) => [k, substitute(v, values)]));
  return { ...base, ...job, ...adapt, PROWESS_DEVTOOLS_SCHEMA_ENGINE: runRecord.environment.schemaEngine ? "available" : "unavailable", PROWESS_DEVTOOLS_RUN: runRecord.runId, ...own };
}

function placeholderValues(runRecord, check, env) {
  const values = {
    reportsDir: path.join(runRecord.dir, "reports"), artifactsDir: path.join(runRecord.dir, "artifacts"), runDir: runRecord.dir,
    snapshot: runRecord.snapshot.path, migrateScript: path.join(runRecord.snapshot.path, "scripts/devtools/migrate-test-db.mjs"), commit: runRecord.source.commit,
  };
  for (const i of check.inputs) values[`input:${i.name}`] = env[i.name] ?? "";
  return values;
}

/** Runs one step; resolves { exitCode, signal, timedOut, interrupted, output tail }. */
function runStep(argv, { cwd, env, log, timeoutMs, state }) {
  return new Promise((resolve) => {
    const [cmd, ...args] = resolveCommand(argv);
    // Independent child groups survive a runner crash, so resume can detect and stop them.
    // On Windows detached also avoids the parent-owned job killing children silently.
    const child = spawn(cmd, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    state.children.add(child.pid);
    state.current = { pid: child.pid };
    let tail = "";
    const sink = (chunk) => { log.write(chunk); tail = (tail + chunk.toString()).slice(-8000); };
    child.stdout.on("data", sink);
    child.stderr.on("data", sink);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; killTree(child.pid, "SIGTERM"); setTimeout(() => killTree(child.pid, "SIGKILL"), GRACE_MS).unref(); }, timeoutMs);
    child.on("error", (e) => { sink(`\n[devtools] could not start ${cmd}: ${e.message}\n`); });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      state.children.delete(child.pid);
      resolve({ exitCode: code, signal, timedOut, interrupted: state.interrupted !== null, tail, pid: child.pid });
    });
  });
}

function hashArtifacts(check, values) {
  const out = [];
  for (const a of check.artifacts) {
    const resolved = path.resolve(values.snapshot, substitute(a, values));
    if (!existsSync(resolved)) { out.push({ path: a, absolute: resolved, missing: true }); continue; }
    if (statSync(resolved).isDirectory()) out.push({ path: a, absolute: resolved, tree: treeHash(resolved) });
    else out.push({ path: a, absolute: resolved, sha256: sha256File(resolved), bytes: statSync(resolved).size });
  }
  return out;
}

/**
 * The top-level entries under {artifactsDir} that a check writes (its evidence directories and expected artifacts). Other
 * checks may READ them (the upgrade proof reads the pack proof's pack), so the location is stable across attempts.
 */
function ownedArtifactEntries(check, values) {
  const root = values.artifactsDir;
  const raw = [...check.artifacts, ...check.steps.flatMap((st) => Object.values(st.env ?? {}))].filter((v) => typeof v === "string" && v.includes("{artifactsDir}"));
  const entries = new Set();
  for (const v of raw) {
    const rel = path.relative(root, path.resolve(values.snapshot, substitute(v, values)));
    if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) entries.add(rel.split(path.sep)[0]);
  }
  return [...entries].sort();
}

/**
 * A new attempt never writes over an earlier attempt's evidence: whatever an earlier attempt of this check left in its
 * artifact locations (complete or partial, e.g. after a crash) is MOVED to artifacts/_attempts/<check>/attempt-<n>/ and
 * recorded, so the earlier attempt's evidence is preserved and the new attempt starts clean.
 */
function preserveEarlierArtifacts(check, values, attemptNo) {
  if (attemptNo < 2) return [];
  const moved = [];
  const dest = path.join(values.artifactsDir, "_attempts", check.id.replace(/[^a-zA-Z0-9._-]/g, "_"), `attempt-${attemptNo - 1}`);
  for (const entry of ownedArtifactEntries(check, values)) {
    const from = path.join(values.artifactsDir, entry);
    if (!existsSync(from)) continue;
    mkdirSync(dest, { recursive: true });
    const to = path.join(dest, entry);
    if (existsSync(to)) throw new Error(`${check.id}: preserved evidence ${to} already exists; refusing to overwrite it`);
    renameSync(from, to);
    moved.push({ from: path.relative(values.runDir, from), to: path.relative(values.runDir, to) });
  }
  return moved;
}

async function executeCheck(ctx, check) {
  const { runRecord, recipes, state } = ctx;
  const rec = runRecord.checks[check.id];
  const attemptNo = rec.attempts.length + 1;
  const env0 = process.env;
  const fp = attemptFingerprint(runRecord, check, env0);
  const logRel = path.join("logs", check.id.replace(/[^a-zA-Z0-9._-]/g, "_"), `attempt-${attemptNo}.log`);
  const logAbs = path.join(runRecord.dir, logRel);
  mkdirSync(path.dirname(logAbs), { recursive: true });
  const log = createWriteStream(logAbs);
  const values = placeholderValues(runRecord, check, env0);
  mkdirSync(values.reportsDir, { recursive: true }); mkdirSync(values.artifactsDir, { recursive: true });
  const preservedEarlierArtifacts = preserveEarlierArtifacts(check, values, attemptNo);
  const attempt = { attempt: attemptNo, preservedEarlierArtifacts, status: "RUNNING", startedAt: new Date().toISOString(), endedAt: null, runnerPid: process.pid, pgids: [], steps: [], fingerprint: fp, fresh: true, snapshotBefore: snapshotIdentity(runRecord.snapshot.path), snapshotAfter: null, restoredFiles: [], log: { path: logRel.split(path.sep).join("/") } };
  rec.attempts.push(attempt);
  rec.status = "RUNNING";
  save(ctx);
  const steps = [...check.steps];
  if (check.freshDatabase) steps.unshift({ argv: ["node", values.migrateScript, "--reset", "prowess_studio_test"], fresh: true });
  const deadline = Date.now() + check.timeoutSec * 1000;
  let status = "PASSED";
  let reason = null;
  for (const [i, step] of steps.entries()) {
    if (state.interrupted) { status = "INTERRUPTED"; reason = `interrupted by ${state.interrupted} before step ${i + 1}`; break; }
    const argv = step.argv.map((a) => substitute(a, values));
    const cwd = path.join(runRecord.snapshot.path, step.cwd ?? ".");
    const env = stepEnv(runRecord, check, step, values, recipes);
    log.write(`\n[devtools] step ${i + 1}/${steps.length}${step.fresh ? " (fresh test database)" : ""}: ${argv.map((a) => JSON.stringify(a)).join(" ")}\n[devtools] cwd ${cwd}\n`);
    const started = Date.now();
    const pending = runStep(argv, { cwd, env, log, timeoutMs: Math.max(1000, deadline - Date.now()), state });
    attempt.pgids.push(state.current.pid);
    save(ctx);
    const r = await pending;
    const expectNonzero = step.expect?.exitCode === "nonzero";
    const outputOk = step.expect?.output ? new RegExp(step.expect.output).test(r.tail) : true;
    attempt.steps.push({ step: i + 1, argv, exitCode: r.exitCode, signal: r.signal, seconds: Math.round((Date.now() - started) / 100) / 10, ...(step.fresh ? { freshDatabase: true } : {}) });
    log.write(`[devtools] step ${i + 1} exit ${r.exitCode}${r.signal ? ` signal ${r.signal}` : ""}${r.timedOut ? " (TIMED OUT)" : ""}\n`);
    if (r.interrupted) { status = "INTERRUPTED"; reason = `interrupted by ${state.interrupted}`; break; }
    if (r.timedOut) { status = "FAILED"; reason = `timed out after ${check.timeoutSec}s`; break; }
    const ok = expectNonzero ? r.exitCode !== 0 && r.exitCode !== null && outputOk : r.exitCode === 0;
    if (!ok) { status = "FAILED"; reason = expectNonzero ? (r.exitCode === 0 ? "expected a refusal (non-zero exit) but the command succeeded" : "refused, but without the expected explanation") : `step ${i + 1} exited ${r.exitCode ?? r.signal}`; break; }
  }
  await new Promise((r) => log.end(r));
  // The snapshot's tracked tree must be exactly as before; a check that leaves residue fails and the snapshot is restored.
  const dirty = gitStatus(runRecord.snapshot.path);
  if (dirty) {
    attempt.restoredFiles = restoreSnapshot(runRecord.snapshot.path);
    if (status === "PASSED") { status = "FAILED"; reason = "left the snapshot's tracked tree changed (restored)"; }
  }
  attempt.snapshotAfter = snapshotIdentity(runRecord.snapshot.path);
  attempt.artifacts = hashArtifacts(check, values);
  if (status === "PASSED" && attempt.artifacts.some((a) => a.missing)) { status = "FAILED"; reason = `declared artifact missing: ${attempt.artifacts.filter((a) => a.missing).map((a) => a.path).join(", ")}`; }
  attempt.log.sha256 = sha256File(logAbs);
  attempt.log.bytes = statSync(logAbs).size;
  attempt.status = status;
  attempt.reason = reason;
  attempt.endedAt = new Date().toISOString();
  rec.status = status;
  rec.reason = reason;
  save(ctx);
  return status;
}

function save(ctx) {
  ctx.runRecord.updatedAt = new Date().toISOString();
  writeJsonAtomic(path.join(ctx.runRecord.dir, "run.json"), ctx.runRecord);
}

function locksFor(check) { return check.resources.filter((r) => r !== "db:disposable"); }

async function schedule(ctx, order) {
  const { runRecord, recipes, state, home } = ctx;
  const jobs = Math.max(1, ctx.jobs ?? 1);
  const running = new Map();
  const done = () => order.every((id) => !["PENDING", "RUNNING"].includes(runRecord.checks[id].status));
  const depsState = (c) => {
    const bad = c.needs.find((n) => runRecord.checks[n] && !TERMINAL_OK.has(runRecord.checks[n].status) && !["PENDING", "RUNNING"].includes(runRecord.checks[n].status));
    if (bad) return { blocked: bad };
    return { ready: c.needs.every((n) => !runRecord.checks[n] || TERMINAL_OK.has(runRecord.checks[n].status)) };
  };
  while (!done()) {
    if (state.interrupted) break;
    let started = false;
    for (const id of order) {
      const rec = runRecord.checks[id];
      if (rec.status !== "PENDING") continue;
      const c = recipes.byId.get(id);
      const d = depsState(c);
      if (d.blocked) { rec.status = "SKIPPED"; rec.reason = `dependency ${d.blocked} is ${runRecord.checks[d.blocked].status}`; save(ctx); started = true; continue; }
      if (!d.ready) continue;
      if (ctx.failFast && Object.values(runRecord.checks).some((x) => ["FAILED", "INTERRUPTED"].includes(x.status))) { rec.status = "SKIPPED"; rec.reason = "--fail-fast after an earlier failure"; save(ctx); started = true; continue; }
      const exclusiveRunning = [...running.values()].some((x) => x.check.concurrency === "exclusive");
      if (running.size >= jobs || exclusiveRunning || (c.concurrency === "exclusive" && running.size > 0)) continue;
      const held = [];
      let blockedByLock = null;
      for (const r of locksFor(c)) {
        const got = acquireLock(home, r, { runId: runRecord.runId, pid: process.pid, check: id });
        if (got.ok) held.push(r);
        else { blockedByLock = got; break; }
      }
      if (blockedByLock) {
        for (const r of held) releaseLock(home, r, runRecord.runId);
        if (!blockedByLock.alive) throw new Error(`resource lock ${locksFor(c).join(",")} is held by a dead process (run ${blockedByLock.holder?.runId}, pid ${blockedByLock.holder?.pid}); clear it with \`devtools unlock --stale\` after checking that run`);
        if (Date.now() - (ctx.lockWaitStart ??= Date.now()) > (ctx.lockWaitSec ?? 0) * 1000) throw new Error(`resource ${blockedByLock.holder?.resource} is in use by run ${blockedByLock.holder?.runId} (pid ${blockedByLock.holder?.pid}); retry later or pass --lock-wait <seconds>`);
        continue;
      }
      ctx.lockWaitStart = null;
      const p = executeCheck(ctx, c).finally(() => { for (const r of held) releaseLock(home, r, runRecord.runId); running.delete(id); });
      running.set(id, { check: c, promise: p });
      started = true;
      if (jobs === 1) break;
    }
    if (running.size) await Promise.race([...running.values()].map((x) => x.promise));
    else if (!started) {
      if (ctx.lockWaitStart) { await new Promise((r) => setTimeout(r, 1000)); continue; }
      // Nothing runnable and nothing running: whatever is left waits on something that will never finish.
      for (const id of order) if (runRecord.checks[id].status === "PENDING") { runRecord.checks[id].status = "SKIPPED"; runRecord.checks[id].reason = "dependencies did not complete"; }
      save(ctx);
    }
  }
  await Promise.allSettled([...running.values()].map((x) => x.promise));
}

function installSignalHandlers(ctx) {
  const handler = (signal) => {
    if (ctx.state.interrupted) return;
    ctx.state.interrupted = signal;
    process.stderr.write(`\n[devtools] ${signal}: terminating ${ctx.state.children.size} running process tree(s)…\n`);
    for (const pid of ctx.state.children) killTree(pid, "SIGTERM");
    setTimeout(() => { for (const pid of ctx.state.children) killTree(pid, "SIGKILL"); }, GRACE_MS).unref();
  };
  for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, handler);
  // A supervisor can request the same cleanup over its inherited IPC channel.
  // Windows process.kill(SIGTERM) is an unconditional kill, not a graceful signal.
  // No socket is opened and no command or PID is accepted from the message.
  const onMessage = (message) => {
    if (message?.type === "prowess-devtools:interrupt" && Object.keys(message).length === 1) handler("IPC");
  };
  if (process.send) { process.on("message", onMessage); process.channel?.unref(); }
  return () => {
    for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.off(s, handler);
    process.off("message", onMessage);
  };
}

function overall(runRecord) {
  const statuses = Object.values(runRecord.checks).map((c) => c.status);
  if (runRecord.interruptedBy || statuses.includes("INTERRUPTED")) return { result: "INTERRUPTED", exitCode: 130 };
  if (statuses.includes("FAILED") || statuses.includes("SKIPPED")) return { result: "FAILED", exitCode: 1 };
  if (statuses.some((s) => ["UNAVAILABLE", "BLOCKED", "NOT_RUN", "PENDING", "RUNNING"].includes(s))) return { result: "INCOMPLETE", exitCode: 3 };
  return { result: "PASSED", exitCode: 0 };
}

/** `devtools verify`: plan, snapshot, execute, record. Returns { runId, dir, result, exitCode }. */
export async function verify({ root, profile = "focused", workOrder = null, base = null, only = null, include = [], commit = null, recipesFile = null, jobs = 1, failFast = false, lockWaitSec = 0, restoreSnapshot: restore = false, reuseFrom = null, log = (m) => process.stderr.write(`${m}\n`) }) {
  const home = stateHome(root);
  commit = git(root, ["rev-parse", "--verify", `${commit ?? "HEAD"}^{commit}`]); // always the full SHA (an abbreviation or ref is resolved; never recorded as given)
  const tree = git(root, ["rev-parse", `${commit}^{tree}`]);
  const devStatus = gitStatus(root);
  const runId = newRunId("run");
  const dir = path.join(home, "runs", runId);
  mkdirSync(dir, { recursive: true });
  const snapLock = acquireLock(home, `snapshot:${commit}`, { runId, pid: process.pid, check: "(run)" });
  if (!snapLock.ok) throw new Error(`the snapshot of ${commit.slice(0, 12)} is in use by run ${snapLock.holder?.runId} (pid ${snapLock.holder?.pid}, ${snapLock.alive ? "alive" : "DEAD — check that run, then \`devtools unlock --stale\`"})`);
  try {
    const snap = ensureSnapshot(root, home, commit, { restore });
    // Recipes come from the SNAPSHOT (fixed with the commit); an explicit file outside the repository is hashed instead.
    let recipesAt = null;
    if (recipesFile) { const abs = path.resolve(recipesFile); const rel = path.relative(root, abs); recipesAt = rel.startsWith("..") || path.isAbsolute(rel) ? abs : path.join(snap.dir, rel); }
    const recipes = loadRecipes(snap.dir, recipesAt ? { file: recipesAt, derive: !process.env.PROWESS_DEVTOOLS_NO_DERIVE } : {});
    if (recipes.problems.length) throw new Error(`invalid recipes:\n  ${recipes.problems.join("\n  ")}`);
    const doc = await runDoctor(snap.dir, { probeRoots: [snap.dir, root] });
    const changedFiles = base ? git(root, ["diff", "--name-only", `${base}..${commit}`]).split("\n").filter(Boolean) : [];
    const plan = buildPlan(recipes, doc, { profile, changedFiles, include, only, workOrder, base });
    const runRecord = {
      schema: RUN_SCHEMA, runId, dir, workOrder, profile: plan.profile, devtools: DEVTOOLS_VERSION,
      createdAt: new Date().toISOString(), updatedAt: null, state: "RUNNING", result: null, interruptedBy: null,
      runner: { pid: process.pid, host: os.hostname(), argv: process.argv.slice(2) },
      source: { repository: root, commit, tree, base, changedFiles, developerCheckoutDirty: devStatus !== "", developerCheckoutStatusSha256: sha256(devStatus) },
      snapshot: { path: snap.dir, created: snap.created, restoredBeforeRun: snap.restored },
      recipes: recipeIdentity(recipes),
      environment: { ...platformInfo(), node: process.version, pnpm: doc.toolchain.pnpm.version, git: doc.toolchain.git.version, lockfileSha256: doc.toolchain.lockfileSha256, postgres: doc.postgres.available ? { serverVersion: doc.postgres.serverVersion, host: doc.postgres.host, port: doc.postgres.port, testDatabase: doc.postgres.testDatabase, migrationsSha256: treeHash(path.join(snap.dir, "packages/prowess-db/prisma/migrations")) } : { unavailable: doc.postgres.reason }, scrubbedVariables: Object.keys(process.env).filter((k) => SCRUBBED.test(k) && !/^PROWESS_DEVTOOLS_/.test(k)).sort(), schemaEngine: doc.prisma.schemaEngine.available, playwright: doc.browser.playwright, adaptations: doc.adaptations, capabilities: doc.capabilities },
      plan: { unknownImpact: plan.unknownImpact, counts: plan.counts, order: plan.entries.map((e) => e.id) },
      checks: Object.fromEntries(plan.entries.map((e) => [e.id, { id: e.id, description: e.check.description, source: e.check.source, effect: e.check.effect, resources: e.check.resources, selectedBecause: e.selectedBecause, status: e.reason ? e.reason.kind : "PENDING", reason: e.reason?.text ?? null, attempts: [] }])),
    };
    if (devStatus) log(`[devtools] the developer checkout has uncommitted changes; they are NOT verified — this run verifies commit ${commit.slice(0, 12)}`);
    const ctx = { runRecord, recipes, state: { interrupted: null, children: new Set(), current: null }, home, jobs, failFast, lockWaitSec };
    if (reuseFrom) applyReuse(ctx, path.join(home, "runs", reuseFrom), log);
    save(ctx);
    log(`[devtools] run ${runId}: ${plan.counts.runnable} runnable of ${plan.counts.selected} selected, commit ${commit.slice(0, 12)}, snapshot ${snap.dir}`);
    return await execute(ctx, plan.entries.map((e) => e.id), log);
  } finally {
    releaseLock(home, `snapshot:${commit}`, runId);
  }
}

async function execute(ctx, order, log) {
  const { runRecord } = ctx;
  const uninstall = installSignalHandlers(ctx);
  try {
    await schedule(ctx, order);
  } catch (e) {
    runRecord.error = e.message;
    for (const id of order) if (runRecord.checks[id].status === "PENDING") { runRecord.checks[id].status = "NOT_RUN"; runRecord.checks[id].reason = e.message.split("\n")[0]; }
  } finally {
    uninstall();
  }
  if (ctx.state.interrupted) {
    runRecord.interruptedBy = ctx.state.interrupted;
    for (const id of order) if (runRecord.checks[id].status === "PENDING") { runRecord.checks[id].status = "NOT_RUN"; runRecord.checks[id].reason = `run interrupted by ${ctx.state.interrupted}`; }
    if (gitStatus(runRecord.snapshot.path)) runRecord.snapshot.restoredAfterInterruption = restoreSnapshot(runRecord.snapshot.path);
  }
  const o = overall(runRecord);
  runRecord.state = ctx.state.interrupted ? "INTERRUPTED" : "COMPLETED";
  runRecord.result = o.result;
  runRecord.finishedAt = new Date().toISOString();
  save(ctx);
  const { renderRunReport } = await import("./report.mjs");
  writeFileSync(path.join(runRecord.dir, "report.md"), renderRunReport(runRecord));
  log(`[devtools] run ${runRecord.runId}: ${o.result} (exit ${o.exitCode}); report ${path.join(runRecord.dir, "report.md")}`);
  return { runId: runRecord.runId, dir: runRecord.dir, result: o.result, exitCode: o.exitCode };
}

/** Marks checks REUSED when an earlier run's passing attempt still proves them (copies their reports into this run). */
function applyReuse(ctx, prevDir, log) {
  const prev = readJson(path.join(prevDir, "run.json"));
  prev.dir = prevDir;
  prev.supersessions = readSupersessions(prevDir);
  const { runRecord, recipes } = ctx;
  for (const [id, rec] of Object.entries(runRecord.checks)) {
    if (rec.status !== "PENDING") continue;
    const p = prev.checks[id];
    const last = p?.attempts?.at(-1);
    const fp = { ...attemptFingerprint(runRecord, recipes.byId.get(id), process.env), runId: runRecord.runId };
    const refusal = reuseRefusal(prev, last, recipes.byId.get(id), fp);
    if (refusal) { rec.reuseRefused = refusal; continue; }
    for (const a of last.artifacts ?? []) if (a.absolute.startsWith(path.join(prevDir, "reports"))) {
      const dest = path.join(runRecord.dir, "reports", path.relative(path.join(prevDir, "reports"), a.absolute));
      mkdirSync(path.dirname(dest), { recursive: true });
      writeFileSync(dest, readFileSync(a.absolute));
      const meta = a.absolute.replace(/\.json$/, ".meta.json");
      if (existsSync(meta)) writeFileSync(dest.replace(/\.json$/, ".meta.json"), readFileSync(meta));
    }
    rec.status = "REUSED";
    rec.reusedFrom = { runId: prev.runId, attempt: last.attempt, commit: last.fingerprint.commit, endedAt: last.endedAt };
    log(`[devtools] ${id}: reused from ${prev.runId} attempt ${last.attempt}`);
  }
}

/** `devtools resume`: conservative continuation of an interrupted or failed run. */
export async function resume({ root, runId, terminateOrphans = false, restoreSnapshot: restore = false, retryFailed = true, jobs = 1, log = (m) => process.stderr.write(`${m}\n`) }) {
  const home = stateHome(root);
  const dir = path.join(home, "runs", runId);
  const file = path.join(dir, "run.json");
  if (!existsSync(file)) throw new Error(`no run ${runId} under ${home}/runs`);
  const runRecord = readJson(file);
  runRecord.dir = dir;
  if (runRecord.runner.host === os.hostname() && processAlive(runRecord.runner.pid) && runRecord.runner.pid !== process.pid && runRecord.state === "RUNNING") throw new Error(`run ${runId} is still running (pid ${runRecord.runner.pid})`);
  const findings = [];
  // Orphans: process groups recorded by attempts that never finished.
  for (const rec of Object.values(runRecord.checks)) for (const a of rec.attempts) {
    if (a.status !== "RUNNING") continue;
    const alive = a.pgids.filter((g) => groupAlive(g));
    if (alive.length && !terminateOrphans) throw new Error(`run ${runId}: ${rec.id} attempt ${a.attempt} still has live process group(s) ${alive.join(", ")} — stop them (or pass --terminate-orphans) before resuming`);
    for (const g of alive) { killTree(g, "SIGTERM"); await new Promise((r) => setTimeout(r, 2000)); if (groupAlive(g)) killTree(g, "SIGKILL"); }
    a.status = "INTERRUPTED";
    a.reason = "the runner ended without recording a result; cleanup UNCERTAIN";
    a.cleanup = alive.length ? `terminated orphan process group(s) ${alive.join(", ")} on resume` : "no live process found on resume";
    a.endedAt ??= new Date().toISOString();
    rec.status = "INTERRUPTED";
    findings.push(`${rec.id}: attempt ${a.attempt} was left RUNNING (${a.cleanup})`);
  }
  const cleared = clearStaleLocks(home, { runId });
  if (cleared.length) findings.push(`released stale locks: ${cleared.map((c) => c.resource).join(", ")}`);
  const snapLock = acquireLock(home, `snapshot:${runRecord.source.commit}`, { runId, pid: process.pid, check: "(resume)" });
  if (!snapLock.ok) throw new Error(`the snapshot is in use by run ${snapLock.holder?.runId}`);
  try {
    const snap = ensureSnapshot(root, home, runRecord.source.commit, { restore });
    if (snap.restored.length) findings.push(`restored the snapshot before resuming: ${snap.restored.join("; ")}`);
    const recipesFile = runRecord.recipes.file.startsWith("scripts/devtools/") ? null : runRecord.recipes.file;
    const recipes = loadRecipes(snap.dir, recipesFile ? { file: path.resolve(snap.dir, recipesFile), derive: !process.env.PROWESS_DEVTOOLS_NO_DERIVE } : {});
    if (recipes.fileSha256 !== runRecord.recipes.fileSha256) throw new Error(`run ${runId}: the recipe file changed since the run started; start a new run`);
    const dbTouched = Object.values(runRecord.checks).some((r) => r.attempts.some((a) => a.status === "INTERRUPTED") && r.resources.includes("db:prowess_studio_test"));
    for (const [id, rec] of Object.entries(runRecord.checks)) {
      const last = rec.attempts.at(-1);
      if (rec.status === "PASSED" || rec.status === "REUSED") {
        const c = recipes.byId.get(id);
        const refusal = rec.status === "REUSED" ? null : reuseRefusal({ ...runRecord, supersessions: readSupersessions(runRecord.dir ?? path.dirname(file)) }, last, c, { ...attemptFingerprint(runRecord, c, process.env), runId });
        const dbInvalid = dbTouched && c.resources.includes("db:prowess_studio_test") && !c.freshDatabase;
        if (refusal || dbInvalid) { rec.status = "PENDING"; rec.reason = `re-run on resume: ${refusal ?? "the test database was left in an uncertain state"}`; findings.push(`${id}: not reusable (${rec.reason})`); }
        continue;
      }
      if (["FAILED", "INTERRUPTED", "SKIPPED", "NOT_RUN"].includes(rec.status) && (retryFailed || rec.status !== "FAILED")) { rec.status = "PENDING"; rec.reason = null; }
    }
    runRecord.resumes = [...(runRecord.resumes ?? []), { at: new Date().toISOString(), pid: process.pid, findings }];
    runRecord.runner = { ...runRecord.runner, pid: process.pid, host: os.hostname() };
    runRecord.state = "RUNNING";
    runRecord.interruptedBy = null;
    const ctx = { runRecord, recipes, state: { interrupted: null, children: new Set(), current: null }, home, jobs };
    save(ctx);
    for (const f of findings) log(`[devtools] resume: ${f}`);
    return await execute(ctx, runRecord.plan.order, log);
  } finally {
    releaseLock(home, `snapshot:${runRecord.source.commit}`, runId);
  }
}

export function loadRun(root, runId) {
  const home = stateHome(root);
  const dir = path.join(home, "runs", runId);
  const r = readJson(path.join(dir, "run.json"));
  r.dir = dir;
  r.supersessions = readSupersessions(dir);
  return r;
}

/** The append-only corrections recorded beside a run (never stored in run.json). */
export function readSupersessions(dir) {
  const file = path.join(dir, "supersessions.json");
  return existsSync(file) ? readJson(file).supersessions : [];
}

/**
 * Records that a check's result in a run is SUPERSEDED (invalid evidence) and names its valid replacement. The run's own
 * record (run.json) is never edited: the correction is an append-only `supersessions.json` beside it. A superseded check
 * is reported as such and is never reused. The replacement must be a PASSED attempt of the same check in another run.
 */
export function supersede(root, { runId, checkId, byRunId, reason }) {
  if (!runId || !checkId || !byRunId || !reason) throw new Error("supersede needs --run, --check, --by and --reason");
  const r = loadRun(root, runId);
  const c = r.checks[checkId];
  if (!c) throw new Error(`run ${runId} has no check ${checkId}`);
  if (byRunId === runId) throw new Error("a check cannot be superseded by its own run");
  const by = loadRun(root, byRunId);
  const replacement = by.checks[checkId];
  if (!replacement || replacement.status !== "PASSED") throw new Error(`run ${byRunId} has no PASSED ${checkId} to replace it`);
  const last = replacement.attempts.at(-1);
  const file = path.join(r.dir, "supersessions.json");
  const current = existsSync(file) ? readJson(file) : { schema: "prowess-devtools-supersessions/1", runId, supersessions: [] };
  if (current.supersessions.some((s) => s.checkId === checkId)) throw new Error(`${checkId} in ${runId} is already superseded`);
  const entry = { checkId, originalStatus: c.status, originalAttempts: c.attempts.length, reason, replacedBy: { runId: byRunId, attempt: last.attempt, commit: last.fingerprint.commit, status: replacement.status, endedAt: last.endedAt }, recordedAt: new Date().toISOString() };
  current.supersessions.push(entry);
  writeJsonAtomic(file, current);
  return entry;
}
export function listRuns(root) {
  const dir = path.join(stateHome(root), "runs");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((d) => existsSync(path.join(dir, d, "run.json"))).sort();
}
