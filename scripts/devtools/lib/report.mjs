/**
 * DEV-WO1 — human-readable run report from run.json. It distinguishes freshly executed checks from reused evidence,
 * names the exact commit / tree every result belongs to, keeps every attempt (a retry never hides the first failure)
 * and lists what is pending on Windows or hosted CI separately from what is unavailable here.
 */
const GROUPS = [
  ["FAILED", "Failed"], ["INTERRUPTED", "Interrupted"], ["SKIPPED", "Skipped (a dependency failed)"], ["NOT_RUN", "Not run"],
  ["UNAVAILABLE", "Unavailable here (prerequisite missing)"], ["BLOCKED", "Blocked (depends on something unavailable)"],
  ["PENDING_WINDOWS", "Pending — Windows runner required"], ["PENDING_HOSTED", "Pending — hosted CI only"],
  ["PASSED", "Passed (fresh)"], ["REUSED", "Reused (earlier evidence)"],
];

const dur = (a) => (a.startedAt && a.endedAt ? `${Math.round((Date.parse(a.endedAt) - Date.parse(a.startedAt)) / 1000)}s` : "—");

export function renderRunReport(r) {
  const lines = [];
  lines.push(`# Verification run ${r.runId}`, "");
  lines.push(`Result: **${r.result ?? r.state}**${r.interruptedBy ? ` (interrupted by ${r.interruptedBy})` : ""}`);
  lines.push(`Work order: ${r.workOrder ?? "—"} · profile: ${r.profile} · devtools ${r.devtools}`);
  lines.push(r.profile === "full-local"
    ? `Scope: **FULL-LOCAL** — every applicable local acceptance check (${Object.keys(r.checks).length} selected); hosted CI and Windows are separate.`
    : `Scope: **SELECTED** — ${Object.keys(r.checks).length} check(s) chosen by ${r.profile === "focused" ? "change impact (advisory)" : "explicit --check"}. This is NOT the acceptance profile and proves nothing about checks it did not select.`);
  lines.push(`Source: commit \`${r.source.commit}\`, tree \`${r.source.tree}\`${r.source.base ? `, changes since \`${r.source.base}\` (${r.source.changedFiles.length} files)` : ""}`);
  lines.push(`Snapshot: ${r.snapshot.path}${r.source.developerCheckoutDirty ? " — the developer checkout had uncommitted changes, which this run did NOT verify" : ""}`);
  lines.push(`Recipes: ${r.recipes.file} v${r.recipes.version}, sha256 ${r.recipes.fileSha256}; gates.json ${r.recipes.gatesSha256 ?? "—"}`);
  const e = r.environment;
  lines.push(`Environment: ${e.platform} ${e.arch} ${e.release}, Node ${e.node}, pnpm ${e.pnpm}, git ${e.git}, lockfile ${e.lockfileSha256?.slice(0, 16)}…, PostgreSQL ${e.postgres?.serverVersion ?? `unavailable (${e.postgres?.unavailable})`}, Playwright ${e.playwright ?? "—"}`);
  for (const a of e.adaptations ?? []) lines.push(`Adaptation: **${a.id}** — ${a.reason}. ${a.effect}`);
  if (r.plan.unknownImpact?.length) lines.push(`Unknown impact (selection broadened): ${r.plan.unknownImpact.join(", ")}`);
  if (r.error) lines.push(`Runner error: ${r.error}`);
  for (const res of r.resumes ?? []) lines.push(`Resumed ${res.at}: ${res.findings.length ? res.findings.join("; ") : "nothing to clean up"}`);
  for (const s of r.supersessions ?? []) lines.push(`**SUPERSEDED** \`${s.checkId}\` (recorded ${s.originalStatus}): ${s.reason}. Valid replacement: run ${s.replacedBy.runId} attempt ${s.replacedBy.attempt} (commit ${s.replacedBy.commit.slice(0, 12)}, ${s.replacedBy.status}). Recorded ${s.recordedAt}.`);
  lines.push("");
  const checks = Object.values(r.checks);
  lines.push("| Status | Count |", "|---|---|");
  for (const [k, label] of GROUPS) { const n = checks.filter((c) => c.status === k).length; if (n) lines.push(`| ${label} | ${n} |`); }
  lines.push("");
  for (const [k, label] of GROUPS) {
    const list = checks.filter((c) => c.status === k);
    if (!list.length) continue;
    lines.push(`## ${label}`, "");
    for (const c of list) {
      const last = c.attempts.at(-1);
      const tail = c.reusedFrom ? ` — from run ${c.reusedFrom.runId} attempt ${c.reusedFrom.attempt} (commit ${c.reusedFrom.commit.slice(0, 12)})` : last ? ` — attempt ${last.attempt}, ${dur(last)}, commit ${last.fingerprint.commit.slice(0, 12)}` : "";
      const sup = (r.supersessions ?? []).find((s) => s.checkId === c.id);
      lines.push(`- \`${c.id}\`${tail}${c.reason ? `: ${c.reason}` : ""}${sup ? ` — **SUPERSEDED** (invalid evidence; replaced by run ${sup.replacedBy.runId})` : ""}`);
      if (c.attempts.length > 1 || ["FAILED", "INTERRUPTED"].includes(c.status)) for (const a of c.attempts) lines.push(`  - attempt ${a.attempt}: ${a.status}${a.reason ? ` (${a.reason})` : ""}, ${dur(a)}, log \`${a.log.path}\`${a.log.sha256 ? ` sha256 ${a.log.sha256.slice(0, 16)}…` : ""}${a.restoredFiles?.length ? `, snapshot restored: ${a.restoredFiles.join("; ")}` : ""}${a.cleanup ? `, ${a.cleanup}` : ""}${a.preservedEarlierArtifacts?.length ? `, earlier attempt's evidence preserved at ${a.preservedEarlierArtifacts.map((m) => m.to).join("; ")}` : ""}`);
    }
    lines.push("");
  }
  lines.push("Hosted CI and Windows results are never inferred from a local run; they stay pending until those jobs run on the same commit.");
  return `${lines.join("\n")}\n`;
}
