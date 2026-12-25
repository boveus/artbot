import { clamp, ease, lerp } from './random'

export type Point = { x: number; y: number }
export type Fan = {
  reach: number
  breadth: number
  angle: number
  spread: number
  curl: number
  phase: number
  wave: number
}
export type Shape = {
  fans: [Fan, Fan]
  gap: number
  rise: number
  tilt: number
  detail: number
  // Negative values stretch the contours into ribbons. Positive values
  // move the pivot inside the curve and sweep it around a circle.
  fold: number
}
export type Ripple = Point & { age: number; power: number }
export type Mark = Point & { age: number; type: 'orb' | 'line' | 'triangle' | 'square'; size: number }

export const TAU = Math.PI * 2
export const { sin, cos } = Math

export function createShape(random: () => number, fold: number): Shape {
  const make = (i: number): Fan => ({
    reach: 398 + random() * 60,
    breadth: 102 + random() * 90,
    angle: -0.24 + random() * 0.28,
    spread: 0.54 + random() * 0.92,
    curl: 0.15 + random() * 1.35,
    phase: random() * TAU,
    wave: 0.6 + random() * 1.2 + i * 0.07,
  })
  return {
    fans: [make(0), make(1)],
    gap: random() * 88 - 26,
    rise: random() * 43 - 21,
    tilt: random() * 0.36 - 0.18,
    detail: 0.75 + random() * 0.3,
    fold,
  }
}

function mixFan(a: Fan, b: Fan, t: number): Fan {
  return {
    reach: lerp(a.reach, b.reach, t),
    breadth: lerp(a.breadth, b.breadth, t),
    angle: lerp(a.angle, b.angle, t),
    spread: lerp(a.spread, b.spread, t),
    curl: lerp(a.curl, b.curl, t),
    phase: lerp(a.phase, b.phase, t),
    wave: lerp(a.wave, b.wave, t),
  }
}

export function morph(a: Shape, b: Shape, t: number): Shape {
  if (t >= 1) return b
  if (t <= 0) return a
  return {
    fans: [mixFan(a.fans[0], b.fans[0], t), mixFan(a.fans[1], b.fans[1], t)],
    gap: lerp(a.gap, b.gap, t),
    rise: lerp(a.rise, b.rise, t),
    tilt: lerp(a.tilt, b.tilt, t),
    detail: lerp(a.detail, b.detail, t),
    fold: lerp(a.fold, b.fold, t),
  }
}

