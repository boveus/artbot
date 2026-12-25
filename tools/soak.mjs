// Run from the project root with node --expose-gc tools/soak.mjs after tools/needle-smoke.mjs.
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { Needle, DEFAULT_MODEL } from 'cactus-needle'
import { createSceneAdvisor } from '../src/needle/scene.ts'

if (!global.gc) throw Error('Run with --expose-gc')
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { Performance, intentions } = await vite.ssrLoadModule('/src/art/performance.ts')
const { contours, sin } = await vite.ssrLoadModule('/src/art/geometry.ts')
const { clamp } = await vite.ssrLoadModule('/src/art/random.ts')
await vite.close()

function heapMiB() {
  global.gc()
  return +(process.memoryUsage().heapUsed / 1048576).toFixed(2)
}

function p50p95(samples) {
  samples.sort((a, b) => a - b)
  return [0.5, 0.95].map((p) => +samples[Math.ceil(samples.length * p) - 1].toFixed(3))
}

async function run(fps, detail, advisor) {
  const scene = new Performance(1298)
  const minute = 60 * fps,
    ms = new Float64Array(10 * minute)
  const changes = { carry: 0, transform: 0, fresh: 0 }
  const advice = [],
    heap = [heapMiB()]
  let revision = -1,
    peak = 0,
    gestures = 0
  for (let i = 0; i < ms.length; i++) {
    if (i % (43 * fps) === 2 * fps) scene.surprise()
    if (i % (37 * fps) === 18 * fps) scene.disturb({ x: -123, y: 66 }, 0.8)
    const transition = scene.transition
    const start = performance.now()
    scene.step(1 / fps)
    const { shape, time, growth, ripple } = scene.frame()
    const paths = [0, 1].map((side) =>
      contours(
        shape,
        side,
        time,
        detail,
        clamp(growth + (1 - side) * 0.055 * sin(growth * Math.PI)),
        ripple,
      ),
    )
    ms[i] = performance.now() - start

    const drawing = paths.join('')
    if (/NaN|Infinity|undefined/.test(drawing)) throw Error('Invalid path at frame ' + i)
    peak = Math.max(peak, drawing.match(/M/g)?.length ?? 0)
    if (transition && !scene.transition) changes[transition.kind]++
    if (scene.gesture?.at === scene.time) gestures++

    // Pause the simulated clock until each new request is resolved.
    const request = scene.request
    if (advisor && request && request.revision !== revision) {
      revision = request.revision
      const sent = performance.now()
      const goal = await advisor.suggest(request.text, intentions)
      advice.push(performance.now() - sent)
      if (!intentions.includes(goal)) throw Error('Check the local Needle cache')
      scene.advise(revision, goal)
    }
    if ((i + 1) % minute === 0) heap.push(heapMiB())
  }
  console.log({
    fps,
    detail,
    frames: ms.length,
    firstMs: p50p95(ms.slice(0, minute)),
    lastMs: p50p95(ms.slice(-minute)),
    allMs: p50p95(ms),
    heap,
    peak,
    changes,
    gestures,
    learned: scene.learned,
    requests: advice.length,
    used: scene.suggestionsUsed,
    adviceMs: advisor && p50p95(advice),
  })
}

console.log(process.version, process.arch, DEFAULT_MODEL.revision)
await run(60, 90)
await run(30, 51)
const advisor = createSceneAdvisor(
  new Needle({ cacheDir: join(tmpdir(), 'artbot-needle'), download: false }),
)
try {
  await run(60, 90, advisor)
  await run(30, 51, advisor)
} finally {
  advisor.dispose()
}
