import { describe, expect, it, vi } from 'vitest'
import { createSceneAdvisor } from './scene'

function fakeModel() {
  return {
    embed: vi.fn(async (text: string) => {
      if (text.startsWith('Two forms')) return Float32Array.of(10, 5)
      if (text.startsWith('Forms overlap')) return Float32Array.of(0, 1)
      return Float32Array.of(0.1, 1)
    }),
    close: vi.fn(async () => {}),
  }
}

describe('Needle scene adviser', () => {
  it('prepares the references on opt-in and reuses them for the first decision', async () => {
    const model = fakeModel()
    const advisor = createSceneAdvisor(model)
    expect(model.embed).not.toHaveBeenCalled()
    const ready = advisor.prepare(['hold', 'open'])
    expect(advisor.available).toBe(false)
    expect(await ready).toBe(true)
    expect(advisor.available).toBe(true)
    expect(await advisor.suggest('A crowd', ['hold', 'open'])).toBe('open')
    expect(model.embed).toHaveBeenCalledTimes(3)
  })

  it('stops preparation immediately when switched off or unavailable', async () => {
    for (const failed of [false, true]) {
      const model = fakeModel()
      const advisor = createSceneAdvisor(model)
      if (failed) model.embed.mockRejectedValueOnce(new Error('Offline'))
      const ready = advisor.prepare(['hold', 'open'])
      if (!failed) advisor.dispose()
      expect(await ready).toBe(false)
      expect(advisor.available).toBe(false)
      expect(model.embed).toHaveBeenCalledTimes(1)
      expect(model.close).toHaveBeenCalledTimes(1)
    }
  })

  it('uses cosine similarity, respects the allowed moves, and reuses reference embeddings', async () => {
    const model = fakeModel()
    const advisor = createSceneAdvisor(model)
    expect(await advisor.suggest('A crowd', ['hold', 'open'])).toBe('open')
    expect(model.embed).toHaveBeenCalledTimes(3)
    expect(await advisor.suggest('A denser crowd', ['open', 'hold'])).toBe('open')
    expect(await advisor.suggest('A crowd', ['hold'])).toBe('hold')
    expect(model.embed).toHaveBeenCalledTimes(5)
  })

  it('never queues old scenes, and drops an answer that arrives after disposal', async () => {
    const model = fakeModel()
    const advisor = createSceneAdvisor(model)
    const first = advisor.suggest('Crowded', ['open'])
    const second = advisor.suggest('Near miss', ['hold'])
    advisor.dispose()
    advisor.dispose()
    expect(await first).toBeNull()
    expect(await second).toBeNull()
    expect(await advisor.suggest('Near miss', ['hold'])).toBeNull()
    expect(model.embed).toHaveBeenCalledTimes(1)
    expect(model.close).toHaveBeenCalledTimes(1)
  })

  it('falls back for the rest of the visit if the worker fails', async () => {
    const model = fakeModel()
    model.embed.mockRejectedValueOnce(new Error('Model unavailable'))
    const advisor = createSceneAdvisor(model)
    expect(await advisor.suggest('A crowd', ['open'])).toBeNull()
    expect(await advisor.suggest('A new line', ['echo'])).toBeNull()
    expect(model.embed).toHaveBeenCalledTimes(1)
    expect(model.close).toHaveBeenCalledTimes(1)
  })

  it.each([
    { operation: 'prepare', ms: 90_000, fallback: false },
    { operation: 'suggest', ms: 5_000, fallback: null },
  ])(
    'abandons a stalled $operation and ignores late errors',
    async ({ operation, ms, fallback }) => {
      vi.useFakeTimers()
      try {
        const model = fakeModel()
        let fail!: (error: Error) => void
        model.embed.mockReturnValueOnce(
          new Promise((_, reject) => {
            fail = reject
          }),
        )
        model.close.mockRejectedValueOnce(new Error('Worker gone'))
        const advisor = createSceneAdvisor(model)
        const result =
          operation === 'prepare'
            ? advisor.prepare(['hold', 'open'])
            : advisor.suggest('A crowd', ['open'])
        await vi.advanceTimersByTimeAsync(ms - 1)
        expect(model.close).not.toHaveBeenCalled()
        await vi.advanceTimersByTimeAsync(1)
        expect(await result).toBe(fallback)
        expect(advisor.available).toBe(false)
        expect(await advisor.suggest('A new line', ['echo'])).toBeNull()
        fail(new Error('Late worker reply'))
        expect(model.embed).toHaveBeenCalledTimes(1)
        expect(model.close).toHaveBeenCalledTimes(1)
        expect(vi.getTimerCount()).toBe(0)
      } finally {
        vi.useRealTimers()
      }
    },
  )

  it('releases a stalled call immediately when switched off', async () => {
    const model = fakeModel()
    model.embed.mockReturnValueOnce(new Promise(() => {}))
    const advisor = createSceneAdvisor(model)
    const pending = advisor.prepare(['open'])
    advisor.dispose()
    expect(await pending).toBe(false)
    expect(model.close).toHaveBeenCalledTimes(1)
  })

  it('leaves empty, degenerate and tied decisions to the learner', async () => {
    const model = fakeModel()
    const advisor = createSceneAdvisor(model)
    expect(await advisor.suggest('', ['hold'])).toBeNull()
    expect(await advisor.suggest('Nearly touching', [])).toBeNull()
    expect(model.embed).not.toHaveBeenCalled()
    model.embed.mockResolvedValueOnce(Float32Array.of(0, 0))
    expect(await advisor.suggest('Empty', ['hold'])).toBeNull()
    expect(await advisor.suggest('Ambiguous', ['echo', 'break'])).toBeNull()
  })
})
