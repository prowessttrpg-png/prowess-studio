-- RULES-WO2 (W2-G05) — Character Saving Throw choices. Records the Save a Character chose for a Skill benefit's
-- Saving Throw bonus ("choose +1 to a Strength, Constitution or Agility Save"): the exact SKILL_BENEFIT Entity +
-- EntityVersion of the Character's own Release, the benefit's bonus key, and the chosen Stat. Recorded once (no update).
-- No existing table or row changes; nothing derived (a Save's total) is stored.

-- CreateTable
CREATE TABLE "character_saving_throw_choices" (
    "character_id" UUID NOT NULL,
    "benefit_entity_id" UUID NOT NULL,
    "benefit_entity_version_id" UUID NOT NULL,
    "bonus_key" TEXT NOT NULL,
    "stat" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "character_saving_throw_choices_pkey" PRIMARY KEY ("character_id","benefit_entity_version_id","bonus_key")
);

-- CreateIndex
CREATE INDEX "character_saving_throw_choices_benefit_entity_version_id_idx" ON "character_saving_throw_choices"("benefit_entity_version_id");

-- AddForeignKey
ALTER TABLE "character_saving_throw_choices" ADD CONSTRAINT "character_saving_throw_choices_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "characters"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "character_saving_throw_choices" ADD CONSTRAINT "character_saving_throw_choices_benefit_fkey" FOREIGN KEY ("benefit_entity_version_id", "benefit_entity_id") REFERENCES "entity_versions"("id", "entity_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Integrity (hand-written; Prisma does not model CHECK constraints or triggers): a bonus key is a lower_snake token; a
-- recorded choice is never changed (open question W2-C20 decides whether a Character may change it later).
ALTER TABLE "character_saving_throw_choices" ADD CONSTRAINT "character_saving_throw_choices_bonus_key_check" CHECK ("bonus_key" ~ '^[a-z][a-z0-9_]{0,40}$');
ALTER TABLE "character_saving_throw_choices" ADD CONSTRAINT "character_saving_throw_choices_stat_check" CHECK ("stat" IN ('STR', 'AGI', 'CON', 'PER', 'RES', 'PRO'));
CREATE FUNCTION "character_saving_throw_choices_immutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'CHARACTER_SAVING_THROW_CHOICE_IMMUTABLE: a recorded Saving Throw choice is not changed';
END;
$$;
CREATE TRIGGER "character_saving_throw_choices_no_update" BEFORE UPDATE ON "character_saving_throw_choices" FOR EACH ROW EXECUTE FUNCTION "character_saving_throw_choices_immutable"();
