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


/**
 * RULES-WO2 — treatment P-03 for decision register W2-C21 (accepted by the owner at checkpoint 12). The released
 * Demo sample rules (0.1.0 workspace backup; 0.1.2 and 0.1.3 Demo.prowesspack) carry `keyword.damage` and
 * `keyword.instant_effect` WITHOUT a Category, while the Core candidate defines them in Affinity Alignment. In the Demo
 * artifacts no Keyword has a Category, none is assigned to anything, and their names are derived from their keys: the
 * missing Category is incomplete metadata of a test fixture, not a different meaning (the M4 Keyword engine carries a
 * Category as organizational metadata only). So exactly these released records — identified by id, canonical key,
 * creation time and an unset Category — may be treated as the same Keyword as the Core candidate's Affinity Alignment
 * Keyword. Nothing else is: any other uncategorized Keyword, any other Category, an edited Category, or a record without
 * the released provenance stays a conflict.
 *
 * W2-C26 (approved by the owner at checkpoint 15): the same treatment extends to exactly the three released
 * `keyword.healing` records of the same artifacts, which the Core candidate's Healing Effects now name — under the same
 * exact-record, Affinity Alignment and provenance checks. No other Keyword is covered; later shared Keywords are listed in
 * `docs/content/rules-wo2/w2-c21-demo-keywords.md` and each needs its own decision.
 */
export const LEGACY_DEMO_CATEGORY_KEY = "keyword_category.affinity_alignment";
export type LegacyDemoSource =
  | { readonly kind: "PACK"; readonly appVersion: string; readonly releaseId: string; readonly contentDigest: string; readonly archiveSha256: string }
  | { readonly kind: "BACKUP"; readonly appVersion: string; readonly releaseId: string; readonly manifestHash: string; readonly backupSha256: string };
export interface LegacyDemoKeyword { readonly id: string; readonly canonicalKey: string; readonly createdAt: string; readonly source: LegacyDemoSource }

const DEMO_0_1_0: LegacyDemoSource = { kind: "BACKUP", appVersion: "0.1.0", releaseId: "376355f5-f4b6-4843-822b-5f972926cb27", manifestHash: "a9bd71274d6e9b33f5001d5ae44f6f48b06d8d43b2ed393e9da69606c4812880", backupSha256: "52239be5b55eb497e15b708fc4744c4c9df80285f6889f8d2caad9c784e0c254" };
const DEMO_0_1_2: LegacyDemoSource = { kind: "PACK", appVersion: "0.1.2", releaseId: "e608d9e6-989e-4285-8960-5bc5214aee38", contentDigest: "b48ecfbca9b965a85b21884b6ef9221daec1057384d0ecb2abfcf65ed303bcd8", archiveSha256: "451a3934de1644718fd0783259ec876956f055277ee195b64a253d351d38547d" };
const DEMO_0_1_3: LegacyDemoSource = { kind: "PACK", appVersion: "0.1.3", releaseId: "e5174e66-f114-4c74-a1fd-2538940aaa65", contentDigest: "c3c93eb8c208617775d13253378a2e118d50a115d5318d7981ba29ba9cfc2754", archiveSha256: "4c49874acfcd04a14ae725c1d53f0b48e48c2c9d7f4a075ab25c71a0b16beddf" };
/** The nine released Demo Keyword records (read from the installed 0.1.0, 0.1.2 and 0.1.3 packages, whose package
 * identities name these artifact digests): keyword.damage and keyword.instant_effect (W2-C21) and keyword.healing (W2-C26). */
export const LEGACY_DEMO_KEYWORDS: readonly LegacyDemoKeyword[] = Object.freeze([
  { id: "1f7920ac-abbe-4b6b-9595-664ce3fdd459", canonicalKey: "keyword.damage", createdAt: "2026-11-12T06:19:47.999Z", source: DEMO_0_1_0 },
  { id: "82c8f9e1-e7d4-4571-b144-8a86aa49cc31", canonicalKey: "keyword.instant_effect", createdAt: "2026-11-12T06:19:48.005Z", source: DEMO_0_1_0 },
  { id: "1e78a06e-26de-470a-a4eb-bab8084efc19", canonicalKey: "keyword.damage", createdAt: "2026-11-16T04:27:28.544Z", source: DEMO_0_1_2 },
  { id: "8bbf788e-96af-4c4e-90a6-bcbfb1d2fa55", canonicalKey: "keyword.instant_effect", createdAt: "2026-11-16T04:27:28.567Z", source: DEMO_0_1_2 },
  { id: "8a82e18b-e2be-480d-97d3-29fedeba285a", canonicalKey: "keyword.damage", createdAt: "2026-11-24T06:39:00.218Z", source: DEMO_0_1_3 },
  { id: "bcbba44b-bf97-422a-a1a7-85ec4031defa", canonicalKey: "keyword.instant_effect", createdAt: "2026-11-24T06:39:00.247Z", source: DEMO_0_1_3 },
  // W2-C26 (checkpoint 16): the three released keyword.healing records.
  { id: "22467d8a-0313-4d5d-a8e2-e2b2d0187486", canonicalKey: "keyword.healing", createdAt: "2026-11-12T06:19:48.004Z", source: DEMO_0_1_0 },
  { id: "cef03f65-97ff-4fe1-9fe9-88c90c64bcdf", canonicalKey: "keyword.healing", createdAt: "2026-11-16T04:27:28.559Z", source: DEMO_0_1_2 },
  { id: "0f2a3721-463b-4af6-99f5-875f410f114c", canonicalKey: "keyword.healing", createdAt: "2026-11-24T06:39:00.240Z", source: DEMO_0_1_3 },
]);

