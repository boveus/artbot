// A seed is kept for one performance and for matched experiments, never as part of the personality.
export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const clamp = (n: number, low = 0, high = 1) => Math.max(low, Math.min(high, n))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => (1 - Math.cos(Math.PI * clamp(t))) * 0.5
