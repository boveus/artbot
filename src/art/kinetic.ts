import type { Shape } from './geometry'

const { sin, cos, PI } = Math
const tau = PI * 2
const k = 0.55228475

// An ellipse in the local axes of a moving object. The four knots and their
// tangents correspond to the four segments in every other Artbot contour.
function ellipse(x: number, y: number, a: number, b: number, angle = 0) {
  const c = cos(angle),
    d = sin(angle)
  const u = a * c,
    v = a * d,
    w = -b * d,
    z = b * c
  return [
    [x + u, y + v],
    [x + u + k * w, y + v + k * z],
    [x + w + k * u, y + z + k * v],
    [x + w, y + z],
    [x + w - k * u, y + z - k * v],
    [x - u + k * w, y - v + k * z],
    [x - u, y - v],
    [x - u - k * w, y - v - k * z],
    [x - w - k * u, y - z - k * v],
    [x - w, y - z],
    [x - w + k * u, y - z + k * v],
    [x + u - k * w, y + v - k * z],
  ]
}

// Nested discs at different scales. Sliding the small rings off centre
// changes the interference pattern without changing their curvature.
export function eclipse(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const t = time * 0.16 + f.phase
  const moon = side && s > 0.68
  const u = !side ? s : moon ? (s - 0.68) / 0.32 : s / 0.68
  const r = moon ? 12 + u * 79 : side ? 30 + u * 146 : 43 + 200 * u
  const x = moon ? 310 : side ? 125 + shape.gap : -144 - shape.gap * 0.6
  const y = moon ? -146 : side ? 74 + shape.rise * 0.7 : -12
  const shift = (1 - u) * (moon ? 28 : 70 + 24 * f.curl)
  return ellipse(
    shape.hand * (x + shift * cos(t + f.wave * u) + 32 * sin(t * 0.45)),
    y + x * shape.tilt + shift * sin(t + f.angle),
    r,
    r * (0.89 + f.spread * 0.08),
  )
}

// A ring travels a closed path with two, three or four lobes. The projected
// cross-sections narrow as they turn away from the viewer.
export function knot(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const petals = 2 + Math.floor(shape.variant * 3)
  const a = (s + side) * PI
  const t = time * 0.104
  const phase = petals * a + t
  const azimuth = (petals - 1) * a + shape.tilt + t * 0.23
  const radius = 211 + (81 + shape.gap * 0.4) * cos(phase)
  const x = radius * 1.25 * cos(azimuth)
  const y = radius * 0.63 * sin(azimuth) + 34 * sin(phase) + shape.rise * 0.3
  const width = 42 + f.breadth * 0.21 + 18 * sin(phase + f.phase)
  const turn = azimuth + 0.9 * sin(phase) + f.angle
  return ellipse(x, y, width, width * (0.38 + 0.24 * sin(phase + f.wave)), turn)
}

// Several sets of displaced contour lines form a topographic survey. Each
// island has a different centre of rotation and an independent tide.
export function atlas(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const small = s > 0.65
  const u = small ? (s - 0.65) / 0.35 : s / 0.65
  const r = 0.06 + u * 0.94
  const sign = side ? 1 : -1
  const t = time * 0.12 + f.phase + (small ? PI : 0)
  const x = sign * (small ? 255 : 151 + shape.gap * 0.55) + 30 * cos(t + r * 3)
  const y = sign * (small ? -157 : 65 + shape.rise * 0.5) + 20 * sin(t - r * 2)
  const a = r * (small ? 138 : 238 + 15 * f.curl)
  const b = r * (small ? 85 : 118 + 0.4 * f.breadth)
  const turn = shape.tilt + f.angle + 0.32 * sin(t + u * f.spread * 2.2)
  const points = ellipse(0, 0, a, b)
  // Widen alternate shoulders into capes, keeping the inner rings tighter.
  return points.map(([px, py], i) => {
    const offset = r * (small ? 20 : 53) * sin((i * PI) / 2 + t + u * f.wave * 2.3)
    const v = py + offset
    return [shape.hand * (x + px * cos(turn) - v * sin(turn)), y + px * sin(turn) + v * cos(turn)]
  })
}

// A field of paired quarter-circles. Neighbouring tiles turn on the same
// pulse, with a small delay travelling along the diagonal of the grid.
export function tiles(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(s * 59)
  const col = i % 10,
    row = Math.floor(i / 10)
  const x = (col - 4.5) * 84,
    y = (row - 2.5) * 84
  const phase = col * (0.5 + shape.variant) + row * shape.hand * 0.84 + time * 0.32
  const turn =
    shape.variant < 0.34 ? row + col : shape.variant < 0.67 ? row - col + (i % 3) : row * col + col
  const angle =
    PI * 0.5 * (turn % 4) + PI * side + (shape.tilt + 0.24) * sin(phase) + 0.06 * f.angle
  const r = 47 + 24 * sin(phase + side * PI + f.phase * 0.2) + f.curl * 3
  const gap = 36 + shape.gap * 0.055
  const a = -gap,
    b = r - gap,
    h = k * r - gap
  return [
    [a, a],
    [a, a],
    [b, a],
    [b, a],
    [b, h],
    [h, b],
    [a, b],
    [a, b],
    [a, a],
    [a, a],
    [a, a],
    [a, a],
  ].map(([u, v]) => [x + u * cos(angle) - v * sin(angle), y + u * sin(angle) + v * cos(angle)])
}

