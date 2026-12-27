// Run from the repository root with Node 22.18+:
// node tools/needle-pilot.mjs [output-directory]
// Each request waits for inference in simulated time. These are paired
// composition samples, not a measurement of real-time delivery or frame rate.
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { randomInt } from 'node:crypto'
import { build, createServer } from 'vite'
import { DEFAULT_MODEL, Needle, downloadModel } from 'cactus-needle'
import { createSceneAdvisor } from '../src/needle/scene.ts'

const directory = resolve(process.argv[2] ?? join(tmpdir(), 'artbot-screening'))
const cacheDir = join(tmpdir(), 'artbot-needle')
const fps = 30
const duration = 45
const capture = 40
const seeds = [1298, 74717, 392891, 62183, 23802, 974190, 4232, 55037, 18014, 619100, 3953, 164766]

// Use the same sources and module resolution as the app, without starting an HTTP server.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { Performance, intentions } = await vite.ssrLoadModule('/src/art/performance.ts')
const { lineStyle } = await vite.ssrLoadModule('/src/art/geometry.ts')
const { inkLayer } = await vite.ssrLoadModule('/src/art/renderer.ts')
await vite.close()

function still(frame) {
  const style = lineStyle(frame.shape, 90)
  const paths = [0, 1].map((side) => {
    const { d, fill, fillOpacity, stroke, opacity } = inkLayer(frame, side, 90, style)
    return `<path d="${d}" fill="${fill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="${style.width}" stroke-linejoin="round" opacity="${opacity}"/>`
  })
  return (
    `<rect x="-565" y="-395" width="1130" height="790" fill="${frame.paper}"/>` + paths.join('')
  )
}

// Apply the same timed bend to both drawings during recording and replay.
function advance(scene, tick, input, fps, advice) {
  if (input === 'bend' && tick === 8 * fps) scene.disturb({ x: 154, y: -84 }, 0.68)
  if (input === 'ripple' && tick === 18 * fps) scene.disturb({ x: -123, y: 66 }, 0.8)
  scene.step(1 / fps)
  // Reading request opens the pending decision. Only a recorded reply needs it.
  if (advice) {
    if (scene.request?.revision !== advice[0]) throw new Error('Unexpected reply at tick ' + tick)
    scene.advise(...advice)
  }
}

function gestureAt(scene, tick) {
  return { tick, goal: scene.goal, move: scene.gesture.move, directed: scene.gesture.directed }
}

async function run(seed, input, advisor) {
  const scene = new Performance(seed)
  const requests = []
  const gestures = []
  const decisions = {}
  const localMs = []
  const choose = scene.learner.chooseIntention.bind(scene.learner)
  scene.learner.chooseIntention = (observation) => {
    const start = performance.now()
    const goal = choose(observation)
    localMs.push(performance.now() - start)
    return goal
  }
  let revision = -1
  let image
  for (let tick = 1; tick <= fps * duration; tick++) {
    const previous = scene.gesture
    advance(scene, tick, input, fps)
    const request = advisor && scene.request
    if (request && request.revision !== revision) {
      revision = request.revision
      const options = request.options ?? intentions
      const start = performance.now()
      const intent = await advisor.suggest(request.text, options)
      const latencyMs = performance.now() - start
      if (!options.includes(intent)) throw new Error('Needle failed on ' + request.text)
      decisions[tick] = [revision, intent]
      scene.advise(...decisions[tick])
      requests.push({ tick, ...request, intent, latencyMs })
    }
    if (scene.gesture && scene.gesture !== previous) {
      gestures.push(gestureAt(scene, tick))
    }
    if (tick === capture * fps) image = still(scene.frame())
  }
  // Replay only actual replies. The learner derives its own goals in both
  // recordings, including when an intervention invalidates pending advice.
  const replay = new Performance(seed)
  const replayGestures = []
  for (let tick = 1; tick <= fps * duration; tick++) {
    const previous = replay.gesture
    advance(replay, tick, input, fps, decisions[tick])
    if (replay.gesture && replay.gesture !== previous) replayGestures.push(gestureAt(replay, tick))
    if (tick === capture * fps && still(replay.frame()) !== image)
      throw new Error('Capture mismatch')
  }
  if (
    replay.suggestionsUsed !== scene.suggestionsUsed ||
    JSON.stringify(replayGestures) !== JSON.stringify(gestures) ||
    JSON.stringify(replay.frame()) !== JSON.stringify(scene.frame())
  ) {
    throw new Error('Replay mismatch for seed ' + seed)
  }
  return {
    image,
    decisions,
    data: { requests, gestures, localMs, used: scene.suggestionsUsed, learned: scene.learned },
  }
}

