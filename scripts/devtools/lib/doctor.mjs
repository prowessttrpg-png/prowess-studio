/**
 * DEV-WO1 — `devtools doctor`: what this machine can and cannot run. Read-only: it installs nothing, changes no
 * configuration, downloads nothing and writes nothing (it may connect to PostgreSQL to read its version).
 *
 * The result's `capabilities` decide which checks a plan marks UNAVAILABLE; `adaptations` are the explicit,
 * recorded environment substitutions a run will apply (for example the offline Prisma schema engine).
 */
import { existsSync, readdirSync, readFileSync, statfsSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DEVTOOLS_DIR, gitOk, lockDirs, machineLockDir, platformInfo, processAlive, run, sha256File, sourceIdentity, stateHome, toolVersion } from "./util.mjs";

const semver = (v) => (String(v).match(/(\d+)\.(\d+)\.(\d+)/) ?? []).slice(1).map(Number);
const atLeast = (have, want) => { const a = semver(have), b = semver(want); for (let i = 0; i < 3; i += 1) { if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0); } return true; };

function schemaEngine(root) {
  if (process.env.PRISMA_SCHEMA_ENGINE_BINARY && existsSync(process.env.PRISMA_SCHEMA_ENGINE_BINARY) && !process.env.PRISMA_SCHEMA_ENGINE_BINARY.includes("no-schema-engine")) return { available: true, where: process.env.PRISMA_SCHEMA_ENGINE_BINARY };
  const roots = [path.join(os.homedir(), ".cache", "prisma"), path.join(root, "node_modules", ".pnpm")];
  const found = [];
  const walk = (dir, depth) => {
    if (depth > 6 || found.length) return;
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isFile() && /^schema-engine(-|$|\.exe)/.test(e.name) && !e.name.endsWith(".sha256") && !e.name.endsWith(".gz")) found.push(path.join(dir, e.name));
      else if (e.isDirectory() && (depth < 2 || /prisma|engines|debian|linux|darwin|windows|master|^[0-9a-f]{40}$/.test(e.name))) walk(path.join(dir, e.name), depth + 1);
    }
  };
  for (const r of roots) walk(r, 0);
  return found.length ? { available: true, where: found[0] } : { available: false, where: null };
}

function chromium(roots) {
  let version = null;
  for (const root of roots) { try { version = JSON.parse(readFileSync(path.join(root, "apps/studio/node_modules/@playwright/test/package.json"), "utf8")).version; break; } catch { /* not installed here */ } }
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? (process.platform === "win32" ? path.join(os.homedir(), "AppData", "Local", "ms-playwright") : process.platform === "darwin" ? path.join(os.homedir(), "Library", "Caches", "ms-playwright") : path.join(os.homedir(), ".cache", "ms-playwright"));
  let browsers = [];
  try { browsers = readdirSync(cache).filter((d) => /^chromium/.test(d)); } catch { /* none */ }
  return { playwright: version, cache, browsers, available: Boolean(version) && browsers.length > 0 };
}

async function postgres(root, roots) {
  let pg;
  for (const r of roots) { try { pg = createRequire(path.join(r, "packages/prowess-db/package.json"))("pg"); break; } catch { /* not installed here */ } }
  if (!pg) return { available: false, reason: "the pg client is not installed (run pnpm install)" };
  const envFile = path.join(root, "apps/studio/.env.test");
  if (!existsSync(envFile)) return { available: false, reason: "apps/studio/.env.test not found" };
  const env = readFileSync(envFile, "utf8");
  const url = process.env.DEVTOOLS_DATABASE_URL ?? env.match(/^DATABASE_URL=(.*)$/m)?.[1]?.trim();
  if (!url) return { available: false, reason: "no DATABASE_URL in apps/studio/.env.test" };
  const target = new URL(url);
  const admin = new URL(url); admin.pathname = "/postgres";
  const c = new pg.Client({ connectionString: admin.toString(), connectionTimeoutMillis: 4000 });
  try {
    await c.connect();
    const v = (await c.query("SHOW server_version")).rows[0].server_version;
    const name = target.pathname.slice(1);
    const exists = (await c.query("SELECT 1 FROM pg_database WHERE datname = $1", [name])).rowCount === 1;
    const sessions = Number((await c.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1", [name])).rows[0].n);
    const leftovers = (await c.query("SELECT datname FROM pg_database WHERE datname LIKE 'prowess%\\_test' AND datname <> $1 ORDER BY 1", [name])).rows.map((r) => r.datname);
    return { available: true, host: target.hostname, port: target.port || "5432", serverVersion: v, testDatabase: name, testDatabaseExists: exists, testDatabaseSessions: sessions, otherTestDatabases: leftovers.length };
  } catch (e) {
    return { available: false, host: target.hostname, port: target.port || "5432", reason: `cannot connect: ${e.code ?? e.message}` };
  } finally { await c.end().catch(() => {}); }
}

function locks(home) {
  return lockDirs(home).flatMap((dir, i) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".lock")).map((f) => {
    let holder = null;
    try { holder = JSON.parse(readFileSync(path.join(dir, f), "utf8")); } catch { /* unreadable */ }
    return { resource: decodeURIComponent(f.slice(0, -5)), scope: i === 0 ? "state home" : "machine", holder, alive: holder ? processAlive(holder.pid) && holder.host === os.hostname() : false };
  }) : []));
}

