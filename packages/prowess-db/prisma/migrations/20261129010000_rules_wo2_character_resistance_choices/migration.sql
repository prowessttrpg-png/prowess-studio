-- RULES-WO2 (W2-G06) — Character Resistance choices. Records the Damage Type a Character chose for a Skill benefit's
-- Resistance ("Gain Resistance 1 to one Damage Type of your choice"): the exact SKILL_BENEFIT Entity + EntityVersion of the
-- Character's own Release, the benefit's choice key, and the chosen governed Damage Type. One row per benefit choice, so
-- each rank's choice is its own (the same Damage Type may be chosen again by another benefit). Recorded once (no update).
-- No existing table or row changes; nothing derived (a Resistance total) is stored.

-- CreateTable
CREATE TABLE "character_resistance_choices" (
    "character_id" UUID NOT NULL,
    "benefit_entity_id" UUID NOT NULL,
    "benefit_entity_version_id" UUID NOT NULL,
    "choice_key" TEXT NOT NULL,
    "damage_type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "character_resistance_choices_pkey" PRIMARY KEY ("character_id","benefit_entity_version_id","choice_key")
);

-- CreateIndex
CREATE INDEX "character_resistance_choices_benefit_entity_version_id_idx" ON "character_resistance_choices"("benefit_entity_version_id");

-- AddForeignKey
ALTER TABLE "character_resistance_choices" ADD CONSTRAINT "character_resistance_choices_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "character_resistance_choices" ADD CONSTRAINT "character_resistance_choices_benefit_fkey" FOREIGN KEY ("benefit_entity_version_id", "benefit_entity_id") REFERENCES "entity_versions"("id", "entity_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Integrity (hand-written; Prisma does not model CHECK constraints or triggers): a choice key is a lower_snake token; the
-- Damage Type is one of the shared DAMAGE_TYPES identities; a recorded choice is not changed (whether a Character may
-- change it later is open question W2-C22 — a temporary restriction, not a ruling).
ALTER TABLE "character_resistance_choices" ADD CONSTRAINT "character_resistance_choices_choice_key_check" CHECK ("choice_key" ~ '^[a-z][a-z0-9_]{0,40}$');
ALTER TABLE "character_resistance_choices" ADD CONSTRAINT "character_resistance_choices_damage_type_check" CHECK ("damage_type" IN ('SLASHING', 'PIERCING', 'BLUDGEONING', 'FIRE', 'ENERGY', 'SHOCK', 'ELEMENTAL'));
CREATE FUNCTION "character_resistance_choices_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'CHARACTER_RESISTANCE_CHOICE_IMMUTABLE: a recorded Resistance choice is not changed';
END;
$$;
CREATE TRIGGER "character_resistance_choices_no_update" BEFORE UPDATE ON "character_resistance_choices" FOR EACH ROW EXECUTE FUNCTION "character_resistance_choices_immutable"();
