import type { ResistanceChoice } from "@prowess/game";
import { prisma } from "../client.js";

/**
 * Character Resistance choices (RULES-WO2, W2-G06) — the only module that reads or writes `character_resistance_choices`.
 * It stores the CHOICE only (the exact Skill benefit, its choice key and the chosen Damage Type), records it once and
 * never writes the Character row or any other Character state.
 */
export async function selectResistanceChoices(characterId: string): Promise<ResistanceChoice[]> {
  const rows = await prisma.characterResistanceChoice.findMany({ where: { characterId }, orderBy: [{ benefitEntityVersionId: "asc" }, { choiceKey: "asc" }] });
  return rows.map((r) => ({ benefit: { entityId: r.benefitEntityId, entityVersionId: r.benefitEntityVersionId }, choiceKey: r.choiceKey, damageType: r.damageType as ResistanceChoice["damageType"] }));
}

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";

/** Records one choice. "exists" when this benefit's Resistance was already chosen for this Character (nothing changes). */
export async function insertResistanceChoice(characterId: string, choice: ResistanceChoice): Promise<"ok" | "exists"> {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "characters" WHERE "id" = ${characterId}::uuid FOR UPDATE`;
      await tx.characterResistanceChoice.create({ data: { characterId, benefitEntityId: choice.benefit.entityId, benefitEntityVersionId: choice.benefit.entityVersionId, choiceKey: choice.choiceKey, damageType: choice.damageType } });
    });
    return "ok";
  } catch (e) {
    if (isUniqueViolation(e)) return "exists";
    throw e;
  }
}
