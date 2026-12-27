import { describe, expect, it } from 'vitest'
import { createShape, lineCount, type Shape } from './geometry'
import { phyllotaxis } from './kinetic'
import { shoal } from './nature'
import { randomSequence } from './random'

function drawing(shape: Shape, time: number) {
  const draw = shape.family === 'shoal' ? shoal : phyllotaxis
  const n = lineCount(shape, 90)
  return Array.from({ length: 2 * n }, (_, i) =>
    draw(shape, i % 2, Math.floor(i / 2) / (n - 1), time),
  )
}

describe('spacing across both inks', () => {
  it('fits the projected ellipse inside each bisector without rounding it down to a disc', () => {
    const shape = createShape(randomSequence(283), 'phyllotaxis')
    for (const time of [0, 9.9, 28.7]) {
      const petals = drawing(shape, time)
      expect(petals).toHaveLength(200)
      const centers = petals.map((p) => [(p[0][0] + p[6][0]) / 2, (p[0][1] + p[6][1]) / 2])
      let clearance = Infinity
      let extension = 0
      for (const [i, [x, y]] of centers.entries()) {
        const [a, , , b] = petals[i]
        for (const [j, [u, v]] of centers.entries()) {
          if (i === j) continue
          const dx = u - x
          const dy = v - y
          const distance = Math.hypot(dx, dy)
          const projection = ([px, py]: number[]) => ((px - x) * dx + (py - y) * dy) / distance
          const width = Math.hypot(projection(a), projection(b))
          clearance = Math.min(clearance, distance / 2 - width)
          extension = Math.max(extension, Math.hypot(a[0] - x, a[1] - y) - distance / 2)
        }
      }
      expect(clearance).toBeGreaterThan(1.5)
      expect(extension).toBeGreaterThan(1)
    }
  })

  it('keeps the two ranks of birds spaced as they bank', () => {
    for (const seed of [21, 283, 1209]) {
      const shape = createShape(randomSequence(seed), 'shoal')
      for (const time of [0, 9.9, 28.7]) {
        // Knot 3 is the breast, independent of the wing beat.
        const birds = drawing(shape, time).map((p) => p[3])
        expect(birds).toHaveLength(120)
        let closest = Infinity
        for (const [i, [x, y]] of birds.entries()) {
          for (let j = 0; j < i; j++) {
            closest = Math.min(closest, Math.hypot(x - birds[j][0], y - birds[j][1]))
          }
        }
        expect(closest).toBeGreaterThan(14)
      }
    }
  })

  it.each(['shoal', 'phyllotaxis'] as const)(
    'replays %s after other studies and gestures',
    (family) => {
      const shape = createShape(randomSequence(22), family)
      const original = drawing(shape, 5)
      expect(drawing(shape, 6)).not.toEqual(original)
      expect(drawing({ ...shape, gap: 78 }, 5)).not.toEqual(original)
      for (let i = 1; i <= 5; i++) drawing(createShape(randomSequence(i), family), 5)
      expect(drawing(structuredClone(shape), 5)).toEqual(original)
    },
  )
})
