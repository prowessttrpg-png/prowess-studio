import { canonicalJson } from "@prowess/import";
import type { Row, StoredRecordKind } from "./catalog.js";
import type { ContentPackManifest } from "./manifest.js";

/**
 * RULES-WO2 — the two pure decisions behind content-pack Keyword sharing (used by service.ts `plan`): when an incoming
 * Keyword Category / Keyword is the workspace's own one, and when a pack with another digest is still the installed
 * Release (it differs only in the Keyword records that sharing re-identifies).
 */
/** RULES-WO2: the protected meaning of a Keyword Category / Keyword without its own id (categories already mapped).
 * Module-internal: not re-exported from the content-pack index. */
export function sharedSemantics(kind: StoredRecordKind, row: Row): string {
  return canonicalJson(kind === "keyword-categories" ? [row.canonicalKey] : [row.canonicalKey, row.categoryId ?? null]);
}
const KEYWORD_IDENTITY_FILES: ReadonlySet<string> = new Set(["keyword-categories", "keyword-definitions", "entity-keywords", "entity-version-keywords"]);
/** RULES-WO2: two manifests of one Release differ only in the Keyword records Keyword sharing re-identifies. */
export function onlyKeywordIdentityDiffers(incoming: ContentPackManifest, installed: ContentPackManifest): boolean {
  if (canonicalJson(incoming.release) !== canonicalJson(installed.release) || canonicalJson(incoming.compatibility) !== canonicalJson(installed.compatibility)) return false;
  const files = (m: ContentPackManifest) => new Map(m.files.map((f) => [f.type === "asset" ? `asset:${f.path}` : `records:${f.kind}`, f.sha256]));
  const a = files(incoming), b = files(installed);
  for (const name of new Set([...a.keys(), ...b.keys()])) {
    if (name.startsWith("records:") && KEYWORD_IDENTITY_FILES.has(name.slice("records:".length))) continue;
    if (a.get(name) !== b.get(name)) return false;
  }
  return true;
}

