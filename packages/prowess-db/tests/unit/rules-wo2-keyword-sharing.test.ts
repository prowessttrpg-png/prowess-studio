import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LEGACY_DEMO_KEYWORDS, claimStates, keywordProvenanceProblem, legacyClaimOf, legacyDemoKeywordMatch, legacyDemoKeywordOf, onlyKeywordIdentityDiffers, sharedSemantics } from "../../src/content-pack/sharing";
import type { ContentPackManifest } from "../../src/content-pack/manifest";

/**
 * RULES-WO2 — the two decisions behind content-pack Keyword sharing, as pure functions (the database integration test
 * `rules-wo2-keyword-sharing.test.ts` proves them end to end across separate workspaces).
 */
const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("RULES-WO2 Keyword sharing — what makes two Keywords the same", () => {
  it("a Category is its canonical key; a Keyword is its canonical key and its (mapped) Category — never its id or presentation", () => {
    expect(sharedSemantics("keyword-categories", { id: ID(1), canonicalKey: "keyword_category.damage_type", name: "A" })).toBe(sharedSemantics("keyword-categories", { id: ID(2), canonicalKey: "keyword_category.damage_type", name: "B" }));
    const keyword = (id: number, categoryId: string | null, name = "Bludgeoning") => ({ id: ID(id), canonicalKey: "keyword.bludgeoning", name, categoryId, deprecated: false });
    expect(sharedSemantics("keyword-definitions", keyword(1, ID(9)))).toBe(sharedSemantics("keyword-definitions", keyword(2, ID(9), "Local name")));
    expect(sharedSemantics("keyword-definitions", keyword(1, null))).toBe(sharedSemantics("keyword-definitions", keyword(2, null)));
    // A different Category, or a Category on one side only, is a different Keyword.
    expect(sharedSemantics("keyword-definitions", keyword(1, ID(9)))).not.toBe(sharedSemantics("keyword-definitions", keyword(2, ID(8))));
    expect(sharedSemantics("keyword-definitions", keyword(1, ID(9)))).not.toBe(sharedSemantics("keyword-definitions", keyword(2, null)));
  });
});

describe("RULES-WO2 Keyword sharing — a re-exported Release is the installed one only when Keyword identity is all that differs", () => {
  const manifest = (files: Record<string, string>, release: Record<string, unknown> = { releaseId: ID(5), releaseNumber: 1 }): ContentPackManifest =>
    ({ release, compatibility: { capabilities: [], definitionSchemas: [] }, files: Object.entries(files).map(([kind, sha]) => (kind.startsWith("asset:") ? { type: "asset", path: kind.slice(6), sha256: sha } : { type: "records", kind, path: `records/${kind}.json`, sha256: sha })) }) as unknown as ContentPackManifest;
  const base = { entities: "a", "entity-versions": "b", rulesets: "c", "keyword-definitions": "k1", "entity-version-keywords": "e1" };
  it("only the Keyword record files differ: the same installed Release", () => {
    expect(onlyKeywordIdentityDiffers(manifest({ ...base, "keyword-definitions": "k2", "entity-version-keywords": "e2", "keyword-categories": "c2" }), manifest(base))).toBe(true);
  });
  it("any other record file, an asset, the Release header or the compatibility differs: a different pack", () => {
    expect(onlyKeywordIdentityDiffers(manifest({ ...base, rulesets: "c2" }), manifest(base))).toBe(false);
    expect(onlyKeywordIdentityDiffers(manifest({ ...base, "entity-versions": "b2" }), manifest(base))).toBe(false);
    expect(onlyKeywordIdentityDiffers(manifest({ ...base, "asset:assets/x.png": "z" }), manifest(base))).toBe(false);
    expect(onlyKeywordIdentityDiffers(manifest(base, { releaseId: ID(5), releaseNumber: 2 }), manifest(base))).toBe(false);
  });
});

