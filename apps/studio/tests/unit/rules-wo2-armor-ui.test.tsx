import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ArmorOptionDto, CharacterArmorDto, WornArmorSheetDto } from "../../app/characters/_lib/character-client";
import { sheetFixture } from "./m6-wo5-sheet-fixture";

/**
 * RULES-WO2 (W2-G10) — the worn Armor slot of Equipment & Gear. The Character API client is mocked: these tests prove
 * PRESENTATION — the slot shows the server's worn armor and its plain-language effects (nothing is computed in Studio),
 * the editor lists the Release's armor with the server's Strength check (unwearable armor is disabled), sends ONLY the
 * choice ({ entityId, entityVersionId } or null) with the version it read, reports a stale write, and print mode shows the
 * slot without controls.
 */
const client = vi.hoisted(() => ({ getSheet: vi.fn(), getArmor: vi.fn(), updateWornArmor: vi.fn(), getWeapons: vi.fn(), updateWeaponLoadout: vi.fn() }));
vi.mock("../../app/characters/_lib/character-client", async (importActual) => ({ ...(await importActual<object>()), ...client }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; [k: string]: unknown }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
const { CharacterSheet } = await import("../../app/characters/_components/sheet/CharacterSheet");

beforeEach(() => {
  for (const f of Object.values(client)) f.mockReset();
});

const ref = (id: string) => ({ entityId: id, entityVersionId: `${id}-v`, canonicalKey: `test.${id}`, definitionKind: "ARMOR", systemFamily: "EQUIPMENT" });
const option = (id: string, over: Partial<ArmorOptionDto> = {}): ArmorOptionDto => ({ definition: ref(id), category: "LIGHT", armorValue: 2, strengthRequirement: null, maxAgiForDodge: null, movementPenaltyFeet: 0, stealth: "NORMAL", wearable: true, reasons: [], ...over });
const armorDto = (over: Partial<CharacterArmorDto> = {}): CharacterArmorDto => ({
  character: { id: "c1", name: "Brakka" },
  version: 3,
  status: "NONE",
  issues: [],
  worn: null,
  options: [option("coat"), option("plate", { category: "HEAVY", armorValue: 5, strengthRequirement: 5, maxAgiForDodge: 5, movementPenaltyFeet: 5, stealth: "DISADVANTAGE", wearable: false, reasons: ["requires STR 5 (has 3)"] })],
  names: { "coat-v": "Reinforced Coat", "plate-v": "Heavy Tactical Plate" },
  ...over,
});
const worn: WornArmorSheetDto = { definition: ref("plate"), category: "HEAVY", armorValue: 5, maxAgiForDodge: 5, agiCountedForDodge: 5, movementPenaltyFeet: 5, stealthDisadvantage: true, effects: ["Armor +5", "Dodge counts Agility up to 5", "Movement −5 ft", "Disadvantage on Stealth checks"] };
const wearing = () => {
  const base = sheetFixture();
  return sheetFixture({ mechanics: { ...base.mechanics, combat: { ...base.mechanics.combat, wornArmor: worn } }, names: { ...base.names, "plate-v": "Heavy Tactical Plate" } });
};

describe("RULES-WO2 worn Armor slot (W2-G10)", () => {
  it("no armor worn: the slot reads Not equipped", async () => {
    client.getSheet.mockResolvedValue(sheetFixture());
    render(<CharacterSheet characterId="c1" />);
    expect((await screen.findByTestId("sheet-armor")).textContent).toBe("Not equipped");
  });

  it("worn armor: its name, category and the server's effects — nothing is computed in Studio", async () => {
    client.getSheet.mockResolvedValue(wearing());
    render(<CharacterSheet characterId="c1" />);
    const slot = await screen.findByTestId("sheet-armor");
    expect(slot.getAttribute("data-armor")).toBe("plate-v");
    expect(slot.textContent).toBe("Heavy Tactical Plate Heavy · Armor +5 · Dodge counts Agility up to 5 · Movement −5 ft · Disadvantage on Stealth checks");
  });

  it("the editor lists the Release's armor with the server's Strength check and sends ONLY the choice", async () => {
    client.getSheet.mockResolvedValue(sheetFixture());
    client.getArmor.mockResolvedValue(armorDto());
    client.updateWornArmor.mockResolvedValue(armorDto({ version: 4 }));
    render(<CharacterSheet characterId="c1" />);
    fireEvent.click(await screen.findByTestId("sheet-armor-edit"));
    const select = (await screen.findByTestId("sheet-armor-select")) as HTMLSelectElement;
    expect([...select.options].map((o) => [o.textContent, o.disabled])).toEqual([
      ["None", false],
      ["Reinforced Coat (Light, Armor 2)", false],
      ["Heavy Tactical Plate (Heavy, Armor 5) — requires STR 5 (has 3)", true],
    ]);
    fireEvent.change(select, { target: { value: "coat-v" } });
    fireEvent.click(screen.getByTestId("sheet-armor-save"));
    await waitFor(() => expect(client.updateWornArmor).toHaveBeenCalledTimes(1));
    expect(client.updateWornArmor).toHaveBeenCalledWith("c1", 3, { entityId: "coat", entityVersionId: "coat-v" });
    await waitFor(() => expect(client.getSheet).toHaveBeenCalledTimes(2)); // the sheet reloads the server's values
  });

  it("removing the armor sends null; a stale write keeps the editor open with a reload message", async () => {
    const { CharacterApiError } = await import("../../app/characters/_lib/character-client");
    client.getSheet.mockResolvedValue(wearing());
    client.getArmor.mockResolvedValue(armorDto({ status: "VALID", worn: option("coat") }));
    client.updateWornArmor.mockRejectedValue(new CharacterApiError("CHARACTER.STALE_WRITE", "stale", 409));
    render(<CharacterSheet characterId="c1" />);
    fireEvent.click(await screen.findByTestId("sheet-armor-edit"));
    fireEvent.change(await screen.findByTestId("sheet-armor-select"), { target: { value: "" } });
    await act(async () => {
      fireEvent.click(screen.getByTestId("sheet-armor-save"));
    });
    expect(client.updateWornArmor).toHaveBeenCalledWith("c1", 3, null);
    expect((await screen.findByTestId("sheet-armor-error")).textContent).toBe("The armor changed elsewhere — reopen to see the latest.");
    expect(screen.getByTestId("sheet-armor-form")).toBeTruthy();
  });

  it("a Release without armor says so; print mode shows the slot without controls", async () => {
    client.getSheet.mockResolvedValue(wearing());
    client.getArmor.mockResolvedValue(armorDto({ options: [], names: {} }));
    const { unmount } = render(<CharacterSheet characterId="c1" />);
    fireEvent.click(await screen.findByTestId("sheet-armor-edit"));
    expect((await screen.findByTestId("sheet-armor-none")).textContent).toBe("This Release defines no armor.");
    unmount();
    render(<CharacterSheet characterId="c1" mode="print" />);
    expect((await screen.findByTestId("sheet-armor")).textContent).toContain("Heavy Tactical Plate");
    expect(screen.queryByTestId("sheet-armor-edit")).toBeNull();
  });
});
