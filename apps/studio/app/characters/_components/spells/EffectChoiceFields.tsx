"use client";

import { useId } from "react";
import type { SpellComponentOptionDto, SpellParametersDto } from "../../_lib/character-client";
import { DAMAGE_AMOUNT_WORDS, RESOLUTION_OUTCOME_WORDS, statWords } from "../../_lib/spell-format";

/** The two resolutions a version-2 Spell Effect may offer, by role (the token comes from the key, never a literal). */
const CHOICES = {
  ATTACK_ROLL: { role: "attack", words: "Attack Roll — the caster rolls against the target", testId: "spell-resolution-attack" },
  SAVING_THROW: { role: "save", words: "Saving Throw — the target resists", testId: "spell-resolution-save" },
} as const;
type Mode = keyof typeof CHOICES;
const modeOf = (v: unknown): Mode | null => (typeof v === "string" && Object.hasOwn(CHOICES, v) ? (v as Mode) : null);

/**
 * RULES-WO2 (Spell Effect version 2) — the construction-time resolution choice in plain words (s838, s842): the player picks
 * an Attack Roll or a Saving Throw for this Spell, and for a Saving Throw which Save the target makes. Both are the Effect's
 * own declared parameters; nothing is chosen by default. The server validates the choice and computes the outcome.
 */
export function EffectChoiceFields({ option, values, names, onChange }: { option: SpellComponentOptionDto; values: SpellParametersDto; names: Record<string, string>; onChange: (next: SpellParametersDto) => void }) {
  const base = useId();
  const choice = option.resolutionChoice;
  if (!choice) return null;
  // RULES-WO2 (checkpoint 18): a Saving Throw Effect whose Save alone is chosen now (no Attack / Save mode choice).
  const saveOnly = choice.parameter === null;
  const chosen: Mode | null = saveOnly ? "SAVING_THROW" : modeOf(values[choice.parameter!]);
  const save = typeof values[choice.savingThrowParameter] === "string" ? (values[choice.savingThrowParameter] as string) : "";
  const pick = (mode: Mode) => {
    if (choice.parameter === null) return;
    const next = { ...values, [choice.parameter]: mode };
    if (CHOICES[mode].role !== "save") delete next[choice.savingThrowParameter];
    onChange(next);
  };
  const outcome = (mode: Mode) => {
    const o = option.damage?.outcomes[mode];
    const [success, failure] = RESOLUTION_OUTCOME_WORDS[mode] ?? ["success", "failure"];
    return o ? `${success.toLowerCase()}: ${DAMAGE_AMOUNT_WORDS[o.SUCCESS] ?? o.SUCCESS}; ${failure.toLowerCase()}: ${DAMAGE_AMOUNT_WORDS[o.FAILURE] ?? o.FAILURE}` : null;
  };
  return (
    <fieldset className="prowess-spell__parameters" data-testid="spell-resolution-choice">
      <legend>How this Spell resolves (chosen now, written on the Spell)</legend>
      {saveOnly ? <p data-testid="spell-resolution-save-only">Saving Throw — the target resists. Choose which Save it makes.</p> : null}
      {saveOnly ? null : <div role="radiogroup" aria-label="How this Spell resolves">
        {(Object.keys(CHOICES) as Mode[]).map((m) => (
          <label key={m} className="prowess-authoring__check">
            <input type="radio" name={`${base}-mode`} checked={chosen === m} onChange={() => pick(m)} data-testid={CHOICES[m].testId} /> {CHOICES[m].words}
            {outcome(m) ? <span className="gov-muted"> ({outcome(m)})</span> : null}
          </label>
        ))}
      </div>}
      {chosen === null ? <p className="gov-muted" data-testid="spell-resolution-pending">Choose one: nothing is assumed.</p> : null}
      {chosen !== null && CHOICES[chosen].role === "save" ? (
        <div className="gov-field">
          <label htmlFor={`${base}-save`}>Saving Throw the target makes</label>
          <select
            id={`${base}-save`}
            value={save}
            onChange={(e) => {
              const next = { ...values };
              if (e.target.value === "") delete next[choice.savingThrowParameter];
              else next[choice.savingThrowParameter] = e.target.value;
              onChange(next);
            }}
            data-testid="spell-resolution-save-stat"
          >
            <option value="">Choose a Saving Throw</option>
            {choice.validSaves.map((s) => (
              <option key={s} value={s}>
                {statWords(s, names)}
              </option>
            ))}
          </select>
          <p className="gov-muted">Pick the Save that matches how the Spell works (for example one a blast can be dodged with).</p>
        </div>
      ) : null}
    </fieldset>
  );
}

/** The Effect's other parameters (the choice parameters are edited by EffectChoiceFields). */
export function withoutChoiceParameters(option: SpellComponentOptionDto): SpellComponentOptionDto["parameters"] {
  const c = option.resolutionChoice;
  const bound = option.durationRoundsParameter; // set by the Rounds Duration (RULES-WO2, checkpoint 18)
  const tier = option.durationTierParameter; // set by the Spell's Duration (RULES-WO2, checkpoint 19)
  return option.parameters.filter((p) => (c ? p.parameter !== c.parameter && p.parameter !== c.savingThrowParameter : true) && p.parameter !== bound && p.parameter !== tier);
}
