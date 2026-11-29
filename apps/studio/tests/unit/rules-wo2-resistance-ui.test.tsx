import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterResistancesDto, CharacterSheetDto, ResistanceDto } from "../../app/characters/_lib/character-client";

/**
 * RULES-WO2 (W2-G06) — chosen Resistance in the Studio: the prompt after Core Creation / an advancement and the sheet's
 * Resistances panel. The Character API client is mocked: these tests prove PRESENTATION and wiring — only what the server
 * says is still to choose is offered, with plain Damage Type names and nothing chosen by default; a pending choice adds
 * nothing; a choice goes through the ONE validated route (exact benefit, its choice key, one offered Damage Type); totals
 * and their sources are the server's; the panel states that play does not reduce damage by Resistance yet; and the
 * one-time restriction is described as not available yet (W2-C22 open), not as a rule.
 */
const client = vi.hoisted(() => ({ getResistances: vi.fn(), recordResistanceChoice: vi.fn() }));
vi.mock("../../app/characters/_lib/character-client", async (importActual) => ({ ...(await importActual<object>()), ...client }));
const { ResistancePrompt, pendingResistances } = await import("../../app/characters/_components/ResistancePrompt");
const { ResistanceChoiceForm, RESISTANCE_RECORDED_ONCE_NOTE, RESISTANCE_NOT_IN_PLAY_NOTE } = await import("../../app/characters/_components/ResistanceChoiceForm");
const { ResistancesPanel } = await import("../../app/characters/_components/sheet/ResistancesPanel");
const { SheetModeContext } = await import("../../app/characters/_components/sheet/SheetPanels");

const ANY = ["SLASHING", "PIERCING", "BLUDGEONING", "FIRE", "ENERGY", "SHOCK", "ELEMENTAL"];
const ref = (id: string) => ({ entityId: `${id}-e`, entityVersionId: `${id}-v`, canonicalKey: `benefit.${id}`, definitionKind: "SKILL_BENEFIT", systemFamily: "SKILL" });
const res = (id: string, over: Partial<ResistanceDto> = {}): ResistanceDto => ({ benefit: ref(id), benefitKey: id.toUpperCase(), choiceKey: "resistance", amount: 1, options: ANY, kind: "CHOSEN", damageType: null, status: "CHOICE_NEEDED", ...over });
const NAMES = { "survival.trained-v": "Survival (Trained)", "survival.expert-v": "Survival (Expert)" };
const view = (resistances: ResistanceDto[], totals: CharacterResistancesDto["totals"] = []): CharacterResistancesDto => ({ character: { id: "c1", name: "Brakka" }, resistances, totals, unmatched: [], appliedInPlay: false, names: NAMES });
const pending = view([res("survival.trained")]);
const fireFrom = (...ids: string[]) => ({ damageType: "FIRE", total: ids.length, sources: ids.map((id) => ({ benefit: ref(id), choiceKey: "resistance", amount: 1 })) });

beforeEach(() => {
  for (const f of Object.values(client)) f.mockReset();
});

