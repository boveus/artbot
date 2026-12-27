import { randomSequence } from './random'
import { gardenCells, type XY } from './voronoi'

// Adapted from Lingdong Huang's method for procedural ornament at MIT Media Lab.
// https://www.media.mit.edu/projects/non-overlapping-floral-patterns/overview/

// A gesture replaces its Shape each frame but keeps the study's variant.
// Keep both ends of a transition warm without retaining old performances.
export function byVariant<T>(build: (random: () => number) => T) {
  const plans = new Map<number, T>()
  return (variant: number): T => {
    if (!plans.has(variant)) {
      if (plans.size >= 3) plans.delete(plans.keys().next().value!)
      plans.set(variant, build(randomSequence(Math.floor(variant * 2 ** 32))))
    }
    return plans.get(variant)!
  }
}

// Superellipses give each print a different silhouette without drawing a frame.
export function field(random: () => number, count: number, heavy: number) {
  const exponent = 0.36 + random() * 0.72
  const curve = (x: number) => Math.sign(x) * Math.abs(x) ** exponent
  const skew = (random() - 0.5) * 0.32
  const rim = Array.from({ length: 24 }, (_, i): XY => {
    const angle = (Math.PI * 2 * (i + 0.5)) / 24
    const y = 242 * curve(Math.sin(angle))
    return [441 * curve(Math.cos(angle)) + skew * y, y]
  })
  return gardenCells(random, rim, count, heavy)
}
