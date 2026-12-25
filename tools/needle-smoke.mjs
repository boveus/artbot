// Run explicitly under Node 22.18+ to exercise the real Needle 3 WASM model.
// This checks responsiveness and variation, not which artwork people prefer.
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_MODEL, Needle, downloadModel } from 'cactus-needle'
import { createSceneAdvisor } from '../src/needle/scene.ts'

const scenes = [
  'Two forms are almost touching. The canvas is sparse. Curves appear balanced.',
  'Two forms overlap. The canvas is crowded. Curves form a dense pattern.',
  'A visitor just bent a line. The curve makes a striking shape.',
  'The same pattern keeps repeating. The shape is perfectly symmetrical.',
  'Two forms are separated by a narrow gap. A visitor just introduced a dot.',
  'There is almost no room left on the canvas. These forms are crowded.',
  'A single wave marks the path of the finger that just left the screen.',
  'The pattern repeats too often. Nearly identical curves appear on both sides.',
  'There is a sliver of space between two circles as they approach.',
  'The lines are tangled. The shapes on the canvas overlap.',
  'The visitor traced a spiral. The forms are far apart.',
  'Three sets of identical loops move in perfect symmetry.',
]
const options = ['hold', 'echo', 'open', 'break']
const cacheDir = join(tmpdir(), 'artbot-needle')
console.log('Checking pinned model', DEFAULT_MODEL.revision, DEFAULT_MODEL.size, 'bytes')
await downloadModel({ cacheDir })
const model = new Needle({ cacheDir, download: false })
const advisor = createSceneAdvisor(model)
const answers = new Set()
try {
  for (const scene of scenes) {
    const start = performance.now()
    const choice = await advisor.suggest(scene, options)
    if (!options.includes(choice)) throw new Error('No usable prediction for ' + scene)
    answers.add(choice)
    console.log(choice.padEnd(5), Math.round(performance.now() - start), 'ms', scene)
  }
  if (answers.size < 2) throw new Error('Needle never changed intention across the test scenes.')
} finally {
  advisor.dispose()
}
