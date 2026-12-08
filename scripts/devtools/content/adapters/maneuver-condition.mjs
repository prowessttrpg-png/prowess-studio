/**
 * DEV-WO1 content pilot — MANEUVER_CONDITION adapter.
 *
 * Input: one REVIEWED record per Condition, in game terms (the restriction, the listed discount, what it applies to,
 * the runtime fact play checks, incompatible restrictions, its source and rulings). Output: the exact stored Definition
 * shape the M5-WO9 contract reads — the same shape the shipped records have. The adapter decides nothing: every
 * mechanical value comes from the reviewed input; a missing value is refused, not defaulted.
 *
 * Input record (all fields listed; anything else is refused):
 *   key            "maneuver.condition.<snake_case>"            stable canonical key
 *   name           display name
 *   review         { status: "REVIEWED", by, rulings?: [] }    or { status: "UNRESOLVED", decision: "<register id>" }
 *   source         { section: "s2020", entry?: "s2099.t1r1" }
 *   restriction    RESTRICTION_TOKEN
 *   discount       { ap: 1..3 }  |  { apOrMp: { ap: 1..3, mp: n } }   (s2097: no single Condition exceeds −3 AP)
 *   appliesTo      "ANY_MANEUVER" | "CREATURE_TARGET"
 *   runtime        { key: TOKEN, fact: "runtime.<name>", atLeast: number }
 *   incompatibleWith  [RESTRICTION_TOKEN …]
 *   rulesText      the record's rules text (as reviewed)
 */
export const kind = "maneuver-condition";
export const definitionKind = "MANEUVER_CONDITION";
const FIELDS = ["key", "name", "review", "source", "restriction", "discount", "appliesTo", "runtime", "incompatibleWith", "rulesText"];
const TOKEN = /^[A-Z][A-Z0-9_]*$/;
const APPLIES = {
  ANY_MANEUVER: { kind: "NUMERIC_COMPARE", factKey: "mechanic.present", operator: "==", expected: 1 },
  CREATURE_TARGET: { kind: "SET_CONTAINS", factKey: "mechanic.targets", member: "CREATURE" },
};
const MAX_SINGLE_DISCOUNT_AP = 3; // s2097 b2

/** Problems with one input record (empty = acceptable for generation). Held (UNRESOLVED) records are checked lightly. */
export function check(r) {
  const p = [];
  const at = r?.key ?? "(no key)";
  if (!r || typeof r !== "object") return [`a record must be an object`];
  for (const k of Object.keys(r)) if (!FIELDS.includes(k)) p.push(`${at}: unsupported field "${k}"`);
  if (!/^maneuver\.condition\.[a-z][a-z0-9_]*$/.test(r.key ?? "")) p.push(`${at}: key must be maneuver.condition.<snake_case>`);
  if (typeof r.name !== "string" || !r.name.trim()) p.push(`${at}: name is required`);
  if (!/^s\d+$/.test(r.source?.section ?? "")) p.push(`${at}: source.section (sNNNN) is required`);
  if (r.source?.entry !== undefined && !/^s\d+\.(b\d+|t\d+r\d+)$/.test(r.source.entry)) p.push(`${at}: source.entry must be an entry id`);
  const status = r.review?.status;
  if (status === "UNRESOLVED") {
    if (!/^[A-Z][A-Z0-9]*(-[A-Z0-9]+)+$/.test(r.review.decision ?? "")) p.push(`${at}: an UNRESOLVED record names its open decision`);
    return p;
  }
  if (status !== "REVIEWED") p.push(`${at}: review.status must be REVIEWED or UNRESOLVED`);
  if (!r.review?.by) p.push(`${at}: review.by is required`);
  if (!TOKEN.test(r.restriction ?? "")) p.push(`${at}: restriction must be an UPPER_SNAKE token`);
  const d = r.discount;
  if (!d || typeof d !== "object") p.push(`${at}: discount is required (no default discount)`);
  else if ("ap" in d) { if (!(Number.isInteger(d.ap) && d.ap >= 1 && d.ap <= MAX_SINGLE_DISCOUNT_AP) || Object.keys(d).length !== 1) p.push(`${at}: discount.ap must be an integer 1..${MAX_SINGLE_DISCOUNT_AP} (s2097)`); }
  else if ("apOrMp" in d) { const c = d.apOrMp; if (!(Number.isInteger(c?.ap) && c.ap >= 1 && c.ap <= MAX_SINGLE_DISCOUNT_AP && Number.isInteger(c?.mp) && c.mp >= 1) || Object.keys(c).length !== 2) p.push(`${at}: discount.apOrMp needs integer ap (1..3) and mp`); }
  else p.push(`${at}: discount must be { ap } or { apOrMp }`);
  if (!Object.hasOwn(APPLIES, r.appliesTo ?? "")) p.push(`${at}: appliesTo must be ${Object.keys(APPLIES).join(" or ")}`);
  if (!TOKEN.test(r.runtime?.key ?? "") || !/^runtime\.[A-Za-z_]+$/.test(r.runtime?.fact ?? "") || !Number.isInteger(r.runtime?.atLeast)) p.push(`${at}: runtime needs key (TOKEN), fact (runtime.*) and integer atLeast`);
  if (!Array.isArray(r.incompatibleWith) || !r.incompatibleWith.every((x) => TOKEN.test(x)) || new Set(r.incompatibleWith).size !== r.incompatibleWith.length) p.push(`${at}: incompatibleWith must be unique restriction tokens`);
  if (r.incompatibleWith?.includes(r.restriction)) p.push(`${at}: a restriction cannot be incompatible with itself`);
  if (typeof r.rulesText !== "string" || !r.rulesText.trim()) p.push(`${at}: rulesText is required`);
  return p;
}