describe("RULES-WO2 P-03 (provisional, W2-C21) — the released Demo Keywords without a Category", () => {
  const AA = "keyword_category.affinity_alignment";
  const demo013 = LEGACY_DEMO_KEYWORDS.find((k) => k.source.appVersion === "0.1.3" && k.canonicalKey === "keyword.damage")!;
  const demo010 = LEGACY_DEMO_KEYWORDS.find((k) => k.source.appVersion === "0.1.0" && k.canonicalKey === "keyword.damage")!;
  const legacyRow = (k = demo013, extra: Record<string, unknown> = {}) => ({ id: k.id, canonicalKey: k.canonicalKey, name: "damage", categoryId: null, description: null, deprecated: false, createdAt: new Date(k.createdAt), ...extra });
  const core = { id: ID(70), canonicalKey: "keyword.damage", name: "Damage", categoryId: ID(71), description: null, deprecated: false, createdAt: "2026-11-27T00:00:00.000Z" };
  const receipt013 = { contentDigest: "c3c93eb8c208617775d13253378a2e118d50a115d5318d7981ba29ba9cfc2754", archiveSha256: "4c49874acfcd04a14ae725c1d53f0b48e48c2c9d7f4a075ab25c71a0b16beddf", releaseId: "e5174e66-f114-4c74-a1fd-2538940aaa65" };
  const held = { ownerReceipt: receipt013, release: null, carriedStatement: false };
  const none = { ownerReceipt: null, release: null, carriedStatement: false };

  it("names exactly the 63 released records — every Keyword record of the 0.1.0, 0.1.2 and 0.1.3 Demo artifacts (W2-C21, W2-C26, P-05), read from the artifacts", () => {
    const read = JSON.parse(readFileSync(path.join(__dirname, "../fixtures/rules-wo2-demo-keyword-records.json"), "utf8")) as { records: Array<{ appVersion: string; canonicalKey: string; id: string; createdAt: string }> };
    const listed = LEGACY_DEMO_KEYWORDS.map((k) => [k.source.appVersion, k.canonicalKey, k.id, k.createdAt].join(" ")).sort();
    expect(listed).toEqual(read.records.map((r) => [r.appVersion, r.canonicalKey, r.id, r.createdAt].join(" ")).sort());
    expect(listed).toHaveLength(63);
    expect(new Set(LEGACY_DEMO_KEYWORDS.map((k) => k.id)).size).toBe(63);
    expect(legacyDemoKeywordOf(legacyRow())).toBe(demo013);
    // Not the record any more: another id, another creation time, or a Category added since.
    expect(legacyDemoKeywordOf(legacyRow(demo013, { id: ID(1) }))).toBeNull();
    expect(legacyDemoKeywordOf(legacyRow(demo013, { createdAt: new Date("2026-11-24T06:39:00.219Z") }))).toBeNull();
    expect(legacyDemoKeywordOf(legacyRow(demo013, { categoryId: ID(3) }))).toBeNull();
    // Its presentation (name) is not part of it.
    expect(legacyDemoKeywordOf(legacyRow(demo013, { name: "Damage (renamed)" }))).toBe(demo013);
  });
  it("a local released Demo record with its provenance is the Core Affinity Alignment Keyword; the workspace keeps its record", () => {
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: held, incomingReleaseId: ID(60) })).toBe("LOCAL_LEGACY");
  });
  it("without the released provenance it is a conflict: no receipt, another pack's receipt, or a Demo backup Release that is gone", () => {
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: none, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: { ownerReceipt: { ...receipt013, contentDigest: "0".repeat(64) }, release: null, carriedStatement: false }, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: legacyRow(demo010), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: none, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: legacyRow(demo010), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: { ownerReceipt: null, release: { id: "376355f5-f4b6-4843-822b-5f972926cb27", manifestHash: "a9bd71274d6e9b33f5001d5ae44f6f48b06d8d43b2ed393e9da69606c4812880" }, carriedStatement: false }, incomingReleaseId: ID(60) })).toBe("LOCAL_LEGACY");
  });
  it("a local released record that came inside a re-export of the SAME Release being received is that Release's Keyword; for another Release it is not", () => {
    const viaReExport = { ownerReceipt: { contentDigest: "1".repeat(64), archiveSha256: "2".repeat(64), releaseId: ID(60) }, release: null, carriedStatement: false };
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: viaReExport, incomingReleaseId: ID(60) })).toBe("LOCAL_LEGACY");
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: viaReExport, incomingReleaseId: ID(61) })).toBeNull();
  });
  it("any other Category, any other uncategorized Keyword, or a categorized local record stays a conflict", () => {
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: "keyword_category.damage_type", localProvenance: held, incomingReleaseId: ID(60) })).toBeNull();
    const fixture = { ...legacyRow(), id: ID(80), createdAt: new Date("2026-11-27T00:00:00.000Z") }; // e.g. the WO12 test world's own uncategorized Keyword
    expect(legacyDemoKeywordMatch({ local: fixture, incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: held, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: { ...core, id: ID(81), categoryId: ID(82) }, incoming: core, localCategoryKey: "keyword_category.other", incomingCategoryKey: AA, localProvenance: none, incomingReleaseId: ID(60) })).toBeNull();
  });
  it("a Release re-exported from a Demo workspace (the released record incoming) is the local Affinity Alignment Keyword, and only that", () => {
    expect(legacyDemoKeywordMatch({ local: core, incoming: legacyRow(), localCategoryKey: AA, incomingCategoryKey: null, localProvenance: none, incomingReleaseId: ID(60) })).toBe("INCOMING_LEGACY");
    expect(legacyDemoKeywordMatch({ local: core, incoming: legacyRow(), localCategoryKey: "keyword_category.damage_type", incomingCategoryKey: null, localProvenance: none, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: { ...core, categoryId: null }, incoming: legacyRow(), localCategoryKey: null, incomingCategoryKey: null, localProvenance: none, incomingReleaseId: ID(60) })).toBeNull();
  });
  it("a record transferred with a consistent provenance statement keeps its equivalence on LATER Releases; without one it does not", () => {
    const transferred = { ownerReceipt: { contentDigest: "1".repeat(64), archiveSha256: "2".repeat(64), releaseId: ID(60) }, release: null, carriedStatement: true };
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: transferred, incomingReleaseId: ID(62) })).toBe("LOCAL_LEGACY");
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: { ...transferred, carriedStatement: false }, incomingReleaseId: ID(62) })).toBeNull();
    // A statement without an owner receipt (a record not installed by that pack) proves nothing.
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: { ownerReceipt: null, release: null, carriedStatement: true }, incomingReleaseId: ID(62) })).toBeNull();
    // ...and never against another Category.
    expect(legacyDemoKeywordMatch({ local: legacyRow(), incoming: core, localCategoryKey: null, incomingCategoryKey: "keyword_category.damage_type", localProvenance: transferred, incomingReleaseId: ID(62) })).toBeNull();
  });
  it("a pack's provenance statements must name a released record it carries, exactly as released", () => {
    const record = legacyRow();
    expect(keywordProvenanceProblem([legacyClaimOf(demo013)], [record])).toBeNull();
    expect(keywordProvenanceProblem(undefined, [record])).toBeNull();
    expect(claimStates([legacyClaimOf(demo013)], demo013)).toBe(true);
    expect(claimStates([legacyClaimOf(demo010)], demo013)).toBe(false);
    // Unrecognized record, inconsistent source, a record not carried, a record carried in another form.
    expect(keywordProvenanceProblem([{ ...legacyClaimOf(demo013), keywordId: ID(9) }], [record])).toMatch(/unrecognized Keyword/);
    expect(keywordProvenanceProblem([{ ...legacyClaimOf(demo013), source: demo010.source }], [record])).toMatch(/does not match the released record/);
    expect(keywordProvenanceProblem([legacyClaimOf(demo013)], [])).toMatch(/does not carry as released/);
    expect(keywordProvenanceProblem([legacyClaimOf(demo013)], [{ ...record, categoryId: ID(3) }])).toMatch(/does not carry as released/);
    expect(keywordProvenanceProblem([legacyClaimOf(demo013)], [{ ...record, createdAt: new Date("2026-11-24T06:39:00.219Z") }])).toMatch(/does not carry as released/);
  });
});

