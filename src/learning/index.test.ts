import { describe, expect, it } from 'vitest'
import { Learner, type Intention, type Move, type Observation, type Transition } from './index'

const scene: Observation = {
  density: 0.46,
  gap: 0.19,
  overlap: 0.1,
  balance: 0.8,
  motion: 0.2,
  repetition: 0.2,
  visibility: 1,
  echo: 0.25,
}
const nearMiss = { ...scene, gap: 0.03, overlap: 0, repetition: 0 }
const crowded = { ...scene, density: 0.8, overlap: 0.55, repetition: 0.85 }

function memory(initial: string | null = null) {
  let saved = initial
  return {
    getItem: () => saved,
    setItem: (_key: string, value: string) => {
      saved = value
    },
  }
}

// Replay a fixed set of evenly spaced random draws. Changes in these counts
// reflect learned preferences, not sampling luck or wall-clock timing.
function replay(storage = memory()) {
  const samples = 1000
  let i = 0
  const learner = new Learner(() => (i + 0.5) / samples, storage)
  function count<T extends string>(choose: () => T): Record<T, number> {
    const result = {} as Record<T, number>
    for (i = 0; i < samples; i++) {
      const key = choose()
      result[key] = (result[key] ?? 0) + 1
    }
    return result
  }
  return {
    learner,
    goals: (s = scene) => count(() => learner.chooseIntention(s)),
    moves: (goal: Intention = 'hold', s = scene) => count(() => learner.chooseMove(goal, s)),
    transitions: (s = crowded) => count(() => learner.chooseTransition(s)),
  }
}

describe('local decision model', () => {
  it('starts with useful goals and skips moves that cannot help the scene', () => {
    const art = replay()
    expect(art.goals(crowded).open).toBeGreaterThan(art.goals(nearMiss).open)
    expect(art.goals(nearMiss).hold).toBeGreaterThan(art.goals(crowded).hold)
    expect(art.moves('open').simplify).toBeGreaterThan(art.moves('open').echo)
    const sparse = { ...scene, density: 0.02, overlap: 0, motion: 0, visibility: 0 }
    expect(Object.keys(art.moves('echo', sparse)).sort()).toEqual(['shift', 'turn', 'weave'])
  })

  it('learns what works for a specific goal in a specific context and keeps exploring', () => {
    const fresh = replay()
    const experienced = replay()
    for (let i = 0; i < 20; i++) experienced.learner.learn('hold', 'turn', scene, nearMiss)
    const choices = experienced.moves()
    expect(choices.turn).toBeGreaterThan(fresh.moves().turn * 2)
    expect(experienced.goals().hold).toBeGreaterThan(fresh.goals().hold)
    expect(choices.turn).toBeGreaterThan(experienced.moves('hold', crowded).turn * 2)
    expect(experienced.moves('echo')).toEqual(fresh.moves('echo'))
    expect(Object.keys(choices)).toHaveLength(6)
    expect(Object.values(choices).every((n) => n > 10)).toBe(true)
  })

  it.each<[Intention, Move, Observation]>([
    ['open', 'simplify', { ...scene, density: 0.3, overlap: 0 }],
    ['echo', 'weave', { ...scene, echo: 1, overlap: 0 }],
    ['break', 'turn', { ...scene, balance: 0.08, repetition: 0 }],
  ])('recognizes progress toward %s', (goal, move, result) => {
    const art = replay()
    const before = art.moves(goal)[move]
    for (let i = 0; i < 8; i++) art.learner.learn(goal, move, scene, result)
    expect(art.moves(goal)[move]).toBeGreaterThan(before)
  })

  it.each([{ visibility: 0 }, { motion: 0 }, { gap: 0, overlap: 0.6 }])(
    'reconsiders a technique after poor results %o',
    (failure) => {
      const art = replay()
      const fresh = art.moves().shift
      for (let i = 0; i < 20; i++) art.learner.learn('hold', 'shift', scene, nearMiss)
      expect(art.moves().shift).toBeGreaterThan(fresh)
      for (let i = 0; i < 20; i++) {
        art.learner.learn('hold', 'shift', scene, { ...nearMiss, ...failure })
      }
      expect(art.moves().shift).toBeLessThan(fresh)
    },
  )

  it('lets unused evidence fade', () => {
    const art = replay()
    const baseline = art.moves().weave
    for (let i = 0; i < 20; i++) art.learner.learn('hold', 'weave', scene, nearMiss)
    expect(art.moves().weave).toBeGreaterThan(baseline * 2)
    for (let i = 0; i < 1500; i++) art.learner.learn('open', 'simplify', crowded, scene)
    expect(Math.abs(art.moves().weave - baseline)).toBeLessThan(2)
  })

  it('discourages consecutive resets even after a long stretch of gestures', () => {
    const art = replay()
    const baseline = art.transitions().fresh
    art.learner.learnTransition('fresh', crowded, nearMiss)
    for (let i = 0; i < 20; i++) art.learner.learn('hold', 'turn', scene, nearMiss)
    expect(art.transitions().fresh).toBeLessThan(baseline)
    expect(art.transitions().fresh).toBeGreaterThan(0)
  })

  it.each<Transition>(['carry', 'transform', 'fresh'])(
    'learns %s without losing alternatives',
    (transition) => {
      const art = replay()
      const original = art.transitions()[transition]
      for (let i = 0; i < 18; i++) art.learner.learnTransition(transition, crowded, nearMiss)
      expect(art.transitions()[transition]).toBeGreaterThan(original)
      expect(Object.keys(art.transitions()).sort()).toEqual(['carry', 'fresh', 'transform'])
      for (let i = 0; i < 18; i++) art.learner.learnTransition(transition, crowded, crowded)
      expect(art.transitions()[transition]).toBeLessThan(original)
    },
  )
})