const instant = (value: unknown): string | null => {
  if (!(value instanceof Date) && typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};
/** The released Demo record this Keyword row IS (same id, canonical key and creation time, still uncategorized), or null. */
export function legacyDemoKeywordOf(row: Row): LegacyDemoKeyword | null {
  const createdAt = instant(row.createdAt);
  return LEGACY_DEMO_KEYWORDS.find((k) => k.id === row.id && k.canonicalKey === row.canonicalKey && k.createdAt === createdAt && (row.categoryId ?? null) === null) ?? null;
}
/** What the workspace holds that proves a LOCAL legacy record came from its released Demo artifact. */
export interface LegacyDemoProvenance {
  /** The receipt that inserted the record (content-pack ownership), if any. */
  readonly ownerReceipt: { readonly contentDigest: string; readonly archiveSha256: string; readonly releaseId: string } | null;
  /** The workspace's Release with the artifact's release id, if any. */
  readonly release: { readonly id: string; readonly manifestHash: string } | null;
  /** The owner receipt's pack carried a consistent provenance statement for this record (checked when it was installed). */
  readonly carriedStatement: boolean;
}
/**
 * A local released Demo record that arrived inside a re-export of the SAME Release now being received (its owner receipt
 * is that Release's): the workspace already holds this Release in the re-exported form, so the original pack is the same
 * installed Release (the receipt check decides the rest). Any other Release still needs the Demo provenance.
 */
export function sameReleaseReExport(provenance: LegacyDemoProvenance, incomingReleaseId: string): boolean {
  return provenance.ownerReceipt !== null && provenance.ownerReceipt.releaseId === incomingReleaseId;
}
/** The provenance statement for one released record, as an exporter writes it into `manifest.keywordProvenance`. */
export const legacyClaimOf = (legacy: LegacyDemoKeyword) => ({ keywordId: legacy.id, canonicalKey: legacy.canonicalKey, source: legacy.source });
/** Whether `claims` (a manifest's keywordProvenance) states exactly this released record's provenance. */
export function claimStates(claims: unknown, legacy: LegacyDemoKeyword): boolean {
  if (!Array.isArray(claims)) return false;
  const expected = canonicalJson(legacyClaimOf(legacy));
  return claims.some((entry) => canonicalJson(entry) === expected);
}
/** Checks a pack's provenance statements: each names a released record the pack carries, exactly as released. Returns
 * the problem, or null. */
export function keywordProvenanceProblem(claims: readonly unknown[] | undefined, keywords: readonly Row[]): string | null {
  for (const entry of claims ?? []) {
    const id = (entry as { keywordId?: unknown }).keywordId;
    const legacy = LEGACY_DEMO_KEYWORDS.find((k) => k.id === id);
    if (legacy === undefined) return `Keyword provenance names an unrecognized Keyword ${String(id)}`;
    if (canonicalJson(entry) !== canonicalJson(legacyClaimOf(legacy))) return `Keyword provenance for ${legacy.canonicalKey} does not match the released record`;
    const row = keywords.find((k) => k.id === legacy.id);
    if (row === undefined || legacyDemoKeywordOf(row) !== legacy) return `Keyword provenance for ${legacy.canonicalKey} names a record the pack does not carry as released`;
  }
  return null;
}
export function legacyProvenanceHolds(legacy: LegacyDemoKeyword, provenance: LegacyDemoProvenance): boolean {
  const s = legacy.source;
  // Transferred: the record came inside a pack that stated (consistently, checked on install) its verified Demo provenance.
  if (provenance.carriedStatement && provenance.ownerReceipt !== null) return true;
  if (s.kind === "PACK") {
    const r = provenance.ownerReceipt;
    return r !== null && r.contentDigest === s.contentDigest && r.archiveSha256 === s.archiveSha256 && r.releaseId === s.releaseId;
  }
  // The 0.1.0 Demo workspace was restored from its backup (no pack receipt): the backup's Release must still be there.
  return provenance.ownerReceipt === null && provenance.release !== null && provenance.release.id === s.releaseId && provenance.release.manifestHash === s.manifestHash;
}
/**
 * P-03: may this incoming Keyword be the workspace's Keyword although their Categories differ? Only for the legacy Demo
 * records against the Affinity Alignment Category: (a) the LOCAL record is a released Demo record whose provenance the
 * workspace still holds and the incoming one is in Affinity Alignment — the workspace keeps its uncategorized record; or
 * (a') the LOCAL record arrived in a re-export of the same Release being received; or
 * (b) the INCOMING record is a released Demo record (a Release re-exported from such a workspace) and the local one is in
 * Affinity Alignment — the workspace keeps its categorized record. Returns which, or null (a conflict).
 */
export function legacyDemoKeywordMatch(input: {
  readonly local: Row; readonly incoming: Row;
  readonly localCategoryKey: string | null; readonly incomingCategoryKey: string | null;
  readonly localProvenance: LegacyDemoProvenance;
  /** The Release of the pack being received. */
  readonly incomingReleaseId: string;
}): "LOCAL_LEGACY" | "INCOMING_LEGACY" | null {
  const { local, incoming, localCategoryKey, incomingCategoryKey } = input;
  if (local.canonicalKey !== incoming.canonicalKey) return null;
  const localLegacy = legacyDemoKeywordOf(local), incomingLegacy = legacyDemoKeywordOf(incoming);
  if (localLegacy !== null && incomingLegacy === null && incomingCategoryKey === LEGACY_DEMO_CATEGORY_KEY && (legacyProvenanceHolds(localLegacy, input.localProvenance) || sameReleaseReExport(input.localProvenance, input.incomingReleaseId))) return "LOCAL_LEGACY";
  if (incomingLegacy !== null && localLegacy === null && localCategoryKey === LEGACY_DEMO_CATEGORY_KEY) return "INCOMING_LEGACY";
  return null;
}
