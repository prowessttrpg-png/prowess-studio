/**
 * RULES-WO2 B2 — weapon and shield reconciliation: the shipped core-playtest-v0.1 WEAPON / ATTACK Definitions against
 * the weapon-family tables of the designated packet.
 *
 *   node scripts/content/rules-wo2-weapons.mjs <structure.json> [out.json]
 *
 * For every family section (s576 shield bashes, s579–s589 melee, s592 unarmed, s594–s611 ranged and magitech) the
 * packet's family table (Category, Power, handedness) and move table (Move, AP, Damage, Range) are compared field by
 * field with the shipped Definition of the same family. The output keeps section keys, family / move keys and the game
 * values being compared (numbers, dice, damage types) — no rule text. Families the packet has no section for are listed
 * with the authority the shipped Definition cites.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const [structureFile, outFile] = process.argv.slice(2);
const structure = JSON.parse(readFileSync(structureFile, "utf8"));
const shipped = JSON.parse(readFileSync(path.join(ROOT, "packages/prowess-game/src/content/core-playtest-v0.1/weapons.json"), "utf8")).definitions;
const weapons = shipped.filter((d) => d.definitionKind === "WEAPON");
const attacks = new Map(shipped.filter((d) => d.definitionKind === "ATTACK").map((d) => [d.canonicalKey, d]));
const titles = new Map(structure.sections.map((s) => [s.key, s.title.replace(/\s+/g, " ").trim()]));
const tables = new Map();
for (const node of structure.nodes) if (node.nodeType === "TABLE") tables.set(node.sectionKey, [...(tables.get(node.sectionKey) ?? []), node.table.structure.rows.map((r) => r.cells.map((c) => c.rawText.replace(/\s+/g, " ").trim()))]);

const token = (s) => s.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
const FAMILY_SECTIONS = ["s579", "s580", "s581", "s582", "s583", "s584", "s585", "s586", "s587", "s588", "s589", "s594", "s595", "s596", "s598", "s599", "s600", "s602", "s603", "s604", "s605", "s606", "s607", "s609", "s610", "s611"];

const dice = (text) => { const m = /(\d+)d(\d+)\s+([A-Za-z]+)/.exec(text); return m ? { count: Number(m[1]), sides: Number(m[2]), damageType: m[3].toUpperCase() } : null; };
const range = (text) => { const m = /(\d+)\s*ft\s*×\s*(STR|PER|AGI)/i.exec(text ?? ""); return m ? { feetPerPoint: Number(m[1]), stat: m[2].toUpperCase() } : null; };
const ap = (text) => { const m = /(\d+)\s*AP/.exec(text ?? ""); return m ? Number(m[1]) : null; };

function compareMove(familyKey, sourceRow, header, moveset) {
  const col = (name) => header.findIndex((h) => h.toLowerCase().startsWith(name));
  const name = sourceRow[col("move")] ?? "";
  const want = { moveKey: token(name), apCost: ap(sourceRow[col("ap")]), damage: dice(sourceRow[col("damage")] ?? ""), range: col("range") >= 0 ? range(sourceRow[col("range")]) : null };
  const attack = moveset.map((r) => attacks.get(r.$ref)).find((a) => a && a.payload.moveKey === want.moveKey);
  if (!attack) return { move: want.moveKey, status: "MISSING_IN_SHIPPED", source: want };
  const p = attack.payload;
  const got = { moveKey: p.moveKey, apCost: p.apCost, damage: p.damageProfiles[0] ? { count: p.damageProfiles[0].dice.count, sides: p.damageProfiles[0].dice.sides, damageType: p.damageProfiles[0].damageType } : null, range: p.targeting?.mode === "RANGED_MULTIPLIER" ? { feetPerPoint: p.targeting.feetPerPoint, stat: p.targeting.stat } : null };
  const diffs = [];
  if (want.apCost !== null && want.apCost !== got.apCost) diffs.push({ field: "apCost", source: want.apCost, shipped: got.apCost });
  if (want.damage && JSON.stringify(want.damage) !== JSON.stringify(got.damage)) diffs.push({ field: "damage", source: want.damage, shipped: got.damage });
  if (want.range && JSON.stringify(want.range) !== JSON.stringify(got.range)) diffs.push({ field: "range", source: want.range, shipped: got.range });
  return { move: want.moveKey, attack: attack.canonicalKey, status: diffs.length === 0 ? "MATCH" : "DIFFERS", diffs };
}

const families = [];
const covered = new Set();
for (const key of FAMILY_SECTIONS) {
  const familyKey = token(titles.get(key));
  const weapon = weapons.find((w) => w.payload.familyKey === familyKey);
  const [familyTable, moveTable] = tables.get(key) ?? [];
  if (!weapon) { families.push({ section: key, familyKey, status: "MISSING_IN_SHIPPED" }); continue; }
  covered.add(weapon.canonicalKey);
  const fh = familyTable[0].map((h) => h.toLowerCase());
  const fr = familyTable[1];
  const category = fr[fh.indexOf("category")]?.toUpperCase() ?? null;
  const power = fh.includes("power") ? Number(fr[fh.indexOf("power")]) : null;
  const props = fr[fh.indexOf("properties")] ?? "";
  const handedness = /two-handed/i.test(props) ? "TWO_HANDED" : /one-handed/i.test(props) ? "ONE_HANDED" : null;
  const diffs = [];
  if (category !== weapon.payload.category) diffs.push({ field: "category", source: category, shipped: weapon.payload.category });
  if (power !== null && power !== weapon.payload.power) diffs.push({ field: "power", source: power, shipped: weapon.payload.power });
  if (power === null && weapon.payload.power !== null) diffs.push({ field: "power", source: "not stated", shipped: weapon.payload.power });
  if (handedness !== null && handedness !== weapon.payload.handedness && !(handedness === "ONE_HANDED" && weapon.payload.handedness === "VERSATILE")) diffs.push({ field: "handedness", source: handedness, shipped: weapon.payload.handedness });
  const moves = moveTable.slice(1).filter((r) => r.some((c) => c !== "")).map((r) => compareMove(familyKey, r, moveTable[0], weapon.payload.moveset));
  const extra = weapon.payload.moveset.map((r) => attacks.get(r.$ref)?.payload.moveKey).filter((k) => !moves.some((m) => m.move === k));
  const status = diffs.length === 0 && moves.every((m) => m.status === "MATCH") ? (extra.length === 0 ? "MATCH" : "MATCH_PLUS_SHIPPED_MOVES") : "DIFFERS";
  families.push({ section: key, familyKey, weapon: weapon.canonicalKey, status, diffs, moves, shippedOnlyMoves: extra });
}
// Shields: the family values live in the shield table (s566) and their moves in s576 (shield bashes).
const shieldTable = (tables.get("s566") ?? [])[0];
for (const [name, family] of [["Light Shield", "LIGHT_SHIELD"], ["Balanced Shield", "BALANCED_SHIELD"], ["Heavy Shield", "HEAVY_SHIELD"]]) {
  const weapon = weapons.find((w) => w.payload.familyKey === family);
  covered.add(weapon.canonicalKey);
  const row = shieldTable.find((r) => r[0] === name);
  const bonus = row[1];
  const want = { ARMOR: Number(/\+(\d+) Armor/.exec(bonus)?.[1] ?? 0), DODGE: /([+–-]\d+) Evasion/.test(bonus) ? Number(/([+–-]\d+) Evasion/.exec(bonus)[1].replace("–", "-")) : 0 };
  const mods = Object.fromEntries(weapon.payload.equippedModifiers.map((m) => [m.target, m.value]));
  const diffs = [];
  for (const [t, v] of Object.entries(want)) if ((mods[t] ?? 0) !== v) diffs.push({ field: `equippedModifiers.${t}`, source: v, shipped: mods[t] ?? 0 });
  families.push({ section: "s566", familyKey: family, weapon: weapon.canonicalKey, status: diffs.length === 0 ? "MATCH" : "DIFFERS", diffs, note: "Evasion is Dodge (M5-SC-005); the Heavy Shield's '-5 Move' (s571) is its MOVEMENT modifier", shippedModifiers: mods });
}
// Unarmed (s592): one row per (rank, move); each rank is its own shipped profile (weapon.unarmed_<rank>, M6-WO6 §57).
{
  const [table] = tables.get("s592") ?? [];
  const header = table[0];
  for (const rank of ["UNTRAINED", "TRAINED", "EXPERT", "MASTER"]) {
    const weapon = weapons.find((w) => w.canonicalKey === `weapon.unarmed_${rank.toLowerCase()}`);
    covered.add(weapon.canonicalKey);
    const rows = table.slice(1).filter((r) => r[0].toUpperCase() === rank).map((r) => r.slice(1));
    const moves = rows.map((r) => compareMove(weapon.payload.familyKey, r, header.slice(1), weapon.payload.moveset));
    families.push({ section: "s592", familyKey: `UNARMED_${rank}`, weapon: weapon.canonicalKey, status: moves.every((m) => m.status === "MATCH") ? "MATCH" : "DIFFERS", diffs: [], moves });
  }
}
// Shield moves (s576): a generic table of shield moves; each row is matched against every shield's moveset.
const shieldMoves = (() => {
  const [table] = tables.get("s576") ?? [];
  const shields = weapons.filter((w) => w.payload.equipmentRole === "SHIELD");
  return table.slice(1).map((r) => {
    const results = shields.map((w) => ({ weapon: w.canonicalKey, ...compareMove(w.payload.familyKey, r, table[0], w.payload.moveset) }));
    const matches = results.filter((x) => x.status === "MATCH").map((x) => x.weapon);
    return { section: "s576", move: token(r[0]), matches, status: matches.length > 0 ? "MATCH" : "NO_SHIPPED_MATCH", shipped: results.map(({ weapon, status, diffs }) => ({ weapon, status, diffs })) };
  });
})();
const notInPacket = weapons.filter((w) => !covered.has(w.canonicalKey) && !w.payload.familyKey.startsWith("UNARMED")).map((w) => ({ weapon: w.canonicalKey, familyKey: w.payload.familyKey, authority: w.payload.source?.designerAuthority ?? [] }));
const summary = {
  generator: "scripts/content/rules-wo2-weapons.mjs", families: families.length,
  byStatus: families.reduce((m, f) => ((m[f.status] = (m[f.status] ?? 0) + 1), m), {}),
  moves: families.flatMap((f) => f.moves ?? []).reduce((m, x) => ((m[x.status] = (m[x.status] ?? 0) + 1), m), {}),
  shieldMoves: shieldMoves.map((m) => [m.move, m.status]),
  shippedWithoutPacketSection: notInPacket.length,
};
const out = { summary, families, shieldMoves, shippedWithoutPacketSection: notInPacket };
if (outFile) writeFileSync(outFile, JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(summary));
for (const f of families.filter((x) => x.status === "DIFFERS" || x.status === "MISSING_IN_SHIPPED")) console.log(JSON.stringify({ f: f.familyKey, diffs: f.diffs, moves: (f.moves ?? []).filter((m) => m.status !== "MATCH") }));
