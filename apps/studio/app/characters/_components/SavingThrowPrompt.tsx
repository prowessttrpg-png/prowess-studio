"use client";

import { useCallback, useState } from "react";
import { getSavingThrows, type CharacterSavingThrowsDto } from "../_lib/character-client";
import { PENDING_SAVE_TEXT, SavingThrowChoiceForm, saveOptionWords, signed } from "./SavingThrowChoiceForm";

/**
 * RULES-WO2 (W2-G05): shown right after Core Creation is completed and after an advancement is committed, when the
 * Character now has Skill-benefit Saving Throw bonuses to choose. It reads them from the server (the Character's exact
 * Release and GRANTED benefits) and records each choice with the same validated control as the sheet. A choice not made
 * here stays visibly unapplied and can be made later on the sheet. When there is nothing to choose (or the list cannot be
 * read), `onDone` runs at once, so a Release without Saving Throw choices continues exactly as before.
 */
export async function pendingSavingThrows(characterId: string): Promise<CharacterSavingThrowsDto | null> {
  try {
    const view = await getSavingThrows(characterId);
    return view.bonuses.some((b) => b.status === "CHOICE_NEEDED") ? view : null;
  } catch {
    return null; // the sheet lists the same choices
  }
}

export function SavingThrowPrompt({ characterId, initial, heading, onDone }: { characterId: string; initial: CharacterSavingThrowsDto; heading: string; onDone: () => void }) {
  const [view, setView] = useState(initial);
  const reload = useCallback(async () => {
    try { setView(await getSavingThrows(characterId)); } catch { /* keep the last list; the sheet shows the server's */ }
  }, [characterId]);
  const pending = view.bonuses.filter((b) => b.status === "CHOICE_NEEDED");
  const applied = view.bonuses.filter((b) => b.status === "APPLIED");
  return (
    <section className="gov-panel" aria-labelledby="save-prompt-heading" data-testid="save-prompt">
      <h2 id="save-prompt-heading">{heading}</h2>
      <p className="gov-muted">Some of this Character&apos;s Skill benefits add +1 to a Saving Throw you choose. Pick each one below, or later on the Character sheet. A bonus that is not chosen is not applied.</p>
      {pending.length === 0 ? <p className="gov-ok" data-testid="save-prompt-done">Every Saving Throw choice is recorded.</p> : null}
      <ul>
        {pending.map((b) => (
          <li key={`${b.benefit.entityVersionId}-${b.bonusKey}`} data-testid={`save-prompt-pending-${b.benefit.entityVersionId}-${b.bonusKey}`} data-applied="false">
            <strong>{view.names[b.benefit.entityVersionId] ?? b.benefit.canonicalKey}</strong> {`${signed(b.amount)} to a ${saveOptionWords(b.options)} Save — ${PENDING_SAVE_TEXT}`}
            <SavingThrowChoiceForm characterId={characterId} bonus={b} onSaved={() => void reload()} testIdBase="save-prompt-choice" />
          </li>
        ))}
        {applied.map((b) => (
          <li key={`${b.benefit.entityVersionId}-${b.bonusKey}`} data-testid={`save-prompt-applied-${b.benefit.entityVersionId}-${b.bonusKey}`} data-applied="true">
            <strong>{view.names[b.benefit.entityVersionId] ?? b.benefit.canonicalKey}</strong> {`${signed(b.amount)} ${b.stat} Save${b.options.length > 1 ? " (chosen)" : ""}`}
          </li>
        ))}
      </ul>
      <p className="gov-actions">
        <button type="button" className="gov-button gov-button--primary" onClick={onDone} data-testid="save-prompt-continue">
          {pending.length === 0 ? "Continue to the Character" : "Continue — choose the rest later"}
        </button>
      </p>
    </section>
  );
}