describe("RULES-WO2 P-03 extended to the released keyword.healing records (W2-C26) — the same safeguards", () => {
  const AA = "keyword_category.affinity_alignment";
  const healing = (v: string) => LEGACY_DEMO_KEYWORDS.find((k) => k.source.appVersion === v && k.canonicalKey === "keyword.healing")!;
  const row = (k: ReturnType<typeof healing>, extra: Record<string, unknown> = {}) => ({ id: k.id, canonicalKey: k.canonicalKey, name: "healing", categoryId: null, description: null, deprecated: false, createdAt: new Date(k.createdAt), ...extra });
  const core = { id: ID(90), canonicalKey: "keyword.healing", name: "Healing", categoryId: ID(91), description: null, deprecated: false, createdAt: "2026-11-30T00:00:00.000Z" };
  const receipt013 = { contentDigest: "c3c93eb8c208617775d13253378a2e118d50a115d5318d7981ba29ba9cfc2754", archiveSha256: "4c49874acfcd04a14ae725c1d53f0b48e48c2c9d7f4a075ab25c71a0b16beddf", releaseId: "e5174e66-f114-4c74-a1fd-2538940aaa65" };
  const held = { ownerReceipt: receipt013, release: null, carriedStatement: false };
  const none = { ownerReceipt: null, release: null, carriedStatement: false };
  it("the exact released records, read from the artifacts", () => {
    expect([healing("0.1.0").id, healing("0.1.2").id, healing("0.1.3").id]).toEqual(["22467d8a-0313-4d5d-a8e2-e2b2d0187486", "cef03f65-97ff-4fe1-9fe9-88c90c64bcdf", "0f2a3721-463b-4af6-99f5-875f410f114c"]);
    expect(legacyDemoKeywordOf(row(healing("0.1.3")))).toBe(healing("0.1.3"));
    expect(legacyDemoKeywordOf(row(healing("0.1.3"), { createdAt: new Date("2026-11-24T06:39:00.241Z") }))).toBeNull();
    expect(legacyDemoKeywordOf(row(healing("0.1.3"), { categoryId: ID(3) }))).toBeNull();
    // Another record's id with this record's key and time is not a released record.
    expect(legacyDemoKeywordOf({ ...row(healing("0.1.3")), id: "b23b0ad9-58ea-458c-b7de-09961dae703e", canonicalKey: "keyword.buff" })).toBeNull();
  });
  it("with its provenance it is the Core Affinity Alignment Keyword; another Category, an unrelated record or no provenance stays a conflict", () => {
    expect(legacyDemoKeywordMatch({ local: row(healing("0.1.3")), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: held, incomingReleaseId: ID(60) })).toBe("LOCAL_LEGACY");
    expect(legacyDemoKeywordMatch({ local: row(healing("0.1.3")), incoming: core, localCategoryKey: null, incomingCategoryKey: "keyword_category.damage_type", localProvenance: held, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: row(healing("0.1.3")), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: none, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: { ...row(healing("0.1.3")), id: ID(92) }, incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: held, incomingReleaseId: ID(60) })).toBeNull();
    // The 0.1.2 record with the 0.1.3 receipt is not its provenance.
    expect(legacyDemoKeywordMatch({ local: row(healing("0.1.2")), incoming: core, localCategoryKey: null, incomingCategoryKey: AA, localProvenance: held, incomingReleaseId: ID(60) })).toBeNull();
    expect(legacyDemoKeywordMatch({ local: core, incoming: row(healing("0.1.0")), localCategoryKey: AA, incomingCategoryKey: null, localProvenance: none, incomingReleaseId: ID(60) })).toBe("INCOMING_LEGACY");
  });
  it("provenance statements for a healing record are checked like the others", () => {
    expect(keywordProvenanceProblem([legacyClaimOf(healing("0.1.3"))], [row(healing("0.1.3"))])).toBeNull();
    expect(keywordProvenanceProblem([{ ...legacyClaimOf(healing("0.1.3")), source: healing("0.1.2").source }], [row(healing("0.1.3"))])).toMatch(/does not match the released record/);
    expect(keywordProvenanceProblem([legacyClaimOf(healing("0.1.3"))], [row(healing("0.1.3"), { categoryId: ID(5) })])).toMatch(/does not carry as released/);
  });
});

