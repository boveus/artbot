import type { Shape } from './geometry'

const { cos, sin, PI } = Math
const turn = 2 * PI

// Petals grow in two whorls. Each has its own pace and a scalloped rim.
// Their roots stay outside an unprinted central disc as the tips unfurl.
export function bloom(shape: Shape, side: number, s: number, time: number): number[][] {
  const f = shape.fans[side]
  const phase = f.phase + time * 0.18
  const a = turn * s
  const petals = 5 + Math.floor(shape.variant * 6)
  const ribs = (side ? petals + 4 : petals) * a + 0.7 * sin(phase)
  const crown = 0.5 + 0.5 * cos(ribs)
  const theta =
    a -
    0.034 * sin(ribs) +
    shape.tilt +
    0.42 * f.angle +
    0.14 * sin(phase) +
    (side ? -0.018 : 0.024) * time
  const root = (side ? 45 : 92) + 0.22 * shape.gap + 8 * sin(5 * a + phase) + 4 * cos(3 * a)
  const end =
    (side ? 130 + 62 * crown : 215 + 82 * crown) +
    0.24 * (f.reach - 428) +
    13 * sin(3 * a - phase) +
    8 * sin(phase * 1.3)
  const span = end - root
  const r = root + span * (0.54 + 0.11 * sin(ribs))
  const width = (side ? 14 : 24) * (0.6 + f.breadth / 340) * (0.66 + 0.55 * crown)
  const twist = (side ? -1 : 1) * (0.1 + 0.18 * f.curl) + 0.11 * sin(phase + a * 2)
  const bend = span * twist
  const flank = span * (0.14 + 0.06 * f.spread)
  const points = [
    [root, -bend * 0.25],
    [root + span * 0.16, width * 0.45 - bend * 0.33],
    [r - flank, width],
    [r, width],
    [r + flank, width],
    [end - span * 0.13, bend + width * 0.75],
    [end, bend],
    [end - span * 0.23, bend - width * 0.19],
    [r + flank, -width],
    [r, -width],
    [r - flank, -width],
    [root + span * 0.07, -width * 0.35 - bend * 0.25],
  ]
  const x = cos(theta),
    y = sin(theta)
  const stretch = 1.22 + 0.13 * cos(2 * theta) + 0.045 * sin(phase)
  return points.map(([u, v]) => [
    stretch * (x * u - y * v),
    0.92 * (y * u + x * v) + 0.2 * shape.rise,
  ])
}

// One small, swept silhouette per sample. Slow waves travel down the
// flock while each pair of wings folds at a slightly different phase.
export function shoal(shape: Shape, side: number, s: number, time: number): number[][] {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const phase = f.phase + time * 0.24
  const arc = turn * s + time * 0.19 + shape.tilt * 3
  const wind = arc + sign * (0.38 + shape.gap * 0.006)
  const drift = turn * s * (17.34 + 11.72 * s) + side * 2.77 + 0.94 * cos(turn * 13.78 * s)
  const depth = sin(37.6 * turn * s + 1.58 * cos(drift) + side)
  const envelope = 0.52 + 0.48 * sin(PI * s)
  const sweep = (51 + f.breadth * 0.17) * sin(wind)
  const scatter = envelope * (56 + 24 * f.spread) * sin(drift + phase * 0.66)
  const x =
    (s - 0.5) * (f.reach * 1.86) +
    19 * cos(drift + phase * 0.66) +
    29 * sin(phase + s * 3) * sin(PI * s)
  const y =
    sweep +
    scatter +
    27 * cos(2 * wind + phase) +
    26 * depth * envelope +
    sign * (48 + 0.36 * shape.gap) +
    shape.rise * 0.34
  const angle =
    0.48 * cos(wind) +
    f.angle +
    shape.tilt +
    0.28 * sin(phase + drift) -
    0.2 * f.curl * sin(2 * wind + phase)
  const flap = sin(time * 2.15 + 11 * s * f.wave + f.phase + 0.75 * depth)
  const size = (21 + 8 * depth + 5 * cos(drift)) * (0.65 + 0.35 * shape.detail)
  const wing = -0.17 - 0.51 * flap
  const points = [
    [-1, wing],
    [-0.68, wing - 0.18],
    [-0.19, -0.44],
    [0, -0.07],
    [0.19, -0.44],
    [0.68, wing - 0.18],
    [1, wing],
    [0.54, wing + 0.09],
    [0.17, -0.09],
    [0, 0.3],
    [-0.17, -0.09],
    [-0.54, wing + 0.09],
  ]
  const dx = size * cos(angle),
    dy = size * sin(angle)
  const altitude = 300 * Math.tanh(y / 275)
  return points.map(([u, v]) => [x + u * dx - v * dy, altitude + u * dy + v * dx])
}

// Each level is a very thin closed ridge, printed from one foothill to
// the other and back. The high and low ranges travel in opposite directions.
export function dunes(shape: Shape, side: number, s: number, time: number): number[][] {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const phase = f.phase - sign * time * 0.14
  const wind = phase + 2.6 * s * f.wave
  const ridge = sign * (154 - 96 * s) + 92 * sin(wind) + 90 * shape.tilt + 70 * f.angle
  const rise = s * (161 + f.breadth * 0.16)
  const summit =
    (side ? -53 : -210) + rise + 19 * sin(wind + 0.8) + sign * shape.gap * 0.24 + shape.rise * 0.36
  const left = -f.reach + 15 * sin(phase + 5 * s) + 85 * s * s
  const right = f.reach + 18 * cos(wind) - 63 * s
  const base = (side ? 76 : -55) + 136 * s + 0.22 * shape.rise
  const west = base + 18 * sin(phase + 3 * s) - 45 * shape.tilt
  const east = base + 29 * cos(wind + 0.3) + 53 * shape.tilt
  const swell = (57 + 34 * f.curl) * sin(wind - 0.92)
  const shoulder = 8 + 26 * f.spread
  const foothill = 138 + 56 * cos(wind + 2)
  const w = 320 * Math.tanh((west + 0.7 * swell - 51 * cos(phase + 4.1 * s) - sign * 54 - 27) / 300)
  const e =
    320 * Math.tanh((east - 0.82 * swell + 63 * sin(phase - 3.2 * s) + sign * 83 - 30) / 300)
  const h = 0.45
  return [
    [left, west],
    [left + foothill, w],
    [ridge - shoulder, summit],
    [ridge, summit],
    [ridge + shoulder, summit],
    [right - foothill, e],
    [right, east],
    [right - foothill, e + h],
    [ridge + shoulder, summit + h],
    [ridge, summit + h],
    [ridge - shoulder, summit + h],
    [left + foothill, w + h],
  ]
}