/** The stored Definition for one REVIEWED record. Key order matches the shipped content records. */
export function generate(r) {
  const slug = r.key.split(".").pop();
  const choice = "apOrMp" in r.discount;
  const contributions = choice
    ? [
        { contributionKey: `${slug}.ap`, currency: "AP", data: { kind: "FIXED", amount: r.discount.apOrMp.ap, modifier: "AP_REDUCTION", option: "AP" } },
        { contributionKey: `${slug}.mp`, currency: "MP", data: { kind: "FIXED", amount: r.discount.apOrMp.mp, modifier: "MP_REDUCTION", option: "MP" } },
      ]
    : [{ contributionKey: `${slug}.ap`, currency: "AP", data: { kind: "FIXED", amount: r.discount.ap, modifier: "AP_REDUCTION" } }];
  return {
    canonicalKey: r.key,
    definitionKind,
    payload: {
      keywords: [],
      parameters: {},
      compatibility: [],
      costContributions: contributions,
      rules: {
        construction: { stacking: { stackable: false } },
        condition: {
          branch: "MANEUVER",
          availability: "EXECUTABLE",
          deferralKey: null,
          parameters: choice ? [{ parameter: "benefit", kind: "TOKEN", allowed: ["AP", "MP"], default: null }] : [],
          applicability: APPLIES[r.appliesTo],
          runtimeRequirements: [{ requirementKey: r.runtime.key, requirement: { kind: "NUMERIC_COMPARE", factKey: r.runtime.fact, operator: ">=", expected: r.runtime.atLeast }, parameters: [] }],
          dependencies: [],
          consumesSlot: true,
          slotExemption: null,
          choice: choice ? { kind: "CHOOSE_ONE", parameter: "benefit" } : { kind: "ALL" },
          incompatibleRestrictions: r.incompatibleWith,
        },
      },
      restriction: { restrictionKey: r.restriction, data: {} },
      tradeoff: {},
    },
    schemaVersion: 1,
    displayName: r.name,
    rulesText: r.rulesText,
  };
}

/** Validates a generated Definition through the EXISTING stored-definition reader (no duplicated validation). */
export function validate(game, def) {
  const k = game.PROWESS_DEFINITION_KINDS[def.definitionKind];
  const r = game.validateStoredProwessDefinition({ entityType: k.entityTypes[0], structuredData: { [game.PROWESS_DEFINITION_STORAGE_KEY]: { schemaVersion: def.schemaVersion, systemFamily: k.family, definitionKind: def.definitionKind, payload: JSON.parse(JSON.stringify(def.payload)) } } });
  return r.ok ? [] : r.problems.map((q) => `${def.canonicalKey}: ${q.code} ${q.path} — ${q.message}`);
}
