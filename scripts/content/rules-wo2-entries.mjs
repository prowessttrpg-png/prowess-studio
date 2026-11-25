/**
 * RULES-WO2 — entry-level source ledger (child entries under each section).
 *
 *   node scripts/content/rules-wo2-entries.mjs <structure.json> <out-dir>
 *
 * Section coverage and individual-rule completion are kept apart. Every section of the designated packet (approved
 * parser output, never committed) is broken into its entries: b<n> = the n-th non-heading block (paragraph or list item)
 * and t<n>r<m> = row m of the section's n-th table. Each entry gets exactly ONE status.
 *
 *   resolved (only by an entry-level review in docs/content/rules-wo2/entry-reviews/<batch>.json)
 *     POPULATED       a structured record carries it and the app applies it
 *     RULED           its wording is superseded by a recorded designer ruling; the named record carries the ruling
 *     TABLE_JUDGMENT  the rule itself leaves the outcome to the GM / the table — nothing to apply
 *     REFERENCE_ONLY  example, guidance, overview
 *     DUPLICATE       restates an entry owned elsewhere
 *   unresolved
 *     APPLICATION_GAP an established mechanic, written in its record, that the app does not apply yet; names the gap
 *                     (W2-Gnn) whose decision-register entry states the contract change it needs
 *     UNRESOLVED_CANON  waits on an open owner decision
 *     UNIMPLEMENTED / UNIMPLEMENTED_LATER_BATCH  no record yet (this batch / a later batch)
 *     PROVISIONAL_REFERENCE_ONLY / PROVISIONAL_DUPLICATE  not reviewed; the first-pass heading role only SUGGESTS it
 *
 * Every batch reconciles: the status counts add up to its entries, which equal its blocks plus table rows in the
 * first-pass ledger (the run fails otherwise); section statuses add up to its sections. A section is COMPLETE only when it
 * was reviewed and every entry is resolved; an unreviewed section is PROVISIONAL (or UNIMPLEMENTED / UNRESOLVED_CANON),
 * never COMPLETE; STRUCTURAL is a heading with no entries of its own. A Skill (header and span) is PARTIAL while any entry
 * in its span is unresolved. Output keeps entry ids, a short text hash and lengths — no text.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const DOCS = path.join(ROOT, "docs/content/rules-wo2");
const [structureFile, outDirArg] = process.argv.slice(2);
const outDir = outDirArg ?? DOCS;
const structure = JSON.parse(readFileSync(structureFile, "utf8"));
const n = (key) => Number(key.slice(1));

// The first-pass section ledger supplies each section's batch and heading-role disposition.
const parseCsv = (text) => {
  const rows = [];
  for (const line of text.trim().split("\n")) {
    const cells = []; let cur = ""; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ",") { cells.push(cur); cur = ""; } else cur += c;
    }
    cells.push(cur); rows.push(cells);
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const ledger = new Map(parseCsv(readFileSync(path.join(DOCS, "source-ledger.csv"), "utf8")).map((r) => [r.key, r]));

// Resolved only after an entry-level review. Heading roles never resolve anything: an unreviewed entry the first-pass ledger
// calls an example or a summary is PROVISIONAL_REFERENCE_ONLY / PROVISIONAL_DUPLICATE, which count as unresolved.
const RESOLVED = new Set(["POPULATED", "RULED", "TABLE_JUDGMENT", "REFERENCE_ONLY", "DUPLICATE"]);
const STATUSES = ["POPULATED", "RULED", "TABLE_JUDGMENT", "REFERENCE_ONLY", "DUPLICATE", "APPLICATION_GAP", "UNRESOLVED_CANON", "UNIMPLEMENTED", "UNIMPLEMENTED_LATER_BATCH", "PROVISIONAL_REFERENCE_ONLY", "PROVISIONAL_DUPLICATE"];
const REVIEWABLE = new Set(STATUSES.filter((x) => !x.startsWith("PROVISIONAL_")));
const SECTION_STATUSES = ["COMPLETE", "PARTIAL", "APPLICATION_GAP", "UNRESOLVED_CANON", "UNIMPLEMENTED", "LATER_BATCH", "PROVISIONAL", "STRUCTURAL"];
const reviews = new Map();
const skills = [];
for (const batch of ["B1", "B2", "B3", "B4", "B5"]) {
  const file = path.join(DOCS, "entry-reviews", `${batch.toLowerCase()}.json`);
  if (!existsSync(file)) continue;
  const review = JSON.parse(readFileSync(file, "utf8"));
  for (const [key, section] of Object.entries(review.sections)) {
    if (!ledger.has(key)) throw new Error(`${batch} review names unknown section ${key}`);
    if (ledger.get(key).batch !== batch) throw new Error(`${batch} review names ${key}, which belongs to ${ledger.get(key).batch}`);
    if (!STATUSES.includes(section.status)) throw new Error(`${key}: unknown status ${section.status}`);
    reviews.set(key, section);
  }
  for (const s of review.skills ?? []) skills.push({ ...s, batch });
}

// Entries per section.
const entries = new Map();
const tableCount = new Map();
for (const node of structure.nodes) {
  const key = node.sectionKey;
  if (!entries.has(key)) entries.set(key, []);
  const list = entries.get(key);
  if (node.nodeType === "BLOCK" && node.block.blockType !== "HEADING") {
    const text = node.block.rawText ?? "";
    list.push({ id: `b${list.filter((e) => e.id.startsWith("b")).length + 1}`, type: node.block.blockType, text });
  } else if (node.nodeType === "TABLE") {
    const t = (tableCount.get(key) ?? 0) + 1;
    tableCount.set(key, t);
    for (const row of node.table.structure.rows) list.push({ id: `t${t}r${row.index}`, type: row.index === 0 ? "TABLE_FIRST_ROW" : "TABLE_ROW", text: row.cells.map((c) => c.rawText).join("\u001f") });
  }
}

/** Expands an override key ("b4-b12", "t1", "t1r2-t1r5", "b3") against a section's entry ids. */
function matches(spec, id) {
  if (spec === id) return true;
  if (/^t\d+$/.test(spec)) return id.startsWith(`${spec}r`);
  const m = /^(b|t\d+r)(\d+)-(?:b|t\d+r)(\d+)$/.exec(spec);
  if (m) {
    const mm = new RegExp(`^${m[1]}(\\d+)$`).exec(id);
    return mm !== null && Number(mm[1]) >= Number(m[2]) && Number(mm[1]) <= Number(m[3]);
  }
  return false;
}

