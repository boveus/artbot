import type { Shape } from './geometry'

const { cos, sin, PI } = Math
const turn = PI * 2

// Each trunk has three boughs. Each bough forks four more times. Decode
// the path from the trunk so a gust at a fork moves all its descendants.
export function canopy(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const t = f.phase + time * 0.33
  const i = Math.round(s * 93)
  const branch = Math.floor((i - 1) / 31)
  const node = 1 + ((i - 1) % 31)
  const depth = i ? 1 + Math.floor(Math.log2(node)) : 0
  let x = sign * (4 + 0.19 * shape.gap)
  let y = 232 + sign * shape.rise * 0.28
  let angle = -PI / 2 + sign * (0.34 + shape.variant * 0.29) + shape.tilt * 0.46
  let length = 117 + (f.reach - 428) * 0.32
  for (let level = 0; level < depth; level++) {
    x += length * cos(angle)
    y += length * sin(angle)
    const bit = (node >> (depth - 1 - level)) & 1
    const fork = level === 0 ? branch - 1 : bit ? 1 : -1
    const split = level === 0 ? 0.63 : 0.35 + f.spread * 0.15
    const wind = 0.08 * sin(t + x * 0.009 + level * 0.63)
    angle += fork * split + wind + 0.19 * f.angle + shape.hand * 0.036
    length *= level === 0 ? 0.91 : 0.73 + fork * 0.037 * shape.hand
  }
  const width = (depth === 5 ? 6.3 : 10.6 * 0.64 ** depth) * (0.72 + f.breadth / 510)
  const tip = depth === 5 ? 0 : width * 0.54
  const bend = length * (0.07 + 0.045 * f.curl) * sin(t + x * 0.018 + depth)
  const c = cos(angle)
  const d = sin(angle)
  return [
    [0, 0],
    [0, width],
    [0.23 * length, bend + width],
    [0.51 * length, bend + width],
    [0.8 * length, bend + width],
    [length, tip],
    [length, 0],
    [length, -tip],
    [0.8 * length, bend - width],
    [0.51 * length, bend - width],
    [0.23 * length, bend - width],
    [0, -width],
  ].map(([u, v]) => [x + c * u - d * v, y + d * u + c * v])
}

// Recursively take one of the three corner triangles. The fourth,
// central triangle remains unprinted at each scale.
export function sierpinski(shape: Shape, side: number, s: number, time: number, depth = 4) {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const t = time * 0.22 + f.phase
  const width = 361 + 21 * sin(t) + 0.22 * f.breadth
  const height = 204 + 22 * f.spread + 17 * cos(t)
  const sweep = shape.hand * (shape.variant - 0.5) * 214 + 57 * sin(t + f.angle)
  const tilt = 27 * cos(t * 0.83) + 115 * shape.tilt
  const vertices = [[tilt, -height], [width, sweep], [-tilt, height]]
  let index = Math.round(s * (3 ** depth - 1))
  let x = 0
  let y = 0
  let scale = 1
  for (let level = 0; level < depth; level++) {
    scale *= 0.5
    const [u, v] = vertices[index % 3]
    x += u * scale
    y += v * scale
    index = Math.floor(index / 3)
  }
  const opening = 0.91 + 0.1 * sin(t * 1.6 + y * 0.017 + x * 0.022)
  const [a, b, c] = vertices.map(([u, v]) => [
    sign * (17 + shape.gap * 0.29 + x + u * opening * scale),
    sign * (shape.rise * 0.53 + y + v * opening * scale),
  ])
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  return [a, a, m, m, m, b, b, b, c, c, c, a].map(([u, v]) => [u, v])
}

// Forty chambers along a logarithmic spiral. An inner wall follows
// precisely one turn behind the outer lip. Four engraved lines per cell.
export function nautilus(shape: Shape, side: number, s: number, time: number) {
  const f = shape.fans[side]
  const i = Math.round(s * 79)
  const chamber = Math.floor(i / 4) * 2 + side
  const inset = (i % 4) * 0.058
  const step = (turn * (2.75 + 0.64 * shape.variant)) / 40
  const k = 0.148 + 0.014 * sin(time * 0.17) + 0.00024 * shape.gap
  const angle = 0.51 * sin(time * 0.13 + turn * shape.variant) + 1.1 * shape.tilt
  const a = (chamber - 40 + inset) * step
  const b = (chamber - 39 - inset) * step
  const inner = Math.exp(-turn * k)
  const bend = 0.28 + 0.12 * f.curl + 0.09 * sin(time * 0.31 + f.phase + i * 0.11)
  const offset = (1 - Math.exp(-PI * k)) / 2
  function polar(t: number, scale: number, twist = 0) {
    const r = scale * Math.exp(k * t)
    return [
      shape.hand * 478 * (r * cos(angle + t + twist) - offset * cos(angle)),
      321 * (r * sin(angle + t + twist) - offset * sin(angle)) + 0.25 * shape.rise,
    ]
  }
  const h = (b - a) / 3
  const bulge = 1 + h * h
  return [
    polar(a, 1),
    polar(a + h, bulge),
    polar(b - h, bulge),
    polar(b, 1),
    polar(b, 0.93, bend),
    polar(b, inner * 1.37, bend),
    polar(b, inner),
    polar(b - h, inner * bulge),
    polar(a + h, inner * bulge),
    polar(a, inner),
    polar(a, inner * 1.37, bend),
    polar(a, 0.93, bend),
  ]
}

