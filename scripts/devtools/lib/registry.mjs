/**
 * DEV-WO1 — the minimal work registry and progress reports.
 *
 * docs/work-registry/work-orders.json lists work orders (branch, base, dependencies, authoritative records) and points
 * at item files. Items LINK the existing authoritative records — entry ledgers, entry reviews, decision registers,
 * capability gaps, recipes — instead of copying them: the 16,129 RULES-WO2 entries stay in
 * docs/content/rules-wo2/entry-ledger.csv, produced by scripts/content/rules-wo2-entries.mjs.
 *
 * Every item keeps five separate statuses (authoring, validation, calculation / preview, live play, distribution), so a
 * missing runtime never hides missing construction support. Free-text interpretations and rulings stay authored inputs;
 * a proposed owner is a proposal, not a reassignment.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { findCycles } from "./recipes.mjs";

export const REGISTRY_FILE = "docs/work-registry/work-orders.json";
const ITEM_FIELDS = new Set(["id", "title", "kind", "batch", "sources", "decisions", "locations", "dependsOn", "proposedOwner", "blocker", "closureEvidence", "status", "checks", "note"]);
const KINDS = new Set(["authoring", "contract", "ruling", "runtime", "verification", "distribution", "tooling"]);
const STATUS_KEYS = ["authoring", "validation", "calculation", "livePlay", "distribution"];
const STATUS_VALUES = new Set(["done", "partial", "missing", "blocked", "pending", "n/a"]);
const BLOCKERS = new Set(["ruling", "contract", "runtime", "external", "work"]);

export function loadRegistry(root) {
  const file = path.join(root, REGISTRY_FILE);
  const reg = JSON.parse(readFileSync(file, "utf8"));
  const items = [];
  const files = [];
  for (const wo of reg.workOrders) {
    if (!wo.items) continue;
    const p = path.join(root, wo.items);
    files.push(wo.items);
    if (!existsSync(p)) { items.push({ __missingFile: wo.items, workOrder: wo.id }); continue; }
    const doc = JSON.parse(readFileSync(p, "utf8"));
    for (const it of doc.items) items.push({ ...it, workOrder: wo.id, __file: wo.items });
  }
  return { ...reg, items, files };
}

/** Decision identifiers defined as table rows (`| ID | …`) in the project's registers and architecture records. */
export function decisionIndex(root) {
  const ids = new Map();
  const scan = (dir) => {
    for (const e of readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, e.name);
      if (e.isDirectory()) scan(rel);
      else if (e.name.endsWith(".md")) for (const m of readFileSync(path.join(root, rel), "utf8").matchAll(/^\| ([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+) \|/gm)) if (!ids.has(m[1])) ids.set(m[1], rel);
    }
  };
  scan("docs");
  return ids;
}