// Four smooth Bézier segments form a contour. Its inner tip turns around
// a shared pivot while the far edge travels in a wide, slower arc.
export function contour(shape: Shape, side: number, s: number, time: number, ripple?: Ripple) {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const beat = f.phase + time * 0.165
  const breath = sin(beat + s * 2.6)
  const rosette = Math.max(0, shape.fold)
  const ribbon = Math.max(0, -shape.fold)
  const turn =
    (s - 0.5) * (f.spread * (1 - ribbon * 0.55) + rosette * 4.75) +
    f.angle +
    shape.tilt +
    (0.093 + rosette * 0.5) * breath
  const winding = f.curl * sin(s * Math.PI * f.wave + 0.51 * cos(beat))
  const reach =
    f.reach *
    (0.8 + 0.17 * cos(s * Math.PI + 0.65 * sin(beat)) + 0.038 * breath - rosette * 0.1 + ribbon * 0.06)
  const wide = f.breadth * (0.62 + 0.37 * sin(s * Math.PI) + 0.09 * cos(beat + s)) * (1 - ribbon * 0.65)
  const ex = sign * cos(turn),
    ey = sign * sin(turn)
  const pivot = rosette * reach * 0.38
  const x =
    sign * (shape.gap * 0.5 + 5 * sin(beat) + 31 * s * s + 11 * s * breath + 190 * rosette) - ex * pivot
  const y = sign * (shape.rise + 38 * s * sin(beat + s * 3) + ribbon * 115 * (s - 0.5)) - ey * pivot
  const bend = 0.16 * reach * winding + ribbon * 122 * sin(s * 5.2 + beat)
  const roundness = 0.29 + 0.13 * s * f.curl
  const shoulder = (0.21 + 0.1 * cos(beat + s * 3)) * reach
  // Each end and side shares a tangent with the next segment.
  const u = 0.47 * reach + 0.13 * reach * sin(beat + s * Math.PI)
  const v = wide * (0.9 + 0.2 * winding)
  const w = wide * (0.94 - 0.15 * winding) - ribbon * bend * 1.18
  const k = reach * roundness * 0.78
  const z = 0.59 * wide
  const points = [
    [0, 0],
    [-s * bend * 0.15, z * 0.77],
    [u - k, v - bend],
    [u, v - bend],
    [u + k, v - bend],
    [reach + 0.17 * bend, z],
    [reach, 0],
    [reach - 0.17 * bend, -z],
    [reach - shoulder + k * 0.35, -w - 0.4 * bend],
    [reach - shoulder - k * 0.65, -w - 0.4 * bend],
    [reach - shoulder - k * 1.65, -w - 0.4 * bend],
    [s * bend * 0.15, -z * 0.77],
  ]
  for (const p of points) {
    const px = x + ex * p[0] - ey * p[1]
    const py = y + ey * p[0] + ex * p[1]
    p[0] = px
    p[1] = py
    if (ripple && ripple.age < 4) {
      const dx = px - ripple.x,
        dy = py - ripple.y
      const dist = Math.hypot(dx, dy)
      const falloff = Math.exp((-dist * dist) / 58000) * (1 - ease(ripple.age / 4))
      const push = ripple.power * falloff * (1 + 0.23 * sin(s * 6 + ripple.age * 4))
      p[0] += (dx - dy * 0.71) * push
      p[1] += (dy + dx * 0.71) * push
    }
    // Ease the outside of tall gestures away from the title and controls.
    const excess = Math.abs(p[1]) - 246
    if (excess > 0) p[1] = Math.sign(p[1]) * (246 + 64 * Math.tanh(excess / 64))
  }
  return points
}

const rounded = (x: number) => Math.round(x * 10) / 10

// A unit circle with the same control-point order as the fully opened fan.
const k = 0.55228475
const circle = [
  [-1, 0],
  [-1, k],
  [-k, 1],
  [0, 1],
  [k, 1],
  [1, k],
  [1, 0],
  [1, -k],
  [k, -1],
  [0, -1],
  [-k, -1],
  [-1, -k],
]

export function contours(
  shape: Shape,
  side: number,
  time: number,
  detail: number,
  progress: number,
  ripple?: Ripple,
) {
  const count = Math.round(clamp(detail * shape.detail, 22, 124))
  const segments = Math.max(0, Math.ceil(count * progress))
  let d = ''
  for (let n = 0; n < segments; n++) {
    const points = contour(shape, side, n / (count - 1), time, ripple)
    if (progress < 1) {
      const sign = side ? 1 : -1
      // Ribbons and rosettes reveal their silhouettes from the first strokes.
      // Fans keep the original two circles unfolding into broad curves.
      const open = lerp(Math.abs(shape.fold) * 0.78, 1, ease((progress - 0.035) / 0.87))
      const radius = (107 + n * 0.44) * ease(progress * 14)
      for (let i = 0; i < points.length; i++) {
        points[i][0] = lerp(sign * (145 + circle[i][0] * radius), points[i][0], open)
        points[i][1] = lerp(sign * (-35 + circle[i][1] * radius), points[i][1], open)
      }
    }
    const start = rounded(points[0][0]) + ' ' + rounded(points[0][1])
    d += 'M' + start + 'C'
    for (let i = 1; i < points.length; i++) {
      d += rounded(points[i][0]) + ' ' + rounded(points[i][1]) + ' '
    }
    d += start + 'Z'
  }
  return d
}