function input(name) {
  const value = process.env[name];
  return { name, set: Boolean(value), exists: Boolean(value) && existsSync(value), path: value ?? null };
}

/** `probeRoots`: where to look for installed client modules (pg, Playwright) — a fresh snapshot has none until prep. */
export async function doctor(root, { probeRoots = [root] } = {}) {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const wantPnpm = pkg.packageManager?.split("@")[1] ?? null;
  const node = process.version;
  const pnpm = toolVersion("pnpm", ["--version"]) ?? toolVersion(process.platform === "win32" ? "pnpm.cmd" : "pnpm");
  const gitVersion = toolVersion("git");
  const engine = schemaEngine(root);
  const browser = chromium(probeRoots);
  const db = await postgres(root, probeRoots);
  const home = stateHome(root);
  let free = null;
  try { const s = statfsSync(root); free = s.bavail * s.bsize; } catch { /* unsupported */ }
  const source = sourceIdentity(root);
  const baseline = "46ec828b582ff08c408be47c287b9ac978635224";
  const pwsh = toolVersion("pwsh", ["-NoLogo", "-NoProfile", "-Command", "$PSVersionTable.PSVersion.ToString()"]);
  const capabilities = {
    node: atLeast(node, pkg.engines?.node?.replace(/[^\d.]/g, "") ?? "0.0.0"),
    pnpm: Boolean(pnpm) && (!wantPnpm || pnpm === wantPnpm),
    git: Boolean(gitVersion),
    postgres: db.available,
    "prisma-schema-engine": engine.available,
    chromium: browser.available,
    pwsh: Boolean(pwsh) && process.platform === "win32",
    nsis: process.platform === "win32" && Boolean(toolVersion("makensis", ["/VERSION"])),
    dependencies: existsSync(path.join(root, "node_modules", ".modules.yaml")),
    "built-packages": existsSync(path.join(root, "packages/prowess-game/dist/index.js")) && existsSync(path.join(root, "packages/prowess-db/dist/src/testDatabaseGuard.js")),
  };
  const adaptations = [];
  if (!engine.available && process.platform !== "win32") adaptations.push({
    id: "offline-schema-engine",
    reason: "the Prisma schema engine is not installed and cannot be downloaded here",
    effect: "PRISMA_SCHEMA_ENGINE_BINARY → scripts/devtools/bin/no-schema-engine (generate does not use the engine; commands that need it fail fast instead of hanging); PROWESS_MIGRATE_SCRIPT → scripts/devtools/bin/migrate-test-db.sh (guarded SQL application of the same migration chain to disposable *_test databases). Checks that need the engine (schema drift, prisma migrate reset) are UNAVAILABLE, not passed.",
  });
  const report = {
    tool: "prowess devtools doctor",
    platform: platformInfo(),
    repository: { root, ...source, dirty: source.status !== "", baseline, baselinePresent: gitOk(root, ["cat-file", "-e", `${baseline}^{commit}`]), baselineIsAncestor: gitOk(root, ["merge-base", "--is-ancestor", baseline, "HEAD"]) },
    toolchain: {
      node: { version: node, required: pkg.engines?.node ?? null, ok: capabilities.node },
      pnpm: { version: pnpm, required: wantPnpm, ok: capabilities.pnpm },
      git: { version: gitVersion },
      lockfileSha256: existsSync(path.join(root, "pnpm-lock.yaml")) ? sha256File(path.join(root, "pnpm-lock.yaml")) : null,
      dependenciesInstalled: capabilities.dependencies,
      builtPackages: capabilities["built-packages"],
    },
    postgres: db,
    prisma: { schemaEngine: engine },
    browser,
    windows: { pwsh: pwsh ?? null, note: process.platform === "win32" ? null : "Windows packaging, installed-artifact and upgrade checks need a Windows runner (CI windows-* jobs); they stay PENDING here." },
    inputs: ["PROWESS_PREVIOUS_BUILD_DIR", "PROWESS_DEMO_010_BACKUP", "PROWESS_DEMO_010_DIR", "PROWESS_DEMO_012_PACK", "PROWESS_PREVIOUS_PACKAGE_MANIFEST", "PROWESS_DEMO_PACK", "PROWESS_WINDOWS_ARTIFACT"].map(input),
    state: { home, machineLocks: machineLockDir(), locks: locks(home) },
    diskFreeBytes: free,
    github: { note: "doctor never contacts GitHub; publication needs the owner's authorization" },
    capabilities,
    adaptations,
    devtoolsDir: DEVTOOLS_DIR,
  };
  return report;
}

