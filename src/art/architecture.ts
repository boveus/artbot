import type { Shape } from './geometry'

const { cos, sin, tanh, PI } = Math

// Divide each edge into thirds so a touch can bend even the straight lines.
function panel(a: number[], b: number[], c: number[], d: number[]) {
  const points = [a, b, c, d]
  const path: number[][] = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = points[i]
    const dx = (points[(i + 1) % 4][0] - x) / 3
    const dy = (points[(i + 1) % 4][1] - y) / 3
    path.push(points[i], [x + dx, y + dy], [x + 2 * dx, y + 2 * dy])
  }
  return path
}

// Each floor slides along two axes of an isometric grid. The landings
// move through the building as the two towers reach towards one another.
export function terraces(shape: Shape, side: number, s: number, time: number): number[][] {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const beat = f.phase + 0.17 * time
  const landing = (at: number) => 0.5 + 0.5 * tanh((s - at) * (17 + 7 * f.spread))
  const lower = landing(0.23 + 0.07 * sin(beat))
  const middle = landing(0.46 + 0.05 * sin(beat + 1))
  const upper = landing(0.72 + 0.08 * cos(beat))
  const step = side ? lower - middle + upper : 1 - lower + middle - upper
  const span = 166 + (f.breadth - 130) * 0.28 + 16 * sin(beat + 4 * s) - 22 * step
  const skew = span * (0.22 * cos(beat * 0.7 + s * f.wave * 3) + 0.5 * f.angle)
  const slope = 0.43 + 0.22 * shape.tilt + 0.05 * sin(beat)
  const x = sign * (118 + shape.gap * 0.39 + 133 * step + 18 * sin(beat + s * 3.5))
  const height = 129 - 222 * s - 18 * (lower + upper)
  const sway = 14 * cos(beat) + 11 * f.curl * sin(beat * 0.7 + 3 * s)
  const y = sign * (22 + shape.rise * 0.26) + height + sway
  return panel(
    [x + span, y - slope * skew],
    [x - skew, y + slope * span],
    [x - span, y + slope * skew],
    [x + skew, y - slope * span],
  )
}

// Walking each corner towards the next makes straight lines describe a
// curved aperture. The fourth vertex creases the long edge of the triangle.
export function prism(shape: Shape, side: number, s: number, time: number): number[][] {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const beat = f.phase + 0.14 * time
  const a = [
    sign * (f.reach * 0.96 + 16 * cos(beat)),
    -sign * (124 + 85 * f.angle + 49 * sin(beat)),
  ]
  const b = [sign * (148 + 182 * shape.tilt + 61 * cos(beat * 0.81)), sign * (207 + 22 * sin(beat))]
  const c = [sign * (shape.gap * 0.78 - 209 + 52 * sin(beat)), -sign * (171 + shape.rise * 0.56)]
  const turn = s * (0.57 + 0.13 * sin(beat * 0.8) + 0.08 * f.spread)
  const walk = (p: number[], q: number[]) => [
    p[0] + (q[0] - p[0]) * turn,
    p[1] + (q[1] - p[1]) * turn,
  ]
  const start = walk(a, b)
  const end = walk(c, a)
  const crease = sign * sin(s * PI) * (21 + 14 * f.curl) * cos(beat + 3 * s)
  return panel(start, walk(b, c), end, [
    (start[0] + end[0]) / 2 + crease,
    (start[1] + end[1]) / 2 + crease,
  ])
}

// Warp and weft share a moving sheet. Each thread goes out along one
// edge and back along the other, tapering to a point at the selvage.
export function loom(shape: Shape, side: number, s: number, time: number): number[][] {
  const fan = shape.fans[side]
  const roll = 0.14 * time + shape.fans[0].phase
  const lift = 0.11 * time + shape.fans[1].phase
  const t = 2 * s - 1
  const row = t + 0.044 * sin(t * 9 + fan.phase + time * 0.2) * (1 - t * t)
  const shift = (side ? 1 : -1) * (shape.gap * 0.24 + 15 * sin(lift))
  function sheet(along: number) {
    const u = side ? along : row
    const v = side ? row : along
    const bend = (51 + 17 * fan.curl) * (1 - 0.17 * u * u) * sin(v * 3.2 + u * 2.1 + roll)
    const x = 354 * u + bend + 32 * shape.tilt * v + shift
    const y =
      148 * v +
      78 * sin(u * 3.6 + v * 1.15 + lift) +
      24 * cos(v * 3.4 - u * fan.wave * 2 + roll) +
      shape.rise * u * 0.41
    // Bring the corners in so the sheet also fits the rotated portrait view.
    return [x, y * (1 - 0.27 * (x / 440) ** 2)]
  }
  const a = sheet(-1)
  const b = sheet(-2 / 3)
  const c = sheet(-1 / 3)
  const d = sheet(0)
  const e = sheet(1 / 3)
  const f = sheet(2 / 3)
  const g = sheet(1)
  // Share a tangent where the two halves meet.
  for (let i = 0; i < 2; i++) {
    const slope = (e[i] - c[i]) / 2
    c[i] = d[i] - slope
    e[i] = d[i] + slope
  }
  const offset = (p: number[], k: number) => (side ? [p[0], p[1] + k] : [p[0] + k, p[1]])
  const w = (side ? 1.08 : 2.48) * (1 + 0.3 * cos(roll + t * 7))
  return [
    a,
    offset(b, w * 0.67),
    offset(c, w),
    offset(d, w),
    offset(e, w),
    offset(f, w * 0.67),
    g,
    offset(f, -w * 0.67),
    offset(e, -w),
    offset(d, -w),
    offset(c, -w),
    offset(b, -w * 0.67),
  ]
}
