import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROWESS_DEFINITION_KINDS, PROWESS_DEFINITION_STORAGE_KEY, validateStoredProwessDefinition } from "../../../../packages/prowess-game/src/index";
import type { DefinitionCandidate } from "../../app/compendium/admin/_lib/definition-form";
import { newCandidate } from "../../app/compendium/admin/_lib/definition-form";
import { CATALOG, kindRow } from "./m6-wo1-fixtures";
import { signatureManeuverFixture } from "../../../../packages/prowess-game/src/testing/signature-maneuver-fixtures";

/**
 * RULES-WO2 checkpoint 23 — the guided editors for W2-G31 (Maneuver Effect requirements with alternatives, evaluated
 * against the attached Action's weapon) and W2-G29 (a version-2 Spell Trait's category, compatibility and Effect
 * changes). Authored in game language; the stored payload is read by the real M5 reader at version 2, and the same
 * fields are refused at version 1 (older Releases keep reading exactly as before). Server calls are mocked.
 */
const rules = vi.hoisted(() => ({ listAuthoringOptions: vi.fn() }));
vi.mock("../../app/compendium/admin/_lib/rules-client", async (importActual) => ({ ...(await importActual<object>()), ...rules }));
const auth = vi.hoisted(() => ({ searchDefinitionReferences: vi.fn(), searchKeywords: vi.fn() }));
vi.mock("../../app/compendium/admin/_lib/authoring-client", async (importActual) => ({ ...(await importActual<object>()), ...auth }));
const { DefinitionEditor } = await import("../../app/compendium/admin/_components/DefinitionEditor");

const OPTIONS: Record<string, { token: string; label: string }[]> = {
  skills: [{ token: "skill.burglary", label: "Burglary" }],
  skillRanks: [{ token: "EXPERT", label: "Expert" }],
  weaponTraits: [{ token: "PRECISION", label: "Precision" }],
};
beforeEach(() => {
  rules.listAuthoringOptions.mockReset();
  rules.listAuthoringOptions.mockImplementation(async (name: string) => OPTIONS[name] ?? []);
  auth.searchDefinitionReferences.mockReset();
  auth.searchKeywords.mockReset();
  auth.searchKeywords.mockResolvedValue([]);
});

function Editor({ kind, onChange }: { kind: string; onChange: (c: DefinitionCandidate) => void }) {
  const [c, setC] = useState<DefinitionCandidate>(newCandidate(kindRow(kind)));
  return <DefinitionEditor kind={kindRow(kind)} catalog={CATALOG} candidate={c} issues={[]} onChange={(next) => { setC(next); onChange(next); }} />;
}
// Real, valid stored payloads from the game's own fixtures; the editor's output is grafted onto them, so the M5 reader's
// verdict is about the edited fields alone.
const SURGE = signatureManeuverFixture().bundle.definitions.find((d) => d.canonicalKey === "test.wo8.effect.enhancement")!.payload as Record<string, any>;
const maneuverWith = (alternatives: unknown) => {
  const p = JSON.parse(JSON.stringify(SURGE));
  p.rules.construction = { ...(p.rules.construction ?? { prerequisites: [], stacking: { stackable: false } }), alternatives };
  return p;
};
const SPELL_TRAIT_BASE = {
  traitFamily: "DEBUFF_TRAIT", scope: "EFFECT_SPECIFIC", keywords: [], parameters: {}, compatibility: [],
  costContributions: [{ contributionKey: "trait.lingering.mp", currency: "MP", data: { kind: "FIXED", amount: 8 } }],
  rules: { construction: { prerequisites: [], stacking: { stackable: false } }, trait: { family: "SPELL", name: "Lingering Pressure", description: "", parameters: [], modifications: [], effectFamilies: ["DEBUFF"], foundationCategories: [], incompatibleTraits: [], affinity: null } },
};
const traitWith = (edited: Record<string, unknown>) => {
  const p = JSON.parse(JSON.stringify(SPELL_TRAIT_BASE));
  for (const k of ["traitCategory", "constraints", "modifications"]) if (edited[k] !== undefined) p.rules.trait[k] = edited[k];
  return p;
};
const verdict = (r: ReturnType<typeof read>) => (r.ok ? "OK" : JSON.stringify(r.problems));
const read = (kind: "MANEUVER_EFFECT" | "SPELL_TRAIT", family: string, schemaVersion: number, payload: unknown) =>
  validateStoredProwessDefinition({ entityType: PROWESS_DEFINITION_KINDS[kind].entityTypes[0] as never, structuredData: { [PROWESS_DEFINITION_STORAGE_KEY]: { schemaVersion, systemFamily: family, definitionKind: kind, payload: JSON.parse(JSON.stringify(payload)) } } });

