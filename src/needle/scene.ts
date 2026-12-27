import type { Intention } from '../learning'

// Needle's tool caller expects a command and can abstain on a neutral
// description. Instead, compare its text embeddings to example scenes.
// Artbot supplies the artistic response associated with each example.
const examples: Record<Intention, string> = {
  hold: 'Two forms almost touch. A narrow gap keeps them apart.',
  echo: 'A wave runs through the lines. A new bend appears in the drawing.',
  open: 'Forms overlap. The canvas is crowded with dense lines.',
  break: 'A symmetrical pattern repeats. The curves are nearly identical.',
}

interface Embedder {
  embed(text: string): Promise<Float32Array>
  close(): Promise<void>
}

function similarity(a: Float32Array, b: Float32Array) {
  if (a.length !== b.length) return NaN
  let dot = 0,
    aa = 0,
    bb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    aa += a[i] * a[i]
    bb += b[i] * b[i]
  }
  return dot / Math.sqrt(aa * bb)
}

export function createSceneAdvisor(model: Embedder) {
  const references = new Map<Intention, Float32Array>()
  let cancel: (() => void) | undefined
  let disposed = false

  function dispose() {
    if (disposed) return
    disposed = true
    cancel?.()
    references.clear()
    void model.close().catch(() => {})
  }

  // Bound the whole operation, including uncached references. A stalled
  // worker may never settle its outstanding calls, even after close().
  async function run<T>(ms: number, fallback: T, work: () => Promise<T>): Promise<T> {
    if (disposed || cancel) return fallback
    const stopped = new Promise<T>((resolve) => {
      cancel = () => resolve(fallback)
    })
    const timer = setTimeout(dispose, ms)
    try {
      return await Promise.race([stopped, work()])
    } catch {
      dispose()
      return fallback
    } finally {
      clearTimeout(timer)
      cancel = undefined
    }
  }

  async function reference(key: Intention) {
    const cached = references.get(key)
    if (cached) return cached
    const vector = await model.embed(examples[key])
    if (!disposed) references.set(key, vector)
    return vector
  }

  // Start the optional download when the visitor chooses Needle, even when
  // the performance is paused or the next decision is still a minute away.
  async function prepare(options: Intention[]) {
    return run(90_000, false, async () => {
      for (const key of options) {
        await reference(key)
        if (disposed) return false
      }
      return true
    })
  }

  async function suggest(summary: string, options: Intention[]): Promise<Intention | null> {
    // Never queue a backlog of old scenes behind a download or inference.
    if (!summary.trim()) return null
    const allowed = [...new Set(options)].filter((key) => Object.hasOwn(examples, key))
    if (!allowed.length) return null
    return run(5_000, null, async () => {
      const scene = await model.embed(summary)
      if (disposed) return null
      let best: Intention | null = null
      let highest = -Infinity
      for (const key of allowed) {
        const vector = await reference(key)
        if (disposed) return null
        const score = similarity(scene, vector)
        if (!Number.isFinite(score)) return null
        if (score > highest) {
          best = key
          highest = score
        } else if (score === highest) {
          best = null
        }
      }
      return best
    })
  }

  return {
    suggest,
    dispose,
    prepare,
    get available() {
      return !disposed && !cancel
    },
  }
}
