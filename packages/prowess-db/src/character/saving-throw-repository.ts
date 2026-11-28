import type { SavingThrowChoice } from "@prowess/game";
import { prisma } from "../client.js";

/**
 * Character Saving Throw choices (RULES-WO2, W2-G05) — the only module that reads or writes
 * `character_saving_throw_choices`. It stores the CHOICE only (the exact Skill benefit, its bonus key and the chosen
 * Stat), records it once and never writes the Character row or any other Character state.
 */
export async function selectSavingThrowChoices(characterId: string): Promise<SavingThrowChoice[]> {
  const rows = await prisma.characterSavingThrowChoice.findMany({ where: { characterId }, orderBy: [{ benefitEntityVersionId: "asc" }, { bonusKey: "asc" }] });
  return rows.map((r) => ({ benefit: { entityId: r.benefitEntityId, entityVersionId: r.benefitEntityVersionId }, bonusKey: r.bonusKey, stat: r.stat as SavingThrowChoice["stat"] }));
}

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";

/** Records one choice. "exists" when the same benefit bonus was already chosen for this Character (nothing is changed). */
export async function insertSavingThrowChoice(characterId: string, choice: SavingThrowChoice): Promise<"ok" | "exists"> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "characters" WHERE "id" = ${characterId}::uuid FOR UPDATE`;
      await tx.characterSavingThrowChoice.create({ data: { characterId, benefitEntityId: choice.benefit.entityId, benefitEntityVersionId: choice.benefit.entityVersionId, bonusKey: choice.bonusKey, stat: choice.stat } });
    });
    return "ok";
  } catch (e) {
    if (isUniqueViolation(e)) return "exists";
    throw e;
  }
}