describe("RULES-WO2 W2-G31 — a Maneuver Effect requirement with alternatives (Hamstring, s2047)", () => {
  it("new Maneuver Effects and Spell Traits are authored as version 2", () => {
    expect(newCandidate(kindRow("MANEUVER_EFFECT")).schemaVersion).toBe(2);
    expect(newCandidate(kindRow("SPELL_TRAIT")).schemaVersion).toBe(2);
  });

  it("'Slashing weapon, Light weapon or Burglary Expert' — stored as one ANY group; version 2 reads it, version 1 refuses it", async () => {
    const changes: DefinitionCandidate[] = [];
    render(<Editor kind="MANEUVER_EFFECT" onChange={(c) => changes.push(c)} />);
    expect(screen.getByTestId("effect-construction-alternatives")).toHaveTextContent("another Action's weapon never counts");
    fireEvent.click(screen.getByTestId("effect-construction-alternatives-add"));
    const g = "effect-construction-alternatives-0";
    fireEvent.click(screen.getByTestId(`${g}-add-weapon`));
    fireEvent.click(screen.getByTestId(`${g}-0-damage-SLASHING`));
    fireEvent.click(screen.getByTestId(`${g}-add-weapon`));
    fireEvent.click(screen.getByTestId(`${g}-1-categories-LIGHT`));
    fireEvent.click(screen.getByTestId(`${g}-add-skill_rank_at_least`));
    const skill = screen.getByTestId(`${g}-2`).querySelectorAll("select");
    await waitFor(() => expect(skill[0]!.querySelectorAll("option").length).toBeGreaterThan(1));
    fireEvent.change(skill[0]!, { target: { value: "skill.burglary" } });
    await waitFor(() => expect(screen.getByTestId(`${g}-2`).querySelectorAll("select")[1]!.querySelectorAll("option").length).toBeGreaterThan(1));
    fireEvent.change(screen.getByTestId(`${g}-2`).querySelectorAll("select")[1]!, { target: { value: "EXPERT" } });

    const p = changes.at(-1)!.payload as Record<string, any>;
    expect(p.rules.construction.alternatives).toEqual([
      {
        groupKey: "REQUIREMENT",
        anyOf: [
          { kind: "WEAPON", match: { damageTypes: ["SLASHING"] } },
          { kind: "WEAPON", match: { categories: ["LIGHT"] } },
          { kind: "SKILL_RANK_AT_LEAST", skillKey: "skill.burglary", minimumRank: "EXPERT" },
        ],
      },
    ]);
    const stored = maneuverWith(p.rules.construction.alternatives);
    expect(verdict(read("MANEUVER_EFFECT", "MANEUVER", 2, stored))).toBe("OK");
    expect(verdict(read("MANEUVER_EFFECT", "MANEUVER", 1, stored))).toMatch(/alternatives/);
    expect(verdict(read("MANEUVER_EFFECT", "MANEUVER", 1, maneuverWith(undefined)))).toBe("OK");
  });

  it("a weapon property chosen by name, and an emptied group, leave no stray fields", async () => {
    const changes: DefinitionCandidate[] = [];
    render(<Editor kind="MANEUVER_EFFECT" onChange={(c) => changes.push(c)} />);
    fireEvent.click(screen.getByTestId("effect-construction-alternatives-add"));
    const g = "effect-construction-alternatives-0";
    fireEvent.click(screen.getByTestId(`${g}-add-weapon`));
    const traitSelect = screen.getByTestId(`${g}-0-traits`).querySelector("select")!;
    await waitFor(() => expect(traitSelect.querySelectorAll("option").length).toBeGreaterThan(1));
    fireEvent.change(traitSelect, { target: { value: "PRECISION" } });
    expect((changes.at(-1)!.payload as any).rules.construction.alternatives[0].anyOf[0]).toEqual({ kind: "WEAPON", match: { weaponTraits: ["PRECISION"] } });
    fireEvent.click(screen.getByTestId(`${g}-0-traits-remove-PRECISION`));
    expect((changes.at(-1)!.payload as any).rules.construction.alternatives[0].anyOf[0]).toEqual({ kind: "WEAPON", match: {} });
    fireEvent.click(screen.getByText("Remove this group"));
    expect((changes.at(-1)!.payload as any).rules.construction.alternatives).toBeUndefined();
  });
});

