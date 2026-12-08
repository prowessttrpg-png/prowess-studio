/**
 * DEV-WO1 — verification recipes: the hand-authored checks of scripts/devtools/recipes.json plus every permanent suite,
 * gate, control script and non-vitest check DERIVED from scripts/ci/gates.json (the inventory CI is machine-checked
 * against). One definition per check, so local verification and CI verify the same gates.
 *
 * A check is data, never a shell string: `steps[].argv` is an explicit argument vector, and the only substitutions are
 * the allowlisted placeholders. Unknown fields, unknown placeholders, dangling `needs` and dependency cycles are refused.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { canonical, fingerprint, matchesAny, sha256 } from "./util.mjs";

export const RECIPE_FILE = "scripts/devtools/recipes.json";
const CHECK_FIELDS = new Set(["id", "description", "steps", "needs", "tools", "platforms", "availability", "effect", "resources", "concurrency", "timeoutSec", "profiles", "impact", "source", "ci", "artifacts", "inputs", "environment", "freshDatabase", "gate", "suite"]);
const STEP_FIELDS = new Set(["argv", "cwd", "env", "expect"]);
const AVAILABILITY = new Set(["local", "hosted-only", "windows-only"]);
const EFFECTS = new Set(["read-only", "mutating"]);
const CONCURRENCY = new Set(["parallel-safe", "exclusive"]);
const ID = /^[a-z0-9][a-z0-9:._#-]*$/i;

const SUITE_SCRIPT = { unit: "test:unit", integration: "test:integration" };

/** The CI gate inventory → derived checks (suites with their authoritative reports, gates, controls, smoke checks). */
export function deriveFromGates(root) {
  const inventory = JSON.parse(readFileSync(path.join(root, "scripts/ci/gates.json"), "utf8"));
  const checks = [];
  const suiteChecks = {};
  for (const [id, suite] of Object.entries(inventory.suites)) {
    const pkg = JSON.parse(readFileSync(path.join(root, suite.package, "package.json"), "utf8")).name;
    const report = path.posix.relative(suite.package, suite.report);
    const shards = suite.shards ?? 1;
    const db = suite.kind === "integration";
    suiteChecks[id] = [];
    for (let shard = 1; shard <= shards; shard += 1) {
      const checkId = shards > 1 ? `suite:${id}#${shard}` : `suite:${id}`;
      suiteChecks[id].push(checkId);
      checks.push({
        id: checkId,
        description: `Vitest suite ${id}${shards > 1 ? ` shard ${shard}/${shards}` : ""} (${suite.package}); its JSON report is collected as the authoritative result for the gates.`,
        steps: [
          { argv: ["pnpm", "--filter", pkg, "run", SUITE_SCRIPT[suite.kind], ...(shards > 1 ? [`--shard=${shard}/${shards}`] : []), "--reporter=default", "--reporter=json", `--outputFile.json=${report}`] },
          { argv: ["node", "scripts/ci/collect-reports.mjs", id], env: { PROWESS_REPORTS_DIR: "{reportsDir}", ...(shards > 1 ? { PROWESS_SHARD: String(shard) } : {}) } },
        ],
        needs: db ? ["prep:build-packages", "db:migrate-test"] : ["prep:build-packages"],
        tools: db ? ["node", "pnpm", "postgres"] : ["node", "pnpm"],
        effect: db ? "mutating" : "read-only",
        resources: db ? ["db:prowess_studio_test", "fs:build-output"] : ["fs:build-output"],
        concurrency: db ? "exclusive" : "parallel-safe",
        freshDatabase: db,
        timeoutSec: 3600,
        profiles: ["focused", "full-local"],
        impact: [`${suite.package}/**`],
        artifacts: [`{reportsDir}/${shards > 1 ? `${id}-shard-${shard}` : id}.json`],
        source: `gates.json#suites/${id}`,
        ci: [`node scripts/ci/collect-reports.mjs`, `--filter "${pkg}" run ${SUITE_SCRIPT[suite.kind]}`],
        suite: id,
      });
    }
  }
  const smokeCommands = Object.fromEntries(inventory.checks.map((c) => [c.id, c.command]));
  for (const gate of inventory.gates) {
    const owning = new Set();
    for (const file of gate.tests) {
      const suiteId = Object.entries(inventory.suites).find(([, s]) => file.startsWith(`${s.package}/${s.include.dir}/`) && s.include.suffixes.some((x) => file.endsWith(x)))?.[0];
      if (!suiteId) throw new Error(`gate ${gate.id}: no suite owns ${file}`);
      owning.add(suiteId);
    }
    for (const s of gate.allOf) owning.add(s);
    const needs = [...owning].flatMap((s) => suiteChecks[s]);
    const smoke = gate.smoke.map((s) => s.toUpperCase());
    checks.push({
      id: `gate:${gate.id}`,
      description: `Gate ${gate.id} — ${gate.name}: verified from this run's authoritative suite reports${smoke.length ? ` (smoke: ${smoke.join(", ")})` : ""}.`,
      steps: [
        ...smoke.map((s) => ({ argv: smokeArgv(s, smokeCommands[s]) })),
        { argv: ["node", "scripts/ci/verify-gate.mjs", gate.id, ...gate.tests], env: { PROWESS_REPORTS_DIR: "{reportsDir}" } },
      ],
      needs, tools: ["node"], effect: "read-only", resources: [], concurrency: "parallel-safe", timeoutSec: 600,
      profiles: ["focused", "full-local"], impact: [...gate.tests, "scripts/ci/**"], source: `gates.json#gates/${gate.id}`,
      ci: [`node scripts/ci/verify-gate.mjs ${gate.id} ${gate.tests.join(" ")}`, ...smoke.map((s) => smokeCommands[s])], gate: gate.id,
    });
    if (gate.controls) {
      checks.push({
        id: `controls:${gate.id}`,
        description: `Gate ${gate.id} negative / mutation controls (${gate.controls.count}) — each edits real source, so it runs only in the run's snapshot and is followed by a clean-tree check.`,
        steps: [{ argv: ["node", gate.controls.script], env: { PROWESS_EXPECT_CONTROLS: String(gate.controls.count) } }],
        needs: [`gate:${gate.id}`], tools: ["node", "pnpm", "git"], effect: "mutating", resources: ["fs:source-mutation"], concurrency: "exclusive",
        timeoutSec: 7200, profiles: ["focused", "full-local"], impact: [gate.controls.script, ...gate.tests, "scripts/lib/control-harness.mjs"],
        source: `gates.json#gates/${gate.id}/controls`, ci: [`PROWESS_EXPECT_CONTROLS=${gate.controls.count} node ${gate.controls.script}`], gate: gate.id,
      });
    }
  }
  const nonVitest = {
    LINT: { id: "static:lint", argv: ["pnpm", "lint"], impact: ["**/*.ts", "**/*.tsx", "eslint.config.mjs", "**/package.json"] },
    ARCHITECTURE: { id: "static:architecture", argv: ["pnpm", "run", "test:architecture"], impact: ["packages/**", "apps/**", "scripts/check-architecture.mjs", "**/package.json"] },
    TYPECHECK: { id: "static:typecheck", argv: ["pnpm", "typecheck"], impact: ["**/*.ts", "**/*.tsx", "**/tsconfig*.json", "**/package.json"] },
    "GATE-INVENTORY": { id: "static:gate-inventory", argv: ["node", "scripts/ci/gate-inventory.mjs"], impact: ["scripts/ci/**", ".github/workflows/**", "scripts/*-negative-controls.mjs"] },
    "CONTROL-HARNESS-SELFTEST": { id: "static:control-harness-selftest", argv: ["node", "scripts/lib/control-harness.selftest.mjs"], impact: ["scripts/lib/**"], mutating: true },
    "DIST-WO1-DESKTOP-BOUNDARY": { id: "static:desktop-controls", argv: ["node", "scripts/distribution/desktop/negative-controls.mjs"], env: { PROWESS_EXPECT_CONTROLS: "6" }, impact: ["scripts/distribution/**"], mutating: true, needs: ["static:desktop-tests"] },
  };
  for (const [inventoryId, x] of Object.entries(nonVitest)) {
    const c = inventory.checks.find((q) => q.id === inventoryId);
    if (!c) throw new Error(`gates.json no longer lists check ${inventoryId}`);
    checks.push({
      id: x.id, description: `${inventoryId} (gates.json check, CI job ${c.job}).`,
      steps: [{ argv: x.argv, ...(x.env ? { env: x.env } : {}) }],
      needs: x.needs ?? ["prep:build-packages"], tools: ["node", "pnpm", "git"],
      effect: x.mutating ? "mutating" : "read-only", resources: x.mutating ? ["fs:source-mutation"] : [], concurrency: x.mutating ? "exclusive" : "parallel-safe",
      timeoutSec: 1800, profiles: ["focused", "full-local"], impact: x.impact, source: `gates.json#checks/${inventoryId}`, ci: [c.command],
    });
  }
  return { checks, inventory };
}

