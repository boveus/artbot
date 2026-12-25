import { Needle } from 'cactus-needle/browser'
import { createSceneAdvisor } from './scene'

export type { Intention } from '../learning'

// The browser adapter starts its own WASM worker on the first embedding.
// Its default URL pins the model revision, checksums the model and runtime,
// and caches verified bytes when the browser permits storage.
export function createAdvisor() {
  return createSceneAdvisor(new Needle({ cache: true }))
}