export function renderDoctor(d) {
  const yes = (b) => (b ? "yes" : "NO");
  const lines = [];
  lines.push(`# Prowess devtools doctor`, "");
  lines.push(`Platform: ${d.platform.platform} ${d.platform.arch} (${d.platform.release}), Node ${d.platform.node}`);
  lines.push(`Repository: ${d.repository.root}`);
  lines.push(`  HEAD ${d.repository.commit} tree ${d.repository.tree} branch ${d.repository.branch ?? "(detached)"}${d.repository.dirty ? "  ** uncommitted changes (not verified by runs; runs use the HEAD commit) **" : "  clean"}`);
  lines.push(`  baseline ${d.repository.baseline.slice(0, 12)} present: ${yes(d.repository.baselinePresent)}, ancestor of HEAD: ${yes(d.repository.baselineIsAncestor)}`);
  lines.push("", "Toolchain:");
  lines.push(`  node ${d.toolchain.node.version} (requires ${d.toolchain.node.required}): ${yes(d.toolchain.node.ok)}`);
  lines.push(`  pnpm ${d.toolchain.pnpm.version ?? "missing"} (packageManager pins ${d.toolchain.pnpm.required}): ${yes(d.toolchain.pnpm.ok)}`);
  lines.push(`  git ${d.toolchain.git.version ?? "missing"}`);
  lines.push(`  dependencies installed: ${yes(d.toolchain.dependenciesInstalled)}; workspace packages built: ${yes(d.toolchain.builtPackages)}; lockfile ${d.toolchain.lockfileSha256?.slice(0, 16)}…`);
  lines.push("", "Services and engines:");
  lines.push(`  PostgreSQL: ${d.postgres.available ? `${d.postgres.serverVersion} at ${d.postgres.host}:${d.postgres.port}; ${d.postgres.testDatabase} ${d.postgres.testDatabaseExists ? "exists" : "absent"} (${d.postgres.testDatabaseSessions} session(s)); other *_test databases: ${d.postgres.otherTestDatabases}` : `UNAVAILABLE — ${d.postgres.reason}`}`);
  lines.push(`  Prisma schema engine: ${d.prisma.schemaEngine.available ? d.prisma.schemaEngine.where : "UNAVAILABLE"}`);
  lines.push(`  Playwright ${d.browser.playwright ?? "missing"}, browsers: ${d.browser.browsers.join(", ") || "none"} (${d.browser.available ? "available" : "UNAVAILABLE"})`);
  lines.push(`  Windows tooling: ${d.windows.pwsh ? `pwsh ${d.windows.pwsh}` : "not available"}${d.windows.note ? ` — ${d.windows.note}` : ""}`);
  lines.push("", "External inputs (local proofs only):");
  for (const i of d.inputs) lines.push(`  ${i.name}: ${i.set ? (i.exists ? `set (${i.path})` : `set but MISSING (${i.path})`) : "not set"}`);
  lines.push("", `State: ${d.state.home}`);
  lines.push(`  machine-wide locks (shared test database, ports): ${d.state.machineLocks}`);
  for (const l of d.state.locks) lines.push(`  lock ${l.resource} (${l.scope}): run ${l.holder?.runId ?? "?"} pid ${l.holder?.pid ?? "?"} ${l.alive ? "ALIVE" : "STALE"}`);
  if (d.diskFreeBytes !== null) lines.push(`Disk free: ${(d.diskFreeBytes / 1e9).toFixed(1)} GB`);
  lines.push("", "Adaptations a run will apply:");
  if (!d.adaptations.length) lines.push("  none");
  for (const a of d.adaptations) lines.push(`  ${a.id}: ${a.reason}.`, `    ${a.effect}`);
  lines.push("", `Capabilities: ${Object.entries(d.capabilities).map(([k, v]) => `${k}=${v ? "yes" : "no"}`).join(" ")}`);
  return `${lines.join("\n")}\n`;
}

export { pathToFileURL };
