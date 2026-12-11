#!/usr/bin/env node
/**
 * DEV-WO1 — the Prowess development workflow command line.  `pnpm devtools <command> [options]`
 *
 *   doctor                                   what this machine can run; installs and changes nothing
 *   status  [--work-order ID] [--out FILE]   work registry + project records → progress report (runs no tests)
 *   registry validate                        duplicate IDs, dangling references, missing files, dependency cycles
 *   plan    --work-order ID --profile P      the checks a profile selects, their commands, resources and effects
 *   verify  --work-order ID --profile P      runs them in a fixed-commit snapshot and records evidence
 *   resume  --run RUN                        conservative continuation of an interrupted / failed run
 *   runs | report --run RUN                  list runs / print a run's report
 *   pack compare A B                         archive checksums (file integrity) + normalized content equivalence
 *   supersede --run RUN --check ID --by RUN --reason TEXT   mark invalid evidence (append-only) and name its replacement
 *   unlock  --stale                          remove resource locks whose holder process is gone (same host)
 *   content check    --batch FILE            validate a reviewed batch (no output written)
 *   content generate --batch FILE --out DIR  stage generated candidate records + a diff against existing content
 *   package --run RUN --out DIR              handoff: manifest, report, capability summary, evidence, Git bundle, recovery
 *
 * Profiles: focused (impact of the work order's changes; unknown impact broadens), full-local (every applicable local
 * acceptance check discovered from scripts/ci/gates.json and the recipes). Exit codes: 0 passed, 1 failed, 2 usage or
 * refused, 3 incomplete (a required check could not run here), 130 interrupted.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs, repoRoot, writeNewFile } from "./lib/util.mjs";

const USAGE = `usage: pnpm devtools <doctor|status|registry validate|plan|verify|resume|runs|report|supersede|pack compare|unlock|content check|content generate|package> [options]
see docs/devtools/README.md`;

async function workOrderBase(root, id) {
  if (!id) return null;
  const { loadRegistry } = await import("./lib/registry.mjs");
  const reg = loadRegistry(root);
  const wo = reg.workOrders.find((w) => w.id === id);
  if (!wo) throw new Error(`unknown work order ${id} (docs/work-registry/work-orders.json)`);
  return wo.verificationBase ?? null;
}

async function main(argv) {
  const [command, sub] = argv;
  const opts = parseArgs(argv.slice(1));
  const root = repoRoot(opts.repo ? path.resolve(opts.repo) : process.cwd());
  const json = Boolean(opts.json);
  const emit = (text, data) => process.stdout.write(json ? `${JSON.stringify(data, null, 2)}\n` : text);
  switch (command) {
    case "doctor": {
      const { doctor, renderDoctor } = await import("./lib/doctor.mjs");
      const d = await doctor(root);
      emit(renderDoctor(d), d);
      return 0;
    }
    case "plan": {
      const { doctor } = await import("./lib/doctor.mjs");
      const { loadRecipes } = await import("./lib/recipes.mjs");
      const { buildPlan, renderPlan } = await import("./lib/plan.mjs");
      const { git } = await import("./lib/util.mjs");
      const recipes = loadRecipes(root, opts.recipes ? { file: path.resolve(opts.recipes), derive: !process.env.PROWESS_DEVTOOLS_NO_DERIVE } : {});
      if (recipes.problems.length) { process.stderr.write(`invalid recipes:\n  ${recipes.problems.join("\n  ")}\n`); return 2; }
      const base = opts.since ?? (await workOrderBase(root, opts["work-order"]));
      const changedFiles = base ? git(root, ["diff", "--name-only", `${base}..HEAD`]).split("\n").filter(Boolean) : [];
      const only = opts.check ? String(opts.check).split(",") : null;
      const plan = buildPlan(recipes, await doctor(root), { profile: opts.profile ?? "focused", changedFiles, only, workOrder: opts["work-order"] ?? null, base });
      emit(renderPlan(plan, { verbose: Boolean(opts.verbose) }), { ...plan, entries: plan.entries.map((e) => ({ id: e.id, reason: e.reason, selectedBecause: e.selectedBecause, steps: e.check.steps, effect: e.check.effect, resources: e.check.resources })) });
      return 0;
    }
    case "verify": {
      const { verify } = await import("./lib/runner.mjs");
      const base = opts.since ?? (await workOrderBase(root, opts["work-order"]));
      const r = await verify({
        root, profile: opts.profile ?? "focused", workOrder: opts["work-order"] ?? null, base,
        only: opts.check ? String(opts.check).split(",") : null, commit: opts.commit ?? null, recipesFile: opts.recipes ?? null,
        jobs: Number(opts.jobs ?? 1), failFast: Boolean(opts["fail-fast"]), lockWaitSec: Number(opts["lock-wait"] ?? 0),
        restoreSnapshot: Boolean(opts["restore-snapshot"]), reuseFrom: opts["reuse-from"] ?? null,
      });
      emit(`${r.result} ${r.runId}\n${r.dir}\n`, r);
      return r.exitCode;
    }
    case "resume": {
      if (!opts.run) throw new Error("resume needs --run <run id>");
      const { resume } = await import("./lib/runner.mjs");
      const r = await resume({ root, runId: opts.run, terminateOrphans: Boolean(opts["terminate-orphans"]), restoreSnapshot: Boolean(opts["restore-snapshot"]), retryFailed: !opts["keep-failures"], jobs: Number(opts.jobs ?? 1) });
      emit(`${r.result} ${r.runId}\n${r.dir}\n`, r);
      return r.exitCode;
    }
    case "runs": {
      const { listRuns, loadRun } = await import("./lib/runner.mjs");
      const runs = listRuns(root).map((id) => { const r = loadRun(root, id); return { runId: id, workOrder: r.workOrder, profile: r.profile, commit: r.source.commit, state: r.state, result: r.result }; });
      emit(runs.map((r) => `${r.runId}  ${r.workOrder ?? "-"}  ${r.profile}  ${r.commit.slice(0, 12)}  ${r.state}  ${r.result ?? ""}`).join("\n") + "\n", runs);
      return 0;
    }
    case "report": {
      if (!opts.run) throw new Error("report needs --run <run id>");
      const { loadRun } = await import("./lib/runner.mjs");
      const { renderRunReport } = await import("./lib/report.mjs");
      const r = loadRun(root, opts.run);
      emit(renderRunReport(r), r);
      return 0;
    }
    case "pack": {
      if (sub !== "compare") throw new Error("usage: pack compare <a.prowesspack> <b.prowesspack>");
      const files = argv.slice(2).filter((a) => !a.startsWith("--"));
      if (files.length !== 2) throw new Error("pack compare needs two .prowesspack files");
      const { comparePacks, renderComparison } = await import("./lib/pack-compare.mjs");
      const c = await comparePacks(root, path.resolve(files[0]), path.resolve(files[1]));
      emit(renderComparison(c), c);
      return c.equivalentContent ? 0 : 1;
    }
    case "supersede": {
      const { supersede } = await import("./lib/runner.mjs");
      const e = supersede(root, { runId: opts.run, checkId: opts.check, byRunId: opts.by, reason: opts.reason });
      emit(`SUPERSEDED ${opts.check} in ${opts.run} → valid replacement ${e.replacedBy.runId} attempt ${e.replacedBy.attempt}\n`, e);
      return 0;
    }
    case "unlock": {
      if (!opts.stale) throw new Error("unlock only removes stale locks: pass --stale");
      const { clearStaleLocks } = await import("./lib/runner.mjs");
      const { stateHome } = await import("./lib/util.mjs");
      const removed = clearStaleLocks(stateHome(root));
      emit(removed.length ? removed.map((r) => `removed stale lock ${r.resource} (run ${r.runId}, pid ${r.pid})`).join("\n") + "\n" : "no stale locks\n", removed);
      return 0;
    }
    case "status": {
      const { loadRegistry, validateRegistry, renderStatus } = await import("./lib/registry.mjs");
      const reg = loadRegistry(root);
      const problems = validateRegistry(root, reg);
      const text = await renderStatus(root, reg, problems, { workOrder: opts["work-order"] ?? null });
      if (opts.out) { const w = writeNewFile(path.resolve(opts.out), text); process.stderr.write(`${w.written ? "wrote" : "unchanged"} ${w.file}\n`); }
      emit(text, { problems });
      return problems.some((p) => p.severity === "error") ? 1 : 0;
    }
    case "registry": {
      if (sub !== "validate") throw new Error("usage: devtools registry validate");
      const { loadRegistry, validateRegistry } = await import("./lib/registry.mjs");
      const problems = validateRegistry(root, loadRegistry(root));
      emit(problems.length ? problems.map((p) => `${p.severity.toUpperCase()} ${p.message}`).join("\n") + "\n" : "registry valid\n", problems);
      return problems.some((p) => p.severity === "error") ? 1 : 0;
    }
    case "content": {
      const { contentCommand } = await import("./content/index.mjs");
      const o = parseArgs(argv.slice(2));
      return contentCommand(root, sub, o, emit);
    }
    case "package": {
      const { packageRun } = await import("./lib/package.mjs");
      if (!opts.run || !opts.out) throw new Error("package needs --run <run id> --out <delivery directory>");
      const r = await packageRun({ root, runId: opts.run, out: path.resolve(opts.out), pack: opts.pack ? path.resolve(opts.pack) : null, packOrigin: opts["pack-origin"] ?? null, base: opts.base ?? null, name: opts.name ?? null, branch: opts.branch ?? null });
      emit(`${r.verified ? "VERIFIED" : "NOT VERIFIED"} ${r.dir}\n`, r);
      return r.verified ? 0 : 1;
    }
    default:
      process.stderr.write(`${USAGE}\n`);
      return 2;
  }
}

main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(`devtools: ${e.message}\n`); process.exitCode = 2; });
export { writeFileSync };
