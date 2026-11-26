import { prisma } from "../client.js";

/**
 * Character worn-armor persistence (RULES-WO2, W2-G10) — the only module that reads or writes `character_worn_armor`. It
 * stores the CHOICE only (the exact ARMOR Entity + EntityVersion, or none) and never writes the Character row or any
 * other Character state. Every write is an atomic compare-and-set on lockVersion; `expected = 0` means "no row yet".
 */
export interface StoredWornArmor {
  readonly armor: { readonly entityId: string; readonly entityVersionId: string } | null;
  readonly lockVersion: number;
}

export type WornArmorWriteOutcome = { readonly outcome: "ok"; readonly version: number } | { readonly outcome: "stale"; readonly current: number };

/** The Character's stored worn-armor choice, or null when none was ever saved. */
export async function selectWornArmor(characterId: string): Promise<StoredWornArmor | null> {
  const row = await prisma.characterWornArmor.findUnique({ where: { characterId } });
  if (row === null) return null;
  const armor = row.armorEntityId === null || row.armorEntityVersionId === null ? null : { entityId: row.armorEntityId, entityVersionId: row.armorEntityVersionId };
  return { armor, lockVersion: row.lockVersion };
}

class Stale extends Error {
  constructor(readonly current: number) {
    super("stale");
  }
}
const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2002";

/** Writes the worn-armor choice with a compare-and-set on `expected` (0 = create). */
export async function writeWornArmor(characterId: string, expected: number, armor: StoredWornArmor["armor"]): Promise<WornArmorWriteOutcome> {
  const read = async () => (await prisma.characterWornArmor.findUnique({ where: { characterId }, select: { lockVersion: true } }))?.lockVersion ?? 0;
  const data = { armorEntityId: armor?.entityId ?? null, armorEntityVersionId: armor?.entityVersionId ?? null };
  try {
    const version = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "characters" WHERE "id" = ${characterId}::uuid FOR UPDATE`;
      if (expected === 0) {
        await tx.characterWornArmor.create({ data: { characterId, ...data } });
        return 1;
      }
      const next = expected + 1;
      const claimed = await tx.characterWornArmor.updateMany({ where: { characterId, lockVersion: expected }, data: { ...data, lockVersion: next, updatedAt: new Date() } });
      if (claimed.count !== 1) throw new Stale((await tx.characterWornArmor.findUnique({ where: { characterId }, select: { lockVersion: true } }))?.lockVersion ?? 0);
      return next;
    });
    return { outcome: "ok", version };
  } catch (e) {
    if (e instanceof Stale) return { outcome: "stale", current: e.current };
    if (isUniqueViolation(e)) return { outcome: "stale", current: await read() };
    throw e;
  }
}
