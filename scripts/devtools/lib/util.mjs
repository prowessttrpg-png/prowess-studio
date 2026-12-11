/**
 * DEV-WO1 — shared helpers for the development workflow (no dependencies beyond Node's standard library).
 *
 * Everything here is deliberately small: explicit process arguments (never a shell string), canonical JSON for
 * fingerprints, atomic writes for evidence, and Git queries that never change a working tree.
 */
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEVTOOLS_VERSION = "1.0.0";
export const DEVTOOLS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Canonical JSON: object keys sorted recursively, so equal values always hash equally. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  return JSON.stringify(value ?? null);
}
export const sha256 = (data) => createHash("sha256").update(data).digest("hex");
export const sha256File = (file) => sha256(readFileSync(file));
export const fingerprint = (value) => sha256(canonical(value));

export function newRunId(prefix = "run") {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return `${prefix}-${stamp}-${randomBytes(3).toString("hex")}`;
}

/** Writes JSON atomically (temp file in the same directory, fsync, rename). */
export function writeJsonAtomic(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString("hex")}.tmp`;
  const fd = openSync(tmp, "w");
  try { writeFileSync(fd, `${JSON.stringify(value, null, 2)}\n`); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, file);
}
export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/**
 * Writes a new file and refuses to replace one with different content. Identical content is a no-op, so a repeated
 * delivery is idempotent while an earlier, different delivery can never be overwritten.
 */
export function writeNewFile(file, data) {
  const bytes = typeof data === "string" ? Buffer.from(data) : data;
  if (existsSync(file)) {
    if (sha256(readFileSync(file)) === sha256(bytes)) return { file, written: false, sha256: sha256(bytes) };
    throw new Error(`refusing to overwrite ${file}: it exists with different content`);
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, bytes, { flag: "wx" });
  return { file, written: true, sha256: sha256(bytes) };
}

/** Runs a program with explicit arguments and returns its result; never throws for a non-zero exit. */
export function run(command, args, { cwd, env, timeout = 120_000, input } = {}) {
  const r = spawnSync(command, args, { cwd, env: env ?? process.env, encoding: "utf8", timeout, input, maxBuffer: 64 * 1024 * 1024, windowsHide: true, shell: false });
  return { status: r.status, signal: r.signal, stdout: r.stdout ?? "", stderr: r.stderr ?? "", error: r.error ? String(r.error.message ?? r.error) : null };
}

export function git(cwd, args, options = {}) {
  const r = run("git", args, { cwd, ...options });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed in ${cwd}: ${r.stderr.trim() || r.error}`);
  return r.stdout.trim();
}
export const gitOk = (cwd, args) => run("git", args, { cwd }).status === 0;

/** The repository's top level for a path inside it (a worktree's own top level). */
export const repoRoot = (cwd = process.cwd()) => git(cwd, ["rev-parse", "--show-toplevel"]);
/** Tracked and untracked (not ignored) changes; empty string when clean. */
export const gitStatus = (cwd) => git(cwd, ["status", "--porcelain=v1", "--untracked-files=all"]);

export function sourceIdentity(cwd) {
  return {
    commit: git(cwd, ["rev-parse", "HEAD"]),
    tree: git(cwd, ["rev-parse", "HEAD^{tree}"]),
    branch: run("git", ["symbolic-ref", "--quiet", "--short", "HEAD"], { cwd }).stdout.trim() || null,
    status: gitStatus(cwd),
  };
}

/**
 * The shared state directory for runs, snapshots and locks — OUTSIDE every repository and worktree (never tracked;
 * shared by all worktrees of one repository). Default: $PROWESS_DEVTOOLS_HOME, else
 * <XDG_STATE_HOME or ~/.local/state | %LOCALAPPDATA%>/prowess-devtools/<repository id>, where the id is derived from
 * the repository's common Git directory. (Not inside .git: TypeScript cannot emit declarations for a workspace whose
 * path contains /.git/, so snapshot builds there fail with TS2742.)
 */
