// Keyed randomness: every draw depends only on seed + stream + entity + attempt,
// so changing one branch never reshuffles unrelated events.
export function draw(seed: number, stream: string, entity: string | number, attempt = 0): number {
  const k = stream + '|' + entity + '|' + attempt
  let h = (2166136261 ^ Math.imul(seed, 0x9e3779b1)) >>> 0
  for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export const intBetween = (u: number, lo: number, hi: number) => lo + Math.min(hi - lo, Math.floor(u * (hi - lo + 1)))
export function triangular(u: number, a: number, m: number, b: number) {
  if (b <= a) return a
  const f = (m - a) / (b - a)
  return u < f ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m))
}
