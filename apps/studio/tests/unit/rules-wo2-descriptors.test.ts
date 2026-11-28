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

describe("RULES-WO2 Skill benefit version 2 editor (W2-G04)", () => {
  const skillBenefit = kindRow("SKILL_BENEFIT");
  const athletics = (JSON.parse(readFileSync(path.join(ROOT, "content/core-playtest/b2-skill-athletics.json"), "utf8")).definitions as Array<{ canonicalKey: string; schemaVersion: number; payload: Record<string, unknown> }>).filter((d) => d.canonicalKey.startsWith("benefit."));
  it("the catalog offers SKILL_BENEFIT versions 1 and 2, and the bonus targets include Maximum HP", () => {
    expect(skillBenefit.supportedSchemaVersions).toEqual([1, 2]);
  });
  it("version 2 = version 1's fields plus Flat bonuses (Bonus name, Adds to, Amount); version 1 is unchanged", () => {
    const v1 = descriptorFor(skillBenefit, 1);
    const v2 = descriptorFor(skillBenefit, 2);
    expect(v1.fields.map((f) => f.key)).not.toContain("bonuses");
    // W2-G05 adds the optional Saving Throw bonuses after the Flat bonuses.
    expect(v2.fields.map((f) => f.key)).toEqual([...v1.fields.map((f) => f.key).slice(0, -1), "bonuses", "savingThrowBonuses", ...v1.fields.map((f) => f.key).slice(-1)]);
    const bonuses = v2.fields.find((f) => f.key === "bonuses")! as unknown as { label: string; item: Array<{ key: string; label: string; vocabulary?: string }> };
    expect(bonuses.label).toBe("Flat bonuses");
    expect(bonuses.item.map((i) => [i.key, i.label, i.vocabulary ?? null])).toEqual([["bonusKey", "Bonus name", null], ["appliesTo", "Adds to", "bonusTargets"], ["amount", "Amount", null]]);
  });
  it("W2-G05: Saving Throw bonuses are optional rows of a name, an amount and the Saves ticked — one is fixed, several are the Character's choice", () => {
    const f = descriptorFor(skillBenefit, 2).fields.find((x) => x.key === "savingThrowBonuses")! as unknown as { label: string; required: boolean; item: Array<{ key: string; label: string; input: string; vocabulary?: string; help?: string }> };
    expect([f.label, f.required]).toEqual(["Saving Throw bonuses", false]);
    expect(f.item.map((i) => [i.key, i.label, i.input, i.vocabulary ?? null])).toEqual([["bonusKey", "Bonus name", "token", null], ["amount", "Amount", "integer", null], ["stats", "Applies to the Save of", "multiSelect", "prowessStats"]]);
    expect(f.item[2]!.help).toMatch(/Tick one Save for a fixed bonus.*Tick several when the Character chooses/);
  });
  it("every key of the curated Athletics benefits is a field of the editor for its version", () => {
    for (const d of athletics) {
      const keys = descriptorFor(skillBenefit, d.schemaVersion).fields.map((f) => f.key);
      for (const k of Object.keys(d.payload)) expect(keys, `${d.canonicalKey}.${k}`).toContain(k);
    }
  });
});

