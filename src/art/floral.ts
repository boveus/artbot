import type { Shape } from './geometry'
import { byVariant, field } from './layout'
import { centroid, type XY } from './voronoi'

const { sin, cos, hypot, PI } = Math
const mix = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
function length(a: XY, b: XY) {
  return hypot(a[0] - b[0], a[1] - b[1])
}
function alignment(a: XY, b: XY, c: XY) {
  return (
    ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) /
    (length(a, b) * length(b, c) || 1)
  )
}

type Leaf = { face: XY[]; tip: XY; center: XY }
type Vine = { a: XY; b: XY; parent?: Vine; children: Vine[]; tip?: XY; leaves: Leaf[] }

// Walk only edges shared by two cells, leaving no outline around the print.
// Prefer the gentlest turn, then backtrack to grow branches. The parent
// links also supply tangents for the smooth spine of each vine.
function vines(cells: XY[][]) {
  const neighbours = new Map<XY, XY[]>()
  for (const face of cells) {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length]
      if (!cells.some((other) => other !== face && other.includes(a) && other.includes(b))) return
      if (!neighbours.has(a)) neighbours.set(a, [])
      neighbours.get(a)!.push(b)
    })
  }
  const edges: Vine[] = []
  const visited = new Set<XY>()
  function visit(a: XY, parent?: Vine) {
    visited.add(a)
    const exits = neighbours.get(a)!
    if (parent) exits.sort((p, q) => alignment(parent.a, a, q) - alignment(parent.a, a, p))
    for (const b of exits) {
      if (visited.has(b)) continue
      const edge: Vine = { a, b, parent, children: [], leaves: [] }
      edges.push(edge)
      parent?.children.push(edge)
      visit(b, edge)
    }
  }
  for (const a of [...neighbours.keys()].sort((p, q) => q[1] - p[1])) {
    if (!visited.has(a)) visit(a)
  }
  return edges
}

// Restrict the entire control hull, including both handles, to an inset
// of the convex cell. Different petal rays can grow to different lengths.
function fit(face: XY[], center: XY, p: XY, margin: number) {
  let t = 1
  let a = face[face.length - 1]
  for (const b of face) {
    const x = a[1] - b[1],
      y = b[0] - a[0]
    const d = (center[0] - a[0]) * x + (center[1] - a[1]) * y
    const reach = (center[0] - p[0]) * x + (center[1] - p[1]) * y
    if (reach > 0) t = Math.min(t, (d - Math.min(d * 0.32, margin * hypot(x, y))) / reach)
    a = b
  }
  return mix(center, p, t)
}

// A rounded strip. Trace a cubic out on one side and back on the other.
function stem(a: XY, b: XY, before: XY, after: XY, width: number): XY[] {
  const reach = Math.min(16, length(a, b) * 0.33)
  function end(p: XY, from: XY, to: XY, sign: number): XY[] {
    const k = sign / (length(from, to) || 1)
    const x = k * (to[0] - from[0]),
      y = k * (to[1] - from[1])
    const at = (u: number, v: number): XY => [p[0] + u * x - v * y, p[1] + u * y + v * x]
    return [
      at(reach, width),
      at(0, width),
      at(-width, width),
      at(-width, -width),
      at(0, -width),
      at(reach, -width),
    ]
  }
  const rim = [...end(a, before, b, 1), ...end(b, a, after, -1)]
  return [...rim.slice(1), rim[0]]
}

function flower(face: XY[], center: XY, root: XY, n: number, round: number) {
  const [x, y] = center
  const axis = Math.atan2(root[1] - y, root[0] - x)
  const step = (2 * PI) / n
  const tips = Array.from({ length: n }, (_, i) => {
    const angle = axis + (i + 0.5) * step
    const ray: XY = [x + 260 * cos(angle), y + 260 * sin(angle)]
    return length(center, fit(face, center, ray, 8))
  })
  const r = Math.min(n > 6 ? 15 : 9, 0.29 * Math.min(...tips))
  const petals = tips.map((reach, i) => {
    const angle = axis + (i + 0.5) * step
    const a = cos(angle),
      b = sin(angle)
    const u = r * 1.4,
      span = 0.84 * reach + 0.16 * Math.min(...tips) - u
    const width = Math.tan(step * (i === 0 || i === n - 1 ? 0.4 : 0.46))
    const point = (t: number, v: number): XY => {
      const d = u + span * t,
        h = width * d * v
      return fit(face, center, [x + d * a - h * b, y + d * b + h * a], 7)
    }
    const shoulder = 0.62 + 0.15 * round
    return [
      point(0, 0),
      point(0, -0.6),
      point(0.28, -1),
      point(shoulder, -0.94),
      point(0.92, -0.9),
      point(1, -0.72 * round),
      point(1, 0),
      point(1, 0.72 * round),
      point(0.92, 0.9),
      point(shoulder, 0.94),
      point(0.28, 1),
      point(0, 0.6),
    ]
  })
  const heart: XY[] = []
  for (let i = 0; i < 4; i++) {
    const t = (i * PI) / 2
    const a = r * cos(t),
      b = r * sin(t)
    for (const h of [-0.5523, 0, 0.5523]) heart.push([x + a - b * h, y + b + a * h])
  }
  heart.push(heart.shift()!)
  return { petals, heart }
}

