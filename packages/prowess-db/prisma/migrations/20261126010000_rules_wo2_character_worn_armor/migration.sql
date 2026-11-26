-- RULES-WO2 (W2-G10) — Character worn armor. Adds the Character's worn-armor CHOICE: an exact ARMOR Entity +
-- EntityVersion pair of its own Release, or none. No existing table or row changes; nothing derived (Armor, Dodge cap,
-- Movement penalty, Stealth) is stored.

-- CreateTable
CREATE TABLE "character_worn_armor" (
    "character_id" UUID NOT NULL,
    "armor_entity_id" UUID,
    "armor_entity_version_id" UUID,
    "lock_version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "character_worn_armor_pkey" PRIMARY KEY ("character_id")
);

-- CreateIndex
CREATE INDEX "character_worn_armor_armor_entity_version_id_idx" ON "character_worn_armor"("armor_entity_version_id");

-- AddForeignKey
ALTER TABLE "character_worn_armor" ADD CONSTRAINT "character_worn_armor_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "character_worn_armor" ADD CONSTRAINT "character_worn_armor_armor_fkey" FOREIGN KEY ("armor_entity_version_id", "armor_entity_id") REFERENCES "entity_versions"("id", "entity_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Integrity (hand-written; Prisma does not model CHECK constraints): no armor or an exact pair; the lock version starts at 1.
ALTER TABLE "character_worn_armor" ADD CONSTRAINT "character_worn_armor_pair_check" CHECK (("armor_entity_id" IS NULL) = ("armor_entity_version_id" IS NULL));
ALTER TABLE "character_worn_armor" ADD CONSTRAINT "character_worn_armor_lock_version_check" CHECK ("lock_version" >= 1);