function smokeArgv(id, command) {
  if (id === "GAME-DIST-IMPORT") return ["node", "--input-type=module", "-e", "await import(\"./packages/prowess-game/dist/index.js\")"];
  throw new Error(`smoke check ${id} (${command}) has no argument-vector mapping`);
}

export function loadRecipes(root, { file = path.join(root, RECIPE_FILE), derive = true } = {}) {
  const raw = readFileSync(file, "utf8");
  const authored = JSON.parse(raw);
  const derived = derive ? deriveFromGates(root) : { checks: [] };
  const checks = [...authored.checks, ...derived.checks].map(normalize);
  const problems = validateRecipes({ ...authored, checks });
  const gatesSha = derive ? sha256(readFileSync(path.join(root, "scripts/ci/gates.json"))) : null;
  return {
    version: authored.version, file: path.relative(root, file).split(path.sep).join("/"), fileSha256: sha256(raw), gatesSha256: gatesSha,
    placeholders: authored.placeholders ?? [], resources: authored.resources ?? {}, environments: authored.environments ?? {},
    ciSetupCommands: authored.ciSetupCommands ?? [], checks, byId: new Map(checks.map((c) => [c.id, c])), problems,
  };
}

function normalize(c) {
  return { needs: [], tools: [], platforms: ["linux", "darwin", "win32"], availability: "local", resources: [], artifacts: [], inputs: [], impact: [], ci: [], freshDatabase: false, ...c };
}

