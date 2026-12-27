import type { Shape } from './geometry'
import { byVariant, field } from './layout'
import { quadrilateral } from './print'
import { centroid } from './voronoi'

const { sin, cos, PI } = Math

// Cut each tile into fans. Two pieces share each fan, so the moving
// seam changes the ink ratio without breaking the perimeter of the tile.
export const pieces = byVariant((random) =>
  field(random, 18, 4).flatMap((face) => {
    const [x, y] = centroid(face)
    const phase = random() * PI * 2
    const reverse = random() < 0.5
    return face
      .map(([a, b], i) => {
        const [c, d] = face[(i + 1) % face.length]
        return { x, y, a, b, c, d, phase, reverse }
      })
      .filter(({ a, b, c, d }) => Math.hypot(a - c, b - d) > 4)
  }),
)

export function inlay(shape: Shape, side: number, s: number, time: number) {
  const tiles = pieces(shape.variant)
  const { x, y, a, b, c, d, phase, reverse } = tiles[Math.round(s * (tiles.length - 1))]
  const [first, second] = shape.fans
  const t = 0.39 * time * shape.hand + phase + 0.65 * first.phase
  const pulse = sin(0.014 * x - 0.34 * time + second.phase)
  const ratio = 0.5 + (0.18 + 0.065 * first.curl) * sin(t + 0.012 * (b + d))
  const edge = 0.935 - 0.00058 * shape.gap + 0.022 * pulse
  const opening = 0.18 + 0.14 * cos(t * 0.87) + 0.08 * second.spread
  const right = !!side !== reverse
  const u = right ? ratio + 0.017 : 0.017
  const v = right ? 0.983 : ratio - 0.017
  const corner = (fraction: number, depth: number) => {
    const px = x + edge * depth * (a + fraction * (c - a) - x)
    const py = y + edge * depth * (b + fraction * (d - b) - y)
    return [
      px + 0.36 * py * shape.tilt + 14 * sin(py * 0.009 + time * 0.22),
      py + shape.rise * 0.3 + 12 * sin(px * 0.008 - 0.26 * time),
    ]
  }
  return quadrilateral(corner(u, opening), corner(u, 1), corner(v, 1), corner(v, opening))
}
