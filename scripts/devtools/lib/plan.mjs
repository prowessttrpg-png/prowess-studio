/**
 * DEV-WO1 — `devtools plan`: which checks a profile selects, in which order, what each runs, which resources it owns,
 * what it mutates and whether this machine can run it — before anything executes. A plan never runs a check.
 */
import { existsSync } from "node:fs";
import { closure, recipeIdentity, selectProfile } from "./recipes.mjs";

/** Why a check cannot run here (null = runnable). Order: platform, availability, tools, inputs. */
export function unavailableReason(check, doctor) {
  if (check.availability === "windows-only" && doctor.platform.platform !== "win32") return { kind: "PENDING_WINDOWS", text: "needs a Windows runner (CI windows-* jobs)" };
  if (check.availability === "hosted-only") return { kind: "PENDING_HOSTED", text: "runs only in hosted CI" };
  if (!check.platforms.includes(doctor.platform.platform)) return { kind: "UNAVAILABLE", text: `not supported on ${doctor.platform.platform}` };
  const missingTools = check.tools.filter((t) => doctor.capabilities[t] === false);
  if (missingTools.length) return { kind: "UNAVAILABLE", text: `missing: ${missingTools.join(", ")}` };
  const missingInputs = check.inputs.filter((i) => !process.env[i.name] || !existsSync(process.env[i.name]));
  if (missingInputs.length) return { kind: "UNAVAILABLE", text: `inputs not provided: ${missingInputs.map((i) => i.name).join(", ")}` };
  return null;
}

export function buildPlan(recipes, doctor, { profile, changedFiles = [], include = [], only = null, workOrder = null, base = null }) {
  const selection = only ? { ids: closure(recipes, only), unknown: [], reasons: Object.fromEntries(only.map((id) => [id, ["--check"]])) } : selectProfile(recipes, profile, { changedFiles, include });
  const entries = [];
  const blocked = new Map();
  for (const id of selection.ids) {
    const c = recipes.byId.get(id);
    let reason = unavailableReason(c, doctor);
    if (!reason) {
      const dep = c.needs.find((n) => blocked.has(n));
      if (dep) reason = { kind: blocked.get(dep).kind === "UNAVAILABLE" ? "BLOCKED" : blocked.get(dep).kind, text: `depends on ${dep} (${blocked.get(dep).text})` };
    }
    if (reason) blocked.set(id, reason);
    entries.push({ id, check: c, reason, selectedBecause: selection.reasons[id] ?? ["dependency"] });
  }
  return {
    workOrder, profile: only ? "explicit" : profile, base, changedFiles, unknownImpact: selection.unknown,
    recipes: recipeIdentity(recipes), adaptations: doctor.adaptations, entries,
    counts: {
      selected: entries.length,
      runnable: entries.filter((e) => !e.reason).length,
      unavailable: entries.filter((e) => e.reason?.kind === "UNAVAILABLE" || e.reason?.kind === "BLOCKED").length,
      pendingWindows: entries.filter((e) => e.reason?.kind === "PENDING_WINDOWS").length,
      pendingHosted: entries.filter((e) => e.reason?.kind === "PENDING_HOSTED").length,
      mutating: entries.filter((e) => e.check.effect === "mutating").length,
    },
  };
}

const showArgv = (argv) => argv.map((a) => (/[\s"'$]/.test(a) ? JSON.stringify(a) : a)).join(" ");

export function renderPlan(plan, { verbose = false } = {}) {
  const lines = [`# Plan — ${plan.workOrder ?? "(no work order)"} · profile ${plan.profile}`, ""];
  lines.push(`Recipes ${plan.recipes.file} v${plan.recipes.version} (sha256 ${plan.recipes.fileSha256.slice(0, 16)}…, gates.json ${plan.recipes.gatesSha256?.slice(0, 16)}…)`);
  if (plan.base) lines.push(`Changes since ${plan.base}: ${plan.changedFiles.length} file(s)`);
  if (plan.unknownImpact.length) lines.push(`UNKNOWN IMPACT (selection broadened to every suite and gate): ${plan.unknownImpact.join(", ")}`);
  for (const a of plan.adaptations) lines.push(`Adaptation ${a.id}: ${a.reason}`);
  const c = plan.counts;
  lines.push(`Selected ${c.selected}: runnable ${c.runnable}, unavailable/blocked ${c.unavailable}, pending Windows ${c.pendingWindows}, pending hosted ${c.pendingHosted}; ${c.mutating} mutate something (always inside the run's snapshot or disposable databases).`, "");
  for (const [i, e] of plan.entries.entries()) {
    const status = e.reason ? `${e.reason.kind}: ${e.reason.text}` : "will run";
    lines.push(`${String(i + 1).padStart(3)}. ${e.id} — ${status}`);
    if (verbose || !e.reason) {
      for (const s of e.check.steps) lines.push(`       $ ${s.cwd ? `(cd ${s.cwd}) ` : ""}${Object.entries(s.env ?? {}).map(([k, v]) => `${k}=${v} `).join("")}${showArgv(s.argv)}`);
      lines.push(`       effect ${e.check.effect}; ${e.check.concurrency}; resources ${e.check.resources.join(", ") || "none"}${e.check.freshDatabase ? "; fresh test database first" : ""}; timeout ${e.check.timeoutSec}s${e.selectedBecause[0] !== "dependency" ? `; selected for ${e.selectedBecause.slice(0, 3).join(", ")}${e.selectedBecause.length > 3 ? " …" : ""}` : ""}`);
    }
  }
  return `${lines.join("\n")}\n`;
}