/** Every problem with a recipe set (empty = valid). */
export function validateRecipes(recipes) {
  const problems = [];
  const ids = new Set();
  const allowed = new Set(recipes.placeholders ?? []);
  for (const c of recipes.checks) {
    if (!ID.test(c.id ?? "")) problems.push(`check id "${c.id}" is not a stable identifier`);
    if (ids.has(c.id)) problems.push(`duplicate check id ${c.id}`);
    ids.add(c.id);
    for (const k of Object.keys(c)) if (!CHECK_FIELDS.has(k)) problems.push(`${c.id}: unsupported field "${k}"`);
    if (!Array.isArray(c.steps) || c.steps.length === 0) problems.push(`${c.id}: no steps`);
    for (const [i, s] of (c.steps ?? []).entries()) {
      for (const k of Object.keys(s)) if (!STEP_FIELDS.has(k)) problems.push(`${c.id} step ${i}: unsupported field "${k}"`);
      if (!Array.isArray(s.argv) || s.argv.length === 0 || !s.argv.every((a) => typeof a === "string")) problems.push(`${c.id} step ${i}: argv must be a non-empty list of strings`);
      for (const token of [...(s.argv ?? []), ...Object.values(s.env ?? {}), s.cwd ?? ""]) {
        for (const [, name] of String(token).matchAll(/\{([^}]+)\}/g)) {
          if (name.startsWith("input:")) { if (!(c.inputs ?? []).some((x) => x.name === name.slice(6))) problems.push(`${c.id}: placeholder {${name}} names an undeclared input`); }
          else if (!allowed.has(name)) problems.push(`${c.id}: unknown placeholder {${name}}`);
        }
      }
      if (s.cwd && (path.isAbsolute(s.cwd) || s.cwd.split(/[\\/]/).includes(".."))) problems.push(`${c.id} step ${i}: cwd must stay inside the snapshot`);
    }
    if (!AVAILABILITY.has(c.availability)) problems.push(`${c.id}: unknown availability ${c.availability}`);
    if (!EFFECTS.has(c.effect)) problems.push(`${c.id}: effect must be read-only or mutating`);
    if (!CONCURRENCY.has(c.concurrency)) problems.push(`${c.id}: concurrency must be parallel-safe or exclusive`);
    if (c.effect === "mutating" && c.concurrency !== "exclusive" && !c.resources.every((r) => r === "db:disposable")) problems.push(`${c.id}: a mutating check on shared resources must be exclusive`);
    if (c.resources.includes("fs:source-mutation") && c.concurrency !== "exclusive") problems.push(`${c.id}: source mutation must be exclusive`);
    for (const r of c.resources) if (recipes.resources && !Object.hasOwn(recipes.resources, r)) problems.push(`${c.id}: undeclared resource ${r}`);
    if (!(Number.isInteger(c.timeoutSec) && c.timeoutSec > 0)) problems.push(`${c.id}: timeoutSec must be a positive integer`);
    if (c.environment && !(recipes.environments ?? {})[c.environment]) problems.push(`${c.id}: unknown environment ${c.environment}`);
  }
  for (const c of recipes.checks) for (const n of c.needs) if (!ids.has(n)) problems.push(`${c.id}: needs unknown check ${n}`);
  for (const cycle of findCycles(recipes.checks.map((c) => [c.id, c.needs]))) problems.push(`dependency cycle: ${cycle.join(" → ")}`);
  return problems;
}

