/**
 * RULES-WO2 — entry-level source ledger (child entries under each section).
 *
 *   node scripts/content/rules-wo2-entries.mjs <structure.json> <out-dir>
 *
 * Section coverage and individual-rule completion are kept apart. Every section of the designated packet (approved
 * parser output, never committed) is broken into its entries: b<n> = the n-th non-heading block (paragraph or list item)
 * and t<n>r<m> = row m of the section's n-th table. Each entry gets a status from the batch review files
 * (docs/content/rules-wo2/entry-reviews/<batch>.json) or, for an unreviewed section, from the section's heading role in
 * the first-pass ledger (examples and design notes → REFERENCE_ONLY; summaries → DUPLICATE); everything else is PENDING.
 * A section is COMPLETE only when every entry is resolved — COMPLETE_WITH_MANUAL when any of them is resolved manually at the
 * table — (POPULATED, MANUAL, RULED, REFERENCE_ONLY or DUPLICATE); DEFERRED
 * (owned by a later batch), HELD (open decision) and PENDING entries keep it from completing; a Skill (its header and span) is
 * PARTIAL while any entry in its span is still pending. Output keeps entry ids, a short text hash and lengths — no text.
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

const RESOLVED = new Set(["POPULATED", "MANUAL", "RULED", "REFERENCE_ONLY", "DUPLICATE"]);
const STATUSES = ["POPULATED", "MANUAL", "RULED", "REFERENCE_ONLY", "DUPLICATE", "DEFERRED", "HELD", "PENDING"];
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
      ref = decided.ruling ?? decided.decision ?? decided.of ?? decided.batch ?? "";
    } else if (led.disposition === "REFERENCE_ONLY" || led.disposition === "DUPLICATE") {
      status = led.disposition; source = "HEADING_ROLE";
    } else if (led.disposition === "UNRESOLVED_CANON") {
      status = "HELD"; ref = led.reason; source = "REGISTER";
    } else {
      status = "PENDING"; source = "UNREVIEWED";
    }
    if (!STATUSES.includes(status)) throw new Error(`${s.key}.${e.id}: unknown status ${status}`);
    return { entryId: `${s.key}.${e.id}`, section: s.key, batch: led.batch, type: e.type, textSha256: createHash("sha256").update(e.text).digest("hex").slice(0, 16), chars: e.text.length, status, records: records.join(" "), ref, review: source };
  });
  if (review) for (const spec of Object.keys(review.entries ?? {})) if (!used.has(spec)) throw new Error(`${s.key}: override ${spec} matches no entry`);
  entryRows.push(...out);
  const pending = out.filter((e) => !RESOLVED.has(e.status)).length;
  const status = out.length === 0 ? "STRUCTURAL" : out.every((e) => e.status === "HELD") ? "HELD" : out.every((e) => e.status === "DEFERRED") ? "DEFERRED"
    : pending === 0 ? (out.some((e) => e.status === "MANUAL") ? "COMPLETE_WITH_MANUAL" : "COMPLETE") : pending === out.length ? "PENDING" : "PARTIAL";
  sectionRows.push({ key: s.key, batch: led.batch, title: led.title, entries: out.length, resolved: out.length - pending, manual: out.filter((e) => e.status === "MANUAL").length, pending, status, reviewed: review ? "yes" : "no", note: review?.note ?? "" });
}

// Skills: identity (the SKILL record) is populated; the Skill is COMPLETE only when every entry in its span is resolved.
const sectionByKey = new Map(sectionRows.map((r) => [r.key, r]));
const skillRows = skills.map((sk) => {
  const inSpan = sk.span ? entryRows.filter((e) => n(e.section) >= n(sk.span[0]) && n(e.section) <= n(sk.span[1])) : [];
  const pending = inSpan.filter((e) => !RESOLVED.has(e.status)).length;
  const manual = inSpan.filter((e) => e.status === "MANUAL").length;
  const status = inSpan.length === 0 ? "IDENTITY_ONLY" : pending > 0 ? "PARTIAL" : manual > 0 ? "COMPLETE_WITH_MANUAL" : "COMPLETE";
  if (sk.header) {
    const row = sectionByKey.get(sk.header);
    row.status = status === "IDENTITY_ONLY" ? "PARTIAL" : status;
    row.note = status !== "PARTIAL"
      ? `Skill header: every entry in its span is resolved (${sk.record}); ${inSpan.filter((e) => e.status === "MANUAL").length} resolved manually at the table`
      : `Skill header: identity populated (${sk.record}); ${pending} of ${inSpan.length} entries in its span still pending`;
  }
  return { record: sk.record, header: sk.header ?? "", span: sk.span ? sk.span.join("-") : "", entries: inSpan.length, manual: inSpan.filter((e) => e.status === "MANUAL").length, pending, status, note: sk.note ?? "" };
});

mkdirSync(outDir, { recursive: true });
const csv = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const write = (file, cols, rows) => writeFileSync(path.join(outDir, file), [cols.join(","), ...rows.map((r) => cols.map((c) => csv(r[c])).join(","))].join("\n") + "\n");
write("entry-ledger.csv", ["entryId", "section", "batch", "type", "textSha256", "chars", "status", "records", "ref", "review"], entryRows);
write("section-status.csv", ["key", "batch", "title", "entries", "resolved", "manual", "pending", "status", "reviewed", "note"], sectionRows);
write("skill-coverage.csv", ["record", "header", "span", "entries", "manual", "pending", "status", "note"], skillRows);

const tally = (rows, f) => rows.reduce((m, r) => ((m[f(r)] = (m[f(r)] ?? 0) + 1), m), {});
const byBatch = {};
for (const b of ["B1", "B2", "B3", "B4", "B5"]) {
  const e = entryRows.filter((r) => r.batch === b);
  const sec = sectionRows.filter((r) => r.batch === b);
  byBatch[b] = { entries: e.length, entryStatus: tally(e, (r) => r.status), reviewedEntries: e.filter((r) => r.review === "REVIEWED").length, sections: sec.length, sectionStatus: tally(sec, (r) => r.status) };
}
const summary = { generator: "scripts/content/rules-wo2-entries.mjs", parser: `${structure.parserName}@${structure.parserVersion}`, entries: entryRows.length, resolvedStatuses: [...RESOLVED], byBatch, skills: skillRows.map(({ record, status, entries: e, manual, pending }) => ({ record, status, entries: e, manual, pending })) };
writeFileSync(path.join(outDir, "entry-summary.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify({ entries: summary.entries, B1: byBatch.B1, B2: byBatch.B2 }));
