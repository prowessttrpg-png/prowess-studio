/**
 * DEV-WO1 — equivalent-content comparison of two .prowesspack archives.
 *
 * Archive SHA-256 values are FILE-INTEGRITY identities and are kept and reported as they are: two exports of the same
 * Release content from two databases are different files (every database assigns its own UUIDs and timestamps, and the
 * member hashes, content digest and manifest hash are computed over those). Equivalence of content is a separate,
 * explicitly normalized comparison:
 *
 *   1. Each archive is read with the repository's own reader (`readContentPack`), which verifies the manifest, every
 *      member's declared size and SHA-256 and the Release composition. An archive that fails is not compared.
 *   2. Every UUID is replaced by what it refers to: the owning record's file and canonical key when it has one,
 *      otherwise its file and a hash of its masked content; a UUID no record owns becomes `<uuid:external>`.
 *   3. ISO-8601 timestamps become `<time>`; values of keys named like a hash / digest / sha256 become `<hash>` (they are
 *      derived from the identifiers above and are verified in step 1).
 *   4. Records of each member file are sorted by their normalized form; the result is canonical JSON.
 *
 * Equal normalized digests mean: the same records, the same values and the same references between records, up to
 * generated identifiers, times and derived hashes. The masked key names are reported, so nothing is hidden silently.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { canonical as canonicalJson, sha256 } from "./util.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const HASH_KEY = /(?:hash|digest|sha256)$/i;

async function reader(root) {
  const file = path.join(root, "packages/prowess-db/dist/src/content-pack/archive.js");
  try { return (await import(pathToFileURL(file).href)).readContentPack; } catch (e) { throw new Error(`the content-pack reader is not built (${file}): run pnpm build in packages/prowess-db first (${e.message})`); }
}

function mask(value, key, label, masked) {
  if (typeof value === "string") {
    if (UUID.test(value)) return label(value);
    if (TIME.test(value)) { masked.add(`${key}=<time>`); return "<time>"; }
    if (key && HASH_KEY.test(key)) { masked.add(`${key}=<hash>`); return "<hash>"; }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => mask(v, key, label, masked));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mask(v, k, label, masked)]));
  return value;
}

export function normalizePack(pack) {
  const masked = new Set();
  const members = pack.manifest.files.map((f) => ({ path: f.path, records: JSON.parse(Buffer.from(pack.files.get(f.path)).toString("utf8")) }));
  // Owners: a record with an `id` owns that UUID; labelled by its canonical key or by its UUID-masked content.
  const owners = new Map();
  for (const m of members) for (const r of Array.isArray(m.records) ? m.records : []) {
    if (!r || typeof r.id !== "string" || !UUID.test(r.id)) continue;
    const own = r.canonicalKey ? `${m.path}#${r.canonicalKey}` : `${m.path}#${sha256(canonicalJson(mask(r, null, () => "<uuid>", new Set()))).slice(0, 16)}`;
    owners.set(r.id, own);
  }
  const labelOf = (u) => owners.get(u) ?? "<uuid:external>";
  const files = {};
  for (const m of members) {
    const norm = Array.isArray(m.records) ? m.records.map((r) => mask(r, null, labelOf, masked)) : mask(m.records, null, labelOf, masked);
    files[m.path] = Array.isArray(norm) ? norm.map((r) => canonicalJson(r)).sort() : canonicalJson(norm);
  }
  const header = mask({ format: pack.manifest.format, formatVersion: pack.manifest.formatVersion, label: pack.manifest.label, provenance: pack.manifest.provenance, release: pack.manifest.release, compatibility: pack.manifest.compatibility, files: pack.manifest.files.map((f) => ({ path: f.path })) }, null, labelOf, masked);
  const normalized = { header: canonicalJson(header), files };
  return { normalized, digest: sha256(canonicalJson(normalized)), masked: [...masked].sort(), owners: owners.size };
}

export async function comparePacks(root, a, b) {
  const read = await reader(root);
  const side = (file) => {
    const p = read(readFileSync(file));
    const n = normalizePack(p);
    return { file, archiveSha256: p.archiveSha256, declaredContentDigest: p.manifest.contentDigest, members: p.manifest.files.length, normalizedDigest: n.digest, masked: n.masked, normalized: n.normalized };
  };
  const [x, y] = [side(a), side(b)];
  const differences = [];
  if (x.normalized.header !== y.normalized.header) differences.push("manifest header");
  for (const f of new Set([...Object.keys(x.normalized.files), ...Object.keys(y.normalized.files)])) {
    const [p, q] = [x.normalized.files[f], y.normalized.files[f]];
    if (p === undefined || q === undefined) { differences.push(`${f}: only in ${p === undefined ? "B" : "A"}`); continue; }
    if (canonicalJson(p) === canonicalJson(q)) continue;
    const [sp, sq] = [new Set(p), new Set(q)];
    differences.push(`${f}: ${p.filter((r) => !sq.has(r)).length} record(s) only in A, ${q.filter((r) => !sp.has(r)).length} only in B`);
  }
  const strip = ({ normalized, ...rest }) => rest;
  return { a: strip(x), b: strip(y), sameArchive: x.archiveSha256 === y.archiveSha256, equivalentContent: differences.length === 0, differences };
}

export function renderComparison(c) {
  return [
    `A: ${c.a.file}`,
    `   archive sha256 ${c.a.archiveSha256} (file integrity) · members ${c.a.members} · normalized content ${c.a.normalizedDigest}`,
    `B: ${c.b.file}`,
    `   archive sha256 ${c.b.archiveSha256} (file integrity) · members ${c.b.members} · normalized content ${c.b.normalizedDigest}`,
    `Archives: ${c.sameArchive ? "IDENTICAL FILES" : "different files"} · content: ${c.equivalentContent ? "EQUIVALENT (same records, values and references up to generated IDs, times and derived hashes)" : "DIFFERENT"}`,
    ...c.differences.map((d) => `  - ${d}`),
    `Masked: ${[...new Set([...c.a.masked, ...c.b.masked])].join(", ") || "nothing"}`,
    "",
  ].join("\n");
}
