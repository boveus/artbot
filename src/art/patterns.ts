import type { Shape } from './geometry'

const { sin, cos, PI } = Math

// Each ink has a printing block. Reuse that block for the whole pattern so
// the difference between two neighboring shapes repeats across the sheet.
const blocks = [
  // Almond
  [
    -1, 0, -0.74, 0.6, -0.35, 1, 0, 1, 0.35, 1, 0.74, 0.6, 1, 0, 0.74, -0.6, 0.35, -1, 0, -1, -0.35,
    -1, -0.74, -0.6,
  ],
  // Lozenge
  [
    -1, 0, -0.68, 0.32, -0.32, 0.68, 0, 1, 0.32, 0.68, 0.68, 0.32, 1, 0, 0.68, -0.32, 0.32, -0.68,
    0, -1, -0.32, -0.68, -0.68, -0.32,
  ],
  // Four-point star
  [
    -1, 0, -0.28, 0.14, -0.14, 0.28, 0, 1, 0.14, 0.28, 0.28, 0.14, 1, 0, 0.28, -0.14, 0.14, -0.28,
    0, -1, -0.14, -0.28, -0.28, -0.14,
  ],
  // Pebble
  [
    -1, 0, -1, 0.68, -0.59, 1, 0, 1, 0.59, 1, 1, 0.68, 1, 0, 1, -0.68, 0.59, -1, 0, -1, -0.59, -1,
    -1, -0.68,
  ],
  // Bow tie
  [
    -1, -1, -1, -0.33, -1, 0.33, -1, 1, -0.1, 0.18, 0.1, 0.18, 1, 1, 1, 0.33, 1, -0.33, 1, -1, 0.1,
    -0.18, -0.1, -0.18,
  ],
  // Crescent
  [
    -1, -0.8, -1, 0.32, -0.53, 1, 0, 1, 0.53, 1, 1, 0.32, 1, -0.8, 0.72, -0.24, 0.4, 0.02, 0, 0.02,
    -0.4, 0.02, -0.72, -0.24,
  ],
  // Drop
  [
    -1, 0, -0.42, 0.53, -0.12, 1, 0.27, 1, 0.72, 1, 1, 0.52, 1, 0, 1, -0.52, 0.72, -1, 0.27, -1,
    -0.12, -1, -0.42, -0.53,
  ],
  // Dart
  [
    -0.49, 0, -0.64, 0.33, -0.83, 0.66, -1, 1, -0.33, 0.66, 0.33, 0.33, 1, 0, 0.33, -0.33, -0.33,
    -0.66, -1, -1, -0.83, -0.66, -0.64, -0.33,
  ],
]

function stamp(
  shape: Shape,
  side: number,
  x: number,
  y: number,
  angle: number,
  a: number,
  b: number,
) {
  const pair = Math.floor(shape.variant * blocks.length ** 2)
  const block = blocks[side ? pair % blocks.length : Math.floor(pair / blocks.length)]
  const c = cos(angle),
    d = sin(angle)
  const path: number[][] = []
  for (let n = 0; n < block.length; n += 2) {
    const u = a * block[n],
      v = b * block[n + 1]
    path.push([x + u * c - v * d, y + u * d + v * c])
  }
  return path
}

// Five concentric rings with twelve more stations on each successive orbit.
export function orrery(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 89)
  const ring = Math.floor((1 + Math.sqrt(1 + (4 * i) / 3)) / 2)
  const f = shape.fans[side]
  const theta =
    (PI * (i + side * 0.5)) / (3 * ring) + shape.tilt + ((ring % 2 ? 1 : -1) * time * 0.09) / ring
  const wave = sin(6 * theta + time * 0.22 + ring)
  const r = 9 + 47 * ring + (6 + 3 * f.curl) * wave + shape.gap * 0.09
  const turn = theta + f.angle + shape.hand * (wave * 0.5 + 0.1 * ring)
  return stamp(
    shape,
    side,
    1.26 * r * cos(theta),
    r * sin(theta) + shape.rise * 0.2,
    turn,
    23 + 6 * wave,
    10 + f.spread * 2.5,
  )
}

