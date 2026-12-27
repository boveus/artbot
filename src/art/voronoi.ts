export type XY = [number, number]

function cross(a: XY, b: XY, c: XY) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}

// Mitchell's best candidate. Give later sites extra clearance around the
// heavy ones, and score any border like a reflected neighbour.
export function bestCandidates(
  sample: () => XY,
  count: number,
  heavy = 0,
  clearance?: (p: XY, last?: XY) => number,
): XY[] {
  const sites: XY[] = []
  for (let i = 0; i < count; i++) {
    let best = 0
    let winner: XY | undefined
    for (let trial = 0; trial < 40; trial++) {
      const candidate = sample()
      const margin = clearance ? clearance(candidate, sites[i - 1]) : Infinity
      if (margin <= 0) continue
      let score = 4 * margin * margin
      for (let j = 0; j < i && score > best; j++) {
        const p = sites[j]
        const d2 = (candidate[0] - p[0]) ** 2 + (candidate[1] - p[1]) ** 2
        score = Math.min(score, j < heavy && i >= heavy ? d2 * 0.2 : d2)
      }
      if (score > best) {
        best = score
        winner = candidate
      }
    }
    if (!winner) throw new Error('Expected distinct candidates inside the boundary')
    sites.push(winner)
  }
  return sites
}

// Clip a convex cell by the perpendicular bisectors of all other sites.
// Most bisectors miss the cell, so allocate only when a cut is needed.
function cell(p: XY, sites: XY[], boundary: XY[]) {
  let polygon = boundary
  for (const q of sites) {
    if (q === p) continue
    const dx = q[0] - p[0]
    const dy = q[1] - p[1]
    const mid = ((p[0] + q[0]) * dx + (p[1] + q[1]) * dy) / 2
    let first = 0
    while (first < polygon.length && polygon[first][0] * dx + polygon[first][1] * dy <= mid) first++
    if (first === polygon.length) continue
    const clipped: XY[] = []
    let a = polygon[polygon.length - 1]
    let da = a[0] * dx + a[1] * dy - mid
    for (const b of polygon) {
      const db = b[0] * dx + b[1] * dy - mid
      if (da * db < 0) {
        const t = da / (da - db)
        clipped.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
      }
      if (db <= 0) clipped.push(b)
      a = b
      da = db
    }
    polygon = clipped
  }
  return polygon
}

export function centroid(polygon: XY[]): XY {
  const a = polygon[0]
  let area = 0
  let x = 0
  let y = 0
  for (let i = 2; i < polygon.length; i++) {
    const b = polygon[i - 1]
    const c = polygon[i]
    const weight = cross(a, b, c)
    area += weight
    x += weight * (a[0] + b[0] + c[0])
    y += weight * (a[1] + b[1] + c[1])
  }
  return [x / (3 * area), y / (3 * area)]
}

// Each affected turn is linear in a single moving corner. Limit its step
// to retain at least a quarter of the previous signed turn in every face.
function relax(p: XY, target: XY, faces: XY[][]) {
  let step = 0.62
  for (const face of faces) {
    const n = face.length
    const index = face.indexOf(p)
    for (let i = index + n - 2; i <= index + n; i++) {
      const a = face[i % n]
      const b = face[(i + 1) % n]
      const c = face[(i + 2) % n]
      const before = cross(a, b, c)
      const after = cross(a === p ? target : a, b === p ? target : b, c === p ? target : c)
      if (after < 0) step = Math.min(step, (0.75 * before) / (before - after))
    }
  }
  p[0] += step * (target[0] - p[0])
  p[1] += step * (target[1] - p[1])
}

// Cells are in site order. Adjacent cells share the same mutable XY objects.
export function gardenCells(
  random: () => number,
  boundary: XY[],
  count: number,
  heavy: number,
): XY[][] {
  const xs = boundary.map((p) => p[0])
  const ys = boundary.map((p) => p[1])
  const left = Math.min(...xs)
  const top = Math.min(...ys)
  const width = Math.max(...xs) - left
  const height = Math.max(...ys) - top
  const walls = boundary.map(([x, y], i) => {
    const [u, v] = boundary[(i + 1) % boundary.length]
    const length = Math.hypot(u - x, v - y)
    return { x, y, nx: (y - v) / length, ny: (u - x) / length, nearest: Infinity }
  })
  let previous: XY | undefined
  function clearance([x, y]: XY, last?: XY) {
    if (last && last !== previous) {
      for (const wall of walls) {
        wall.nearest = Math.min(wall.nearest, Math.hypot(last[0] - wall.x, last[1] - wall.y))
      }
      previous = last
    }
    let margin = Infinity
    for (const wall of walls) {
      const u = x - wall.x
      const v = y - wall.y
      // A near tie at an outline vertex would cut off a tiny edge.
      const difference = Math.abs(Math.sqrt(u * u + v * v) - wall.nearest)
      margin = Math.min(margin, u * wall.nx + v * wall.ny, 7 * difference)
    }
    return margin
  }
  const sample = (): XY => [left + random() * width, top + random() * height]
  const sites = bestCandidates(sample, count, heavy, clearance)
  const corners: XY[] = []
  const faces = new Map<XY, XY[][]>()
  const cells = sites.map((site) => {
    const face: XY[] = []
    for (const [x, y] of cell(site, sites, boundary)) {
      let p = corners.find((q) => Math.abs(q[0] - x) < 1e-7 && Math.abs(q[1] - y) < 1e-7)
      if (!p) {
        p = [x, y]
        corners.push(p)
        faces.set(p, [])
      }
      if (face.includes(p)) continue
      face.push(p)
      faces.get(p)!.push(face)
    }
    return face
  })

  // A second diagram uses the first one's corners as sites. Rim corners
  // belong to only one or two cells and stay fixed during both Lloyd steps.
  const interior = corners.filter((p) => faces.get(p)!.length >= 3)
  for (let pass = 0; pass < 2; pass++) {
    const targets = interior.map((p) => centroid(cell(p, corners, boundary)))
    interior.forEach((p, i) => relax(p, targets[i], faces.get(p)!))
  }
  return cells
}
