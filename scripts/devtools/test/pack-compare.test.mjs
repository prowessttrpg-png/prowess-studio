// DEV-WO1: equivalent-content comparison of packs. Archive checksums stay file-integrity identities; equivalence is a
// separate normalization (generated UUIDs → what they refer to, times, derived hashes) and must still see real changes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizePack } from "../lib/pack-compare.mjs";

const pack = (records, manifestExtra = {}) => ({
  manifest: { format: "prowess-pack", formatVersion: 1, label: "L", provenance: {}, release: { releaseId: records.release, publishedAt: records.at, manifestHash: records.hash, ...manifestExtra }, compatibility: {}, files: [{ path: "records/entities.json" }, { path: "records/entity-versions.json" }] },
  files: new Map([
    ["records/entities.json", Buffer.from(JSON.stringify(records.entities))],
    ["records/entity-versions.json", Buffer.from(JSON.stringify(records.versions))],
  ]),
});
const u = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
function world(ids, at, order = (x) => x, overrides = {}) {
  const [a, b, va, vb, rel] = ids;
  return {
    release: rel, at, hash: `${at}`.padEnd(64, "0"),
    entities: order([{ id: a, canonicalKey: "skill.awareness", createdAt: at }, { id: b, canonicalKey: "skill.arcana", createdAt: at }]),
    versions: order([{ id: va, entityId: overrides.vaEntity ?? a, payload: { rank: overrides.rank ?? 2 }, createdAt: at }, { id: vb, entityId: overrides.vbEntity ?? b, payload: { rank: 3 }, createdAt: at }]),
  };
}
const A = [u(1), u(2), u(3), u(4), u(5)];
const B = [u(11), u(12), u(13), u(14), u(15)];
const digest = (w) => normalizePack(pack(w)).digest;

test("the same content exported from two databases (other UUIDs, times, record order, derived hashes) is equivalent", () => {
  const one = digest(world(A, "2026-12-07T03:42:39.799Z"));
  const two = digest(world(B, "2026-12-08T05:42:26.319Z", (x) => [...x].reverse()));
  assert.equal(one, two);
  assert.deepEqual(normalizePack(pack(world(A, "2026-12-07T03:42:39.799Z"))).masked, ["createdAt=<time>", "manifestHash=<hash>", "publishedAt=<time>"]);
});

test("a changed value, a re-pointed reference or a missing record is NOT equivalent", () => {
  const base = digest(world(A, "2026-12-07T03:42:39.799Z"));
  assert.notEqual(digest(world(B, "2026-12-08T05:42:26.319Z", (x) => x, { rank: 9 })), base, "value");
  assert.notEqual(digest(world(B, "2026-12-08T05:42:26.319Z", (x) => x, { vaEntity: B[1], vbEntity: B[0] })), base, "the versions swapped Entities");
  const fewer = world(B, "2026-12-08T05:42:26.319Z");
  fewer.entities = fewer.entities.slice(0, 1);
  assert.notEqual(digest(fewer), base, "record removed");
});