const entryRows = [];
const sectionRows = [];
for (const s of structure.sections) {
  const led = ledger.get(s.key);
  const review = reviews.get(s.key);
  const list = entries.get(s.key) ?? [];
  const used = new Set();
  const out = list.map((e) => {
    let status; let records = []; let ref = ""; let source;
    if (review) {
      const override = Object.entries(review.entries ?? {}).find(([spec]) => matches(spec, e.id));
      const decided = override ? override[1] : review;
      if (override) used.add(override[0]);
      status = decided.status; records = decided.records ?? []; source = "REVIEWED";
      if (!REVIEWABLE.has(status)) throw new Error(`${s.key}.${e.id}: a review cannot record ${status}`);
      if (status === "APPLICATION_GAP" && !/^W2-G\d\d$/.test(decided.gap ?? "")) throw new Error(`${s.key}.${e.id}: an APPLICATION_GAP names its gap (W2-Gnn)`);
      ref = decided.gap ?? decided.ruling ?? decided.decision ?? decided.of ?? decided.batch ?? "";
    } else if (led.disposition === "REFERENCE_ONLY" || led.disposition === "DUPLICATE") {
      status = `PROVISIONAL_${led.disposition}`; source = "HEADING_ROLE";
    } else if (led.disposition === "UNRESOLVED_CANON") {
      status = "UNRESOLVED_CANON"; ref = led.reason; source = "REGISTER";
    } else {
      status = "UNIMPLEMENTED"; source = "UNREVIEWED";
    }
    if (!STATUSES.includes(status)) throw new Error(`${s.key}.${e.id}: unknown status ${status}`);
    return { entryId: `${s.key}.${e.id}`, section: s.key, batch: led.batch, type: e.type, textSha256: createHash("sha256").update(e.text).digest("hex").slice(0, 16), chars: e.text.length, status, records: records.join(" "), ref, review: source };
  });
  if (review) for (const spec of Object.keys(review.entries ?? {})) if (!used.has(spec)) throw new Error(`${s.key}: override ${spec} matches no entry`);
  entryRows.push(...out);
  const pending = out.filter((e) => !RESOLVED.has(e.status)).length;
  const every = (st) => out.every((e) => e.status === st);
  // A section is COMPLETE only when it was reviewed and every entry is resolved; an unreviewed section is PROVISIONAL.
  const status = out.length === 0 ? "STRUCTURAL" : !review ? (every("UNRESOLVED_CANON") ? "UNRESOLVED_CANON" : out.some((e) => e.status.startsWith("PROVISIONAL_")) ? "PROVISIONAL" : "UNIMPLEMENTED")
    : every("APPLICATION_GAP") ? "APPLICATION_GAP" : every("UNRESOLVED_CANON") ? "UNRESOLVED_CANON" : every("UNIMPLEMENTED") ? "UNIMPLEMENTED" : every("UNIMPLEMENTED_LATER_BATCH") ? "LATER_BATCH"
    : pending === 0 ? "COMPLETE" : "PARTIAL";
  sectionRows.push({ key: s.key, batch: led.batch, title: led.title, entries: out.length, resolved: out.length - pending, tableJudgment: out.filter((e) => e.status === "TABLE_JUDGMENT").length, applicationGaps: out.filter((e) => e.status === "APPLICATION_GAP").length, pending, status, reviewed: review ? "yes" : "no", note: review?.note ?? "" });
}

