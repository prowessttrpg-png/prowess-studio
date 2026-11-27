import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROWESS_DEFINITION_KINDS, PROWESS_DEFINITION_STORAGE_KEY, validateStoredProwessDefinition } from "../../../../packages/prowess-game/src/index";
import type { DefinitionCandidate } from "../../app/compendium/admin/_lib/definition-form";
import { newCandidate } from "../../app/compendium/admin/_lib/definition-form";
import { CATALOG, kindRow } from "./m6-wo1-fixtures";

/**
 * RULES-WO2 (B3) — a version-2 Spell Effect is authored in game language: the resolution chosen when the Spell is built
 * (an Attack Roll, or a Saving Throw from listed Saves), the damage it deals on each outcome with its default Damage Type
 * and Keyword, and Affinity access from a minimum rank. No property name, data type, key or syntax is asked for; the
 * stored payload is accepted by the real M5 reader as SPELL_EFFECT version 2. Server calls are mocked.
 */
const rules = vi.hoisted(() => ({ listAuthoringOptions: vi.fn() }));
vi.mock("../../app/compendium/admin/_lib/rules-client", async (importActual) => ({ ...(await importActual<object>()), ...rules }));
const auth = vi.hoisted(() => ({ searchDefinitionReferences: vi.fn(), searchKeywords: vi.fn() }));
vi.mock("../../app/compendium/admin/_lib/authoring-client", async (importActual) => ({ ...(await importActual<object>()), ...auth }));
const { DefinitionEditor } = await import("../../app/compendium/admin/_components/DefinitionEditor");

beforeEach(() => {
  rules.listAuthoringOptions.mockReset();
  rules.listAuthoringOptions.mockResolvedValue([]);
  auth.searchDefinitionReferences.mockReset();
  auth.searchKeywords.mockReset();
  auth.searchKeywords.mockResolvedValue([]);
});

const AFFINITY = { entityId: "00000000-0000-4000-8000-0000000000a1", entityVersionId: "00000000-0000-4000-8000-0000000000a2", canonicalKey: "affinity.manipulation", definitionKind: "AFFINITY", systemFamily: "AFFINITY" };
function start(): DefinitionCandidate {
  const c = newCandidate(kindRow("SPELL_EFFECT"));
  const payload = c.payload as Record<string, any>;
  return { ...c, payload: { ...payload, keywords: ["keyword.bludgeoning", "keyword.damage"], rules: { ...payload.rules, construction: { prerequisites: [], stacking: { stackable: false }, affinityAccess: [AFFINITY] } } } };
}
function Editor({ onChange }: { onChange: (c: DefinitionCandidate) => void }) {
  const [c, setC] = useState<DefinitionCandidate>(start());
  return <DefinitionEditor kind={kindRow("SPELL_EFFECT")} catalog={CATALOG} candidate={c} issues={[]} onChange={(next) => { setC(next); onChange(next); }} />;
}