// Both inks share one spiral. Ignore pairs that cannot get within two
// petal lengths, even at the smallest radial step and full angular drift.
const golden = 2.399963
const roots = Array.from({ length: 200 }, (_, i) => Math.sqrt(i + 2))
const chord = roots.map((_, i) => {
  const angle = Math.max(0, Math.acos(cos(i * golden)) - i * 0.007)
  return 2 - 2 * cos(angle)
})
const nearby = roots.map((root, i) => {
  const neighbors: number[] = []
  const r = 12 + 14.5 * root
  for (let j = 0; j < roots.length; j++) {
    const q = 12 + 14.5 * roots[j]
    if (i !== j && (r - q) ** 2 + r * q * chord[Math.abs(i - j)] < 74 ** 2) neighbors.push(j)
  }
  return neighbors
})

export function phyllotaxis(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(s * 99) * 2 + side
  const t = 0.16 * time
  const divergence = shape.hand * (golden + 0.006 * sin(t) + 0.004 * shape.tilt)
  const angle = i * divergence + t * 0.28
  const step = 15.5 + shape.gap * 0.02
  const stretch = 1.14 + 0.34 * shape.variant
  const radius = 12 + roots[i] * step
  const x = radius * cos(angle) * stretch
  const y = radius * sin(angle)
  const axis = angle + f.angle + 0.55 * sin(t * 1.2 + radius * 0.016 + f.phase * 0.35) + 0.94
  const c = cos(axis)
  const d = sin(axis)
  const a = (8 + 13 * s) * (1 + 0.42 * f.spread)
  const b = (5.5 + 5 * s) * (0.82 + f.curl * 0.24)
  let fit = 1
  for (const j of nearby[i]) {
    const r = 12 + roots[j] * step
    const theta = j * divergence + t * 0.28
    const dx = r * cos(theta) * stretch - x
    const dy = r * sin(theta) - y
    const dist2 = dx * dx + dy * dy
    if (dist2 > 4 * (a * fit + 1.6) ** 2) continue
    // Project the ellipse onto the normal of this Voronoi edge. Reserve
    // paper for the stroke on both sides of the perpendicular bisector.
    const along = a * (dx * c + dy * d)
    const across = b * (dy * c - dx * d)
    const room = dist2 * 0.5 - 1.6 * Math.sqrt(dist2)
    fit = Math.min(fit, room / Math.sqrt(along * along + across * across))
  }
  // Leave extra space when gestures gather or shear the seed centres.
  fit *= 1 - 0.21 * Math.max(0, -shape.spacing) - 0.16 * shape.wave - 0.1 * shape.twist
  return ellipse(x, y + shape.rise * 0.32, a * fit, b * fit, axis)
}

// A pendulum wave. Pair each taut cord and weight with an outline and
// suspension pin. Shorter pendulums complete each swing a little faster.
export function chimes(shape: Shape, side: number, s: number, time: number) {
  const sample = Math.round(s * 35)
  const i = sample % 18
  const u = i / 17
  const f = shape.fans[i % 2]
  const x = (u - 0.5) * 748
  const y = -194 + 30 * cos(u * tau + time * 0.11) + x * shape.tilt * 0.38
  // The frequency depends only on the seed. Changing the speed of a swing
  // retroactively would amplify small gestures in a long-running performance.
  const length = 232 + 120 * sin(u * (6 + 6 * shape.variant) + shape.variant * tau)
  const beat = (time * 11) / Math.sqrt(length) + u * tau * shape.hand + f.phase * 0.3
  const angle = (0.31 + 0.1 * f.spread) * sin(beat) + f.angle * 0.33
  const endX = x + length * sin(angle)
  const endY = y + length * cos(angle) + shape.gap * 0.3 + shape.rise * 0.4
  const size = 12 + 9 * (1 + sin(beat + i)) + f.curl * 3
  if (sample >= 18) {
    if (side) return ellipse(x, y, 4.5, 4.5)
    return ellipse(endX, endY, size + 8, size + 8)
  }
  if (side) return ellipse(endX, endY, size, size)
  return [
    [x, y],
    [x, y],
    [x + 1, y],
    [x + 1, y],
    [x + 1, y],
    [endX + 1, endY],
    [endX + 1, endY],
    [endX + 1, endY],
    [endX, endY],
    [endX, endY],
    [endX, endY],
    [x, y],
  ]
}
