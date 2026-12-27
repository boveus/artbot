import type { Shape } from './geometry'
import { byVariant } from './layout'
import { bestCandidates } from './voronoi'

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

// Space both inks together, allowing extra room along the wingspan.
// Sorting each rank from left to right preserves the sweeping reveal.
const flock = byVariant((random) => {
  const sites = bestCandidates(() => {
    const u = 2 * random() - 1
    return [u * 316, (2 * random() - 1) * (151 - 102 * u * u)]
  }, 120)
  // Keep the nearest wing tips apart without resizing a bird mid-flight.
  const birds = sites.map(([x, y], i) => {
    let span = 30
    for (const [j, [u, v]] of sites.entries()) {
      if (i !== j) span = Math.min(span, 0.45 * Math.hypot(1.24 * (x - u), 1.6 * (y - v)))
    }
    return { x, y, span }
  })
  birds.sort((a, b) => a.y - b.y)
  return [birds.slice(0, 60), birds.slice(60)].map((rank) => rank.sort((a, b) => a.x - b.x))
})

// The same bend travels through both ranks. Each bird banks with the
// local slope while its wings fold at a slightly different phase.
export function shoal(shape: Shape, side: number, s: number, time: number): number[][] {
  const f = shape.fans[side]
  const [a, b] = shape.fans
  const { x: u, y: v, span } = flock(shape.variant)[side][Math.round(s * 59)]
  const phase = (a.phase + b.phase) * 0.5 + time * 0.24
  const wind = (u / 316 + 1) * PI + shape.hand * time * 0.19 + shape.tilt * 3
  const drift = u * 0.11 + v * 0.21
  const depth = sin(drift + 0.71 * cos(v))
  const reach = (a.reach + b.reach) * 0.5
  const sweep = 53 + (a.breadth + b.breadth) * 0.08
  const spread = 0.87 + (a.spread + b.spread) * 0.06 + shape.gap * 0.002
  const x = (u / 316) * reach + 25 * sin(phase + u * 0.004)
  const y = v * spread + sweep * sin(wind) + 24 * cos(2 * wind + phase) + shape.rise * 0.34
  const angle =
    0.53 * cos(wind) +
    f.angle +
    shape.tilt +
    0.15 * sin(phase + drift) -
    0.27 * f.curl * sin(2 * wind + phase)
  const flap = sin(time * 2.15 + 11 * s * f.wave + f.phase + 0.75 * depth)
  const size = Math.min(span, (20 + 7 * depth + 4 * cos(drift)) * (0.65 + 0.35 * shape.detail))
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
  const altitude = 340 * Math.tanh(y / 320)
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
