import { loom, prism, terraces } from './architecture'
import { fronds, harmonograph, medusae, scallops, vortex } from './currents'
import { floral, garden } from './floral'
import { geodes } from './geodes'
import { inlay, pieces } from './inlay'
import { canopy, dragon, gasket, nautilus, sierpinski } from './fractals'
import { atlas, chimes, eclipse, knot, phyllotaxis, tiles } from './kinetic'
import { mosaic, mosaicPlan } from './mosaic'
import { bloom, dunes, shoal } from './nature'
import { arcade, helix, herringbone, orrery, pinwheels, totems } from './patterns'
import { facets, keys, labyrinth, lens, pleats } from './print'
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
  spacing: number
  wave: number
  twist: number
  family: Family
  variant: number
  hand: number
  transition?: { target: Shape; t: number }
}
export type Ripple = Point & { age: number; power: number }

export const TAU = Math.PI * 2
export const { sin, cos } = Math

// Fixed counts keep a discrete subject (a bird, tile or pendulum) attached
// to its own position while the learner varies line weight and density.
function design(
  draw: typeof fan,
  width: number,
  count: number | ((variant: number, side: number) => number) = 0,
  fill = 0,
) {
  return { draw, width, count, fill }
}

const designs = {
  fan: design(fan, 1.38),
  ribbon: design(fan, 1.38),
  rosette: design(fan, 1.38),
  terraces: design(terraces, 1.27, 62),
  prism: design(prism, 1.42, 64),
  loom: design(loom, 1.14, 45),
  bloom: design(bloom, 1.7, 78, 0.16),
  shoal: design(shoal, 1.8, 60, 0.79),
  dunes: design(dunes, 1.14, 61),
  knot: design(knot, 1.65, 96),
  eclipse: design(eclipse, 1.35, 75),
  atlas: design(atlas, 1.55, 60),
  tiles: design(tiles, 0.8, 60, 0.93),
  phyllotaxis: design(phyllotaxis, 1.15, 100, 0.77),
  chimes: design(chimes, 1.28, 36, 0.96),
  canopy: design(canopy, 1.15, 94, 0.88),
  sierpinski: design(sierpinski, 1.2, 81, 0.68),
  nautilus: design(nautilus, 1.3, 80, 0.08),
  gasket: design(gasket, 1.95, 82),
  dragon: design(dragon, 1.3, 64, 0.89),
  harmonograph: design(harmonograph, 1.8, 108),
  scallops: design(scallops, 1.2, 90, 0.87),
  fronds: design(fronds, 1.35, 42, 0.86),
  medusae: design(medusae, 1.55, 48, 0.18),
  vortex: design(vortex, 1.2, 72, 0.83),
  labyrinth: design(labyrinth, 0.5, 112, 0.97),
  lens: design(lens, 0.4, 120, 0.96),
  facets: design(facets, 0.65, 45, 0.95),
  pleats: design(pleats, 0.7, 32, 0.98),
  keys: design(keys, 0.65, 30, 0.96),
  orrery: design(orrery, 0.8, 90, 0.93),
  pinwheels: design(pinwheels, 0.85, 60, 0.96),
  arcade: design(arcade, 1.0, 96, 0.92),
  totems: design(totems, 0.7, 54, 0.95),
  helix: design(helix, 0.9, 62, 0.78),
  herringbone: design(herringbone, 0.7, 72, 0.97),
  floral: design(floral, 0.8, (v, side) => garden(v)[side].length, 0.98),
  geodes: design(geodes, 1.75, 105),
  inlay: design(inlay, 0.52, (v) => pieces(v).length, 0.98),
  mosaic: design(mosaic, 0.78, (v) => mosaicPlan(v).length, 0.96),
}
export type Family = keyof typeof designs
export const families = Object.keys(designs) as Family[]
// A vertex may belong to several parts of a print. A touch should move
// those parts together even when they occupy different path positions.
const sharedLayout = new Set<Family>(['floral', 'geodes', 'inlay', 'mosaic'])

