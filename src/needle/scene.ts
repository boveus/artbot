import type { Intention } from '../learning'

// Needle's tool caller expects a command and can abstain on a neutral
// description. Instead, compare its text embeddings to example scenes.
// Artbot supplies the artistic response associated with each example.
const examples: Record<Intention, string> = {
  hold: 'Two forms almost touch. A narrow gap keeps them apart.',
  echo: 'A visitor just bent a line. A new curve appears.',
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
  let busy = false
  let disposed = false

  function dispose() {
    if (disposed) return
    disposed = true
    references.clear()
    void model.close().catch(() => {})
  }

  async function suggest(summary: string, options: Intention[]): Promise<Intention | null> {
    // Never queue a backlog of old scenes behind a download or inference.
    if (disposed || busy || !summary.trim()) return null
    const allowed = [...new Set(options)].filter((key) => Object.hasOwn(examples, key))
    if (!allowed.length) return null
    busy = true
    try {
      const scene = await model.embed(summary)
      if (disposed) return null
      let best: Intention | null = null
      let highest = -Infinity
      for (const key of allowed) {
        let reference = references.get(key)
        if (!reference) {
          reference = await model.embed(examples[key])
          if (disposed) return null
          references.set(key, reference)
        }
        const score = similarity(scene, reference)
        if (!Number.isFinite(score)) return null
        if (score > highest) {
          best = key
          highest = score
        } else if (score === highest) {
          best = null
        }
      }
      return best
    } catch {
      // Offline, denied, corrupted, or unavailable workers should never
      // repeatedly attempt the model download during the same performance.
      dispose()
      return null
    } finally {
      busy = false
    }
  }

  return { suggest, dispose }
}
