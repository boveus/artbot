import { canopy, dragon, gasket, nautilus, sierpinski } from './fractals'
import type { Family, Shape } from './geometry'
import { tiles } from './kinetic'
import { byVariant, field } from './layout'
import { herringbone, orrery, pinwheels, totems } from './patterns'
import { facets, keys, labyrinth, lens } from './print'
import { centroid, type XY } from './voronoi'

// A miniature is a complete unit of a larger drawing, such as one wheel,
// a patch of tiles, or all the branches up to a particular depth.
type Motif = {
  family: Family
  count: number
  draw: (shape: Shape, side: number, index: number, time: number) => number[][]
}

// Read a rectangular patch in the source's row order. Its drawing function
// takes a fractional position, with 1 selecting its last contour.
function patch(
  family: Family,
  draw: Motif['draw'],
  last: number,
  start: number,
  columns: number,
  rows = 1,
  stride = columns,
): Motif {
  return {
    family,
    count: rows * columns,
    draw: (shape, side, i, time) =>
      draw(shape, side, (start + (i % columns) + stride * Math.floor(i / columns)) / last, time),
  }
}

const blocks = [
  patch('tiles', tiles, 59, 24, 2, 2, 10),
  patch('labyrinth', labyrinth, 111, 47, 3, 3, 14),
  patch('facets', facets, 44, 12, 3, 2, 9),
  patch('lens', lens, 119, 43, 2, 4, 10),
  patch('keys', keys, 29, 11, 8),
  patch('pinwheels', pinwheels, 59, 28, 4),
  patch('orrery', orrery, 89, 0, 6),
  patch('herringbone', herringbone, 71, 27, 2, 3, 8),
  patch('totems', totems, 53, 12, 2, 3, 9),
]

function packing(count: number): Motif {
  return {
    family: 'gasket',
    count,
    // Skip the enclosing disc. It would cover all the inner circles in solid ink.
    draw: (shape, side, i, time) => gasket(shape, 1 - side, (i + side) / 81, time),
  }
}

function fractals(small: boolean): Motif[] {
  const triangle = small ? 2 : 3
  const crease = small ? 3 : 4
  return [
    {
      family: 'sierpinski',
      count: 3 ** triangle,
      draw: (shape, side, i, t) => sierpinski(shape, side, i / (3 ** triangle - 1), t, triangle),
    },
    {
      family: 'dragon',
      count: 2 ** crease,
      draw: (shape, side, i, t) => dragon(shape, side, i / (2 ** crease - 1), t, crease),
    },
    packing(small ? 9 : 20),
  ]
}

const small = fractals(true)
const features: Motif[] = [
  ...fractals(false),
  // One wall per chamber, and the trunk plus three levels on each bough.
  patch('nautilus', nautilus, 79, 0, 1, 20, 4),
  {
    family: 'canopy',
    count: 22,
    draw: (shape, side, i, t) =>
      canopy(shape, side, (i ? 1 + ((i - 1) % 7) + 31 * Math.floor((i - 1) / 7) : 0) / 93, t),
  },
]

function frame(face: XY[]) {
  const [x, y] = centroid(face)
  const xs = face.map((p) => p[0])
  const ys = face.map((p) => p[1])
  const width = (Math.max(...xs) - Math.min(...xs)) / 2
  const height = (Math.max(...ys) - Math.min(...ys)) / 2
  let area = 0
  // In coordinates relative to the centroid, each wall is nx*u + ny*v = 1.
  const walls = face.map(([a, b], i) => {
    const [c, d] = face[(i + 1) % face.length]
    const cross = (d - b) * (a - x) + (a - c) * (b - y)
    area += cross / 2
    return { nx: (d - b) / cross, ny: (a - c) / cross }
  })
  return { face, x, y, width, height, area, walls }
}

type Cell = ReturnType<typeof frame> &
  Motif & {
    variant: number
    phase: number
    turn: number
    reverse: boolean
  }