describe("RULES-WO2 W2-G29 — a version-2 Spell Trait (Lingering Pressure, s1012)", () => {
  it("category with its limit, Effect-category compatibility, Rounds-only, and 'double the Duration' — read by M5 at version 2 only", () => {
    const changes: DefinitionCandidate[] = [];
    render(<Editor kind="SPELL_TRAIT" onChange={(c) => changes.push(c)} />);
    fireEvent.change(screen.getByTestId("trait-v2-category"), { target: { value: "Duration Persistence" } });
    fireEvent.change(screen.getByTestId("trait-v2-category-limit"), { target: { value: "1" } });
    fireEvent.click(screen.getByTestId("trait-v2-effect-categories-COST_INCREASE"));
    fireEvent.click(screen.getByTestId("trait-v2-effect-categories-DEFENSE_DEGRADATION"));
    fireEvent.click(screen.getByTestId("trait-v2-durations-ROUNDS"));
    fireEvent.click(screen.getByTestId("trait-v2-add-duration"));
    fireEvent.change(screen.getByTestId("trait-v2-modification-0-operation"), { target: { value: "MULTIPLY" } });
    fireEvent.change(screen.getByTestId("trait-v2-modification-0-amount"), { target: { value: "2" } });

    const trait = (changes.at(-1)!.payload as any).rules.trait;
    expect(trait.traitCategory).toEqual({ key: "DURATION_PERSISTENCE", limit: 1 });
    expect(trait.constraints).toEqual({ effectCategories: ["COST_INCREASE", "DEFENSE_DEGRADATION"], durations: ["ROUNDS"] });
    expect(trait.modifications.at(-1)).toEqual({ kind: "DURATION", operation: "MULTIPLY", amount: 2 });
    const stored = traitWith(trait);
    expect(verdict(read("SPELL_TRAIT", "SPELL", 2, stored))).toBe("OK");
    expect(verdict(read("SPELL_TRAIT", "SPELL", 1, stored))).not.toBe("OK");
    // An older (version-1) Trait with a version-1 change reads exactly as before.
    expect(verdict(read("SPELL_TRAIT", "SPELL", 1, traitWith({ modifications: [{ kind: "TRIGGER", event: "ON_HIT" }] })))).toBe("OK");
  });

  it("clearing every compatibility choice removes the constraints; a Zone conversion and a Save-margin change are stored in game terms", () => {
    const changes: DefinitionCandidate[] = [];
    render(<Editor kind="SPELL_TRAIT" onChange={(c) => changes.push(c)} />);
    fireEvent.click(screen.getByTestId("trait-v2-durations-ROUNDS"));
    fireEvent.click(screen.getByTestId("trait-v2-durations-ROUNDS"));
    expect((changes.at(-1)!.payload as any).rules.trait.constraints).toBeUndefined();
    fireEvent.click(screen.getByTestId("trait-v2-add-convert_targeting"));
    const conv = (changes.at(-1)!.payload as any).rules.trait.modifications.length - 1;
    fireEvent.change(screen.getByTestId(`trait-v2-modification-${conv}-destination`), { target: { value: "ZONE" } });
    fireEvent.click(screen.getByTestId("trait-v2-add-save_margin"));
    expect(screen.getByTestId(`trait-v2-modification-${conv + 1}-increase`)).toHaveTextContent("The Duration in rounds");
    fireEvent.change(screen.getByTestId(`trait-v2-modification-${conv + 1}-increase`), { target: { value: "PENALTY" } });
    const mods = (changes.at(-1)!.payload as any).rules.trait.modifications;
    expect(mods.slice(-2)).toEqual([
      { kind: "CONVERT_TARGETING", destination: "ZONE" },
      { kind: "SAVE_MARGIN", margin: 5, increase: "PENALTY", amount: 1 },
    ]);
  });
});
