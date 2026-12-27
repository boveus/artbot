// Run node tools/needle-impact.mjs after tools/needle-smoke.mjs has cached the model.
// Match seeds and freeze simulated time during inference. Exact SVG path differences
// measure how often the drawing changes, without judging how noticeable the change is.
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { Needle, DEFAULT_MODEL } from 'cactus-needle'
import { createSceneAdvisor } from '../src/needle/scene.ts'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { Performance, intentions } = await vite.ssrLoadModule('/src/art/performance.ts')
const { contour } = await vite.ssrLoadModule('/src/art/geometry.ts')
const { inkLayer } = await vite.ssrLoadModule('/src/art/renderer.ts')
await vite.close()

const seeds = 128
const fps = 30
const detail = 51
const identicalPaths = { 10: 0, 20: 0, 40: 0, 60: 0 }
const displacements = []
const adopted = Object.fromEntries(intentions.map((goal) => [goal, 0]))
const advisor = createSceneAdvisor(
  new Needle({ cacheDir: join(tmpdir(), 'artbot-needle'), download: false }),
)
const answers = new Map()
let requests = 0,
  sameFirstGoal = 0,
  sameFirstMove = 0

// At nine seconds the first gesture has finished and the second cannot
// have begun. Sample matching Bézier knots even if line counts differ.
function displacement(a, b) {
  let squared = 0,
    count = 0
  for (const side of [0, 1]) {
    for (let i = 0; i < detail; i++) {
      const s = i / (detail - 1)
      const left = contour(a.shape, side, s, a.time)
      const right = contour(b.shape, side, s, b.time)
      for (let k = 0; k < left.length; k += 3) {
        squared += (left[k][0] - right[k][0]) ** 2 + (left[k][1] - right[k][1]) ** 2
        count++
      }
    }
  }
  return Math.sqrt(squared / count)
}

async function compare(seed) {
  const local = new Performance(seed)
  const guided = new Performance(seed)
  let revision = -1,
    firstLocal,
    firstGuided
  for (let tick = 1; tick <= 60 * fps; tick++) {
    const used = guided.suggestionsUsed
    local.step(1 / fps)
    guided.step(1 / fps)
    firstLocal ??= local.gesture
    firstGuided ??= guided.gesture
    if (guided.suggestionsUsed > used) adopted[guided.goal]++

    const request = guided.request
    if (request && request.revision !== revision) {
      revision = request.revision
      requests++
      // Identical descriptions can have different sets of available intentions.
      const options = request.options ?? intentions
      const key = JSON.stringify([request.text, options])
      if (!answers.has(key)) {
        const goal = await advisor.suggest(request.text, options)
        if (!options.includes(goal)) throw Error('No valid Needle response for ' + key)
        answers.set(key, goal)
      }
      guided.advise(revision, answers.get(key))
    }

    const second = tick / fps
    if (second === 9) displacements.push(displacement(local.frame(), guided.frame()))
    if (Object.hasOwn(identicalPaths, second)) {
      const a = local.frame()
      const b = guided.frame()
      if ([0, 1].every((side) => inkLayer(a, side, detail).d === inkLayer(b, side, detail).d))
        identicalPaths[second]++
    }
  }
  if (!firstLocal || !firstGuided) throw Error('Missing first gesture for seed ' + seed)
  if (firstLocal.goal === firstGuided.goal) sameFirstGoal++
  if (firstLocal.move === firstGuided.move) sameFirstMove++
}

try {
  if (!(await advisor.prepare(intentions))) throw Error('Check the local Needle cache')
  for (let i = 1; i <= seeds; i++) await compare(Math.imul(i, 2654435761))
  displacements.sort((a, b) => a - b)
  console.log(process.version, process.arch, DEFAULT_MODEL.revision)
  console.log({
    seeds,
    fps,
    detail,
    requests,
    adopted,
    sameFirstGoal,
    sameFirstMove,
    firstGestureRms: {
      median: (displacements[seeds / 2 - 1] + displacements[seeds / 2]) / 2,
      aboveTenUnits: displacements.filter((d) => d > 10).length,
    },
    identicalPaths,
  })
} finally {
  advisor.dispose()
}
