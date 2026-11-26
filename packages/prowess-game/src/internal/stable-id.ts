/**
 * RULES-WO2 — a deterministic, bounded identifier for derived internal keys (infrastructure, not game math). Two
 * independent 32-bit FNV-1a passes (different seeds) give a 16-hex-digit digest, so an identifier built from long
 * authored keys stays short and two different key tuples do not collide by concatenation.
 */
function fnv1a(text: string, seed: number): string {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i++) {
    h = (h ^ text.charCodeAt(i)) >>> 0;
    // h × 16777619 (the FNV prime, 2^24 + 403) modulo 2^32, exact in double precision.
    h = ((h << 24) + h * 403) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** 16 lowercase hex digits identifying the ordered parts (joined with U+0000, which authored keys never contain). */
export function stableDigest(parts: readonly string[]): string {
  const identity = parts.join("\u0000");
  return `${fnv1a(identity, 0)}${fnv1a(identity, 0x5bd1e995)}`;
}
