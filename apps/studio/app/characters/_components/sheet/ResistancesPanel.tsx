"use client";

import { useContext } from "react";
import type { CharacterSheetDto } from "../../_lib/character-client";
import { PENDING_RESISTANCE_TEXT, RESISTANCE_NOT_IN_PLAY_NOTE, ResistanceChoiceForm, damageTypeLabel, damageTypeWords } from "../ResistanceChoiceForm";
import { SheetModeContext, SheetSection } from "./SheetPanels";
import { ShieldIcon } from "./SheetIcons";

/**
 * RULES-WO2 (W2-G06): the Character's Resistances — the total per Damage Type with its sources, then each Skill-benefit
 * Resistance (fixed, chosen, or still to choose, with the shared ResistanceChoiceForm in the digital sheet). Totals are the
 * server's. This is display only: play does not reduce damage by Resistance yet, and the panel says so. Absent when the
 * Release defines no Resistance.
 */
export function ResistancesPanel({ sheet, onSaved }: { sheet: CharacterSheetDto; onSaved?: () => void }) {
  const mode = useContext(SheetModeContext);
  const data = sheet.resistances;
  if (data === undefined || (data.resistances.length === 0 && data.unmatched.length === 0)) return null;
  const name = (r: { benefit: { entityVersionId: string; canonicalKey: string } }) => sheet.names[r.benefit.entityVersionId] ?? r.benefit.canonicalKey;
  return (
    <SheetSection id="resistances" title="Resistances" icon={<ShieldIcon />} testId="sheet-resistances">
      {data.totals.length === 0 ? (
        <p className="sheet-muted" data-testid="sheet-resist-none">No Resistance applies yet.</p>
      ) : (
        <table className="sheet-table">
          <caption className="sheet-sr">Resistance per Damage Type and its sources</caption>
          <thead>
            <tr>
              <th scope="col">Damage Type</th>
              <th scope="col">Resistance</th>
              <th scope="col">From</th>
            </tr>
          </thead>
          <tbody>
            {data.totals.map((t) => (
              <tr key={t.damageType} data-testid={`sheet-resist-total-${t.damageType}`}>
                <th scope="row">{damageTypeLabel(t.damageType)}</th>
                <td data-testid={`sheet-resist-total-${t.damageType}-value`}>{t.total}</td>
                <td>{t.sources.map((s) => `${name(s)} (${s.amount})`).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <ul>
        {data.resistances.map((r) => {
          const key = `${r.benefit.entityVersionId}-${r.choiceKey}`;
          return (
            <li key={key} data-testid={`sheet-resist-${key}`} data-applied={r.damageType === null ? "false" : "true"}>
              <strong>{name(r)}</strong>{" "}
              {r.damageType !== null ? (
                <span>{`Resistance ${r.amount} to ${damageTypeLabel(r.damageType)}${r.options.length > 1 ? " (chosen)" : ""}`}</span>
              ) : (
                <span>{`Resistance ${r.amount} to ${damageTypeWords(r.options)} — ${PENDING_RESISTANCE_TEXT}`}</span>
              )}
              {r.damageType === null && mode === "digital" && onSaved !== undefined ? <ResistanceChoiceForm characterId={sheet.identity.id} resistance={r} onSaved={onSaved} /> : null}
            </li>
          );
        })}
      </ul>
      {data.unmatched.length > 0 ? (
        <p className="sheet-error" data-testid="sheet-resist-unmatched">
          {data.unmatched.length === 1 ? "One recorded choice does not apply" : `${data.unmatched.length} recorded choices do not apply`}: {data.unmatched.map((u) => u.reason).join("; ")}
        </p>
      ) : null}
      <p className="sheet-muted" data-testid="sheet-resist-not-in-play">{RESISTANCE_NOT_IN_PLAY_NOTE}</p>
    </SheetSection>
  );
}