// Printed units move by their centers. Connected drawings instead share
// one continuous displacement field, so coincident knots stay together.
const stamps = new Set<Family>([
  'tiles',
  'shoal',
  'phyllotaxis',
  'scallops',
  'orrery',
  'pinwheels',
  'arcade',
  'totems',
  'helix',
  'herringbone',
])

export function lineCount(shape: Shape, detail: number, side = 0) {
  const { count } = designs[shape.family]
  if (typeof count === 'function') return count(shape.variant, side)
  return count || Math.round(clamp(detail * shape.detail, 22, 124))
}

export function lineStyle(shape: Shape, detail: number) {
  function style(a: Shape) {
    const { width, count, fill } = designs[a.family]
    const weight = count ? 1 + (a.detail - 0.9) * 0.7 : 1
    return {
      width: width * weight * (90 / detail) ** (count ? 0.34 : 0.7),
      fill,
      underlay: a.family === 'chimes' ? 0 : fill,
    }
  }
  const a = style(shape)
  if (!shape.transition) return a
  const { target, t } = shape.transition
  const b = style(target)
  const fade = (left: number, right: number) => left * (1 - ease(t * 3)) + right * ease(t * 3 - 2)
  return {
    width: lerp(a.width, b.width, t),
    // Fully painted areas thin to a wireframe before re-forming.
    fill: fade(a.fill, b.fill),
    underlay: fade(a.underlay, b.underlay),
  }
}

export function createShape(random: () => number, family: Family): Shape {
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
    spacing: 0,
    wave: 0,
    twist: 0,
    family,
    variant: random(),
    hand: random() < 0.5 ? 1 : -1,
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
  if (a.family !== b.family) return { ...a, transition: { target: b, t } }
  return {
    fans: [mixFan(a.fans[0], b.fans[0], t), mixFan(a.fans[1], b.fans[1], t)],
    gap: lerp(a.gap, b.gap, t),
    rise: lerp(a.rise, b.rise, t),
    tilt: lerp(a.tilt, b.tilt, t),
    detail: lerp(a.detail, b.detail, t),
    spacing: lerp(a.spacing, b.spacing, t),
    wave: lerp(a.wave, b.wave, t),
    twist: lerp(a.twist, b.twist, t),
    family: a.family,
    hand: a.hand,
    variant: a.variant,
  }
}

// Four smooth Bézier segments form a contour. Its inner tip turns around
// a shared pivot while the far edge travels in a wide, slower arc.
function fan(shape: Shape, side: number, s: number, time: number): number[][] {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const beat = f.phase + time * 0.165
  const breath = sin(beat + s * 2.6)
  const rosette = shape.family === 'rosette' ? 1 : 0
  const ribbon = shape.family === 'ribbon' ? 1 : 0
  const turn =
    (s - 0.5) * (f.spread * (1 - ribbon * 0.55) + rosette * 4.75) +
    f.angle +
    shape.tilt +
    (0.093 + rosette * 0.5) * breath
  const winding = f.curl * sin(s * Math.PI * f.wave + 0.51 * cos(beat))
  const reach =
    f.reach *
    (0.8 +
      0.17 * cos(s * Math.PI + 0.65 * sin(beat)) +
      0.038 * breath -
      rosette * 0.1 +
      ribbon * 0.06)
  const wide =
    f.breadth * (0.62 + 0.37 * sin(s * Math.PI) + 0.09 * cos(beat + s)) * (1 - ribbon * 0.65)
  const ex = sign * cos(turn),
    ey = sign * sin(turn)
  const pivot = rosette * reach * 0.38
  const x =
    sign * (shape.gap * 0.5 + 5 * sin(beat) + 31 * s * s + 11 * s * breath + 190 * rosette) -
    ex * pivot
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
  }
  return points
}