// Skills: identity (the SKILL record) is populated; the Skill is COMPLETE only when every entry in its span is resolved.
const sectionByKey = new Map(sectionRows.map((r) => [r.key, r]));
const skillRows = skills.map((sk) => {
  const inSpan = sk.span ? entryRows.filter((e) => n(e.section) >= n(sk.span[0]) && n(e.section) <= n(sk.span[1])) : [];
  const pending = inSpan.filter((e) => !RESOLVED.has(e.status)).length;
  const gaps = inSpan.filter((e) => e.status === "APPLICATION_GAP").length;
  const status = inSpan.length === 0 ? "IDENTITY_ONLY" : pending > 0 ? "PARTIAL" : "COMPLETE";
  if (sk.header) {
    const row = sectionByKey.get(sk.header);
    row.status = status === "IDENTITY_ONLY" ? "PARTIAL" : status;
    row.note = status === "COMPLETE"
      ? `Skill header: every entry in its span is resolved (${sk.record})`
      : `Skill header: identity populated (${sk.record}); ${pending} of ${inSpan.length} entries in its span unresolved (${gaps} application gaps)`;
  }
  return { record: sk.record, header: sk.header ?? "", span: sk.span ? sk.span.join("-") : "", entries: inSpan.length, applicationGaps: gaps, pending, status, note: sk.note ?? "" };
});

mkdirSync(outDir, { recursive: true });
const csv = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const write = (file, cols, rows) => writeFileSync(path.join(outDir, file), [cols.join(","), ...rows.map((r) => cols.map((c) => csv(r[c])).join(","))].join("\n") + "\n");
write("entry-ledger.csv", ["entryId", "section", "batch", "type", "textSha256", "chars", "status", "records", "ref", "review"], entryRows);
write("section-status.csv", ["key", "batch", "title", "entries", "resolved", "tableJudgment", "applicationGaps", "pending", "status", "reviewed", "note"], sectionRows);
write("skill-coverage.csv", ["record", "header", "span", "entries", "applicationGaps", "pending", "status", "note"], skillRows);

const tally = (rows, f) => rows.reduce((m, r) => ((m[f(r)] = (m[f(r)] ?? 0) + 1), m), {});
/** Every category present (0 when empty), in a fixed order, so the columns always add up. */
const allOf = (names, counts) => Object.fromEntries(names.map((k) => [k, counts[k] ?? 0]));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const byBatch = {};
for (const b of ["B1", "B2", "B3", "B4", "B5"]) {
  const e = entryRows.filter((r) => r.batch === b);
  const sec = sectionRows.filter((r) => r.batch === b);
  const led = [...ledger.values()].filter((r) => r.batch === b);
  const ledgerEntries = led.reduce((a, r) => a + Number(r.blocks) + Number(r.tableRows), 0);
  const entryStatus = allOf(STATUSES, tally(e, (r) => r.status));
  const sectionStatus = allOf(SECTION_STATUSES, tally(sec, (r) => r.status));
  for (const k of Object.keys(tally(sec, (r) => r.status))) if (!SECTION_STATUSES.includes(k)) throw new Error(`${b}: unknown section status ${k}`);
  // Reconciliation: statuses → entries → the first-pass ledger's blocks + table rows; section statuses → sections.
  if (sum(entryStatus) !== e.length || e.length !== ledgerEntries) throw new Error(`${b}: entry totals do not reconcile (${sum(entryStatus)} / ${e.length} / ${ledgerEntries})`);
  if (sum(sectionStatus) !== sec.length || sec.length !== led.length) throw new Error(`${b}: section totals do not reconcile`);
  byBatch[b] = {
    entries: e.length, ledgerBlocksPlusTableRows: ledgerEntries, entryStatus,
    resolved: e.filter((r) => RESOLVED.has(r.status)).length, unresolved: e.filter((r) => !RESOLVED.has(r.status)).length,
    reviewedEntries: e.filter((r) => r.review === "REVIEWED").length, sections: sec.length, sectionStatus,
  };
}
const total = entryRows.length;
if (Object.values(byBatch).reduce((a, x) => a + x.entries, 0) !== total) throw new Error("batch totals do not add up to the packet's entries");
const summary = {
  generator: "scripts/content/rules-wo2-entries.mjs", parser: `${structure.parserName}@${structure.parserVersion}`, entries: total,
  statuses: { resolved: [...RESOLVED], unresolved: STATUSES.filter((x) => !RESOLVED.has(x)) }, sectionStatuses: SECTION_STATUSES, byBatch,
  skills: skillRows.map(({ record, status, entries: e, applicationGaps, pending }) => ({ record, status, entries: e, applicationGaps, unresolved: pending })),
};
writeFileSync(path.join(outDir, "entry-summary.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify({ entries: summary.entries, B1: byBatch.B1, B2: byBatch.B2 }));
