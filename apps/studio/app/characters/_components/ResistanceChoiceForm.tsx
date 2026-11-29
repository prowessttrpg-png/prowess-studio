"use client";

import { formatEnumLabel } from "@prowess/ui";
import { useState } from "react";
import { CharacterApiError, recordResistanceChoice, type ResistanceDto } from "../_lib/character-client";

/**
 * RULES-WO2 (W2-G06): the ONE guided control that records a Skill-benefit Resistance choice — used by the sheet, the end
 * of Core Creation and the end of an advancement. It lists only the Damage Types the benefit offers (plain names of the
 * governed identities), chooses nothing by default and sends the choice to the server's validated route; every total
 * stays the server's. A recorded choice cannot be changed in this version: whether it may change is open question
 * W2-C22, not a rule of the game.
 */
export const damageTypeLabel = (t: string) => formatEnumLabel(t);
export const damageTypeWords = (options: readonly string[]) => {
  const words = options.map(damageTypeLabel);
  return words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)}`;
};
export const PENDING_RESISTANCE_TEXT = "not chosen yet; adds nothing";
export const RESISTANCE_RECORDED_ONCE_NOTE = "Changing a recorded choice is not available yet — whether it may change is an open rules question.";
export const RESISTANCE_NOT_IN_PLAY_NOTE = "Shown for reference: play does not yet reduce damage by Resistance.";

export function ResistanceChoiceForm({ characterId, resistance, onSaved, testIdBase = "sheet-resist-choice" }: { characterId: string; resistance: ResistanceDto; onSaved: () => void; testIdBase?: string }) {
  const [damageType, setDamageType] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const testId = `${testIdBase}-${resistance.benefit.entityVersionId}-${resistance.choiceKey}`;
  return (
    <form
      className="sheet-loadout sheet-digital-only"
      data-testid={`${testId}-form`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (damageType === "") return;
        setBusy(true);
        setMessage(null);
        try {
          await recordResistanceChoice(characterId, { benefit: { entityId: resistance.benefit.entityId, entityVersionId: resistance.benefit.entityVersionId }, choiceKey: resistance.choiceKey, damageType });
          onSaved();
        } catch (err) {
          setMessage(err instanceof CharacterApiError ? err.message : "Could not record the choice.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        <span>Choose the Damage Type</span>
        <select data-testid={`${testId}-select`} value={damageType} onChange={(e) => setDamageType(e.target.value)}>
          <option value="">Not chosen</option>
          {resistance.options.map((o) => (
            <option key={o} value={o}>
              {damageTypeLabel(o)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="sheet-button" disabled={busy || damageType === ""} data-testid={`${testId}-save`}>
        {busy ? "Saving…" : "Record choice"}
      </button>
      <span className="sheet-muted" data-testid={`${testId}-note`}> {RESISTANCE_RECORDED_ONCE_NOTE}</span>
      {message !== null ? (
        <p className="sheet-error" role="alert" data-testid={`${testId}-error`}>
          {message}
        </p>
      ) : null}
    </form>
  );
}