function draw(shape: Shape, side: number, s: number, time: number) {
  const points = designs[shape.family].draw(shape, side, s, time)
  const { spacing, wave, twist, hand } = shape
  if (!spacing && !wave && !twist) return points

  const pivot = 120 * hand
  function displace(p: number[]) {
    const [x, y] = p
    // Gather or spread the center more than the edges of the sheet.
    let u = x + (spacing * 0.29 * x) / (1 + (x / 310) ** 2)
    let v = y + (spacing * 0.18 * y) / (1 + (y / 215) ** 2)
    if (wave) v += wave * 38 * sin(0.014 * x - hand * time * 0.72)
    if (twist) {
      const dx = u - pivot
      const angle = (hand * twist * 0.5) / (1 + (dx * dx + v * v) / 68000)
      u = pivot + dx * cos(angle) - v * sin(angle)
      v = dx * sin(angle) + v * cos(angle)
    }
    p[0] = u
    p[1] = v
  }

  if (stamps.has(shape.family)) {
    const center = (axis: number) =>
      (points[0][axis] + points[3][axis] + points[6][axis] + points[9][axis]) / 4
    const x = center(0),
      y = center(1)
    const moved = [x, y]
    displace(moved)
    const scale = 1 - 0.16 * Math.max(0, spacing)
    for (const p of points) {
      p[0] = moved[0] + (p[0] - x) * scale
      p[1] = moved[1] + (p[1] - y) * scale
    }
  } else {
    for (const p of points) displace(p)
  }
  return points
}

// All motifs use four cubic segments. Match the knots in drawing space,
// then apply the same visitor displacement to either side of a transition.
export function contour(
  shape: Shape,
  side: number,
  s: number,
  time: number,
  ripple?: Ripple,
  nextS = s,
) {
  const points = draw(shape, side, s, time)
  if (shape.transition) {
    const { target, t } = shape.transition
    const next = draw(target, side, nextS, time)
    for (let i = 0; i < points.length; i++) {
      points[i][0] = lerp(points[i][0], next[i][0], t)
      points[i][1] = lerp(points[i][1], next[i][1], t)
    }
  }
  for (const p of points) {
    if (ripple && ripple.age < 4) {
      const [px, py] = p
      const dx = px - ripple.x,
        dy = py - ripple.y
      const dist = Math.hypot(dx, dy)
      const falloff = Math.exp((-dist * dist) / 58000) * (1 - ease(ripple.age / 4))
      const phase = sharedLayout.has(shape.family) ? 0 : s * 6
      const push = ripple.power * falloff * (1 + 0.23 * sin(phase + ripple.age * 4))
      p[0] += (dx - dy * 0.71) * push
      p[1] += (dy + dx * 0.71) * push
    }
    const horizontal = Math.abs(p[0]) - 476
    if (horizontal > 0) p[0] = Math.sign(p[0]) * (476 + 68 * Math.tanh(horizontal / 68))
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
  const from = lineCount(shape, detail, side)
  const to = shape.transition ? lineCount(shape.transition.target, detail, side) : from
  const count = Math.max(from, to)
  // Repeat the nearest line of a sparser motif while it unfurls into a denser one.
  const sample = (n: number, size: number) =>
    Math.round((n * (size - 1)) / (count - 1)) / (size - 1)
  const segments = Math.max(0, Math.ceil(count * progress))
  let d = ''
  for (let n = 0; n < segments; n++) {
    const points = contour(shape, side, sample(n, from), time, ripple, sample(n, to))
    if (progress < 1 && designs[shape.family].draw === fan && !shape.transition) {
      const sign = side ? 1 : -1
      // Ribbons and rosettes reveal their silhouettes from the first strokes.
      // Fans keep the original two circles unfolding into broad curves.
      const open = lerp(shape.family === 'fan' ? 0 : 0.78, 1, ease((progress - 0.035) / 0.87))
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