describe("RULES-WO2 Resistance prompt after creation and advancement (W2-G06)", () => {
  it("pendingResistances: a view only when a choice is still to make; nothing to choose or an unreadable list continues as before", async () => {
    client.getResistances.mockResolvedValueOnce(pending);
    expect(await pendingResistances("c1")).toBe(pending);
    client.getResistances.mockResolvedValueOnce(view([res("survival.trained", { damageType: "FIRE", status: "APPLIED" })], [fireFrom("survival.trained")]));
    expect(await pendingResistances("c1")).toBeNull();
    client.getResistances.mockResolvedValueOnce(view([]));
    expect(await pendingResistances("c1")).toBeNull();
    client.getResistances.mockRejectedValueOnce(new Error("offline"));
    expect(await pendingResistances("c1")).toBeNull();
  });

  it("lists the pending choice as adding nothing, with plain Damage Type names and nothing chosen; states play does not apply it", () => {
    render(<ResistancePrompt characterId="c1" initial={pending} heading="Choose Resistances" onDone={() => {}} />);
    const row = screen.getByTestId("resist-prompt-pending-survival.trained-v-resistance");
    expect(row.getAttribute("data-applied")).toBe("false");
    expect(row.textContent).toContain("Survival (Trained) Resistance 1 to Slashing, Piercing, Bludgeoning, Fire, Energy, Shock or Elemental — not chosen yet; adds nothing");
    const select = screen.getByTestId("resist-prompt-choice-survival.trained-v-resistance-select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(["Not chosen", "Slashing", "Piercing", "Bludgeoning", "Fire", "Energy", "Shock", "Elemental"]);
    expect(select.value).toBe("");
    expect((screen.getByTestId("resist-prompt-choice-survival.trained-v-resistance-save") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("resist-prompt-not-in-play").textContent).toBe(RESISTANCE_NOT_IN_PLAY_NOTE);
  });

  it("records through the validated route — exact benefit, choice key and one Damage Type — then shows the server's answer", async () => {
    client.recordResistanceChoice.mockResolvedValue(view([]));
    client.getResistances.mockResolvedValue(view([res("survival.trained", { damageType: "SHOCK", status: "APPLIED" })]));
    render(<ResistancePrompt characterId="c1" initial={pending} heading="Choose Resistances" onDone={() => {}} />);
    fireEvent.change(screen.getByTestId("resist-prompt-choice-survival.trained-v-resistance-select"), { target: { value: "SHOCK" } });
    fireEvent.click(screen.getByTestId("resist-prompt-choice-survival.trained-v-resistance-save"));
    await waitFor(() => expect(client.recordResistanceChoice).toHaveBeenCalledWith("c1", { benefit: { entityId: "survival.trained-e", entityVersionId: "survival.trained-v" }, choiceKey: "resistance", damageType: "SHOCK" }));
    expect((await screen.findByTestId("resist-prompt-applied-survival.trained-v-resistance")).textContent).toBe("Survival (Trained) Resistance 1 to Shock (chosen)");
    expect(screen.getByTestId("resist-prompt-continue").textContent).toBe("Continue to the Character");
  });

  it("a refused choice shows the server's reason; continuing never records anything", async () => {
    const { CharacterApiError } = await import("../../app/characters/_lib/character-client");
    client.recordResistanceChoice.mockRejectedValue(new CharacterApiError("CHARACTER.INVALID_RESISTANCE_CHOICE", "This Resistance cannot be chosen: this choice has already been recorded", 422));
    const onDone = vi.fn();
    render(<ResistancePrompt characterId="c1" initial={pending} heading="Choose Resistances" onDone={onDone} />);
    fireEvent.change(screen.getByTestId("resist-prompt-choice-survival.trained-v-resistance-select"), { target: { value: "FIRE" } });
    fireEvent.click(screen.getByTestId("resist-prompt-choice-survival.trained-v-resistance-save"));
    expect((await screen.findByTestId("resist-prompt-choice-survival.trained-v-resistance-error")).textContent).toContain("already been recorded");
    fireEvent.click(screen.getByTestId("resist-prompt-continue"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(client.recordResistanceChoice).toHaveBeenCalledTimes(1);
  });

  it("the one-time restriction is described as not available yet, not as a rule", () => {
    render(<ResistanceChoiceForm characterId="c1" resistance={res("survival.trained")} onSaved={() => {}} />);
    expect(screen.getByTestId("sheet-resist-choice-survival.trained-v-resistance-note").textContent).toContain(RESISTANCE_RECORDED_ONCE_NOTE);
    expect(RESISTANCE_RECORDED_ONCE_NOTE).toMatch(/not available yet/);
    expect(RESISTANCE_RECORDED_ONCE_NOTE).toMatch(/open rules question/);
  });
});

describe("RULES-WO2 sheet Resistances panel (W2-G06)", () => {
  const sheetWith = (resistances: CharacterSheetDto["resistances"]) => ({ identity: { id: "c1" }, names: NAMES, ...(resistances === undefined ? {} : { resistances }) }) as unknown as CharacterSheetDto;
  it("absent when the Release defines no Resistance", () => {
    const { container } = render(<ResistancesPanel sheet={sheetWith(undefined)} onSaved={() => {}} />);
    expect(container.textContent).toBe("");
  });
  it("stacking: the same Damage Type from two benefits shows its total and both sources; play limitation is stated", () => {
    const v = view([res("survival.trained", { damageType: "FIRE", status: "APPLIED" }), res("survival.expert", { damageType: "FIRE", status: "APPLIED" })], [fireFrom("survival.trained", "survival.expert")]);
    render(<ResistancesPanel sheet={sheetWith(v)} onSaved={() => {}} />);
    expect(screen.getByTestId("sheet-resist-total-FIRE-value").textContent).toBe("2");
    expect(screen.getByTestId("sheet-resist-total-FIRE").textContent).toContain("Survival (Trained) (1), Survival (Expert) (1)");
    expect(screen.getByTestId("sheet-resist-not-in-play").textContent).toBe(RESISTANCE_NOT_IN_PLAY_NOTE);
  });
  it("a pending choice adds nothing: no total, shown as not chosen, with the form only in the digital sheet", () => {
    const { rerender } = render(<ResistancesPanel sheet={sheetWith(pending)} onSaved={() => {}} />);
    expect(screen.getByTestId("sheet-resist-none")).toBeTruthy();
    expect(screen.getByTestId("sheet-resist-survival.trained-v-resistance").getAttribute("data-applied")).toBe("false");
    expect(screen.getByTestId("sheet-resist-choice-survival.trained-v-resistance-form")).toBeTruthy();
    rerender(<SheetModeContext.Provider value="print"><ResistancesPanel sheet={sheetWith(pending)} onSaved={() => {}} /></SheetModeContext.Provider>);
    expect(screen.queryByTestId("sheet-resist-choice-survival.trained-v-resistance-form")).toBeNull();
  });
});
