/** RULES-WO2 Phase A — lists every shipped core-playtest-v0.1 Definition (kind, key, schema, source locators) as the ledger's existing-content input.
 *   node --experimental-transform-types --no-warnings --import ./scripts/playtest/register.mjs scripts/content/rules-wo2-existing.ts <out.json> */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
const dir = "packages/prowess-game/src/content/core-playtest-v0.1";
const rows: Array<Record<string, unknown>> = [];
const collect = (file: string, label: string, value: unknown) => {
  if (!value || typeof value !== "object") return;
  const defs = (value as { definitions?: unknown[] }).definitions;
  if (Array.isArray(defs)) for (const d of defs as Array<Record<string, unknown>>) {
    const payload = (d.payload ?? (d.prowessDefinition as Record<string, unknown>)?.payload ?? {}) as Record<string, unknown>;
    const src = (payload.source ?? d.source ?? {}) as { locators?: string[] };
    rows.push({ file, export: label, kind: d.definitionKind, key: d.canonicalKey, name: d.displayName ?? null, schema: d.schemaVersion ?? (d.prowessDefinition as Record<string, unknown>)?.schemaVersion ?? null, locators: src.locators ?? [] });
  }
};
for (const f of readdirSync(dir).sort()) {
  const p = path.join(dir, f);
  if (f.endsWith(".json")) collect(f, "json", JSON.parse(readFileSync(p, "utf8")));
  else if (f.endsWith(".ts")) { const m = await import("../../" + p.replace(/\.ts$/, "")); for (const [k, v] of Object.entries(m)) collect(f, k, v); }
}
writeFileSync(process.argv[2]!, JSON.stringify(rows, null, 1));
const by: Record<string, number> = {};
for (const r of rows) by[String(r.kind)] = (by[String(r.kind)] ?? 0) + 1;
console.log(rows.length, JSON.stringify(by));
