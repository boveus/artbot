import type { Shape } from './geometry'

const { sin, cos, PI } = Math
const tau = PI * 2

// Each corner gets its own two handles so a visitor can bend a straight edge.
export function quadrilateral(a: number[], b: number[], c: number[], d: number[]) {
  const corners = [a, b, c, d]
  const points: number[][] = []
  for (let i = 0; i < 4; i++) {
    const [x, y] = corners[i]
    const dx = (corners[(i + 1) % 4][0] - x) / 3
    const dy = (corners[(i + 1) % 4][1] - y) / 3
    points.push(corners[i], [x + dx, y + dy], [x + 2 * dx, y + 2 * dy])
  }
  return points
}

// Two quarter-rings in each square. Measure the width at the shared edge
// so a pulse can cross into the next square without breaking the channel.
export function labyrinth(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 111)
  const col = i % 14
  const row = Math.floor(i / 14)
  const { variant, hand, fans } = shape
  const layout =
    variant < 0.33
      ? col + Math.floor(row / 2)
      : variant < 0.67
        ? row * col + Math.floor((col + row) / 2)
        : Math.floor(1000 * sin(i * 31 + variant * 102))
  const sy = (side + row + col) % 2 ? -1 : 1
  const sx = layout % 2 ? -sy : sy
  const x = col - 6.5 - sx / 2
  const y = row - 3.5 - sy / 2
  const beat = 0.33 * time + fans[0].phase
  const width = (u: number, v: number) =>
    9 -
    0.024 * shape.gap +
    (1.8 + fans[0].curl) * sin(u * 0.81 + v * hand * 0.67 + beat) +
    1.6 * sin(v * 1.7 - time * 0.19 + fans[1].phase)
  const wx = width(x + sx / 2, y)
  const wy = width(x, y + sy / 2)
  const a = 30 + wx
  const b = 30 + wy
  const c = 30 - wx
  const d = 30 - wy
  const k = 0.55228475
  return [
    [a, 0], [a, b * k], [a * k, b],
    [0, b], [0, b], [0, d],
    [0, d], [c * k, d], [c, d * k],
    [c, 0], [c, 0], [a, 0],
  ].map(([u, v]) => {
    const px = 60 * x + sx * u
    const py = 60 * y + sy * v
    return [
      hand * (px + py * shape.tilt * 0.46 + 13 * sin(py / 104 + beat * 0.6)),
      py + (10 + shape.rise * 0.12) * sin(px / 147 + time * 0.14),
    ]
  })
}

// A travelling magnifier pinches the outer ranks of a checkerboard.
// Warp the four corners independently to keep every check sharply cut.
export function lens(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 119)
  const row = Math.floor(i / 10)
  const col = (i % 10) * 2 + ((side + row) % 2)
  const [a, b] = shape.fans
  const beat = time * 0.21 + shape.variant * tau
  const cx = 0.39 * sin(beat + a.phase * 0.35) + a.angle * 0.28
  const cy = 0.29 * cos(beat * 1.31 + b.phase * 0.4) + shape.rise * 0.002
  const twist = shape.hand * (0.46 + 0.44 * sin(beat * 0.83) + shape.tilt)
  const size = 0.84 - 0.0013 * shape.gap + 0.09 * cos(beat + row * 0.63 + col * 0.33)
  function corner(h: number, v: number) {
    const x = (col - 9.5 + h * size) / 10
    const y = (row - 5.5 + v * size) / 6
    const u = x - cx
    const w = y - cy
    const scale = (0.94 + 0.28 * a.spread) * Math.exp(-4.2 * u * u - 2.5 * w * w)
    return [
      417 * (x + (u - 0.57 * twist * w) * scale * (1 - x * x)) + 16 * sin(y * 3 + beat),
      224 * (y + (w + twist * u) * scale * (1 - y * y)) + 20 * cos(x * 4 - beat),
    ]
  }
  return quadrilateral(corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5))
}