function pair(id, panels) {
  const body = panels.map(
    (image, i) => `
    <text x="${565 + i * 1130}" y="42" text-anchor="middle" font-size="24">${id} · ${i ? 'B' : 'A'}</text>
    <svg x="${i * 1130}" y="54" width="1130" height="790" viewBox="-565 -395 1130 790">${image}</svg>`,
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2260 844" font-family="sans-serif">
    <rect width="100%" height="100%" fill="#faf9f5"/>
    <path d="M1130 0V844" stroke="#dbd9d1"/>${body.join('')}
  </svg>`
}

function player(items, fps, duration, advance, Performance, createRenderer, labeled) {
  const get = (id) => document.getElementById(id)
  const renderers = ['a', 'b'].map((id) => createRenderer(get(id)))
  const picker = get('pair'),
    slider = get('time'),
    play = get('play')
  const limit = duration * fps
  const votes = items.map(() => '–')
  let current, scenes, tick, start, animation

  function seek(target) {
    if (!scenes || target < tick) {
      scenes = current.panels.map(() => new Performance(current.seed))
      tick = 0
    }
    while (tick < target) {
      tick++
      scenes.forEach((scene, i) =>
        advance(scene, tick, current.input, fps, current.panels[i][tick]),
      )
    }
    renderers.forEach((renderer, i) => {
      const scene = scenes[i]
      renderer.render(scene.frame())
      if (!labeled) return
      const gesture = scene.gesture
      const source = gesture?.directed ? 'Needle goal' : 'Learner goal'
      const caption = gesture
        ? source + ' · ' + scene.goal + ' / Move · ' + gesture.move
        : scene.transition
          ? 'Changing study'
          : 'Opening'
      const label = get(i ? 'goal-b' : 'goal-a')
      if (label.textContent !== caption) label.textContent = caption
    })
    slider.value = tick
    get('clock').textContent = (tick / fps).toFixed(1) + ' / ' + duration + 's'
  }

  function pause() {
    cancelAnimationFrame(animation)
    animation = null
    play.textContent = tick === limit ? 'Replay' : 'Play'
  }
  function draw(now) {
    const target = Math.min(limit, Math.floor(((now - start) * fps) / 1000))
    if (target > tick) seek(target)
    if (tick === limit) pause()
    else animation = requestAnimationFrame(draw)
  }
  function toggle() {
    if (animation != null) return pause()
    if (tick === limit) seek(0)
    start = performance.now() - (tick * 1000) / fps
    play.textContent = 'Pause'
    animation = requestAnimationFrame(draw)
  }
  function score(choice) {
    if (choice) votes[picker.selectedIndex] = choice
    get('scores').textContent = items.map((item, i) => item.id + ' ' + votes[i]).join('   ')
    document.querySelectorAll('[data-vote]').forEach((button) => {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.vote === votes[picker.selectedIndex]),
      )
    })
    if (!votes.includes('–')) {
      const needle = votes.filter((vote, i) => vote === items[i].needle).length
      const ties = votes.filter((vote) => vote === 'Tie').length
      get('result').textContent =
        'Learner alone · ' +
        (items.length - needle - ties) +
        '     With Needle · ' +
        needle +
        '     Tied · ' +
        ties
      get('label-a').textContent = current.needle === 'A' ? 'A · With Needle' : 'A · Learner alone'
      get('label-b').textContent = current.needle === 'B' ? 'B · With Needle' : 'B · Learner alone'
    }
  }
  function select(index) {
    const playing = animation != null
    pause()
    picker.selectedIndex = (index + items.length) % items.length
    current = items[picker.selectedIndex]
    scenes = null
    seek(playing ? 0 : limit)
    if (!labeled) score()
    if (playing) toggle()
  }
  get('prev').onclick = () => select(picker.selectedIndex - 1)
  get('next').onclick = () => select(picker.selectedIndex + 1)
  picker.onchange = () => select(picker.selectedIndex)
  play.onclick = toggle
  if (labeled) {
    get('restart').onclick = () => {
      pause()
      seek(0)
      toggle()
    }
  }
  slider.oninput = () => {
    seek(Number(slider.value))
    pause()
  }
  document.querySelectorAll('[data-vote]').forEach((b) => {
    b.onclick = () => score(b.dataset.vote)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  window.addEventListener('resize', () => seek(tick))
  select(0)
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) toggle()
}

async function screening(items, labeled = false) {
  // Build the exact current scene engine and SVG renderer into a single
  // inline script. The finished HTML also works when opened with file://.
  const entry = 'virtual:artbot-screening'
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, rolldownOptions: { input: entry, output: { format: 'iife' } } },
    plugins: [
      {
        name: 'artbot-screening',
        resolveId(id) {
          if (id === entry) return id
        },
        load(id) {
          if (id === entry)
            return `
          import { Performance } from '/src/art/performance.ts'
          import { createRenderer } from '/src/art/renderer.ts'
          ;(${player})(${JSON.stringify(items)}, ${fps}, ${duration}, ${advance}, Performance, createRenderer, ${labeled})
        `
        },
      },
    ],
  })
  const script = result.output.find((file) => file.isEntry).code
  const figures = ['a', 'b'].map((id) => {
    const caption = labeled
      ? `<strong>Needle ${id === 'a' ? 'off' : 'on'}</strong><span id="goal-${id}"></span>`
      : id.toUpperCase()
    return `<figure><figcaption id="label-${id}">${caption}</figcaption><svg id="${id}"></svg></figure>`
  })
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Artbot · ${labeled ? 'Needle comparison' : 'Paired studies'}</title>
<style>
  body{background:#faf8f1;color:#191815;font:16px system-ui;margin:2vh 2vw}
  svg{background:var(--paper)}
  main{max-width:max(700px,calc((100svh - 16rem)*2.86));margin:auto}
  header,nav,section,footer{display:flex;align-items:center;justify-content:center;gap:.65rem;flex-wrap:wrap}
  button,select{font:inherit;color:inherit;background:transparent;border:1px solid #b4b2aa;border-radius:1.5rem;padding:.4rem 1rem;cursor:pointer}
  button:hover,button[aria-pressed=true],#play{background:#191815;color:white}
  figure{flex:1;min-width:0;margin:0;text-align:center}
  figure+figure{border-left:1px solid #dcdad2}
  figcaption span{display:block;color:#615e56;font-size:.85rem;margin:.2rem 0 .5rem}
  svg{width:100%;display:block;aspect-ratio:113/79}
  #play{width:6rem} input{flex:1;min-width:4rem;accent-color:#113ac2}
  output{font-variant-numeric:tabular-nums} section,footer{margin:1rem 0}
  p{font-size:.85rem;color:#615e56;text-align:center} #scores{white-space:pre-wrap;font:14px monospace}
  #result{white-space:pre-wrap}
  @media(max-width:640px){
    body{font-size:14px}
    section{display:block}
    figure{max-width:min(100%,48vh);margin:auto}
    figure+figure{border:none}
    button,select{padding:.5rem .65rem}
    #scores{font-size:12px}
  }
</style>
<main>
<header><button id="prev">Previous</button><select id="pair" aria-label="Pair">
${items.map((item) => '<option>Pair ' + item.id + ' of ' + items.length + '</option>').join('')}
</select><button id="next">Next</button></header>
<section>${figures.join('')}</section>
<nav><button id="play">Play</button>${labeled ? '<button id="restart">Restart</button>' : ''}<input type="range" min="0" max="${duration * fps}" id="time" aria-label="Frame"><output id="clock"></output></nav>
${
  labeled
    ? '<p>Each pair starts from the same seed and receives the same touches. Captions follow the active goal and move. Recorded Needle replies play back offline.</p>'
    : `<footer>Preference <button data-vote="A">A</button><button data-vote="Tie">Tie</button><button data-vote="B">B</button></footer>
<p id="scores"></p><p id="result" role="status">Rate all twelve pairs to reveal the artists. Your scores stay in the tab until you reload.</p>`
}
</main><script>${script}</script></html>`
}

function repeats(runs) {
  let adjacent = 0,
    repeated = 0
  for (const { gestures } of runs) {
    for (let i = 1; i < gestures.length; i++) {
      adjacent++
      if (gestures[i].move === gestures[i - 1].move) repeated++
    }
  }
  return { repeated, adjacent, percent: +((100 * repeated) / adjacent).toFixed(1) }
}

function latency(times) {
  const sorted = times.slice().sort((a, b) => a - b)
  const percentile = (p) => +sorted[Math.ceil(sorted.length * p) - 1].toFixed(4)
  return { count: times.length, p50: percentile(0.5), p95: percentile(0.95) }
}

await mkdir(directory, { recursive: true })
await downloadModel({ cacheDir })
const advisor = createSceneAdvisor(new Needle({ cacheDir, download: false }))
const order = seeds.map((_, i) => (i < seeds.length / 2 ? 'A' : 'B'))
for (let i = order.length - 1; i > 0; i--) {
  const j = randomInt(i + 1)
  ;[order[i], order[j]] = [order[j], order[i]]
}
const pairs = []
const clips = []
const gallery = []
let different = 0
try {
  for (const [i, seed] of seeds.entries()) {
    const id = String(i + 1).padStart(2, '0')
    const input = ['none', 'ripple', 'bend'][i % 3]
    const local = await run(seed, input)
    const model = await run(seed, input, advisor)
    if (model.image !== local.image) different++
    const panels = [model, local]
    if (order[i] === 'B') panels.reverse()
    clips.push({
      id,
      seed,
      input,
      needle: order[i],
      panels: panels.map((panel) => panel.decisions),
    })
    await writeFile(
      join(directory, id + '.svg'),
      pair(
        id,
        panels.map((panel) => panel.image),
      ),
    )
    gallery.push(`<img width="100%" alt="Pair ${id}" src="${id}.svg">`)
    pairs.push({ id, seed, input, needle: order[i], local: local.data, model: model.data })
  }
} finally {
  advisor.dispose()
}
const local = pairs.map((p) => p.local)
const model = pairs.map((p) => p.model)
const [first, ...warm] = model.flatMap((run) => run.requests.map((r) => r.latencyMs))
const metrics = {
  adjacentMoveRepetition: { local: repeats(local), model: repeats(model) },
  nodeLatencyMs: {
    localChooseIntention: latency(local.flatMap((run) => run.localMs)),
    firstCachedModelRequest: +first.toFixed(2),
    warmModelRequests: latency(warm),
  },
}
const key = { revision: DEFAULT_MODEL.revision, fps, duration, capture, metrics, pairs }
await writeFile(join(directory, 'index.html'), await screening(clips))
const comparisons = clips.map(({ id, seed, input, panels, needle }) => ({
  id,
  seed,
  input,
  panels: needle === 'B' ? panels : [panels[1], panels[0]],
}))
await writeFile(join(directory, 'compare.html'), await screening(comparisons, true))
await writeFile(join(directory, 'key.json'), JSON.stringify(key, null, 2))
await writeFile(
  join(directory, 'stills.html'),
  '<!doctype html><meta charset="utf-8"><title>Artbot · 40 seconds</title>\n' + gallery.join('\n'),
)
const total = (fn) => pairs.reduce((sum, p) => sum + fn(p.model), 0)
console.log({
  pairs: pairs.length,
  different,
  requests: total((m) => m.requests.length),
  used: total((m) => m.used),
  ...metrics,
  screening: join(directory, 'index.html'),
  comparison: join(directory, 'compare.html'),
})
