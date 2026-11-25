/**
 * RULES-WO2 Phase A — source-to-content ledger (first pass).
 *
 *   node scripts/content/rules-wo2-ledger.mjs <structure.json> <existing.json> <out-dir>
 *
 * <structure.json> is the approved parser's output for the designated Core Playtest packet (prowess-docx-structure@1.0.0,
 * structure hash 3d9a429c…f1e7). It is produced locally from the owner's copy and never committed. <existing.json>
 * lists every shipped core-playtest-v0.1 Definition with its source locators. The output keeps only section keys,
 * short headings (≤ 60 characters), counts and dispositions — no rule text.
 *
 * The first pass is deterministic and rule-based: the batch and destination come from the packet's chapter ranges, and
 * the disposition from (1) the conflict register, (2) existing locators and family coverage, (3) the heading's role
 * (example, template, summary, design note …). Every row carries `review: PROVISIONAL` until a batch review confirms
 * or corrects it at entry level; reviewed rows are recorded in the batch checklists, not by editing this generator.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const [structureFile, existingFile, outDir] = process.argv.slice(2);
const structure = JSON.parse(readFileSync(structureFile, "utf8"));
const existing = JSON.parse(readFileSync(existingFile, "utf8"));
const n = (key) => Number(key.slice(1));

// ---- Batch / owner chapter ranges (section ordinals, inclusive) -------------------------------------------------------
// Each range names the batch that OWNS the rules in it and the Definition kinds they populate. Cross-cutting rules are
// owned once; later chapters that restate them are marked DUPLICATE with the owner's range named.
const RANGES = [
  [0, 8, "B5", "SETTING", "REFERENCE_RULE", "Welcome / setting overview"],
  [9, 48, "B1", "CORE_RESOLUTION", "CORE_RESOLUTION|STAT|DERIVED_STAT|CHARACTER_DIE_PROGRESSION|RANK_LADDER", "Core rules, dice, Stats, saves, DC, Counter Actions"],
  [49, 55, "B5", "COMBAT", "REFERENCE_RULE|ACTION", "Combat round basics"],
  [56, 68, "B1", "CORE_RESOLUTION", "CORE_RESOLUTION", "Attack rolls, critical hits, damage (owner)"],
  [69, 84, "B5", "COMBAT_MOVEMENT", "ACTION|TERRAIN|CREATURE_SIZE|REFERENCE_RULE", "Movement"],
  [85, 90, "B5", "EXAMPLE", "REFERENCE_RULE", "Examples and gameplay summary"],
  [91, 127, "B1", "CHARACTER_CREATION", "CHARACTER_CREATION_RULE|CALCULATED_VALUE|SKILL|AFFINITY", "Character creation steps"],
  [128, 149, "B5", "JOB_TEMPLATE", "JOB_TEMPLATE", "Optional Job Classes"],
  [150, 163, "B1", "CHARACTER_CREATION", "CHARACTER_CREATION_RULE|CHARACTER_ADVANCEMENT_RULE", "Finalize, example, levelling, summary"],
  [164, 176, "B1", "ANCESTRY", "ANCESTRY", "Races"],
  [177, 420, "B2", "SKILL", "SKILL|SKILL_RANK|SKILL_BENEFIT|ACTION", "Skills and rank benefits"],
  [421, 511, "B5", "COMBAT", "REFERENCE_RULE|ACTION|TERRAIN", "Combat procedures, cover, grappling"],
  [512, 538, "B2", "WEAPON", "WEAPON|ATTACK|EQUIPMENT_TRAIT|AMMUNITION|WEAPON_MODIFICATION", "Weapons, movesets, fire modes, dual wielding"],
  [539, 560, "B2", "ARMOR", "ARMOR", "Armor"],
  [561, 577, "B2", "SHIELD", "WEAPON|ARMOR", "Shields"],
  [578, 618, "B2", "WEAPON", "WEAPON|ATTACK|EQUIPMENT_TRAIT", "Weapon families and properties"],
  [619, 642, "B3", "SPELL_CONSTRUCTION", "ABILITY_CONSTRUCTION_RULE|SPELL_TARGETING|SPELL_TRAIT", "Spellcasting core"],
  [643, 655, "B4", "SPELL_RESOURCES", "ABILITY_CONSTRUCTION_RULE|CALCULATED_VALUE", "MP, Mana Efficiency, Mana Lock, AP, Channeling"],
  [656, 662, "B3", "SPELL_DURATION", "SPELL_DURATION", "Durations"],
  [663, 668, "B4", "CONCENTRATION", "CONCENTRATION_RULE", "Concentration (owner override OV-01–OV-03)"],
  [669, 676, "B3", "SPELL_CASTING_CONDITION", "SPELL_CASTING_CONDITION", "Casting Conditions"],
  [677, 687, "B2", "AFFINITY", "AFFINITY|AFFINITY_RANK_RULE|AFFINITY_PROGRESSION", "Arcane Rank and Affinity"],
  [688, 690, "B3", "METAMAGIC", "METAMAGIC", "Metamagic"],
  [691, 733, "B3", "SPELL_CONSTRUCTION", "REFERENCE_RULE", "Spell creation workflow, branch overviews"],
  [734, 778, "B3", "SPELL_TARGETING", "SPELL_EFFECT|SPELL_TARGETING", "Spell effects overview and targeting types"],
  [779, 831, "B3", "SPELL_TRAIT", "SPELL_TRAIT", "Spell traits (general)"],
  [832, 1145, "B3", "SPELL_EFFECT", "SPELL_EFFECT|SPELL_TRAIT", "Spell branches: effects and traits"],
  [1146, 1197, "B4", "SUMMON", "SUMMON_TYPE|SUMMON_TRAIT", "Summoning branch"],
  [1198, 1322, "B4", "SUMMON_ENTITY", "SUMMON_TYPE|SUMMON_TRAIT", "Summon Entity engine"],
  [1323, 1418, "B4", "TOTEM", "SUMMON_TYPE|SUMMON_TRAIT", "Totem engine"],
  [1419, 1541, "B4", "PERSISTENT_CONSTRUCT", "SUMMON_TYPE|SUMMON_TRAIT", "Persistent Construct engine"],
  [1542, 1673, "B4", "BOUND_SUMMON", "SUMMON_TYPE|SUMMON_TRAIT", "Bound Summon engine"],
  [1674, 1763, "B4", "MANIFESTED_ENTITY", "SUMMON_TYPE|SUMMON_TRAIT", "Manifested Entity engine"],
  [1764, 1807, "B4", "FUSION", "SUMMON_TYPE|SUMMON_TRAIT", "Fusion engine"],
  [1808, 1904, "B4", "EQUIPMENT_SUMMONING", "SUMMON_TYPE|SUMMON_TRAIT", "Equipment Summoning"],
  [1905, 1977, "B4", "MAGE_ART", "MAGE_ART", "Mage Arts"],
  [1978, 2022, "B3", "MANEUVER_CONSTRUCTION", "ABILITY_CONSTRUCTION_RULE|MANEUVER_TARGETING|MANEUVER_FOUNDATION", "Maneuver construction"],
  [2023, 2093, "B3", "MANEUVER_EFFECT", "MANEUVER_EFFECT", "Maneuver Effect catalog and examples"],
  [2094, 2119, "B3", "MANEUVER_CONDITION", "MANEUVER_CONDITION", "Maneuver Conditions"],
  [2120, 2486, "B5", "MISSION", "MISSION_RULE|REFERENCE_RULE", "Mission system, Threat Clocks, operations"],
];
const rangeOf = (i) => RANGES.find(([a, b]) => i >= a && i <= b);

// ---- Open conflicts (M5 register status UNRESOLVED) and WO1 open questions, with their section locators ------------------
const UNRESOLVED = {
  s2020: ["M5-SC-043", "M5-SC-044"], s2099: ["M5-SC-043"], s674: ["M5-SC-044"], s675: ["M5-SC-044"],
  s657: ["M5-SC-045"], s662: ["M5-SC-045"], s2012: ["M5-SC-048"], s2017: ["M5-SC-048"],
};

// ---- Roles from headings -------------------------------------------------------------------------------------------------
const ROLE = [
  [/\bEXAMPLES?\b|\bSAMPLE\b|QUICK BUILD|Example (Missions|Outcome)|Complete Example/i, "REFERENCE_ONLY", "example"],
  [/DESIGN NOTES?|DESIGN (LIMITS|PRINCIPLE)|Design (Summary|Principle)|PHILOSOPHY|PRINCIPLE|GM Balance|GM Guidance|GM Playtest|Checklist|DESIGN NOTE/i, "REFERENCE_ONLY", "design guidance"],
  [/CARD TEMPLATE|Card Template|WORKFLOW|Workflow|STEP-BY-STEP|AT A GLANCE|at a Glance|OVERVIEW|WHAT IS|What Is|Welcome/i, "REFERENCE_ONLY", "procedure / overview text"],
  [/SUMMARY|QUICK REFERENCE|Quick Reference|Summary Table|QUICK WEAPON|QUICK ARMOR|Quick Mission Formula/i, "DUPLICATE", "summary of entries owned elsewhere"],
];

// Sections that restate a rule another section owns (one authoritative owner per cross-cutting rule; any addition in
// the restatement is reviewed with the owner's batch).
const RESTATES = { s434: "s47", s467: "s56", s470: "s59", s474: "s62", s480: "s38", s637: "s43", s750: "s628", s774: "s447",
  s776: "s639", s1159: "s663", s2018: "s2094" };

const covered = new Map(); // locator -> kinds
for (const r of existing) for (const l of r.locators) covered.set(l, [...(covered.get(l) ?? []), r.kind]);
const existingByKind = existing.reduce((m, r) => ((m[r.kind] = (m[r.kind] ?? 0) + 1), m), {});
// Families whose shipped content exists but carries no per-section locators (counted by kind, verified per batch).
const FAMILY_EXISTING = { WEAPON: ["WEAPON", "ATTACK", "EQUIPMENT_TRAIT"], SPELL_TARGETING: ["SPELL_TARGETING"], SPELL_DURATION: ["SPELL_DURATION"],
  SPELL_CASTING_CONDITION: ["SPELL_CASTING_CONDITION"], MANEUVER_CONDITION: ["MANEUVER_CONDITION"] };

const tables = new Map(); const blocks = new Map();
for (const node of structure.nodes) {
  if (node.nodeType === "TABLE") tables.set(node.sectionKey, [...(tables.get(node.sectionKey) ?? []), node.table.structure.rowCount]);
  if (node.nodeType === "BLOCK" && node.block.blockType !== "HEADING") blocks.set(node.sectionKey, (blocks.get(node.sectionKey) ?? 0) + 1);
}
const h1 = new Map(); let current = null;
const rows = [];
for (const s of structure.sections) {
  if (s.headingLevel === 1) current = s;
  const i = n(s.key);
  const [, , batch, family, destination, chapter] = rangeOf(i);
  const title = s.title.replace(/\s+/g, " ").trim().slice(0, 60);
  const t = tables.get(s.key) ?? [];
  const tableRows = t.reduce((a, b) => a + b, 0);
  let disposition, reason;
  if (UNRESOLVED[s.key]) { disposition = "UNRESOLVED_CANON"; reason = UNRESOLVED[s.key].join(" "); }
  else if (RESTATES[s.key]) { disposition = "DUPLICATE"; reason = `restates ${RESTATES[s.key]} (owner)`; }
  else if (family === "SETTING") { disposition = "REFERENCE_ONLY"; reason = "setting / welcome text"; }
  else {
    const role = ROLE.find(([re]) => re.test(s.title));
    if (role) { disposition = role[1]; reason = role[2]; }
    else if (covered.has(s.key)) { disposition = "EXISTING_UNVERIFIED"; reason = `cited by shipped ${[...new Set(covered.get(s.key))].join("/")}`; }
    else if (FAMILY_EXISTING[family] && (blocks.get(s.key) ?? 0) + t.length > 0) { disposition = "PARTIAL_EXISTING"; reason = `family has shipped ${FAMILY_EXISTING[family].map((k) => `${k} ${existingByKind[k] ?? 0}`).join(", ")} without section locators`; }
    else if ((blocks.get(s.key) ?? 0) + t.length === 0) { disposition = "STRUCTURAL"; reason = "heading only (content in subsections)"; }
    else { disposition = "MISSING"; reason = "no governed content cites this section"; }
  }
  rows.push({ key: s.key, level: s.headingLevel, chapter: current.key, title, batch, family, destination, blocks: blocks.get(s.key) ?? 0, tables: t.length, tableRows, disposition, reason, review: "PROVISIONAL" });
  h1.set(current.key, current.title);
}

mkdirSync(outDir, { recursive: true });
const csv = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const cols = ["key", "level", "chapter", "title", "batch", "family", "destination", "blocks", "tables", "tableRows", "disposition", "reason", "review"];
writeFileSync(path.join(outDir, "source-ledger.csv"), [cols.join(","), ...rows.map((r) => cols.map((c) => csv(r[c])).join(","))].join("\n") + "\n");

const count = (rowsIn, keyFn) => rowsIn.reduce((m, r) => { const k = keyFn(r); m[k] = (m[k] ?? 0) + 1; return m; }, {});
const DISPOSITIONS = ["EXISTING_UNVERIFIED", "PARTIAL_EXISTING", "MISSING", "UNRESOLVED_CANON", "REFERENCE_ONLY", "DUPLICATE", "STRUCTURAL"];
const byBatch = {};
for (const r of rows) { byBatch[r.batch] ??= { sections: 0, tables: 0, tableRows: 0, dispositions: {} }; const b = byBatch[r.batch]; b.sections++; b.tables += r.tables; b.tableRows += r.tableRows; b.dispositions[r.disposition] = (b.dispositions[r.disposition] ?? 0) + 1; }
const summary = {
  generator: "scripts/content/rules-wo2-ledger.mjs", source: { identity: "docs/import-reports/m3-wo9-core-playtest-v0.1.md (M3-I19)", sha256Prefix: "21fa6771", bytes: 98897516, parser: `${structure.parserName}@${structure.parserVersion}` },
  sections: rows.length, tables: [...tables.values()].flat().length, tableRows: rows.reduce((a, r) => a + r.tableRows, 0),
  byDisposition: count(rows, (r) => r.disposition), byBatch, existingDefinitions: { total: existing.length, byKind: existingByKind },
  dispositions: DISPOSITIONS,
};
writeFileSync(path.join(outDir, "source-ledger-summary.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify({ sections: summary.sections, tables: summary.tables, tableRows: summary.tableRows, byDisposition: summary.byDisposition }));
