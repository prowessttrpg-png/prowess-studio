/**
 * DEV-WO1 — deterministic content generation from REVIEWED structured input (developer tool; not an authoring flow).
 *
 *   pnpm devtools content check    --batch <reviewed batch.json>
 *   pnpm devtools content generate --batch <reviewed batch.json> --out <staging directory>
 *
 * A batch names its adapter (`kind`), the existing content files to compare with, and its records. `check` validates
 * the input and the generated Definitions through the existing stored-definition reader and writes nothing. `generate`
 * stages candidate files OUTSIDE the published content tree and never overwrites a different existing file:
 *   <kind>.generated.json  the Definitions (sorted by key; no timestamps — identical input ⇒ identical bytes)
 *   <kind>.diff.md         a readable comparison with the existing content (identical / differs / new)
 *   <kind>.held.json       records marked UNRESOLVED (never publishable; listed with their open decision)
 *   manifest.json          input and output SHA-256
 * Adding a kind = adding an adapter module with { kind, definitionKind, check, generate, validate }.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { canonical, sha256, writeNewFile } from "../lib/util.mjs";
import * as maneuverCondition from "./adapters/maneuver-condition.mjs";

export const ADAPTERS = { [maneuverCondition.kind]: maneuverCondition };
const BATCH_FIELDS = new Set(["$comment", "version", "kind", "compareWith", "records"]);

export function loadBatch(file) {
  const raw = readFileSync(file);
  return { batch: JSON.parse(raw.toString("utf8")), sha256: sha256(raw) };
}

function existingRecords(root, files, definitionKind) {
  const map = new Map();
  for (const rel of files) {
    const doc = JSON.parse(readFileSync(path.join(root, rel), "utf8"));
    for (const d of doc.definitions ?? []) if (d.definitionKind === definitionKind) map.set(d.canonicalKey, { def: d, file: rel });
  }
  return map;
}

function jsonDiff(a, b, at = "") {
  if (canonical(a) === canonical(b)) return [];
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().flatMap((k) => jsonDiff(a[k], b[k], `${at}/${k}`));
  }
  return [`${at || "/"}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`];
}

/** Checks a batch completely. Returns { problems, generated, held, diff } — nothing is written. */
export async function evaluateBatch(root, batch) {
  const problems = [];
  for (const k of Object.keys(batch)) if (!BATCH_FIELDS.has(k)) problems.push(`batch: unsupported field "${k}"`);
  if (batch.version !== 1) problems.push("batch: version must be 1");
  const adapter = ADAPTERS[batch.kind];
  if (!adapter) return { problems: [...problems, `batch: unknown kind ${batch.kind} (adapters: ${Object.keys(ADAPTERS).join(", ")})`], generated: [], held: [], diff: [] };
  if (!Array.isArray(batch.records) || !batch.records.length) problems.push("batch: no records");
  const compareWith = batch.compareWith ?? [];
  for (const rel of compareWith) if (!existsSync(path.join(root, rel))) problems.push(`batch: compareWith ${rel} does not exist`);
  const keys = new Map();
  const restrictions = new Map();
  for (const r of batch.records ?? []) {
    problems.push(...adapter.check(r));
    if (keys.has(r?.key)) problems.push(`${r.key}: duplicate key in the batch`);
    keys.set(r?.key, r);
    if (r?.review?.status === "REVIEWED" && r.restriction) {
      if (restrictions.has(r.restriction)) problems.push(`${r.key}: restriction ${r.restriction} is also used by ${restrictions.get(r.restriction)} (conflicting identifier)`);
      restrictions.set(r.restriction, r.key);
    }
  }
  const existing = problems.length ? new Map() : existingRecords(root, compareWith, adapter.definitionKind);
  for (const [key, e] of existing) {
    const r = keys.get(key);
    const other = [...restrictions.entries()].find(([tok, k]) => tok === e.def.payload?.restriction?.restrictionKey && k !== key);
    if (other) problems.push(`${other[1]}: restriction ${other[0]} already belongs to existing record ${key} (${e.file}) — conflicting identifier`);
    void r;
  }
  if (problems.length) return { problems, generated: [], held: [], diff: [] };
  const reviewed = batch.records.filter((r) => r.review.status === "REVIEWED");
  const held = batch.records.filter((r) => r.review.status === "UNRESOLVED").map((r) => ({ key: r.key, name: r.name, source: r.source, decision: r.review.decision, publishable: false }));
  const generated = reviewed.map((r) => adapter.generate(r)).sort((a, b) => a.canonicalKey.localeCompare(b.canonicalKey));
  const gameDist = path.join(root, "packages/prowess-game/dist/index.js");
  if (!existsSync(gameDist)) return { problems: [`the game package is not built (${path.relative(root, gameDist)}); the existing reader is required — run the workspace build first`], generated: [], held, diff: [] };
  const game = await import(pathToFileURL(gameDist).href);
  for (const def of generated) problems.push(...adapter.validate(game, def));
  const diff = generated.map((def) => {
    const e = existing.get(def.canonicalKey);
    if (!e) return { key: def.canonicalKey, state: "new", changes: [] };
    const changes = jsonDiff(e.def, def);
    return { key: def.canonicalKey, state: changes.length ? "differs" : "identical", file: e.file, changes };
  });
  for (const [key, e] of existing) if (!generated.some((g) => g.canonicalKey === key)) diff.push({ key, state: "not in batch (existing record unchanged)", file: e.file, changes: [] });
  return { problems, generated, held, diff: diff.sort((a, b) => a.key.localeCompare(b.key)) };
}