describe("RULES-WO2 P-05 — the remaining 54 released Demo records, under P-03's unchanged safeguards", () => {
  const AA = "keyword_category.affinity_alignment";
  const rec = (v: string, key: string) => LEGACY_DEMO_KEYWORDS.find((k) => k.source.appVersion === v && k.canonicalKey === key)!;
  const row = (k: ReturnType<typeof rec>, extra: Record<string, unknown> = {}) => ({ id: k.id, canonicalKey: k.canonicalKey, name: k.canonicalKey.slice(8).replace(/_/g, " "), categoryId: null, description: null, deprecated: false, createdAt: new Date(k.createdAt), ...extra });
  const core = (key: string) => ({ id: ID(80), canonicalKey: key, name: key, categoryId: ID(81), description: null, deprecated: false, createdAt: "2026-11-30T00:00:00.000Z" });
  const receipt013 = { contentDigest: "c3c93eb8c208617775d13253378a2e118d50a115d5318d7981ba29ba9cfc2754", archiveSha256: "4c49874acfcd04a14ae725c1d53f0b48e48c2c9d7f4a075ab25c71a0b16beddf", releaseId: "e5174e66-f114-4c74-a1fd-2538940aaa65" };
  const backup010 = { ownerReceipt: null, release: { id: "376355f5-f4b6-4843-822b-5f972926cb27", manifestHash: "a9bd71274d6e9b33f5001d5ae44f6f48b06d8d43b2ed393e9da69606c4812880" }, carriedStatement: false };
  const held013 = { ownerReceipt: receipt013, release: null, carriedStatement: false };
  const none = { ownerReceipt: null, release: null, carriedStatement: false };
  const match = (local: unknown, incoming: unknown, localCategoryKey: string | null, incomingCategoryKey: string | null, localProvenance: typeof none | typeof held013 | typeof backup010) => legacyDemoKeywordMatch({ local: local as never, incoming: incoming as never, localCategoryKey, incomingCategoryKey, localProvenance: localProvenance as never, incomingReleaseId: ID(61) });
  it("every Keyword of the packs and the backup is covered once per artifact; 0.1.0-only keys only in 0.1.0", () => {
    expect(LEGACY_DEMO_KEYWORDS.filter((k) => k.source.appVersion === "0.1.0")).toHaveLength(29);
    expect(LEGACY_DEMO_KEYWORDS.filter((k) => k.source.appVersion === "0.1.2")).toHaveLength(17);
    expect(LEGACY_DEMO_KEYWORDS.filter((k) => k.source.appVersion === "0.1.3")).toHaveLength(17);
    for (const key of ["keyword.resistance", "keyword.illusion"]) expect(LEGACY_DEMO_KEYWORDS.filter((k) => k.canonicalKey === key).map((k) => k.source.appVersion), key).toEqual(["0.1.0"]);
  });
  it.each(["keyword.debuff", "keyword.control", "keyword.buff"])("%s (0.1.3): with the pack's receipt it is the Core Keyword; another Category, no provenance or an edited record stays a conflict", (key) => {
    const k = rec("0.1.3", key);
    expect(legacyDemoKeywordOf(row(k))).toBe(k);
    expect(match(row(k), core(key), null, AA, held013)).toBe("LOCAL_LEGACY");
    expect(match(row(k), core(key), null, "keyword_category.damage_type", held013)).toBeNull();
    expect(match(row(k), core(key), null, AA, none)).toBeNull();
    expect(match(row(k, { createdAt: new Date(Date.parse(k.createdAt) + 1) }), core(key), null, AA, held013)).toBeNull();
    expect(match(row(k, { categoryId: ID(5) }), core(key), "keyword_category.other", AA, held013)).toBeNull();
    expect(match(core(key), row(k), AA, null, none)).toBe("INCOMING_LEGACY");
  });
  it.each(["keyword.resistance", "keyword.illusion"])("%s (0.1.0 only): with the backup's Demo Release it is the Core Keyword; a pack receipt is not its provenance", (key) => {
    const k = rec("0.1.0", key);
    expect(match(row(k), core(key), null, AA, backup010)).toBe("LOCAL_LEGACY");
    expect(match(row(k), core(key), null, AA, held013)).toBeNull();
    expect(match(row(k), core(key), null, AA, none)).toBeNull();
  });
  it("a Keyword the artifacts do not contain is never covered, even with every other check met", () => {
    expect(legacyDemoKeywordOf({ id: ID(90), canonicalKey: "keyword.single_target", name: "single target", categoryId: null, description: null, deprecated: false, createdAt: new Date("2026-11-24T06:39:00.240Z") })).toBeNull();
    expect(legacyDemoKeywordOf({ ...row(rec("0.1.3", "keyword.buff")), canonicalKey: "keyword.debuff" })).toBeNull();
  });
  it("provenance statements for a P-05 record are checked like the others", () => {
    const k = rec("0.1.2", "keyword.control");
    expect(keywordProvenanceProblem([legacyClaimOf(k)], [row(k)])).toBeNull();
    expect(keywordProvenanceProblem([{ ...legacyClaimOf(k), source: rec("0.1.3", "keyword.control").source }], [row(k)])).toMatch(/does not match the released record/);
  });
});

