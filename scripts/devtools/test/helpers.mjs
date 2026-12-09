// DEV-WO1 test helpers: disposable fixture repositories whose paths contain spaces and Unicode.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, writeSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const DEVTOOLS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO = path.resolve(DEVTOOLS, "../..");
export const CLI = path.join(DEVTOOLS, "cli.mjs");

export const trace = (message) => { if (process.env.PROWESS_DEVTOOLS_FIXTURE_TRACE === "1") writeSync(2, `[fixture] ${message}\n`); };

export function tempDir(t, label = "prowess dév ✓ fixture") {
  trace("creating temporary directory");
  const dir = mkdtempSync(path.join(os.tmpdir(), `${label} `));
  trace(`created ${dir}`);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export const sh = (cwd, cmd, args) => {
  trace(`spawn ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  trace(`spawn returned ${r.status}`);
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};

/** A git repository holding the runner fixture, committed. */
export function fixtureRepo(t) {
  const base = tempDir(t);
  const repo = path.join(base, "dépôt avec espaces");
  mkdirSync(repo);
  // Keep every file; a filter selects Node's JS traversal instead of the Windows
  // native copyDir path, which aborts on these Unicode paths (nodejs/node#59636).
  trace("copy runner fixture");
  cpSync(path.join(DEVTOOLS, "test/fixtures/runner"), repo, { recursive: true, filter: () => true });
  trace("copied runner fixture");
  writeFileSync(path.join(repo, ".gitattributes"), "* text eol=lf\n");
  writeFileSync(path.join(repo, "tracked.txt"), "pristine\n");
  writeFileSync(path.join(repo, "package.json"), JSON.stringify({ name: "fixture", private: true, engines: { node: ">=20.0.0" } }));
  writeFileSync(path.join(repo, ".gitignore"), "node_modules/\n");
  sh(repo, "git", ["init", "-q", "-b", "main"]);
  sh(repo, "git", ["-c", "user.email=fixture@example.invalid", "-c", "user.name=Fixture", "add", "-A"]);
  sh(repo, "git", ["-c", "user.email=fixture@example.invalid", "-c", "user.name=Fixture", "commit", "-q", "-m", "fixture"]);
  const state = path.join(base, "état devtools");
  return { base, repo, state, env: { ...process.env, PROWESS_DEVTOOLS_HOME: state, PROWESS_DEVTOOLS_MACHINE_LOCKS: path.join(base, "verrous machine"), PROWESS_DEVTOOLS_NO_DERIVE: "1", PROWESS_DEVTOOLS_GRACE_MS: "2000" } };
}

export function devtools(fx, args, env = {}) {
  trace(`devtools ${args.join(" ")}`);
  const r = spawnSync(process.execPath, [CLI, ...args, "--repo", fx.repo], { cwd: fx.repo, env: { ...fx.env, ...env }, encoding: "utf8", timeout: 180_000 });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
export function devtoolsAsync(fx, args, env = {}) {
  return spawn(process.execPath, [CLI, ...args, "--repo", fx.repo], { cwd: fx.repo, env: { ...fx.env, ...env }, stdio: ["ignore", "pipe", "pipe", "ipc"] });
}
export const runIdOf = (out) => (out.match(/\b(run-\d{8}T\d{6}Z-[0-9a-f]{6})\b/) ?? [])[1];
export const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
export const waitFor = async (pred, ms = 30_000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await pred()) return true; await new Promise((r) => setTimeout(r, 200)); } return false; };

export function interrupt(child) {
  if (process.platform === "win32") child.send({ type: "prowess-devtools:interrupt" });
  else child.kill("SIGTERM");
}