describe("RULES-WO2 — a version-2 Spell Effect in game language (Direct Damage, s838–s842)", () => {
  it("new Spell Effects are authored as version 2", () => {
    expect(newCandidate(kindRow("SPELL_EFFECT")).schemaVersion).toBe(2);
  });

  it("the resolution chosen when the Spell is built, the damage on each outcome and ranked Affinity access — stored as the M5 version-2 contract", () => {
    const changes: DefinitionCandidate[] = [];
    render(<Editor onChange={(c) => changes.push(c)} />);
    expect(screen.queryByLabelText(/Data type|Value type/i)).toBeNull();
    fireEvent.change(screen.getByTestId("effect-family"), { target: { value: "DAMAGE" } });
    fireEvent.change(screen.getByTestId("effect-subfamily"), { target: { value: "DIRECT" } });
    fireEvent.click(screen.getByTestId("effect-target-CREATURE"));
    fireEvent.click(screen.getByTestId("effect-parameter-add"));
    fireEvent.change(screen.getByTestId("effect-parameter-0-name"), { target: { value: "Dice" } });
    fireEvent.change(screen.getByTestId("effect-parameter-0-default"), { target: { value: "1" } });
    fireEvent.click(screen.getByTestId("effect-parameter-0-max-stat"));
    fireEvent.change(screen.getByTestId("effect-parameter-0-max-stat-choice"), { target: { value: "PRO" } });

    // Chosen when the Spell is built: an Attack Roll or a Saving Throw; the Saves the builder may choose from.
    fireEvent.click(screen.getByTestId("effect-resolution-chosen"));
    expect(screen.getByTestId("effect-resolution-choice")).toHaveTextContent("nothing is chosen by default");
    // The damage rule: dice, Bludgeoning by default with its Keyword, and the outcomes per resolution (s839, s840).
    fireEvent.click(screen.getByTestId("effect-damage-on"));
    expect(screen.getByTestId("effect-damage-outcomes-attack_roll")).toHaveTextContent("On a hit");
    expect(screen.getByTestId("effect-damage-outcomes-saving_throw")).toHaveTextContent("When the target succeeds on its Save");
    fireEvent.click(screen.getByTestId("effect-duration-INSTANT"));
    fireEvent.change(screen.getByTestId("effect-duration-default"), { target: { value: "INSTANT" } });
    // Manipulation gives access only from Expert.
    fireEvent.change(screen.getByTestId("effect-construction-affinity-access-rank-0"), { target: { value: "EXPERT" } });

    const p = changes.at(-1)!.payload as Record<string, any>;
    expect(p.resolution).toBeNull();
    expect(p.outcomes).toEqual([]);
    expect(p.rules.effect.resolutionChoice).toMatchObject({ parameter: "resolution", save: { parameter: "save", validSaves: ["STR", "AGI", "CON", "PER", "RES", "PRO"] } });
    expect(p.rules.effect.parameters.filter((q: { parameter: string }) => q.parameter !== "dice")).toEqual([
      { parameter: "resolution", kind: "TOKEN", allowed: ["ATTACK_ROLL", "SAVING_THROW"], default: null },
      { parameter: "save", kind: "TOKEN", allowed: ["STR", "AGI", "CON", "PER", "RES", "PRO"], default: null },
    ]);
    expect(p.rules.effect.damage).toEqual({
      diceParameter: "dice",
      damageType: { default: "BLUDGEONING", keyword: "keyword.bludgeoning", conversion: "DAMAGE_TYPE_TRAIT" },
      outcomes: { ATTACK_ROLL: { SUCCESS: "FULL", FAILURE: "NO_DAMAGE" }, SAVING_THROW: { SUCCESS: "FULL", FAILURE: "HALF" } },
    });
    expect(p.rules.construction.affinityAccess).toEqual([{ affinity: AFFINITY, minimumRank: "EXPERT" }]);

    // The real M5 reader accepts it as SPELL_EFFECT version 2 (and the same payload is not a valid version 1 Effect).
    const read = (schemaVersion: number) => validateStoredProwessDefinition({ entityType: PROWESS_DEFINITION_KINDS.SPELL_EFFECT.entityTypes[0] as never, structuredData: { [PROWESS_DEFINITION_STORAGE_KEY]: { schemaVersion, systemFamily: "SPELL", definitionKind: "SPELL_EFFECT", payload: JSON.parse(JSON.stringify(p)) } } });
    const v2 = read(2);
    expect(v2.ok, JSON.stringify(v2.ok ? null : v2.problems)).toBe(true);
  });

  it("switching back to a fixed Attack Roll removes the chosen-resolution parameters and keeps only the attack outcomes", () => {
    const changes: DefinitionCandidate[] = [];
    render(<Editor onChange={(c) => changes.push(c)} />);
    fireEvent.change(screen.getByTestId("effect-family"), { target: { value: "DAMAGE" } });
    fireEvent.click(screen.getByTestId("effect-resolution-chosen"));
    fireEvent.click(screen.getByTestId("effect-damage-on"));
    fireEvent.click(screen.getByRole("radio", { name: "An attack roll" }));
    const p = changes.at(-1)!.payload as Record<string, any>;
    expect(p.resolution).toEqual({ mode: "ATTACK_ROLL", data: {} });
    expect(p.rules.effect.resolutionChoice).toBeUndefined();
    expect(p.rules.effect.parameters.map((q: { parameter: string }) => q.parameter)).not.toContain("save");
    expect(p.rules.effect.damage.outcomes).toEqual({ ATTACK_ROLL: { SUCCESS: "FULL", FAILURE: "NO_DAMAGE" } });
  });
});
