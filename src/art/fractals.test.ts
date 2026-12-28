import { expect, it } from 'vitest'
import { dragon, sierpinski } from './fractals'
import { createShape } from './geometry'
import { randomSequence } from './random'

it.each([2, 3])('prints distinct, larger triangles at Sierpinski depth %i', (depth) => {
  const shape = createShape(randomSequence(381), 'sierpinski')
  const count = 3 ** depth
  const span = (p: number[][]) => Math.hypot(p[0][0] - p[9][0], p[0][1] - p[9][1])
  const fine = span(sierpinski(shape, 1, 0, 2))
  const triangles = Array.from({ length: count }, (_, i) =>
    sierpinski(shape, 1, i / (count - 1), 2, depth),
  )
  expect(new Set(triangles.map((p) => p[0].join(','))).size).toBe(count)
  // Allow for the independent opening and closing of each triangle.
  for (const p of triangles) {
    const ratio = span(p) / (fine * 2 ** (4 - depth))
    expect(ratio).toBeGreaterThan(0.8)
    expect(ratio).toBeLessThan(1.25)
  }
  expect(triangles[0]).not.toEqual(sierpinski(shape, 1, 0, 3, depth))
})

it.each([3, 4])('keeps all dragon folds connected at depth %i', (depth) => {
  const shape = createShape(randomSequence(107), 'dragon')
  const count = 2 ** depth
  // The hinge is halfway between the two edges of a strip.
  const hinge = (p: number[][], end: number) => p[end].map((x, axis) => (x + p[9 - end][axis]) / 2)
  for (const time of [0, 5]) {
    let previous = hinge(dragon(shape, 0, 0, time), 0)
    for (let i = 0; i < count; i++) {
      const strip = dragon(shape, 0, i / (count - 1), time, depth)
      hinge(strip, 0).forEach((x, axis) => expect(x).toBeCloseTo(previous[axis], 8))
      previous = hinge(strip, 3)
    }
    const tip = hinge(dragon(shape, 0, 1, time), 3)
    previous.forEach((x, axis) => expect(x).toBeCloseTo(tip[axis], 8))
  }
})
