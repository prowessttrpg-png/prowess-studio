import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterSavingThrowsDto, SavingThrowBonusDto } from "../../app/characters/_lib/character-client";

/**
 * RULES-WO2 (W2-G05) — the Saving Throw choices asked for at the end of Core Creation and of an advancement. The Character
 * API client is mocked: these tests prove PRESENTATION and wiring — the prompt lists only what the server says is still to
 * choose, shows it as not applied, records a choice through the SAME validated route as the sheet (one exact benefit, its
 * bonus key and one offered Save; nothing else), re-reads the server, and continuing never records anything. With nothing
 * to choose — or when the list cannot be read — the flow continues exactly as before.
 */
const client = vi.hoisted(() => ({ getSavingThrows: vi.fn(), recordSavingThrowChoice: vi.fn() }));
vi.mock("../../app/characters/_lib/character-client", async (importActual) => ({ ...(await importActual<object>()), ...client }));
const { SavingThrowPrompt, pendingSavingThrows } = await import("../../app/characters/_components/SavingThrowPrompt");
const { SavingThrowChoiceForm, RECORDED_ONCE_NOTE } = await import("../../app/characters/_components/SavingThrowChoiceForm");

const ref = (id: string) => ({ entityId: `${id}-e`, entityVersionId: `${id}-v`, canonicalKey: `benefit.${id}`, definitionKind: "SKILL_BENEFIT", systemFamily: "SKILL" });
const bonus = (id: string, over: Partial<SavingThrowBonusDto> = {}): SavingThrowBonusDto => ({ benefit: ref(id), benefitKey: id.toUpperCase(), bonusKey: "save", amount: 1, options: ["STR", "AGI", "CON"], kind: "CHOSEN", stat: null, status: "CHOICE_NEEDED", ...over });
const view = (bonuses: SavingThrowBonusDto[]): CharacterSavingThrowsDto => ({ character: { id: "c1", name: "Brakka" }, bonuses, unmatched: [], names: { "athletics.trained-v": "Athletics (Trained)", "awareness.trained-v": "Awareness (Trained)" } });
const pending = view([bonus("athletics.trained"), bonus("awareness.trained", { options: ["PER"], kind: "FIXED", stat: "PER", status: "APPLIED", bonusKey: "perception_save" })]);

beforeEach(() => {
  for (const f of Object.values(client)) f.mockReset();
});

describe("RULES-WO2 Saving Throw choices after creation and advancement (W2-G05)", () => {
  it("pendingSavingThrows: a view only when a choice is still to make; nothing to choose or an unreadable list continues as before", async () => {
    client.getSavingThrows.mockResolvedValueOnce(pending);
    expect(await pendingSavingThrows("c1")).toBe(pending);
    client.getSavingThrows.mockResolvedValueOnce(view([bonus("awareness.trained", { options: ["PER"], kind: "FIXED", stat: "PER", status: "APPLIED" })]));
    expect(await pendingSavingThrows("c1")).toBeNull();
    client.getSavingThrows.mockResolvedValueOnce(view([]));
    expect(await pendingSavingThrows("c1")).toBeNull();
    client.getSavingThrows.mockRejectedValueOnce(new Error("offline"));
    expect(await pendingSavingThrows("c1")).toBeNull();
  });

  it("lists the pending choice as not applied, with only the benefit's Saves; the fixed bonus is shown applied", () => {
    render(<SavingThrowPrompt characterId="c1" initial={pending} heading="Choose Saving Throw bonuses" onDone={() => {}} />);
    const row = screen.getByTestId("save-prompt-pending-athletics.trained-v-save");
    expect(row.getAttribute("data-applied")).toBe("false");
    expect(row.textContent).toContain("Athletics (Trained) +1 to a STR, AGI or CON Save — not chosen yet; not applied");
    const select = screen.getByTestId("save-prompt-choice-athletics.trained-v-save-select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(["Not chosen", "STR Save", "AGI Save", "CON Save"]);
    expect(select.value).toBe(""); // nothing is chosen by default
    expect((screen.getByTestId("save-prompt-choice-athletics.trained-v-save-save") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("save-prompt-applied-awareness.trained-v-perception_save").textContent).toBe("Awareness (Trained) +1 PER Save");
    expect(screen.getByTestId("save-prompt-continue").textContent).toBe("Continue — choose the rest later");
  });

  it("records through the sheet's route — the exact benefit, its bonus key and one Save — then shows the server's answer", async () => {
    client.recordSavingThrowChoice.mockResolvedValue({ bonuses: [] });
    client.getSavingThrows.mockResolvedValue(view([bonus("athletics.trained", { stat: "AGI", status: "APPLIED" })]));
    render(<SavingThrowPrompt characterId="c1" initial={pending} heading="Choose Saving Throw bonuses" onDone={() => {}} />);
    fireEvent.change(screen.getByTestId("save-prompt-choice-athletics.trained-v-save-select"), { target: { value: "AGI" } });
    fireEvent.click(screen.getByTestId("save-prompt-choice-athletics.trained-v-save-save"));
    await waitFor(() => expect(client.recordSavingThrowChoice).toHaveBeenCalledWith("c1", { benefit: { entityId: "athletics.trained-e", entityVersionId: "athletics.trained-v" }, bonusKey: "save", stat: "AGI" }));
    expect(await screen.findByTestId("save-prompt-applied-athletics.trained-v-save")).toBeTruthy();
    expect(screen.getByTestId("save-prompt-applied-athletics.trained-v-save").textContent).toBe("Athletics (Trained) +1 AGI Save (chosen)");
    expect(screen.getByTestId("save-prompt-done")).toBeTruthy();
    expect(screen.getByTestId("save-prompt-continue").textContent).toBe("Continue to the Character");
  });

  it("a refused choice shows the server's reason and records nothing else; continuing never records anything", async () => {
    const { CharacterApiError } = await import("../../app/characters/_lib/character-client");
    client.recordSavingThrowChoice.mockRejectedValue(new CharacterApiError("CHARACTER.INVALID_SAVING_THROW_CHOICE", "This Save cannot be chosen: this choice has already been recorded", 422));
    const onDone = vi.fn();
    render(<SavingThrowPrompt characterId="c1" initial={pending} heading="Choose Saving Throw bonuses" onDone={onDone} />);
    fireEvent.change(screen.getByTestId("save-prompt-choice-athletics.trained-v-save-select"), { target: { value: "CON" } });
    fireEvent.click(screen.getByTestId("save-prompt-choice-athletics.trained-v-save-save"));
    expect((await screen.findByTestId("save-prompt-choice-athletics.trained-v-save-error")).textContent).toContain("already been recorded");
    fireEvent.click(screen.getByTestId("save-prompt-continue"));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(client.recordSavingThrowChoice).toHaveBeenCalledTimes(1);
  });

  it("the one-time restriction is described as not available yet, not as a rule", () => {
    render(<SavingThrowChoiceForm characterId="c1" bonus={bonus("athletics.trained")} onSaved={() => {}} />);
    expect(screen.getByTestId("sheet-save-choice-athletics.trained-v-save-note").textContent).toContain(RECORDED_ONCE_NOTE);
    expect(RECORDED_ONCE_NOTE).toMatch(/not available yet/);
    expect(RECORDED_ONCE_NOTE).toMatch(/open rules question/);
  });
});