// The paper makes the third face of each block. Lift the two ink faces
// together along the diagonal so the light always falls from above.
export function facets(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 44)
  const u = (i % 9) - 4
  const v = Math.floor(i / 9) - 2
  const [a, b] = shape.fans
  const beat = time * 0.26 + a.phase
  const wave = sin(u * (0.86 + 0.48 * shape.variant) - v * b.wave + beat)
  const lift = 6 * cos(v * 1.13 + u * 0.8 + b.phase - 0.17 * time)
  const h = 40 + (13 + 4 * a.curl) * wave + lift
  const x = shape.hand * 68 * (u - v)
  const y = 28 + 30 * (u + v) + 0.28 * shape.tilt * x + shape.rise * 0.18 * wave
  const dx = 32 - shape.gap * 0.045 + 2 * sin(beat * 0.53 + v)
  const dy = dx * (0.51 + b.angle * 0.1)
  const edge = x + (side ? dx : -dx)
  return quadrilateral([x, y], [edge, y - dy], [edge, y - h - dy], [x, y - h])
}

// Two concertina wheels. Each folded strip has a bowed leading edge and
// a short angled cut at the rim. Alternate the inks around the open hub.
export function pleats(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 31)
  const wheel = i % 2
  const f = shape.fans[wheel]
  const sign = wheel ? 1 : -1
  const beat = 0.18 * time + f.phase
  const a = (i - wheel + side) * PI / 16 + sign * shape.hand * 0.067 * time + shape.tilt
  const lobes = 3 + Math.floor(shape.variant * 5)
  const wave = cos(lobes * a - beat + sign)
  const r = 201 + 28 * wave + 9 * sin(beat + a * 2) + sign * 14 * (shape.variant - 0.5)
  const hub = 40 + 18 * sin(beat) + 7 * f.curl
  const fold = sign * (0.67 + 0.4 * sin(beat * 0.8) + f.angle) * shape.hand
  const x = sign * (196 + 0.39 * shape.gap)
  const y = sign * (14 + 0.42 * shape.rise) + 12 * cos(beat)
  const point = (radius: number, turn: number) => [
    x + radius * cos(a + turn), y + radius * sin(a + turn),
  ]
  const w = 0.074 + 0.014 * sin(beat + 3 * a)
  return [
    point(hub, fold - w), point(hub + 51, fold - w), point(r * 0.7, -w), point(r, -w),
    point(r, -w), point(r - 24, w), point(r - 24, w),
    point(r * 0.7, w), point(hub + 51, fold + w), point(hub, fold + w),
    point(hub, fold + w), point(hub, fold - w),
  ]
}

// The narrow strip of paper between two banks of round-ended keys traces
// a moving waveform. A shared shear keeps the two ends in register.
export function keys(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 29)
  const [a, b] = shape.fans
  const beat = time * 0.28 + a.phase
  const beat2 = time * 0.19 + b.phase
  const u = 2 * s - 1
  const wave = i * (0.22 + shape.variant * 0.35) * shape.hand + beat
  const center = 74 * sin(wave) + 33 * sin(2.2 * wave - beat2) + 0.3 * shape.rise
  const edge = 178 + 41 * cos(u * 5.5 - beat2) + 11 * sin(wave + beat)
  const radius = 10 + 2.1 * sin(u * 7.6 + beat2) + 0.6 * a.curl
  const gap = radius + 17 + 0.13 * shape.gap + 8 * cos(wave - beat2)
  // Soften the ends of the travel without collapsing a short key into a dot.
  const travel = edge - gap - 31 - (side ? center : -center)
  const length = 31 + (travel + Math.hypot(travel, 16)) / 2
  const top = side ? center + gap : center - gap - length
  const bottom = top + length
  const cap = 4 * radius / 3
  const shear = shape.tilt * 0.6 + 0.12 * sin(beat2)
  return [
    [-radius, top], [-radius, top - cap], [radius, top - cap],
    [radius, top], [radius, top], [radius, bottom],
    [radius, bottom], [radius, bottom + cap], [-radius, bottom + cap],
    [-radius, bottom], [-radius, bottom], [-radius, top],
  ].map(([x, y]) => [u * 411 + x + y * shear, y])
}