describe("RULES-WO2 (checkpoint 19) — a pack that carries an Affinity carries its Strength and Weakness Keywords", () => {
  it("an AFFINITY version links every matchAny Keyword by exact key; other kinds read only their own keywords list", async () => {
    const { links } = await import("../../src/content-pack/graph");
    const affinity = { id: ID(10), entityId: ID(11), structuredData: { prowessDefinition: { definitionKind: "AFFINITY", payload: { strengths: [{ strengthKey: "BUFF", matchAny: ["keyword.buff"] }, { strengthKey: "RESISTANCE", matchAny: ["keyword.resistance"] }], weaknesses: [{ weaknessKey: "CONTROL", matchAny: ["keyword.control"] }] } } } };
    const keys = links("entity-versions", affinity as never).filter((l) => l.kind === "keyword-definitions").map((l) => [l.where.canonicalKey, l.required]);
    expect(keys).toEqual([["keyword.buff", false], ["keyword.resistance", false], ["keyword.control", false]]); // exported when present; never required of an older pack
    const effect = { id: ID(12), entityId: ID(13), structuredData: { prowessDefinition: { definitionKind: "SPELL_EFFECT", payload: { keywords: ["keyword.buff"], strengths: [{ matchAny: ["keyword.other"] }] } } } };
    expect(links("entity-versions", effect as never).filter((l) => l.kind === "keyword-definitions").map((l) => l.where.canonicalKey)).toEqual(["keyword.buff"]);
  });
});
