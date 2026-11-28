"use client";

import { useContext } from "react";
import type { CharacterSheetDto } from "../../_lib/character-client";
import { PENDING_SAVE_TEXT, SavingThrowChoiceForm, saveOptionWords, signed } from "../SavingThrowChoiceForm";
import { SheetModeContext } from "./SheetPanels";

/**
 * RULES-WO2 (W2-G05): the Character's Skill-benefit Saving Throw bonuses, under the Stats table. A fixed bonus names its
 * Save; a choice lists the Saves the benefit offers and, in the digital sheet, records the one picked (through the shared SavingThrowChoiceForm). The server
 * validates the choice and adds every applied bonus to its Save's total; nothing is calculated here.
 */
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
                <span>{`${signed(b.amount)} ${b.stat} Save${b.options.length > 1 ? " (chosen)" : ""}`}</span>
              ) : (
                <span>{`${signed(b.amount)} to a ${saveOptionWords(b.options)} Save — ${PENDING_SAVE_TEXT}`}</span>
              )}
              {b.stat === null && mode === "digital" && onSaved !== undefined ? <SavingThrowChoiceForm characterId={sheet.identity.id} bonus={b} onSaved={onSaved} /> : null}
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
