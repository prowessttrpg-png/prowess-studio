import { describe, expect, it } from "vitest";
import { onlyKeywordIdentityDiffers, sharedSemantics } from "../../src/content-pack/sharing";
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
