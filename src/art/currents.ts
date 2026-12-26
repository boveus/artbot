import type { Shape } from './geometry'

const { cos, sin, PI } = Math
const tau = 2 * PI

// Three knots with tangent handles. Retrace the curve for a fine line or
// open the return stroke at the middle knot to make a tapered brush mark.
function stroke(a: number[], b: number[], c: number[], wx = 0, wy = 0) {
  const [x, y, dx, dy] = a
  const [u, v, du, dv] = b
  const [r, t, dr, dt] = c
  return [
    [x, y],
    [x + dx, y + dy],
    [u - du + wx, v - dv + wy],
    [u + wx, v + wy],
    [u + du + wx, v + dv + wy],
    [r - dr, t - dt],
    [r, t],
    [r - dr, t - dt],
    [u + du - wx, v + dv - wy],
    [u - wx, v - wy],
    [u - du - wx, v - dv - wy],
    [x + dx, y + dy],
  ]
}

// Nine successive traces of two swinging pendulums. Each trace closes
// after twelve sections, with matching tangents at every join.
export function harmonograph(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(107 * s)
  const echo = Math.floor(i / 12) / 8 - 0.5
  const sign = side ? 1 : -1
  const p = shape.variant < 0.33 ? 1 : shape.variant < 0.76 ? 2 : 3
  const q = p + 1
  const beat = 0.13 * time + f.phase
  const phase = sign * (0.36 + 0.19 * sin(beat)) + echo * (0.29 + f.spread * 0.12)
  const w = f.reach * (0.9 - 0.15 * echo) + shape.gap * 0.17
  const h = 171 + 0.28 * f.breadth - 24 * echo
  const skew = shape.tilt * 0.44 + f.angle * 0.17
  const step = tau / 24
  function knot(n: number) {
    const a = n * step * p + phase
    const b = n * step * q + 0.21 * f.curl * cos(beat) - echo * 0.18
    const x = shape.hand * w * sin(a)
    const dx = (shape.hand * w * cos(a) * p * step) / 3
    const dy = (h * cos(b) * q * step) / 3 + skew * dx
    return [x, h * sin(b) + skew * x + shape.rise * 0.32, dx, dy]
  }
  const n = (i % 12) * 2
  return stroke(knot(n), knot(n + 1), knot(n + 2))
}

// Alternating rows of nested crescents. The smaller arches dip farther
// into the hollows between the crests of the following row.
export function scallops(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(89 * s)
  const col = Math.floor(i / 5) % 6
  const row = 2 * Math.floor(i / 30) + side
  const scale = 1 - (i % 5) * 0.18
  const pitch = 133 + 0.14 * shape.gap
  const x = (col - 2.75 + side * 0.5) * pitch
  const h = (58 + 3 * f.curl) * scale
  const w = (pitch * 0.5 - 3) * scale
  const y = (row - 2.19) * 70 + 34 * (1 - scale) ** 2
  const thick = (2.6 + f.breadth * 0.016) * (1 + 0.22 * sin(f.phase + time * 0.37 + scale))
  const points = stroke(
    [x - w, y, 0, -h * 0.56],
    [x, y - h, w * 0.55, 0],
    [x + w, y, 0, h * 0.56],
    0,
    thick,
  )
  // Both inks ride one travelling swell, keeping the tips clear of the crests.
  const frequency = 0.005 + 0.008 * shape.variant
  const amplitude = 16 + 6 * shape.fans[0].spread
  const lean = 0.17 + shape.fans[1].angle * 0.57
  for (const p of points) {
    const [u, v] = p
    const phase = u * frequency + v * 0.008 - time * 0.36
    p[0] = shape.hand * (u + lean * v + 10 * cos(phase))
    p[1] = v + amplitude * sin(phase) + u * shape.tilt * 0.38 + shape.rise * 0.24
  }
  return points
}

// Four bowing stems. Sample each leaf root and its direction from the
// same quadratic as the spine so the leaflets stay attached in the wind.
export function fronds(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(41 * s)
  const index = (i % 2) * 2 + side
  const leaf = Math.floor(i / 2)
  const offset = index - 1.5
  const phase = 0.32 * time + f.phase + index * 0.9
  const sway = 33 * sin(phase) + shape.tilt * 104
  const x = shape.hand * offset * (91 + 0.25 * shape.gap)
  const y = 219 + 18 * cos(index * 2.1) + shape.rise * 0.28
  const dx = shape.hand * offset * (134 + 20 * f.spread) + sway
  const dy = -463 + 61 * offset * offset + 17 * sin(phase)
  const bow = 36 * sin(phase - 1) + 44 * (shape.variant - 0.5) + f.angle * 64
  function stem(t: number) {
    const u = x + t * dx + 4 * t * (1 - t) * bow
    return [u, y + dy * t, (dx + 4 * (1 - 2 * t) * bow) / 6, dy / 6]
  }
  if (!leaf) return stroke(stem(0), stem(0.5), stem(1), 1.8)
  const t = 0.09 + (leaf - 1) * 0.046
  const [u, v, du, dv] = stem(t)
  const sign = leaf % 2 ? 1 : -1
  const wind = sin(phase - 4 * t)
  const angle = Math.atan2(dv, du) + sign * (1.17 - 0.54 * t + 0.13 * wind)
  const size = (57 + 0.21 * f.breadth) * (0.38 + 0.78 * sin(PI * (t + 0.09)))
  const a = size * cos(angle),
    b = size * sin(angle)
  const arch = sign * (0.09 + 0.1 * f.curl) + 0.09 * wind
  const width = 0.093 + 0.059 * shape.variant
  return stroke(
    [u, v, a * 0.13 - b * arch, b * 0.13 + a * arch],
    [u + a * 0.44 - b * arch, v + b * 0.44 + a * arch, a * 0.22, b * 0.22],
    [u + a, v + b, a * 0.3 + b * arch, b * 0.3 - a * arch],
    -b * width,
    a * width,
  )
}

