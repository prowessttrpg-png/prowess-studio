"use client";

import { useCallback, useState } from "react";
import { getResistances, type CharacterResistancesDto } from "../_lib/character-client";
import { PENDING_RESISTANCE_TEXT, RESISTANCE_NOT_IN_PLAY_NOTE, ResistanceChoiceForm, damageTypeLabel, damageTypeWords } from "./ResistanceChoiceForm";

/**
 * RULES-WO2 (W2-G06): shown right after Core Creation is completed and after an advancement is committed (after any
 * Saving Throw prompt), when the Character now has Skill-benefit Resistances to choose. It reads them from the server and
 * records each choice with the same validated control as the sheet. A choice not made here adds nothing and can be made
 * later on the sheet. When there is nothing to choose (or the list cannot be read), the wizard continues as before.
 */
export async function pendingResistances(characterId: string): Promise<CharacterResistancesDto | null> {
  try {
    const view = await getResistances(characterId);
    return view.resistances.some((r) => r.status === "CHOICE_NEEDED") ? view : null;
  } catch {
    return null; // the sheet lists the same choices
  }
}

export function ResistancePrompt({ characterId, initial, heading, onDone }: { characterId: string; initial: CharacterResistancesDto; heading: string; onDone: () => void }) {
  const [view, setView] = useState(initial);
  const reload = useCallback(async () => {
    try { setView(await getResistances(characterId)); } catch { /* keep the last list; the sheet shows the server's */ }
  }, [characterId]);
  const pending = view.resistances.filter((r) => r.status === "CHOICE_NEEDED");
  const applied = view.resistances.filter((r) => r.status === "APPLIED");
  return (
    <section className="gov-panel" aria-labelledby="resist-prompt-heading" data-testid="resist-prompt">
      <h2 id="resist-prompt-heading">{heading}</h2>
      <p className="gov-muted">Some of this Character&apos;s Skill benefits give Resistance to a Damage Type you choose. Each benefit has its own choice: choosing the same Damage Type again adds to it, choosing another spreads it. Pick each one below, or later on the Character sheet. A Resistance that is not chosen adds nothing.</p>
      <p className="gov-muted" data-testid="resist-prompt-not-in-play">{RESISTANCE_NOT_IN_PLAY_NOTE}</p>
      {pending.length === 0 ? <p className="gov-ok" data-testid="resist-prompt-done">Every Resistance choice is recorded.</p> : null}
      <ul>
        {pending.map((r) => (
          <li key={`${r.benefit.entityVersionId}-${r.choiceKey}`} data-testid={`resist-prompt-pending-${r.benefit.entityVersionId}-${r.choiceKey}`} data-applied="false">
            <strong>{view.names[r.benefit.entityVersionId] ?? r.benefit.canonicalKey}</strong> {`Resistance ${r.amount} to ${damageTypeWords(r.options)} — ${PENDING_RESISTANCE_TEXT}`}
            <ResistanceChoiceForm characterId={characterId} resistance={r} onSaved={() => void reload()} testIdBase="resist-prompt-choice" />
          </li>
        ))}
        {applied.map((r) => (
          <li key={`${r.benefit.entityVersionId}-${r.choiceKey}`} data-testid={`resist-prompt-applied-${r.benefit.entityVersionId}-${r.choiceKey}`} data-applied="true">
            <strong>{view.names[r.benefit.entityVersionId] ?? r.benefit.canonicalKey}</strong> {`Resistance ${r.amount} to ${damageTypeLabel(r.damageType ?? "")}${r.options.length > 1 ? " (chosen)" : ""}`}
          </li>
        ))}
      </ul>
      <p className="gov-actions">
        <button type="button" className="gov-button gov-button--primary" onClick={onDone} data-testid="resist-prompt-continue">
          {pending.length === 0 ? "Continue to the Character" : "Continue — choose the rest later"}
        </button>
      </p>
    </section>
  );
}