function renderDiff(batchFile, result) {
  const lines = [`# Generated content compared with existing content`, "", `Batch: ${batchFile}`, ""];
  for (const d of result.diff) {
    lines.push(`- \`${d.key}\` — **${d.state}**${d.file ? ` (${d.file})` : ""}`);
    for (const c of d.changes) lines.push(`  - ${c}`);
  }
  if (result.held.length) { lines.push("", "Held (UNRESOLVED — not generated, not publishable):"); for (const h of result.held) lines.push(`- \`${h.key}\` ${h.name} (${h.source.entry ?? h.source.section}) — waits on ${h.decision}`); }
  return `${lines.join("\n")}\n`;
}

export async function contentCommand(root, sub, opts, emit) {
  if (!["check", "generate"].includes(sub)) throw new Error("usage: devtools content <check|generate> --batch FILE [--out DIR]");
  if (!opts.batch) throw new Error("--batch <reviewed batch file> is required");
  const batchFile = path.resolve(opts.batch);
  const { batch, sha256: batchSha } = loadBatch(batchFile);
  const result = await evaluateBatch(root, batch);
  if (result.problems.length) {
    emit(`REFUSED — ${result.problems.length} problem(s):\n${result.problems.map((p) => `  ${p}`).join("\n")}\n`, { refused: true, problems: result.problems });
    return 1;
  }
  const summary = `${result.generated.length} record(s) generated; ${result.held.length} held; ${result.diff.filter((d) => d.state === "identical").length} identical, ${result.diff.filter((d) => d.state === "differs").length} differ, ${result.diff.filter((d) => d.state === "new").length} new compared with existing content`;
  if (sub === "check") { emit(`OK — ${summary}\n${renderDiff(path.relative(root, batchFile), result)}`, { ...result, summary }); return 0; }
  if (!opts.out) throw new Error("generate needs --out <staging directory>");
  const out = path.resolve(opts.out);
  const rel = path.relative(path.join(root, "content"), out);
  if (!rel.startsWith("..") && !path.isAbsolute(rel)) throw new Error(`refusing to write generated records into the published content tree (${out}); stage them elsewhere and review the diff`);
  const kind = batch.kind;
  const files = {
    [`${kind}.generated.json`]: `${JSON.stringify({ $comment: `Generated by scripts/devtools/content (${kind}) from a reviewed batch. Staged candidate records — review the diff; never copied over published content automatically.`, batchSha256: batchSha, definitions: result.generated }, null, 1)}\n`,
    [`${kind}.diff.md`]: renderDiff(path.basename(batchFile), result),
    [`${kind}.held.json`]: `${JSON.stringify({ held: result.held }, null, 1)}\n`,
  };
  const written = Object.entries(files).map(([name, text]) => ({ name, ...writeNewFile(path.join(out, name), text) }));
  const manifest = { generator: "scripts/devtools/content", kind, batchSha256: batchSha, outputs: Object.fromEntries(written.map((w) => [w.name, w.sha256])) };
  const m = writeNewFile(path.join(out, "manifest.json"), `${JSON.stringify(manifest, null, 1)}\n`);
  emit(`GENERATED — ${summary}\n${[...written, { name: "manifest.json", ...m }].map((w) => `  ${w.written ? "wrote" : "unchanged"} ${w.name} ${w.sha256}`).join("\n")}\n`, { manifest, written });
  return 0;
}
