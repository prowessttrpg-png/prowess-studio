import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CharacterMechanicalProfile } from "./character/advancement.js";
import { emptySignatureSpellDraft, evaluateCharacterSignatureSpell, type CharacterSpellSubject, type SignatureSpellDraft } from "./character/signature-spell.js";
import { spellCostCharacter } from "./testing/spell-cost-fixtures.js";
import { signatureSpellFixture } from "./testing/signature-spell-fixtures.js";

/**
 * RULES-WO2 (W2-G17) — regression: two DISTINCT Skill benefits naming the same reduction key for the same Effect use
 * (Medicine Trained and Medicine Expert, both `healing_base_mp`) are two contributions, each attributed to its own benefit,
 * through the REAL cost compiler (M5-WO10 stage, one M4 run). The same contribution listed twice is still refused as a
 * duplicate. Only the Character layer's matching is replaced here (it is tested in rules-wo2-healing.test.ts); the
 * compile, the evaluation and the arithmetic are the shipped ones.
 */
const reductions = vi.hoisted(() => ({ value: [] as unknown[] }));
vi.mock("./character/skill-spell-cost.js", async (importActual) => ({ ...(await importActual<object>()), skillSpellCostReductionsFor: () => reductions.value }));

const TIMEOUT = 60_000;
const f = signatureSpellFixture();
const ref = (key: string) => f.ref(key);
const subject: CharacterSpellSubject = { kind: "CHARACTER_SIGNATURE_SPELL", characterId: "00000000-0000-4000-8000-0000000c0003", signatureAbilityId: null, revisionNumber: null };
const draft: SignatureSpellDraft = {
  ...emptySignatureSpellDraft("Two Medicine rows"),
  authority: "ARCANE_AUTHORITY",
  targeting: { definition: ref("spell.targeting.single_target"), parameters: {} },
  effects: [{ componentKey: "effect1", order: 1, definition: ref("spell.effect.direct_damage"), parameters: { dice: 2 } }],
  duration: { definition: ref("spell.duration.instant"), parameters: {} },
} as SignatureSpellDraft;
const character = spellCostCharacter(4);
const evaluate = () => {
  const request = (f as unknown as { request: (k: string, c: object) => { keywords: unknown; ruleset: unknown } }).request("fixture.spell.simple", character);
  return evaluateCharacterSignatureSpell({ bundle: f.bundle, ruleset: request.ruleset, profile: { constructionContext: character } as unknown as CharacterMechanicalProfile, keywords: request.keywords, draft, usedSlots: 0, subject });
};
// Two distinct benefit identities (stand-ins with exact refs of this bundle; the cost stage only cites them).
const benefitA = f.bundle.definitions.find((d) => d.canonicalKey === "spell.duration.instant")!;
const benefitB = f.bundle.definitions.find((d) => d.canonicalKey === "spell.targeting.single_target")!;
const asRef = (d: typeof benefitA) => ({ entityId: d.entityId, entityVersionId: d.entityVersionId, canonicalKey: d.canonicalKey, definitionKind: d.definitionKind, systemFamily: d.systemFamily });
const reduction = (d: typeof benefitA) => ({ componentKey: "effect1", benefit: asRef(d), reductionKey: "healing_base_mp", effectFamily: "HEALING", amount: 1 });

beforeEach(() => { reductions.value = []; });

describe("RULES-WO2 Skill-benefit cost contributions — identity (W2-G17 regression)", { timeout: TIMEOUT }, () => {
  it("without reductions: the shipped price", () => {
    const e = evaluate();
    expect(e.state, JSON.stringify(e.issues)).toMatch(/^VALID/);
    expect(e.cost!.mp.contributions.some((c) => c.source === "SKILL_BENEFIT")).toBe(false);
  });
  it("two distinct benefits with the same reduction key for the same Effect use are two rows, each attributed; −2 in total", () => {
    const before = evaluate().cost!;
    reductions.value = [reduction(benefitA), reduction(benefitB)];
    const e = evaluate();
    expect(e.state, JSON.stringify(e.issues)).toMatch(/^VALID/);
    const rows = e.cost!.mp.contributions.filter((c) => c.source === "SKILL_BENEFIT");
    expect(rows.map((c) => [c.definition.entityVersionId, c.componentKey, c.operation, c.value]).sort()).toEqual([[benefitA.entityVersionId, "effect1", "SUBTRACT_MP", 1], [benefitB.entityVersionId, "effect1", "SUBTRACT_MP", 1]].sort());
    expect(new Set(rows.map((c) => c.contributionKey)).size).toBe(2);
    expect(e.cost!.mp.baseMpCost).toBe(before.mp.baseMpCost - 2);
  });
  it("the same contribution listed twice is still refused as a duplicate", () => {
    reductions.value = [reduction(benefitA), reduction(benefitA)];
    const e = evaluate();
    expect(e.state).not.toMatch(/^VALID/);
    expect(JSON.stringify([e.issues, e.costUnresolved])).toMatch(/DUPLICATE_CONTRIBUTION|counted exactly once/);
  });
});
