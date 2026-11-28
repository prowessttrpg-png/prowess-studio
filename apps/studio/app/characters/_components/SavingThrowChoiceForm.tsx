"use client";

import { useState } from "react";
import { CharacterApiError, recordSavingThrowChoice, type SavingThrowBonusDto } from "../_lib/character-client";

/**
 * RULES-WO2 (W2-G05): the ONE guided control that records a Skill-benefit Saving Throw choice — used by the sheet, the
 * end of Core Creation and the end of an advancement. It lists only the Saves the benefit offers, chooses nothing by
 * default and sends the choice to the server's validated route; every Save's total stays the server's. A recorded
 * choice cannot be changed in this version: that is a temporary restriction while open question W2-C20 is decided, not
 * a rule of the game.
 */
export const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));
export const saveOptionWords = (options: readonly string[]) => (options.length <= 1 ? options.join("") : `${options.slice(0, -1).join(", ")} or ${options.at(-1)}`);
export const PENDING_SAVE_TEXT = "not chosen yet; not applied";
export const RECORDED_ONCE_NOTE = "Changing a recorded choice is not available yet — whether it may change is an open rules question.";

export function SavingThrowChoiceForm({ characterId, bonus, onSaved, testIdBase = "sheet-save-choice" }: { characterId: string; bonus: SavingThrowBonusDto; onSaved: () => void; testIdBase?: string }) {
  const [stat, setStat] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const testId = `${testIdBase}-${bonus.benefit.entityVersionId}-${bonus.bonusKey}`;
  return (
    <form
      className="sheet-loadout sheet-digital-only"
      data-testid={`${testId}-form`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (stat === "") return;
        setBusy(true);
        setMessage(null);
        try {
          await recordSavingThrowChoice(characterId, { benefit: { entityId: bonus.benefit.entityId, entityVersionId: bonus.benefit.entityVersionId }, bonusKey: bonus.bonusKey, stat });
          onSaved();
        } catch (err) {
          setMessage(err instanceof CharacterApiError ? err.message : "Could not record the choice.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <span>Choose the Save</span>
        <select data-testid={`${testId}-select`} value={stat} onChange={(e) => setStat(e.target.value)}>
          <option value="">Not chosen</option>
          {bonus.options.map((o) => (
            <option key={o} value={o}>
              {`${o} Save`}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="sheet-button" disabled={busy || stat === ""} data-testid={`${testId}-save`}>
        {busy ? "Saving…" : "Record choice"}
      </button>
      <span className="sheet-muted" data-testid={`${testId}-note`}> {RECORDED_ONCE_NOTE}</span>
      {message !== null ? (
        <p className="sheet-error" role="alert" data-testid={`${testId}-error`}>
          {message}
        </p>
      ) : null}
    </form>
  );
}
