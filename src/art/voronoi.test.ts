import { describe, expect, it } from 'vitest'
import { randomSequence } from './random'
import { bestCandidates, centroid, gardenCells, type XY } from './voronoi'

function outline(n: number, power: number): XY[] {
  const curve = (x: number) => Math.sign(x) * Math.abs(x) ** power
  return Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n
    return [440 * curve(Math.cos(t)), 245 * curve(Math.sin(t))]
  })
}

function area(face: XY[]) {
  return face.reduce((sum, [x, y], i) => {
    const [u, v] = face[(i + 1) % face.length]
    return sum + (x * v - y * u) / 2
  }, 0)
}

function turn(a: XY, b: XY, p: XY) {
  return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
}

describe('seeded garden cells', () => {
  it.each([
    [17, 32, 6, 24, 1],
    [831, 40, 8, 48, 1],
    [10571, 44, 10, 64, 0.65],
    [98341, 36, 7, 12, 0.5],
  ])('tiles a convex boundary with shared corners for seed %i', (seed, count, heavy, n, power) => {
    const boundary = outline(n, power)
    const cells = gardenCells(randomSequence(seed), boundary, count, heavy)
    expect(cells).toHaveLength(count)
    expect(cells).toEqual(gardenCells(randomSequence(seed), boundary, count, heavy))
    expect(boundary).toEqual(outline(n, power))

    const vertices = [...new Set(cells.flat())]
    expect(vertices).toEqual(expect.arrayContaining(boundary))
    const positions = new Set(vertices.map(([x, y]) => x.toFixed(6) + ',' + y.toFixed(6)))
    expect(positions.size).toBe(vertices.length)
    const onLeft = (p: XY, i: number) => turn(boundary[i], boundary[(i + 1) % n], p)
    expect(vertices.every((p) => boundary.every((_, i) => onLeft(p, i) > -1e-7))).toBe(true)

    const edges = new Map<XY, Set<XY>>()
    for (const face of cells) {
      const n = face.length
      expect(n).toBeGreaterThanOrEqual(3)
      expect(face.every((p, i) => turn(p, face[(i + 1) % n], face[(i + 2) % n]) > 0)).toBe(true)
      face.forEach((p, i) => {
        const q = face[(i + 1) % n]
        if (!edges.has(p)) edges.set(p, new Set())
        edges.get(p)!.add(q)
      })
    }
    // Every interior edge has an exact reverse using the same objects.
    let edgeCount = 0
    for (const [p, adjacent] of edges) {
      for (const q of adjacent) {
        if (edges.get(q)?.has(p)) {
          edgeCount += 0.5
        } else {
          edgeCount++
          const rim = boundary.some(
            (_, i) => Math.abs(onLeft(p, i)) + Math.abs(onLeft(q, i)) < 1e-7,
          )
          expect(rim).toBe(true)
        }
      }
    }
    expect(vertices.length - edgeCount + cells.length).toBe(1)
    const total = cells.reduce((sum, face) => sum + area(face), 0)
    const large = cells.slice(0, heavy).reduce((sum, face) => sum + area(face), 0)
    expect(total).toBeCloseTo(area(boundary), 6)
    expect(large / heavy).toBeGreaterThan((1.25 * (total - large)) / (count - heavy))
  })

  it('finds the area centroid even when one face has extra vertices', () => {
    const rectangle: XY[] = [
      [1, 2],
      [2, 2],
      [7, 2],
      [7, 10],
      [1, 10],
    ]
    expect(centroid(rectangle)).toEqual([4, 6])
  })

  it('spreads sites using a custom sampler without requiring a polygon', () => {
    const random = randomSequence(153)
    const points = bestCandidates(() => [random() * 200, random() * 80], 24)
    expect(points).toHaveLength(24)
    const spaced = points.every(([x, y], i) =>
      points.every(([u, v], j) => i === j || Math.hypot(u - x, v - y) > 8),
    )
    expect(spaced).toBe(true)
  })
})