export const mosaicPlan = byVariant((random) => {
  const take = <T>(pool: T[]) => pool.splice(Math.floor(random() * pool.length), 1)[0]
  const cells = field(random, 8 + Math.floor(3 * random()), 2)
    .map(frame)
    .sort((a, b) => b.area - a.area)

  // Give the two largest cells different fractals. Repeat a smaller selection
  // across the rest, keeping the same printing blocks in each repetition.
  // At most 27 + 22 + 8 * 9 = 121 contours per ink.
  const large = features.slice()
  const details = blocks.slice()
  const accents = [take(details), take(details), small[Math.floor(random() * small.length)]]
  if (random() < 0.5) accents.push(take(details))
  const repeats = accents.map((motif) => ({ ...motif, variant: random() }))
  return cells.flatMap((bounds, i) => {
    const motif = i < 2 ? { ...take(large), variant: random() } : repeats[(i - 2) % repeats.length]
    const cell: Cell = {
      ...bounds,
      ...motif,
      phase: random() * 2 * Math.PI,
      turn: (Math.floor(random() * 4) * Math.PI) / 2,
      reverse: random() < 0.5,
    }
    return Array.from({ length: cell.count }, (_, index) => ({ cell, index }))
  })
})

function fit(cell: Cell, shape: Shape, time: number) {
  const local = { ...shape, family: cell.family, variant: cell.variant }
  const inks = [0, 1].map((side) =>
    Array.from({ length: cell.count }, (_, index) =>
      cell.draw(local, cell.reverse ? 1 - side : side, index, time + cell.phase * 3),
    ),
  )
  // Fit both inks together so hinges, seams and tangent circles share a map.
  const paths = inks[0].concat(inks[1])
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const path of paths)
    for (const [x, y] of path) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }

  const beat = time * 0.24 + cell.phase + shape.fans[0].phase
  const angle = cell.turn + 0.13 * Math.sin(beat) + shape.tilt
  const c = Math.cos(angle),
    d = Math.sin(angle)
  const margin = 0.95 + 0.018 * Math.cos(beat) - shape.gap * 0.0004
  let farthest = 0
  for (const path of paths)
    for (const point of path) {
      const a = (2 * point[0] - left - right) / (right - left)
      const b = (2 * point[1] - top - bottom) / (bottom - top)
      const u = (c * a - d * b) * cell.width
      const v = (d * a + c * b) * cell.height
      // Use a rounded square for the source. Its radius reaches one on
      // each edge. Map that fraction onto the ray to the nearest wall
      // instead of clipping several controls onto the same edge.
      const radius = Math.sqrt(a * a + b * b - a * a * b * b)
      let reach = 0
      for (const { nx, ny } of cell.walls) reach = Math.max(reach, nx * u + ny * v)
      farthest = Math.max(farthest, reach)
      point[0] = u
      point[1] = v
      point[2] = reach ? radius / reach : 0
    }
  // Blend with a uniform fit so the thinner branches and folds hold
  // their shape. Both fits are inside the same convex polygon.
  const rigid = cell.family === 'canopy' || cell.family === 'dragon' || cell.family === 'facets'
  const warp = rigid ? 0.36 : 0.77
  return (side: number, index: number) =>
    inks[side][index].map(([u, v, stretch]) => {
      const scale = margin * ((1 - warp) / farthest + warp * stretch)
      return [cell.x + u * scale, cell.y + v * scale]
    })
}

// A frame asks for each contour individually. Fit each cell once, then hand
// out independent controls for the renderer to bend and interpolate in place.
const frames = new WeakMap<Cell, { shape: Shape; time: number; project: ReturnType<typeof fit> }>()

export function mosaic(shape: Shape, side: number, s: number, time: number): number[][] {
  const plan = mosaicPlan(shape.variant)
  const { cell, index } = plan[Math.round(s * (plan.length - 1))]
  let cached = frames.get(cell)
  if (!cached || cached.shape !== shape || cached.time !== time) {
    cached = { shape, time, project: fit(cell, shape, time) }
    frames.set(cell, cached)
  }
  return cached.project(side, index)
}
