import { describe, expect, it } from 'vitest'
import { garden } from './floral'
import { geodes } from './geodes'
import { contour, contours, createShape, lineCount, morph } from './geometry'
import { field } from './layout'
import { mosaic, mosaicPlan } from './mosaic'
import { Performance } from './performance'
import { randomSequence } from './random'
import type { XY } from './voronoi'

function inside(face: XY[], [x, y]: number[]) {
  return face.every(([a, b], i) => {
    const [c, d] = face[(i + 1) % face.length]
    return (c - a) * (y - b) - (d - b) * (x - a) >= -1e-6
  })
}

describe('shared layouts', () => {
  it.each(['floral', 'geodes', 'inlay', 'mosaic'] as const)(
    'starts %s in the live rotation, then moves on',
    (family) => {
      const art = new Performance(42, undefined, undefined, family)
      const { shape } = art.frame()
      expect(shape.family).toBe(family)
      expect(art.study.history.families).toEqual([family])
      const next = new Performance(42, undefined, art)
      expect(next.study.family).not.toBe(family)
      expect(next.learner).toBe(art.learner)
      for (const side of [0, 1]) {
        const print = contours(shape, side, 3, 51, 1)
        // Evict cached layouts. The same variant must still yield exactly the same drawing.
        for (let j = 0; j < 5; j++) contour({ ...shape, variant: j / 6 }, side, 0.5, 3)
        expect(contours(shape, side, 3, 51, 1)).toBe(print)
        expect(contours({ ...shape, variant: 0.38 }, side, 3, 51, 1)).not.toBe(print)
      }
      for (let i = 0; i < 1200 && art.study.number === 1; i++) art.step(0.1)
      expect(art.study.number).toBe(2)
      expect(art.study.family).not.toBe(family)
    },
  )

  it('ignores unrecognized openings without changing the seed', () => {
    const plain = new Performance(17)
    for (const name of ['__proto__', 'missing', '']) {
      const other = new Performance(17, undefined, undefined, name)
      expect(other.frame()).toEqual(plain.frame())
      expect(other.study).toEqual(plain.study)
    }
  })

  it('fits every petal control point in its own cell and shares both leaf bases during a bend', () => {
    for (const seed of [11, 43, 58, 119, 209]) {
      const shape = createShape(randomSequence(seed), 'floral')
      const cells = field(randomSequence(Math.floor(shape.variant * 2 ** 32)), 31, 8)
      const [branches, petals] = garden(shape.variant)
      const centers = new Set(petals.map((p) => p.pivot!))
      expect(centers.size).toBe(11)
      for (const center of centers) {
        const cell = cells.find((face) => inside(face, center))!
        const controls = petals.filter((p) => p.pivot === center).flatMap((p) => p.points)
        expect(controls.every((p) => inside(cell, p))).toBe(true)
      }
      const count = lineCount(shape, 90, 0)
      expect(branches).toHaveLength(count)
      expect(count).toBeLessThanOrEqual(124)
      expect(petals).toHaveLength(lineCount(shape, 90, 1))
      const leaves = branches.filter((p) => p.pivot)
      expect(leaves).toHaveLength(40)
      for (let i = 0; i < leaves.length; i += 2) {
        const base = (j: number) =>
          contour(shape, 0, branches.indexOf(leaves[j]) / (count - 1), 3, {
            x: 90,
            y: 40,
            power: 0.68,
            age: 0.5,
          })[0]
        expect(base(i)).toEqual(base(i + 1))
      }
    }
  })

  it('keeps the moving geode controls within the same cells for both inks', () => {
    const shape = createShape(randomSequence(20), 'geodes')
    const cells = field(randomSequence(Math.floor(shape.variant * 2 ** 32)), 15, 2)
    for (const side of [0, 1]) {
      for (const t of [0, 9, 20, 60]) {
        const n = lineCount(shape, 90, side)
        for (let i = 0; i < n; i++) {
          const pts = geodes(shape, side, i / (n - 1), t)
          expect(pts.every((p) => inside(cells[i % 15], p))).toBe(true)
        }
      }
    }
  })

  it.each([11, 43, 58, 119])('fits mixed mosaic motifs inside their cells for seed %i', (seed) => {
    const shape = createShape(randomSequence(seed), 'mosaic')
    const plan = mosaicPlan(shape.variant)
    const motifs = new Set(plan.map(({ cell }) => cell.family))
    const fractals = ['canopy', 'dragon', 'gasket', 'nautilus', 'sierpinski']
    const count = [...motifs].filter((name) => fractals.includes(name)).length
    expect(count).toBeGreaterThanOrEqual(2)
    expect(motifs.size - count).toBeGreaterThanOrEqual(2)
    for (const side of [0, 1]) {
      expect(plan).toHaveLength(lineCount(shape, 90, side))
      for (const time of [0, 9, 36]) {
        const invalid = plan.findIndex(({ cell }, i) => {
          const points = mosaic(shape, side, i / (plan.length - 1), time)
          return points.length !== 12 || !points.every((p) => inside(cell.face, p))
        })
        expect(invalid, `ink ${side} at ${time}s`).toBe(-1)
      }
    }
  })

  it('varies the mix itself across seeds and stays within the drawing budget', () => {
    const mixes = new Set<string>()
    const families = new Set<string>()
    const random = randomSequence(381)
    for (let i = 0; i < 128; i++) {
      const plan = mosaicPlan(random())
      expect(plan.length).toBeLessThanOrEqual(124)
      const cells = new Set(plan.map(({ cell }) => cell))
      expect([8, 9, 10]).toContain(cells.size)
      const motifs = new Set([...cells].map((cell) => cell.family))
      for (const family of motifs) families.add(family)
      mixes.add([...motifs].sort().join(','))
    }
    expect(families.size).toBeGreaterThanOrEqual(14)
    expect(mixes.size).toBeGreaterThan(100)
  })

  it('keeps the cached mosaic intact through ripples and transitions', () => {
    const random = randomSequence(127)
    const shape = createShape(random, 'mosaic')
    const blend = morph(shape, createShape(random, 'floral'), 0.5)
    const ripple = { x: 62, y: -36, power: 0.68, age: 0.5 }
    for (const side of [0, 1]) {
      const print = contours(shape, side, 3, 51, 1)
      expect(contours(shape, side, 3, 51, 1, ripple)).not.toBe(print)
      expect(contours(blend, side, 3, 51, 1)).not.toBe(print)
      expect(contours(shape, side, 3, 51, 1)).toBe(print)
    }
  })
})
