// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { descriptorFor, initialPayload } from "../../app/compendium/admin/_lib/descriptors";
import { kindRow } from "./m6-wo1-fixtures";

/**
 * RULES-WO2 — the Compendium's guided Ancestry editor. Version 2 shows exactly version 1's fields plus "Armor grants"
 * (so Stone Build is edited as a number, not prose); version-1 Ancestries keep the version-1 editor unchanged, and the
 * curated Core Playtest Dwarf has no value the form cannot show.
 */
const ROOT = path.resolve(process.cwd(), "../..");
const ancestry = kindRow("ANCESTRY");
const dwarf = (JSON.parse(readFileSync(path.join(ROOT, "content/core-playtest/b1-characters.json"), "utf8")).definitions as Array<{ canonicalKey: string; payload: Record<string, unknown> }>).find((d) => d.canonicalKey === "ancestry.dwarf")!;

describe("RULES-WO2 Ancestry version 2 editor", () => {
  it("the catalog offers ANCESTRY versions 1 and 2", () => {
    expect(ancestry.supportedSchemaVersions).toEqual([1, 2]);
  });

  it("version 2 = version 1's fields plus Armor grants (Grant name, Armor added); version 1 is unchanged", () => {
    const v1 = descriptorFor(ancestry, 1);
    const v2 = descriptorFor(ancestry, 2);
    expect(v1.fields.map((f) => f.key)).not.toContain("armorGrants");
    expect(v2.fields.map((f) => f.key)).toEqual([...v1.fields.map((f) => f.key).slice(0, -1), "armorGrants", ...v1.fields.map((f) => f.key).slice(-1)]);
    const armor = v2.fields.find((f) => f.key === "armorGrants")!;
    expect(armor).toMatchObject({ label: "Armor grants", input: "list", required: true });
    expect((armor as unknown as { item: Array<{ key: string; label: string }> }).item.map((i) => [i.key, i.label])).toEqual([["grantKey", "Grant name"], ["amount", "Armor added"]]);
    expect(initialPayload(v2)).toHaveProperty("armorGrants");
    expect(initialPayload(v1)).not.toHaveProperty("armorGrants");
  });

  it("every key of the curated Dwarf (Stone Build) is a field of the version-2 editor", () => {
    const keys = descriptorFor(ancestry, 2).fields.map((f) => f.key);
    for (const k of Object.keys(dwarf.payload)) expect(keys, k).toContain(k);
  });
});