// Two drifting bells contract on different beats. The canopy ribs and
// trailing filaments meet on the same elliptical rim.
export function medusae(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(47 * s)
  const sign = side ? 1 : -1
  const beat = f.phase + time * (0.67 + 0.16 * f.wave)
  const pulse = sin(beat)
  const w = 97 + 0.33 * f.breadth + 17 * pulse
  const h = 116 + 20 * f.curl - 17 * pulse
  const x = shape.hand * (sign * (186 + shape.gap * 0.48) + 22 * cos(beat * 0.52))
  const y = -58 + sign * (37 + shape.rise * 0.35) + 17 * cos(beat)
  const lean = shape.hand * (0.32 * sign + f.angle * 0.53 + 0.13 * sin(beat * 0.46)) + shape.tilt
  const a = cos(lean),
    b = sin(lean)
  const place = ([u, v]: number[]) => [x + u * a - v * b, y + v * a + u * b]
  if (i < 24) {
    const t = (i / 23 - 0.5) * PI
    const u = w * sin(t),
      v = 22 * cos(t)
    return [
      [0, -h],
      [u * 0.59, -h],
      [u, -h * 0.65],
      [u, v],
      [u * 0.68, v - 9],
      [u * 0.41, 31],
      [0, 24],
      [-u * 0.41, 31],
      [-u * 0.68, -v - 9],
      [-u, -v],
      [-u, -h * 0.65],
      [-u * 0.59, -h],
    ].map(place)
  }
  const t = ((i - 24) / 23 - 0.5) * PI
  const u = w * sin(t),
    v = 22 * cos(t)
  const depth = (side ? 159 : 206) + 54 * cos(t) + 36 * sin(i * 4.7)
  const flow = beat * 0.75 + t * (2 + shape.variant * 3)
  const wind = 36 + 24 * f.spread
  const drift = wind * sin(flow - 2)
  return stroke(
    [u, v, wind * cos(flow), 32],
    [u * 0.79 + drift, depth * 0.53, -wind * cos(flow - 1.2), depth * 0.17],
    [u * 0.54 + wind * sin(flow - 4), depth, wind * cos(flow - 3), 29],
    1.1 + (i % 4 === 0 ? 6 : 0),
  ).map(place)
}

// The two inks take alternating arms around one moving eye. Varying
// the pitch across each arm opens slivers of paper between the strokes.
export function vortex(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(71 * s)
  const arms = shape.variant < 0.36 ? 3 : shape.variant < 0.72 ? 4 : 6
  const band = i % arms
  const t = Math.floor(i / arms) / (72 / arms - 1)
  const phase = (tau * (band + side * 0.5)) / arms
  const beat = phase + f.phase + time * 0.23
  const start = phase + (t * 1.85 - 0.9) / arms + shape.tilt + time * 0.067
  const twist = 2.4 + f.curl * 0.29 + 0.35 * sin(beat) + 0.39 * t
  const inner = 42 + shape.gap * 0.23 + 19 * t + 7 * cos(beat)
  const span = (f.reach - inner) * (0.58 + 0.4 * sin(t * 2.65) + 0.05 * sin(beat))
  const x = 63 * sin(time * 0.16 + shape.variant * tau)
  const y = 23 * cos(time * 0.14) + shape.rise * 0.47
  const scale = 0.49 + f.breadth * 0.00092
  function spiral(u: number) {
    const r = inner + span * u
    const a = start + twist * u
    const c = shape.hand * cos(a),
      d = sin(a)
    return [
      x + r * c,
      y + scale * r * d,
      (span * c - shape.hand * r * twist * d) / 6,
      (scale * (span * d + shape.hand * r * twist * c)) / 6,
    ]
  }
  const angle = start + twist * 0.5
  const width = 1.8 + 1.1 * f.spread
  return stroke(
    spiral(0),
    spiral(0.5),
    spiral(1),
    shape.hand * width * cos(angle),
    scale * width * sin(angle),
  )
}