/**
 * Machine-wide resources — the shared test database and fixed ports — are one per machine user, whichever checkout or
 * state home a run uses. Their locks live in ONE directory so runs from different clones / worktrees / state homes
 * exclude each other: `$PROWESS_DEVTOOLS_MACHINE_LOCKS`, else `<state base>/prowess-devtools/machine-locks`.
 * Every other lock (snapshot, build output, source mutation) stays in the run's state home.
 */
export const MACHINE_RESOURCE = /^(?:db|port):/;
export function machineLockDir() {
  if (process.env.PROWESS_DEVTOOLS_MACHINE_LOCKS) return path.resolve(process.env.PROWESS_DEVTOOLS_MACHINE_LOCKS);
  const base = process.platform === "win32" ? (process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local")) : (process.env.XDG_STATE_HOME ?? path.join(os.homedir(), ".local", "state"));
  return path.join(base, "prowess-devtools", "machine-locks");
}
export const lockDirs = (home) => [path.join(home, "locks"), machineLockDir()];

export function stateHome(cwd) {
  if (process.env.PROWESS_DEVTOOLS_HOME) return path.resolve(process.env.PROWESS_DEVTOOLS_HOME);
  const common = git(cwd, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);
  const base = process.platform === "win32" ? (process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local")) : (process.env.XDG_STATE_HOME ?? path.join(os.homedir(), ".local", "state"));
  const name = path.basename(path.dirname(common)).replace(/[^A-Za-z0-9._-]/g, "_");
  return path.join(base, "prowess-devtools", `${name}-${sha256(common).slice(0, 12)}`);
}

export function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}
/** True when any process of the group is alive (POSIX); on Windows, the leader only. */
export function groupAlive(pgid) {
  if (!Number.isInteger(pgid) || pgid <= 0) return false;
  if (process.platform === "win32") return processAlive(pgid);
  try { process.kill(-pgid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}
/** Signals a whole process tree: the process group on POSIX, `taskkill /T /F` on Windows (console children require force). */
export function killTree(pid, signal = "SIGTERM") {
  if (!Number.isInteger(pid) || pid <= 0) return;
  if (process.platform === "win32") { run("taskkill", ["/PID", String(pid), "/T", "/F"]); return; }
  try { process.kill(-pid, signal); } catch { /* already gone */ }
}

export function toolVersion(command, args = ["--version"], { platform = process.platform, execute = run } = {}) {
  // Windows cannot spawn a .cmd shim directly with shell:false. Only this fixed,
  // read-only probe goes through cmd; no caller-supplied arguments enter a shell.
  const pnpmShim = platform === "win32" && ["pnpm", "pnpm.cmd"].includes(command)
    && args.length === 1 && args[0] === "--version";
  const r = pnpmShim
    ? execute("cmd.exe", ["/d", "/s", "/c", "pnpm.cmd --version"], { timeout: 20_000 })
    : execute(command, args, { timeout: 20_000 });
  return r.status === 0 ? (r.stdout || r.stderr).trim().split("\n")[0] : null;
}

export function platformInfo() {
  return { platform: process.platform, arch: process.arch, release: os.release(), node: process.version, hostname: os.hostname() };
}

/** Glob ("**" any path, "*" within one segment, "?" one character) → RegExp over repository-relative POSIX paths. */
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") { re += glob[i + 2] === "/" ? "(?:.*/)?" : ".*"; i += glob[i + 2] === "/" ? 2 : 1; }
    else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}
export const matchesAny = (file, globs) => globs.some((g) => globToRegExp(g).test(file));

export const toPosix = (p) => p.split(path.sep).join("/");
export function fileSize(file) { try { return statSync(file).size; } catch { return null; } }

/** Parses `--name value` / `--flag` arguments into an object; positional arguments are kept in `_`. */
export function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, inline] = a.slice(2).split(/=(.*)/s);
      const next = argv[i + 1];
      if (inline !== undefined) out[k] = inline;
      else if (next !== undefined && !next.startsWith("--")) { out[k] = next; i += 1; }
      else out[k] = true;
    } else out._.push(a);
  }
  return out;
}