// A bank of small, alternating turbines sharing the same travelling gust.
export function pinwheels(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 59)
  const col = Math.floor(i / 4) % 5,
    row = Math.floor(i / 20)
  const f = shape.fans[side]
  const wave = sin(time * 0.34 + col * 0.8 + row * 1.35)
  const dir = (row + col) % 2 ? 1 : -1
  const theta = ((2 * (i % 4) + side) * PI) / 4 + dir * (wave * 0.66 + time * 0.085) + shape.tilt
  const r = 45 + 5 * wave + 0.07 * shape.gap
  const x = (col - 2) * 167 + r * cos(theta)
  const y = (row - 1) * 167 + r * sin(theta) + shape.rise * 0.16
  return stamp(
    shape,
    side,
    x,
    y,
    theta + dir * (0.19 + 0.31 * f.curl + 0.21 * wave),
    32 + 4 * wave,
    13 + 4 * f.spread,
  )
}

// Paired rows of stones follow the tangent of a moving arch.
export function arcade(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 95)
  const band = Math.floor(i / 16)
  const f = shape.fans[side]
  const theta = (((i % 16) + side * 0.5 + 0.25) * PI) / 16
  const wave = sin(4 * theta + time * 0.24 + band * 0.54)
  const radius = 119 + 58 * band + wave * 10 + 0.16 * shape.gap
  const x = radius * cos(theta) + shape.hand * 16 * wave
  const y = 193 - radius * sin(theta) + x * shape.tilt * 0.6
  return stamp(
    shape,
    side,
    x,
    y,
    PI / 2 - theta + 0.23 * wave + f.angle,
    radius * 0.046,
    21 + 3 * f.curl + 3 * wave,
  )
}

// Uneven stacks stretch around a shared centerline. Each level rocks
// against the level above it while all columns breathe in a canon.
export function totems(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 53)
  const column = (i % 9) - 4
  const level = Math.floor(i / 9) * 2 + side - 5.5
  const f = shape.fans[side]
  const wave = cos(column * 1.38 + time * 0.37)
  const spacing = 33 + wave * 9 + shape.gap * 0.026
  const x = column * 99 + shape.tilt * level * 7
  const y = spacing * level + 22 * sin(column + time * 0.3) + shape.rise * 0.28
  const turn = side * PI + 0.13 * sin(level * f.wave + time * 0.25) + f.angle * 0.42
  return stamp(shape, side, x, y, turn, 36 + 7 * wave + 5 * f.spread, spacing * 0.43)
}

// Two strands widen as they turn toward us. The change of pitch travels
// the length of the helix without dragging individual blocks along it.
export function helix(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const theta = s * 4 * PI + shape.hand * time * 0.26 + side * PI + f.angle * 0.5
  const depth = 0.5 + 0.5 * cos(theta)
  const x = (s - 0.5) * 852
  const y =
    (136 + 0.43 * shape.gap) * sin(theta) + 53 * sin(5 * s + time * 0.2) + shape.tilt * x * 0.46
  return stamp(
    shape,
    side,
    x,
    y,
    shape.tilt + 0.51 * cos(theta) + side * PI,
    7 + 9 * depth,
    (32 + 22 * f.spread) * (0.4 + depth),
  )
}

// Double rows of diagonal stitches meet at a moving central seam.
export function herringbone(shape: Shape, side: number, s: number, time: number) {
  const i = Math.round(s * 71)
  const col = i % 8,
    row = Math.floor(i / 8)
  const f = shape.fans[side]
  const sign = side ? -1 : 1
  const wave = sin(col * 0.72 + row * 0.68 + time * 0.29)
  const x = (col - 3.5) * 108 - sign * (26 + shape.gap * 0.028) + 13 * wave
  const y = (row - 4) * 51 + 18 * wave + shape.tilt * x * 0.38
  const angle = shape.hand * sign * (0.62 + 0.25 * wave) + 0.19 * f.angle
  return stamp(shape, side, x, y, angle, 30 + 4 * f.curl, 12 + 5 * f.spread + 3 * wave)
}