/** Every problem with the registry: { severity: error|warning, message }. */
export function validateRegistry(root, reg, { recipeIds = null } = {}) {
  const problems = [];
  const err = (message) => problems.push({ severity: "error", message });
  const warn = (message) => problems.push({ severity: "warning", message });
  const woIds = new Set();
  for (const wo of reg.workOrders) {
    if (woIds.has(wo.id)) err(`duplicate work order ${wo.id}`);
    woIds.add(wo.id);
    for (const d of wo.dependsOn ?? []) if (!reg.workOrders.some((w) => w.id === d)) err(`work order ${wo.id} depends on unknown work order ${d}`);
    for (const [k, rel] of Object.entries(wo.authoritative ?? {})) if (!existsSync(path.join(root, rel))) err(`work order ${wo.id}: authoritative ${k} ${rel} does not exist`);
  }
  for (const cycle of findCycles(reg.workOrders.map((w) => [w.id, w.dependsOn ?? []]))) err(`work-order dependency cycle: ${cycle.join(" → ")}`);
  const ids = new Set();
  const decisions = decisionIndex(root);
  let ledger = null;
  const entryExists = (id) => { ledger ??= new Set(readFileSync(path.join(root, "docs/content/rules-wo2/entry-ledger.csv"), "utf8").split("\n").slice(1).map((l) => l.split(",")[0])); return ledger.has(id); };
  for (const it of reg.items) {
    if (it.__missingFile) { err(`work order ${it.workOrder}: item file ${it.__missingFile} does not exist`); continue; }
    const where = `${it.id ?? "(no id)"} (${it.__file})`;
    if (!it.id || !/^[A-Z0-9][A-Z0-9._-]*$/.test(it.id)) err(`${where}: id must be a stable upper-case identifier`);
    if (ids.has(it.id)) err(`duplicate item id ${it.id}`);
    ids.add(it.id);
    for (const k of Object.keys(it)) if (!ITEM_FIELDS.has(k) && !k.startsWith("__") && k !== "workOrder") err(`${where}: unsupported field "${k}"`);
    if (!KINDS.has(it.kind)) err(`${where}: unknown kind ${it.kind}`);
    for (const k of STATUS_KEYS) if (!STATUS_VALUES.has(it.status?.[k])) err(`${where}: status.${k} must be one of ${[...STATUS_VALUES].join(", ")}`);
    for (const d of it.decisions ?? []) if (!decisions.has(d)) err(`${where}: decision ${d} is not defined in any register (dangling reference)`);
    for (const [k, list] of Object.entries(it.locations ?? {})) for (const rel of list) if (!existsSync(path.join(root, rel))) (k === "tooling" && /^docs\/devtools\//.test(rel) ? warn : err)(`${where}: ${k} location ${rel} does not exist`);
    for (const e of it.sources?.entries ?? []) if (!entryExists(e)) err(`${where}: source entry ${e} is not in the entry ledger`);
    for (const s of it.sources?.sections ?? []) if (!/^s\d+(-s\d+)?$/.test(s)) err(`${where}: section reference ${s} is malformed`);
    if (it.blocker) {
      if (!BLOCKERS.has(it.blocker.kind)) err(`${where}: unknown blocker kind ${it.blocker.kind}`);
      if (it.blocker.kind === "ruling" && !(it.decisions ?? []).length && !(it.blocker.refs ?? []).length) err(`${where}: a ruling blocker names the open decision`);
    }
    if (Object.values(it.status ?? {}).includes("blocked") && !it.blocker) err(`${where}: a blocked status needs a blocker`);
    if (recipeIds) for (const c of it.checks ?? []) if (!recipeIds.has(c)) err(`${where}: check ${c} is not a recipe`);
    if (it.proposedOwner && !/^proposed:/.test(it.proposedOwner)) warn(`${where}: proposedOwner should read "proposed: …" (a proposal is not a reassignment)`);
  }
  for (const it of reg.items) for (const d of it.dependsOn ?? []) if (!ids.has(d)) err(`${it.id}: depends on unknown item ${d} (dangling reference)`);
  for (const cycle of findCycles(reg.items.filter((i) => i.id).map((i) => [i.id, i.dependsOn ?? []]))) err(`item dependency cycle: ${cycle.join(" → ")}`);
  return problems;
}

// ---- RULES-WO2 accounting (from the authoritative ledger; never a project-wide completion percentage) ------------------

export function wo2Accounting(root) {
  const dir = path.join(root, "docs/content/rules-wo2");
  const summary = JSON.parse(readFileSync(path.join(dir, "entry-summary.json"), "utf8"));
  const resolvedSet = new Set(summary.statuses.resolved);
  const lines = readFileSync(path.join(dir, "entry-ledger.csv"), "utf8").trim().split("\n");
  const header = lines[0].split(",");
  const iBatch = header.indexOf("batch"), iStatus = header.indexOf("status"), iId = header.indexOf("entryId");
  const byBatch = {};
  const seen = new Set();
  const problems = [];
  for (const line of lines.slice(1)) {
    const cells = line.split(",");
    if (seen.has(cells[iId])) problems.push(`duplicate entry ${cells[iId]}`);
    seen.add(cells[iId]);
    const b = (byBatch[cells[iBatch]] ??= { entries: 0, resolved: 0, unresolved: 0, entryStatus: {} });
    b.entries += 1;
    b.entryStatus[cells[iStatus]] = (b.entryStatus[cells[iStatus]] ?? 0) + 1;
    if (resolvedSet.has(cells[iStatus])) b.resolved += 1; else b.unresolved += 1;
  }
  // The recomputation must agree with the generator's own summary, category by category.
  for (const [batch, s] of Object.entries(summary.byBatch)) {
    const mine = byBatch[batch];
    if (!mine) { problems.push(`${batch}: absent from the ledger`); continue; }
    for (const k of ["entries", "resolved", "unresolved"]) if (s[k] !== mine[k]) problems.push(`${batch}: ${k} ${mine[k]} recomputed, ${s[k]} in entry-summary.json`);
    for (const [status, n] of Object.entries(s.entryStatus)) if ((mine.entryStatus[status] ?? 0) !== n) problems.push(`${batch}: ${status} ${mine.entryStatus[status] ?? 0} recomputed, ${n} in entry-summary.json`);
    for (const status of Object.keys(mine.entryStatus)) if (!(status in s.entryStatus)) problems.push(`${batch}: status ${status} is not in the summary`);
  }
  const sections = readFileSync(path.join(dir, "section-status.csv"), "utf8").trim().split("\n").slice(1).map((l) => l.split(","));
  return { definitions: summary.statuses, byBatch, summaryByBatch: summary.byBatch, entries: seen.size, problems, sectionCount: sections.length };
}

/** Rows of a decision register: id, status cell, whether it is open. */
export function registerRows(root, rel) {
  const text = readFileSync(path.join(root, rel), "utf8");
  return [...text.matchAll(/^\| ([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+) \|(.*)\|\s*$/gm)].map((m) => {
    const cells = m[2].split(" | ");
    const status = cells.at(-1).trim();
    // The register's status column is authored prose. Only explicit leading markers are classified; everything else is
    // reported as written ("unclassified") rather than guessed.
    const plain = status.replace(/^\*+/, "");
    const state = /^(Open|Provisional|Held)\b/.test(plain) ? "open" : /^(Decided|Applied|Closed|Accepted|Superseded|Implemented|Items \d+.\d+ implemented|\(a\))/.test(plain) ? "closed" : "unclassified";
    return { id: m[1], status, state, open: state === "open" };
  });
}

// ---- reports ----------------------------------------------------------------------------------------------------------------

const statusLine = (s) => `authoring ${s.authoring} · validation ${s.validation} · calculation ${s.calculation} · live play ${s.livePlay} · distribution ${s.distribution}`;

function itemSection(lines, title, items) {
  lines.push(`### ${title} (${items.length})`, "");
  if (!items.length) { lines.push("None.", ""); return; }
  for (const it of items) {
    lines.push(`- **${it.id}** — ${it.title}${it.blocker ? ` _(blocked: ${it.blocker.kind}${(it.decisions ?? []).length ? ` — ${it.decisions.join(", ")}` : ""}${it.blocker.note ? `; ${it.blocker.note}` : ""})_` : ""}`);
    lines.push(`  ${statusLine(it.status)}${it.dependsOn?.length ? ` · depends on ${it.dependsOn.join(", ")}` : ""}${it.proposedOwner ? ` · ${it.proposedOwner}` : ""}`);
  }
  lines.push("");
}

const isDone = (it) => Object.values(it.status).every((v) => v === "done" || v === "n/a");

export async function renderStatus(root, reg, problems, { workOrder = null } = {}) {
  const lines = [`# Work status${workOrder ? ` — ${workOrder}` : ""}`, ""];
  lines.push("Generated from tracked project records by `pnpm devtools status`; no tests were run. Rulings and interpretations are authored inputs, not generated decisions. Proposed owners are proposals only.", "");
  if (problems.length) {
    lines.push(`## Registry problems (${problems.filter((p) => p.severity === "error").length} errors, ${problems.filter((p) => p.severity === "warning").length} warnings)`, "");
    for (const p of problems) lines.push(`- ${p.severity.toUpperCase()}: ${p.message}`);
    lines.push("");
  }
  const orders = reg.workOrders.filter((w) => !workOrder || w.id === workOrder);
  if (workOrder && !orders.length) throw new Error(`unknown work order ${workOrder}`);
  for (const wo of orders) {
    lines.push(`## ${wo.id} — ${wo.title}`, "");
    lines.push(`State: ${wo.state}${wo.branch ? ` · branch \`${wo.branch}\`` : ""}${wo.head ? ` · head \`${wo.head.slice(0, 12)}\`` : ""}${wo.base ? ` · base \`${wo.base.slice(0, 12)}\`` : ""}${wo.dependsOn?.length ? ` · depends on ${wo.dependsOn.join(", ")}` : ""}`);
    if (wo.dependencyNote) lines.push("", `> ${wo.dependencyNote}`);
    lines.push("");
    if (wo.id === "RULES-WO2") {
      const acc = wo2Accounting(root);
      lines.push("### Entry accounting (authoritative ledger; counting rules unchanged)", "");
      lines.push(`Resolved = ${acc.definitions.resolved.join(", ")}. Unresolved = ${acc.definitions.unresolved.join(", ")} — provisional and unresolved entries never count as complete; application gaps stay visible. This is batch accounting, not a project completion percentage.`, "");
      const statuses = [...acc.definitions.resolved, ...acc.definitions.unresolved];
      lines.push(`| Batch | Entries | Resolved | Unresolved | ${statuses.join(" | ")} |`, `|---|---|---|---|${statuses.map(() => "---").join("|")}|`);
      for (const [batch, b] of Object.entries(acc.byBatch).sort()) lines.push(`| ${batch} | ${b.entries} | ${b.resolved} | ${b.unresolved} | ${statuses.map((s) => b.entryStatus[s] ?? 0).join(" | ")} |`);
      lines.push("", acc.problems.length ? `**Accounting mismatch with entry-summary.json:** ${acc.problems.join("; ")}` : `Recomputed from ${acc.entries} ledger entries; every batch and category agrees with entry-summary.json.`, "");
      const rows = [...registerRows(root, "docs/content/rules-wo2/decision-register.md"), ...registerRows(root, "docs/content/rules-wo2/keyword-mapping-register.md")];
      const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
      const by = (state) => unique.filter((r) => r.state === state).map((r) => r.id);
      lines.push("### Decision registers (authored prose; classified only by explicit leading markers)", "");
      lines.push(`- Explicitly open / provisional / held (${by("open").length}): ${by("open").join(", ")}`);
      lines.push(`- Explicitly decided / applied / closed (${by("closed").length}): ${by("closed").join(", ")}`);
      lines.push(`- Status stated in prose, not classified here (${by("unclassified").length}): ${by("unclassified").join(", ")} — read the register; the work items below say which of these block work.`, "");
    }
    const items = reg.items.filter((i) => i.workOrder === wo.id && !i.__missingFile);
    if (!items.length) continue;
    const open = items.filter((i) => !isDone(i));
    const blockedBy = (k) => open.filter((i) => i.blocker?.kind === k);
    const depsOpen = (i) => (i.dependsOn ?? []).some((d) => { const x = reg.items.find((y) => y.id === d); return x && !isDone(x); });
    itemSection(lines, "Unblocked work (no blocker, dependencies complete)", open.filter((i) => !i.blocker && !depsOpen(i)));
    itemSection(lines, "Waiting on other items", open.filter((i) => !i.blocker && depsOpen(i)));
    itemSection(lines, "Unresolved decisions (owner rulings)", blockedBy("ruling"));
    itemSection(lines, "Contract dependencies", blockedBy("contract"));
    itemSection(lines, "Runtime gaps (live play; later work order)", blockedBy("runtime"));
    itemSection(lines, "External (hosted CI, Windows, authorization)", blockedBy("external"));
    itemSection(lines, "Done", items.filter(isDone));
  }
  return `${lines.join("\n")}\n`;
}
