"use client";

import type { SignatureCapacityDto } from "../_lib/character-client";

/**
 * RULES-WO2 (W2-G14): Signature capacity in plain words — the total, what each slot accepts and where it comes from, and
 * what is free now. The server allocates finalized Abilities to slots automatically (Spell-only or Maneuver-only first,
 * then Spell-or-Maneuver, then shared); nothing is chosen or calculated here. A Release without Skill-benefit slots keeps
 * its earlier one-line display (this component renders nothing for it).
 */
export const SCOPE_LABELS: Readonly<Record<string, string>> = { SPELL_ONLY: "Spell-only", MANEUVER_ONLY: "Maneuver-only", FLEXIBLE: "Spell-or-Maneuver", SHARED: "shared" };
export const hasSkillSlots = (s: SignatureCapacityDto | undefined | null): boolean => (s?.skillSlots?.length ?? 0) > 0;
export const AUTOMATIC_NOTE = "Finalized Abilities are placed in slots automatically; drafts use none.";

export function signatureFreeWords(s: SignatureCapacityDto): string {
  const free = (s.byScope ?? []).filter((x) => x.free > 0).map((x) => `${x.free} ${SCOPE_LABELS[x.scope] ?? x.scope}`);
  return free.length === 0 ? "No slot is free." : `Free now: ${free.join(", ")}.`;
}

export function SignatureCapacitySummary({ signature, testId = "signature-capacity" }: { signature: SignatureCapacityDto; testId?: string }) {
  if (!hasSkillSlots(signature)) return null;
  return (
    <div className="prowess-signature-capacity" data-testid={testId}>
      <p data-testid={`${testId}-total`}>
        Signature slots: <strong>{signature.used}</strong> of {signature.total ?? "—"} used.
      </p>
      <ul data-testid={`${testId}-slots`}>
        <li data-testid={`${testId}-shared`}>{`${signature.capacity ?? "—"} shared (a Spell or a Maneuver) — this Release's Signature capacity`}</li>
        {(signature.skillSlots ?? []).map((x) => (
          <li key={`${x.benefit.entityVersionId}-${x.slotKey}`} data-testid={`${testId}-slot-${x.scope}`}>
            {`${x.amount} ${SCOPE_LABELS[x.scope] ?? x.scope} — from ${x.name ?? x.benefit.canonicalKey}`}
          </li>
        ))}
      </ul>
      <p data-testid={`${testId}-free`}>
        {signatureFreeWords(signature)} <span className="gov-muted">{AUTOMATIC_NOTE}</span>
      </p>
      {signature.overCapacity === true ? <p className="gov-error" data-testid={`${testId}-over`}>More finalized Abilities than slots: retire one before finalizing another.</p> : null}
    </div>
  );
}

/** How the candidate under construction would use capacity (from the server's construction result). */
export function candidateSlotWords(slotUse: string, skillSlot: { benefit: { entityVersionId: string; canonicalKey: string }; slotKey: string } | null | undefined, names: Readonly<Record<string, string>>, signature: SignatureCapacityDto): string | null {
  if (!hasSkillSlots(signature)) return null;
  if (slotUse === "SKILL_SLOT" && skillSlot) {
    const slot = (signature.skillSlots ?? []).find((x) => x.benefit.entityVersionId === skillSlot.benefit.entityVersionId && x.slotKey === skillSlot.slotKey);
    return `Finalizing would use the ${SCOPE_LABELS[slot?.scope ?? ""] ?? "Skill"} slot from ${slot?.name ?? names[skillSlot.benefit.entityVersionId] ?? skillSlot.benefit.canonicalKey}.`;
  }
  return "Finalizing would use a shared slot.";
}