// Two blades leave a curved vein of unprinted paper. Their bases both
// meet the stem. A far corner sets the leaf axis, biased toward the site.
function leaf(face: XY[], base: XY, tip: XY, center: XY) {
  const end = fit(face, center, mix(tip, center, 0.19), 9)
  const x = end[0] - base[0],
    y = end[1] - base[1]
  const bend = Math.max(
    -0.12,
    Math.min(0.12, ((center[1] - base[1]) * x - (center[0] - base[0]) * y) / (x * x + y * y || 1)),
  )
  return [-1, 1].map((sign) => {
    const point = (u: number, v: number) => {
      const h = 4 * u * (1 - u) * bend + sign * v
      return fit(face, center, [base[0] + u * x - h * y, base[1] + u * y + h * x], 6)
    }
    const points = [
      base,
      point(0.19, 0.01),
      point(0.26, 0.19),
      point(0.51, 0.24),
      point(0.71, 0.28),
      point(0.9, 0.13),
      end,
      point(0.79, 0.024),
      point(0.67, 0.023),
      point(0.49, 0.019),
      point(0.32, 0.017),
      point(0.2, 0.003),
    ]
    // Reverse the winding around the same first knot, keeping the cubic
    // handles paired with their original knots.
    return sign > 0 ? [base, ...points.slice(1).reverse()] : points
  })
}

type Part = { points: XY[]; pivot?: XY }
export const garden = byVariant((random) => {
  const count = 31,
    heavy = 8
  const cells = field(random, count, heavy)
  const tree = vines(cells)
  const foliage: Part[] = [],
    flowers: Part[] = []
  const round = random()
  const petals = 7 + Math.floor(random() * 3)
  const ornaments = cells.map((face, index) => {
    const center = centroid(face)
    const edges = tree.filter(({ a, b }) => face.includes(a) && face.includes(b))
    const score = (edge: Vine) => alignment(edge.a, edge.b, center) - edge.children.length
    const exits = tree.filter(({ b }) => face.includes(b)).sort((a, b) => score(b) - score(a))
    return { face, center, edges, exits, index, rank: score(exits[0]) }
  })
  // Give large flowers first choice of endpoints. Three smaller blooms
  // take the best remaining tips. Other cells grow leaves along a vine.
  ornaments.sort((p, q) => Number(q.index < heavy) - Number(p.index < heavy) || q.rank - p.rank)
  for (const [i, { face, center, edges, exits }] of ornaments.entries()) {
    if (i < heavy + 3) {
      const neck = exits.find((edge) => !edge.tip) ?? exits[0]
      neck.tip = center
      const { petals: blades, heart } = flower(face, center, neck.b, i < heavy ? petals : 5, round)
      foliage.push({ points: stem(neck.b, center, neck.b, center, 1.5) }, { points: heart })
      for (const points of blades) flowers.push({ points, pivot: center })
    } else {
      let chosen = edges[0] ?? exits[0],
        tip = face[0],
        best = -Infinity
      for (const edge of edges) {
        const { a, b } = edge
        for (const p of face) {
          const altitude =
            Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / length(a, b)
          const score = altitude + Math.min(length(a, b), 65) * 0.25
          if (score > best) {
            chosen = edge
            best = score
            tip = p
          }
        }
      }
      if (edges.length) chosen.leaves.push({ face, tip, center })
      else {
        // If the tree only touches a corner of this cell, grow from the corner.
        const pivot = chosen.b
        chosen.tip ??= center
        tip = face.reduce((far, p) => (length(pivot, p) > length(pivot, far) ? p : far))
        for (const points of leaf(face, pivot, tip, center)) foliage.push({ points, pivot })
      }
    }
  }

  const stems: Part[] = []
  // Prune empty twigs before computing the tangents at each branch.
  const active = (v: Vine) => v.children.length || v.tip || v.leaves.length
  for (const edge of tree.slice().reverse()) edge.children = edge.children.filter(active)
  for (const edge of tree) {
    if (!active(edge)) continue
    const { a, b, parent, children, tip, leaves } = edge
    const terminal = !children.length && !tip
    const to = terminal ? mix(a, b, 0.5) : b
    const from = parent?.children[0] === edge ? parent.a : a
    const after = children[0]?.b ?? tip ?? to
    const points = stem(a, to, from, after, 1.8)
    stems.push({ points })
    // The root sits on the actual cubic at t=1/2, or at a pruned tip.
    // The two sides of the stem have opposite winding.
    if (leaves.length) {
      const h1 = mix(points[4], points[11], 0.5)
      const h2 = mix(points[5], points[10], 0.5)
      const pivot = terminal ? to : mix(mix(a, b, 0.5), mix(h1, h2, 0.5), 0.75)
      for (const blade of leaves) {
        for (const points of leaf(blade.face, pivot, blade.tip, blade.center))
          foliage.push({ points, pivot })
      }
    }
  }
  return [stems.concat(foliage), flowers]
})

export function floral(shape: Shape, side: number, s: number, time: number) {
  const layer = garden(shape.variant)[side]
  const { points, pivot } = layer[Math.round(s * (layer.length - 1))]
  const [a, b] = shape.fans
  const beat = 0.32 * time + a.phase * 0.4
  const phase = pivot ? pivot[0] * 0.013 + pivot[1] * 0.019 : 0
  const scale = 1 - (side ? 0.12 : 0.055) * (1 + sin(phase + time * 0.58 + b.phase))
  return points.map(([u, v]) => {
    const x = pivot ? pivot[0] + (u - pivot[0]) * scale : u
    const y = pivot ? pivot[1] + (v - pivot[1]) * scale : v
    const sway = sin(beat + y * 0.008 + x * 0.003)
    return [
      x * (1 + shape.gap * 0.00065) + (12 + 9 * a.curl) * sway + y * shape.tilt * 0.38,
      y +
        (8 + 7 * b.spread) * cos(x * 0.009 - beat) +
        x * (a.angle + b.angle) * 0.066 +
        shape.rise * 0.36,
    ]
  })
}