describe('remembering only artistic preferences', () => {
  it('does not replace newer preferences with an idle tab on page hide', () => {
    const storage = memory()
    const idle = replay(storage)
    const other = replay(storage)
    other.learner.learn('hold', 'turn', scene, nearMiss)
    other.learner.save()
    const saved = storage.getItem()
    idle.learner.save()
    expect(storage.getItem()).toBe(saved)
  })

  it('restores choices across visits without storing individual observations', () => {
    const storage = memory()
    const art = replay(storage)
    for (let i = 0; i < 10; i++) {
      art.learner.learn('hold', 'turn', scene, nearMiss)
      art.learner.learnTransition('carry', crowded, nearMiss)
    }
    expect(storage.getItem()).toBeNull()
    art.learner.save()
    const saved = storage.getItem()!
    expect(saved.length).toBeLessThan(8192)
    expect(saved).not.toMatch(/"density"|"gap"|"motion"|"pointer"|"shapes"/)
    const returned = replay(storage)
    expect(returned.goals()).toEqual(art.goals())
    expect(returned.moves()).toEqual(art.moves())
    expect(returned.transitions()).toEqual(art.transitions())
    expect(returned.moves().turn).toBeGreaterThan(replay().moves().turn)
  })

  it.each([
    '{invalid JSON',
    'null',
    '{"version":0,"preferences":{"hold":{"ordinary":1}}}',
    '{"version":1,"preferences":{"hold":{"ordinary":99},"hold.turn":{"ordinary":"1"}}}',
  ])('defaults safely with damaged or incompatible memory %s', (raw) => {
    const art = replay(memory(raw))
    expect(art.moves()).toEqual(replay().moves())
    expect(art.goals()).toEqual(replay().goals())
  })

  it('keeps learning with no storage or when browser reads and writes fail', () => {
    const denied = () => {
      throw new Error('Storage blocked')
    }
    const local = new Learner(() => 0.25)
    const blocked = new Learner(() => 0.25, { getItem: denied, setItem: denied })
    for (const learner of [local, blocked]) {
      expect(learner.chooseMove('hold', scene)).not.toBe('turn')
      for (let i = 0; i < 10; i++) learner.learn('hold', 'turn', scene, nearMiss)
      learner.save()
      expect(learner.chooseMove('hold', scene)).toBe('turn')
    }
  })
})
