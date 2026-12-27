import { describe, expect, it } from 'vitest'
import { contour, contours, createShape, families, lineCount, lineStyle, morph } from './geometry'
import { randomSequence } from './random'
import { Performance, observe } from './performance'
import { inks } from './palettes'
import { recentStudies } from './studies'

const random = randomSequence(93054)
const shapes = families.map((name) => createShape(random, name))

describe('the drawing repertoire', () => {
  it.each(families)('draws, moves and bends both layers of %s', (family) => {
    const shape = createShape(randomSequence(283), family)
    const motion = observe({ ...new Performance(171).frame(), shape }, 0)
    expect(motion.motion).toBeGreaterThan(0)
    for (const value of Object.values(motion)) expect(value >= 0 && value <= 1).toBe(true)
    for (const side of [0, 1]) {
      const first = contours(shape, side, 0, 90, 1)
      expect(first.match(/M/g)).toHaveLength(lineCount(shape, 90, side))
      expect(first).not.toEqual(contours(shape, side, 1, 90, 1))
      const [x, y] = contour(shape, side, 0, 0)[0]
      const ripple = { x: x + 25, y: y + 39, age: 0, power: 0.65 }
      expect(first).not.toEqual(contours(shape, side, 0, 90, 1, ripple))
      expect(contours(shape, side, 0, 90, 0)).toBe('')
      for (let n = 0; n < 30; n++) {
        const points = contour(shape, side, n / 29, n * 2.4, ripple)
        expect(points).toHaveLength(12)
        // All cubic controls, and thus the curves, stay inside the portrait frame.
        expect(points.every(([u, v]) => Math.abs(u) <= 544 && Math.abs(v) <= 310)).toBe(true)
      }
    }
  })

  it('produces a distinct silhouette for every family with the same shape parameters', () => {
    const prints = families.map((family) => {
      const shape = createShape(randomSequence(21), family)
      return contours(shape, 0, 4, 51, 1)
    })
    expect(new Set(prints)).toHaveLength(families.length)
  })

  it('can print all 64 pairs of motifs in each of the six patterned layouts', () => {
    for (const family of [
      'orrery',
      'pinwheels',
      'arcade',
      'totems',
      'helix',
      'herringbone',
    ] as const) {
      const shape = createShape(randomSequence(21), family)
      const prints = new Set<string>()
      for (let i = 0; i < 64; i++) {
        shape.variant = (i + 0.5) / 64
        const pair = [0, 1].map((side) => contour(shape, side, 0.5, 4))
        expect(
          pair.every((points) => points.length === 12 && points.flat().every(Number.isFinite)),
        ).toBe(true)
        prints.add(JSON.stringify(pair))
      }
      expect(prints.size).toBe(64)
    }
  })

  it('can transform between all families, including very different line counts', () => {
    for (const a of shapes)
      for (const b of shapes) {
        if (a === b) continue
        const mid = morph(a, b, 0.5)
        for (const side of [0, 1]) {
          const d = contours(mid, side, 2, 51, 1)
          expect(d).not.toMatch(/NaN|Infinity|undefined/)
          expect(d.match(/Z/g)).toHaveLength(
            Math.max(lineCount(a, 51, side), lineCount(b, 51, side)),
          )
          for (const t of [0.000001, 0.999999]) {
            const blend = morph(a, b, t)
            const end = t < 0.5 ? a : b
            const sample = contour(blend, side, 0.4, 2)
            const expected = contour(end, side, 0.4, 2)
            expect(
              sample.every(
                ([x, y], i) => Math.hypot(x - expected[i][0], y - expected[i][1]) < 0.002,
              ),
            ).toBe(true)
            expect(lineStyle(blend, 51).fill).toBeCloseTo(lineStyle(end, 51).fill)
          }
        }
      }
  })

  it('reads the original opening without restoring a drawing', () => {
    const storage = {
      getItem: () => JSON.stringify({ fold: 0, palette: 2, title: 0 }),
      setItem: () => {},
    }
    expect(recentStudies(storage)).toEqual({ families: ['fan'], palettes: [2] })
    for (let i = 0; i < 80; i++) {
      const { study } = new Performance(i, storage)
      expect(['fan', 'ribbon', 'rosette']).not.toContain(study.family)
      expect(study.palette).not.toBe(inks[2])
    }
  })
})
