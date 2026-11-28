"use client";

import { useContext, useState } from "react";
import { CharacterApiError, recordSavingThrowChoice, type CharacterSheetDto, type SavingThrowBonusDto } from "../../_lib/character-client";
import { SheetModeContext } from "./SheetPanels";

/**
 * RULES-WO2 (W2-G05): the Character's Skill-benefit Saving Throw bonuses, under the Stats table. A fixed bonus names its
 * Save; a choice lists the Saves the benefit offers and, in the digital sheet, records the one picked (once). The server
 * validates the choice and adds every applied bonus to its Save's total; nothing is calculated here.
 */
const sign = (n: number) => (n >= 0 ? `+${n}` : String(n));
const optionWords = (options: readonly string[]) => (options.length <= 1 ? options.join("") : `${options.slice(0, -1).join(", ")} or ${options.at(-1)}`);

function ChoiceForm({ sheet, bonus, onSaved }: { sheet: CharacterSheetDto; bonus: SavingThrowBonusDto; onSaved: () => void }) {
  const [stat, setStat] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const testId = `sheet-save-choice-${bonus.benefit.entityVersionId}-${bonus.bonusKey}`;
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
          await recordSavingThrowChoice(sheet.identity.id, { benefit: { entityId: bonus.benefit.entityId, entityVersionId: bonus.benefit.entityVersionId }, bonusKey: bonus.bonusKey, stat });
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
      <span className="sheet-muted"> Recorded once.</span>
      {message !== null ? (
        <p className="sheet-error" role="alert" data-testid={`${testId}-error`}>
          {message}
        </p>
      ) : null}
    </form>
  );
}

export function SavingThrowChoices({ sheet, onSaved }: { sheet: CharacterSheetDto; onSaved?: () => void }) {
  const mode = useContext(SheetModeContext);
  const data = sheet.mechanics.savingThrowBonuses;
  if (data === undefined || (data.bonuses.length === 0 && data.unmatched.length === 0)) return null;
  return (
    <div className="sheet-save-bonuses" data-testid="sheet-save-bonuses">
      <p className="sheet-muted">Saving Throw bonuses from Skills</p>
      <ul>
        {data.bonuses.map((b) => {
          const name = sheet.names[b.benefit.entityVersionId] ?? b.benefit.canonicalKey;
          const key = `${b.benefit.entityVersionId}-${b.bonusKey}`;
          return (
            <li key={key} data-testid={`sheet-save-bonus-${key}`} data-applied={b.stat === null ? "false" : "true"}>
              <strong>{name}</strong>{" "}
              {b.stat !== null ? (
                <span>{`${sign(b.amount)} ${b.stat} Save${b.options.length > 1 ? " (chosen)" : ""}`}</span>
              ) : (
                <span>{`${sign(b.amount)} to a ${optionWords(b.options)} Save — not chosen yet; not applied`}</span>
              )}
              {b.stat === null && mode === "digital" && onSaved !== undefined ? <ChoiceForm sheet={sheet} bonus={b} onSaved={onSaved} /> : null}
            </li>
          );
        })}
      </ul>
      {data.unmatched.length > 0 ? (
        <p className="sheet-error" data-testid="sheet-save-bonus-unmatched">
          {data.unmatched.length === 1 ? "One recorded choice does not apply" : `${data.unmatched.length} recorded choices do not apply`}: {data.unmatched.map((u) => u.reason).join("; ")}
        </p>
      ) : null}
    </div>
  );
}