/** Cycles in a dependency graph given as [id, [dependencies]] pairs. */
export function findCycles(edges) {
  const graph = new Map();
  for (const [id, deps] of edges) graph.set(id, [...(graph.get(id) ?? []), ...deps]); // duplicates merge (reported separately)
  const state = new Map();
  const cycles = [];
  const stack = [];
  const visit = (id) => {
    state.set(id, 1); stack.push(id);
    for (const d of graph.get(id) ?? []) {
      if (!graph.has(d)) continue;
      if (state.get(d) === 1) cycles.push([...stack.slice(stack.indexOf(d)), d]);
      else if (!state.get(d)) visit(d);
    }
    stack.pop(); state.set(id, 2);
  };
  for (const id of graph.keys()) if (!state.get(id)) visit(id);
  return cycles;
}

/** The check's own definition hash (any change to it invalidates earlier evidence). */
export const checkHash = (check) => fingerprint(check);

/** Dependency closure, in a stable topological order. */
export function closure(recipes, ids) {
  const out = [];
  const seen = new Set();
  const add = (id) => {
    if (seen.has(id)) return;
    seen.add(id);
    const c = recipes.byId.get(id);
    if (!c) throw new Error(`unknown check ${id}`);
    for (const n of c.needs) add(n);
    out.push(id);
  };
  for (const id of ids) add(id);
  return out;
}

/**
 * Profile selection. full-local = every check in that profile. focused = checks whose impact globs match the changed
 * files, plus their dependencies; a changed file no check claims is UNKNOWN impact and broadens the selection to every
 * suite and gate (reported, never silently dropped).
 */
export function selectProfile(recipes, profile, { changedFiles = [], include = [] } = {}) {
  if (profile === "full-local") return { ids: closure(recipes, recipes.checks.filter((c) => c.profiles.includes("full-local")).map((c) => c.id).concat(include)), unknown: [], reasons: {} };
  if (profile !== "focused") throw new Error(`unknown profile ${profile}`);
  const candidates = recipes.checks.filter((c) => c.profiles.includes("focused"));
  const reasons = {};
  const unknown = [];
  for (const file of changedFiles) {
    const hits = candidates.filter((c) => c.impact.length && !c.impact.includes("**") && matchesAny(file, c.impact));
    if (hits.length === 0) unknown.push(file);
    for (const c of hits) (reasons[c.id] ??= []).push(file);
  }
  let ids = Object.keys(reasons);
  if (unknown.length) {
    for (const c of candidates.filter((c) => c.id.startsWith("suite:") || c.id.startsWith("gate:"))) (reasons[c.id] ??= []).push("(unknown impact: broadened)");
    ids = Object.keys(reasons);
  }
  return { ids: closure(recipes, [...ids, ...include]), unknown, reasons };
}

/**
 * Every command line ci.yml runs is represented by a check's `ci` strings or by the declared CI setup commands. A new CI
 * command nobody mapped is reported, so the full-local profile cannot silently fall behind the workflow.
 */
export function ciCoverage(root, recipes) {
  const ci = readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8");
  const lines = [];
  const all = ci.split("\n");
  for (let i = 0; i < all.length; i += 1) {
    const m = all[i].match(/^(\s*)run: ?(.*)$/);
    if (!m) continue;
    if (m[2] && !/^[|>]-?$/.test(m[2].trim())) { lines.push(m[2].trim()); continue; }
    const indent = m[1].length;
    for (let j = i + 1; j < all.length && (all[j].trim() === "" || all[j].search(/\S/) > indent); j += 1) if (all[j].trim()) lines.push(all[j].trim());
  }
  const known = [...recipes.checks.flatMap((c) => c.ci), ...recipes.ciSetupCommands].filter(Boolean);
  const shellNoise = /^(set [+-]e|code=|status=|fi$|else|elif|then|if |echo |exit |done$|for |\{|\}|\$artifact|\$upgrade|&\s|-[A-Z][A-Za-z]+ |'|"|```|--from-config|2>&1|EvidenceDirectory)/;
  const unmapped = lines.filter((l) => !shellNoise.test(l) && !known.some((k) => l.includes(k) || k.includes(l)));
  return { commands: lines.length, unmapped };
}

/** Substitutes the allowlisted placeholders in one string. */
export function substitute(text, values) {
  return String(text).replace(/\{([^}]+)\}/g, (all, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`no value for placeholder {${name}}`);
    return values[name];
  });
}

export const recipeIdentity = (recipes) => ({ file: recipes.file, version: recipes.version, fileSha256: recipes.fileSha256, gatesSha256: recipes.gatesSha256, combined: fingerprint(recipes.checks.map((c) => [c.id, checkHash(c)])) });

export { canonical };
export const listTests = (dir) => (existsSync(dir) ? readdirSync(dir) : []);
