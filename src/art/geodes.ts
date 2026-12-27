import type { Shape } from './geometry'
import { byVariant, field } from './layout'
import type { XY } from './voronoi'

const { sin, cos, PI } = Math
const stones = 15

// Space eight Bézier handles by distance around the cell. Try several
// starting positions and keep the octagon that captures the most area.
function outline(cell: XY[]) {
  let perimeter = 0
  const edges = cell.map(([x, y], i) => {
    const [u, v] = cell[(i + 1) % cell.length]
    const length = Math.hypot(u - x, v - y)
    const start = perimeter
    perimeter += length
    return { x, y, dx: (u - x) / length, dy: (v - y) / length, start }
  })
  let handles: XY[] = []
  let best = 0
  for (let step = 0; step < 12; step++) {
    let edge = 0
    const points = Array.from({ length: 8 }, (_, i): XY => {
      const d = ((i + step / 12) * perimeter) / 8
      while (edge + 1 < edges.length && edges[edge + 1].start < d) edge++
      const { x, y, dx, dy, start } = edges[edge]
      return [x + dx * (d - start), y + dy * (d - start)]
    })
    const area = points.reduce((sum, [x, y], i) => {
      const [u, v] = points[(i + 1) % 8]
      return sum + x * v - y * u
    }, 0)
    if (area > best) {
      handles = points
      best = area
    }
  }
  const x = handles.reduce((sum, p) => sum + p[0], 0) / 8
  const y = handles.reduce((sum, p) => sum + p[1], 0) / 8
  const radius = Math.min(...edges.map((e) => (y - e.y) * e.dx - (x - e.x) * e.dy))
  return { handles, x, y, radius }
}

const layout = byVariant((random) =>
  field(random, stones, 2).map((cell) => ({
    ...outline(cell),
    phase: random() * 2 * PI,
    speed: 0.21 + 0.19 * random(),
  })),
)

// Grow all fifteen stones together. Alternate the innermost ink between
// neighbours, keeping both inks on the same drifting axis within a stone.
export function geodes(shape: Shape, side: number, s: number, time: number): number[][] {
  const n = Math.round(s * 104)
  const index = n % stones
  const layer = 2 * Math.floor(n / stones) + ((index + side) % 2)
  const { handles, x, y, radius, phase, speed } = layout(shape.variant)[index]
  const f = shape.fans[index % 2]
  const beat = phase + f.phase + time * speed * shape.hand
  const drift = radius * (0.19 + 0.11 * f.spread)
  const cx = x + drift * cos(beat + f.angle * 2 + shape.tilt)
  const cy = y + drift * 0.8 * sin(beat * 1.3 + shape.rise * 0.013)
  const depth = layer / 13
  const core = 0.1 + 0.00037 * shape.gap + 0.023 * cos(beat + phase)
  const r = core + (0.948 - core) * depth
  const swell = r * (1 - r) * (0.12 + 0.074 * f.curl)
  const wave = beat + depth * (2.8 + f.wave)
  const points: number[][] = []
  for (let j = 0; j < 4; j++) {
    // Each pair slides between the moving core and the convex rim.
    // Their midpoint is the shared knot, with equal tangents on both sides.
    const scale = r + swell * sin(wave + j * 2.48)
    const a = handles[j * 2],
      b = handles[j * 2 + 1]
    const u = cx + (a[0] - cx) * scale
    const v = cy + (a[1] - cy) * scale
    const w = cx + (b[0] - cx) * scale
    const z = cy + (b[1] - cy) * scale
    points[3 * j] = [(u + w) / 2, (v + z) / 2]
    points[3 * j + 1] = [w, z]
    points[(3 * j + 11) % 12] = [u, v]
  }
  return points
}