// Descartes reflection on four tangent circles in a unit disc. Store
// curvature and curvature-weighted centres so each new circle is linear
// in its neighbours. Only the enclosing circle has negative curvature.
type Disc = { k: number; x: number; y: number }

function packing() {
  const discs: Disc[] = [
    { k: -1, x: 0, y: 0 },
    { k: 2, x: -1, y: 0 },
    { k: 2, x: 1, y: 0 },
    { k: 3, x: 0, y: 2 },
  ]
  function split(group: Disc[], skip: number, depth: number) {
    for (let i = 0; i < 4; i++) {
      if (i === skip) continue
      const next = { k: 0, x: 0, y: 0 }
      for (let j = 0; j < 4; j++) {
        const weight = j === i ? -1 : 2
        next.k += weight * group[j].k
        next.x += weight * group[j].x
        next.y += weight * group[j].y
      }
      discs.push(next)
      if (depth > 1) {
        const children = group.slice()
        children[i] = next
        split(children, i, depth - 1)
      }
    }
  }
  split(discs.slice(), -1, 4)
  return discs.sort((a, b) => a.k - b.k)
}
const discs = packing()

export function gasket(shape: Shape, side: number, s: number, time: number) {
  const disc = discs[Math.round(s * 81) * 2 + side]
  const f = shape.fans[side]
  const t = 0.105 * time + turn * shape.variant
  const theta = shape.hand * time * 0.046 + shape.tilt + 0.56 * cos(t)
  const a = 0.39 * sin(t) + 0.002 * shape.gap
  const u = (disc.x * cos(theta) - disc.y * sin(theta)) / disc.k
  const v = (disc.y * cos(theta) + disc.x * sin(theta)) / disc.k
  const r = 1 / disc.k
  // A Möbius transform moves the packing without breaking its tangencies.
  const d = (1 + a * u) ** 2 + a * a * (v * v - r * r)
  const x = ((u + a) * (1 + a * u) + a * (v * v - r * r)) / d
  const y = ((1 - a * a) * v) / d
  // Only the inner cells contract, leaving a fine crescent of paper.
  const pulse = r < 0 ? 1 : 0.966 + 0.03 * sin(t * 2 + f.phase + 5 * y + f.curl)
  const radius = (Math.abs(r) * (1 - a * a) * pulse) / d
  const k = 0.55228475
  const w = 398 + shape.gap * 0.41
  const h = 245 + 11 * sin(t * 0.8)
  return [
    [1, 0], [1, k], [k, 1], [0, 1], [-k, 1], [-1, k],
    [-1, 0], [-1, -k], [-k, -1], [0, -1], [k, -1], [1, -k],
  ].map(([dx, dy]) => [w * (x + radius * dx), h * (y + radius * dy) + shape.rise * 0.3])
}

// Each paper fold replaces a segment with two hinged
// segments, reversing the direction of the fold for the second child.
export function dragon(shape: Shape, side: number, s: number, time: number, depth = 6) {
  const f = shape.fans[side]
  const sign = side ? 1 : -1
  const i = Math.round(s * (2 ** depth - 1))
  const t = time * 0.23 + f.phase
  let x = shape.gap * 0.38
  let y = shape.rise * 0.46
  let u = 317 + f.breadth * 0.28
  let v = 45 * sin(t) + shape.tilt * 215
  let fold = shape.hand
  for (let level = depth - 1; level >= 0; level--) {
    const ratio = 0.45 + 0.04 * shape.variant + 0.045 * sin(t + level * f.wave) + f.angle * 0.08
    const mx = (x + u) / 2 - fold * ratio * (v - y)
    const my = (y + v) / 2 + fold * ratio * (u - x)
    if ((i >> level) & 1) {
      x = mx
      y = my
      fold = -shape.hand
    } else {
      u = mx
      v = my
      fold = shape.hand
    }
  }
  const dx = u - x
  const dy = v - y
  const width = 0.13 + 0.105 * shape.variant + 0.04 * sin(t + i * 0.34)
  return [
    [0, 1], [0.33, 1], [0.67, 1], [1, 1], [1 + width, 1], [1 + width, -1],
    [1, -1], [0.67, -1], [0.33, -1], [0, -1], [-width, -1], [-width, 1],
  ].map(([a, b]) => [
    sign * (x + dx * a - dy * b * width),
    sign * (y + dy * a + dx * b * width),
  ])
}
