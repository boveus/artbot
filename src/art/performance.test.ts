import { describe, expect, it, vi } from 'vitest'
import type { Intention, Observation, Transition } from '../learning'
import { contour, families } from './geometry'
import { inkLayer } from './renderer'
import { intentions, observe, Performance, summarize, type Frame } from './performance'
import { inks } from './palettes'
import { randomSequence } from './random'
import { chooseStudy, rememberStudy } from './studies'

const tick = 0.05

function until(art: Performance, reached: () => boolean, limit = 15) {
  const end = art.time + limit
  while (!reached() && art.time < end) art.step(tick)
  if (!reached()) throw new Error(`Condition not reached by ${end.toFixed(1)}s`)
}

function path(frame: Frame, side = 0, detail = 40) {
  return inkLayer(frame, side, detail).d
}

// Each fan is a compound path. Each contour must close after four cubics.
function validContour(segment: string) {
  const [start, curves] = segment.slice(1).split('C')
  if (!segment.startsWith('M') || !curves?.endsWith(' ' + start)) return false
  const coords = curves.split(' ')
  return coords.length === 24 && coords.every((x) => x !== '' && Math.abs(Number(x)) < 2000)
}

describe('live decisions', () => {
  it('only notices a pointer near the drawing', () => {
    const art = new Performance(42)
    art.step(3)
    const { shape, time } = art.frame()
    const [x, y] = contour(shape, 0, 0.5, time)[3]
    expect(art.nearDrawing({ x, y })).toBe(true)
    expect(art.nearDrawing({ x: -550, y: -375 })).toBe(false)
  })

  it('can echo an earlier bend once and forgets a cancelled touch', () => {
    const art = new Performance(27)
    vi.spyOn(art.learner, 'chooseMove').mockReturnValue('echo')
    art.disturb({ x: 91, y: 14 }, 0.55)
    until(art, () => !!art.gesture)
    expect(art.frame().ripple).toMatchObject({ x: -91, y: -14 })
    const first = art.gesture
    art.disturb({ x: -91, y: 88 }, 0.55)
    art.release()
    until(art, () => art.gesture !== first)
    expect(art.frame().ripple).toBeUndefined()
  })

  it('changes the inks without changing a line, advancing time or resetting the artist', () => {
    const art = new Performance(77)
    until(art, () => !!art.request)
    const { study, request, learner } = art
    const original = art.frame()
    for (const [index, { colors, paper, collection }] of inks.entries()) {
      art.setPalette(index)
      expect(art.frame()).toEqual({ ...original, colors, paper, dark: collection === 'Night' })
      expect(art.study).toMatchObject({
        number: study.number,
        title: study.title,
        history: { families: study.history.families, palettes: [index] },
      })
      expect(art.request).toBe(request)
      expect(art.learner).toBe(learner)
    }
    expect(new Performance(77, undefined, art).study.palette.colors).not.toEqual(
      art.study.palette.colors,
    )
  })

  it('distinguishes a small overlap from a near miss', () => {
    const scene = observe(new Performance(1).frame(), 0)
    expect(summarize({ ...scene, gap: 0, overlap: 0.08 }, false)).toContain('overlapping')
    expect(summarize({ ...scene, gap: 0.02, overlap: 0 }, false)).toContain('almost touching')
  })

  it('replays clock ticks, visitor gestures and advice deterministically', () => {
    function replay(seed: number) {
      const art = new Performance(seed)
      const snapshots = []
      for (let i = 1; i <= 600; i++) {
        art.step(0.2)
        if (i === 44) art.disturb({ x: 50, y: -12 }, 0.36)
        if (i === 135) art.setPalette(3)
        if (art.request) art.advise(art.request.revision, 'open')
        if (i % 25 === 0) {
          snapshots.push({
            title: art.study.title,
            goal: art.goal,
            move: art.gesture?.move,
            caption: art.caption?.text,
            path: path(art.frame()),
          })
        }
      }
      expect(art.suggestionsUsed).toBeGreaterThan(0)
      return snapshots
    }
    const first = replay(42)
    expect(replay(42)).toEqual(first)
    expect(replay(43)[0].path).not.toEqual(first[0].path)
  })

  it('uses timely advice once and never waits for a missing reply', () => {
    const art = new Performance(123)
    until(art, () => !!art.request)
    const { revision } = art.request!
    art.advise(revision, 'echo')
    until(art, () => !!art.gesture)
    expect(art.goal).toBe('echo')
    expect(art.suggestionsUsed).toBe(1)

    until(art, () => !!art.request, 25)
    const current = art.revision
    art.advise(revision, 'open')
    until(art, () => art.revision !== current)
    expect(art.suggestionsUsed).toBe(1)
    expect(art.learned).toBeGreaterThan(0)
  })

  it.each(intentions)('gives %s its own visible effect across every family', (goal) => {
    const art = new Performance(123)
    until(art, () => !!art.request)
    art.advise(art.request!.revision, goal)
    until(art, () => !!art.gesture)
    expect(art.gesture).toMatchObject({ directed: true, goal })
    expect(art.frame().shape).toMatchObject({ spacing: 0, twist: 0, wave: 0 })
    art.step(4.2)

    // Compare knots at the exact same clock, move, seed and fan parameters.
    // The direction alone should move the drawing by a meaningful distance.
    const { shape, time } = art.frame()
    for (const family of families) {
      const guided = { ...shape, family }
      const neutral = { ...guided, spacing: 0, twist: 0, wave: 0 }
      let squared = 0,
        samples = 0
      for (const side of [0, 1]) {
        for (let j = 0; j <= 20; j++) {
          const before = contour(neutral, side, j / 20, time)
          const after = contour(guided, side, j / 20, time)
          for (let k = 0; k < after.length; k += 3) {
            const [x, y] = after[k]
            squared += (x - before[k][0]) ** 2 + (y - before[k][1]) ** 2
            samples++
          }
        }
      }
      expect(Math.sqrt(squared / samples), family).toBeGreaterThan(10)
    }
  })

  it('asks at each gesture and returns to the local goal when advice stops', () => {
    const art = new Performance(26)
    vi.spyOn(art.learner, 'chooseIntention').mockReturnValue('break')
    for (const goal of ['hold', 'open'] as const) {
      until(art, () => !!art.request, 6)
      const { revision } = art.request!
      art.advise(revision, goal)
      until(art, () => art.revision !== revision, 2)
      expect(art.gesture).toMatchObject({ directed: true, goal })
      expect(['shift', goal === 'open' ? 'simplify' : 'pause']).toContain(art.gesture?.move)
    }
    const last = art.gesture
    until(art, () => art.gesture !== last)
    expect(art.gesture).toMatchObject({ directed: false, goal: 'break' })
    expect(art.suggestionsUsed).toBe(2)
    art.step(4.2)
    expect(art.frame().shape).toMatchObject({ spacing: 0, twist: 0, wave: 0 })
  })

  it('rests a repeated direction for one decision unless a new touch intervenes', () => {
    const art = new Performance(72)
    for (let i = 0; i < 2; i++) {
      until(art, () => !!art.request)
      art.advise(art.request!.revision, 'open')
      until(art, () => art.suggestionsUsed === i + 1)
    }
    until(art, () => !!art.request)
    expect(art.request?.options).not.toContain('open')
    art.disturb({ x: 72, y: -10 }, 0.6)
    expect(art.request?.options).toEqual(intentions)
    expect(art.request?.text).toContain('visitor')
    art.advise(art.request!.revision, 'open')
    art.release()
    expect(art.request?.text).not.toContain('visitor')
    const previous = art.gesture
    until(art, () => art.gesture !== previous)
    expect(art.suggestionsUsed).toBe(2)
  })

  it('keeps a bend for the very next gesture after the visible ripple fades', () => {
    const art = new Performance(123)
    vi.spyOn(art.learner, 'chooseMove').mockReturnValue('weave')
    until(art, () => !!art.gesture)
    art.disturb({ x: 35, y: -8 }, 0.55)
    art.step(4.3)
    expect(art.frame().ripple).toBeUndefined()
    until(art, () => !!art.request)
    expect(art.request?.text).toContain('visitor')
    art.advise(art.request!.revision, 'echo')
    until(art, () => !!art.suggestionsUsed)
    expect(art.frame().ripple).toMatchObject({ x: -35, y: 8 })
    until(art, () => !!art.request)
    expect(art.request?.text).not.toContain('visitor')
  })

  it('discards a reply after the visitor changes the scene', () => {
    const art = new Performance(27)
    until(art, () => !!art.request)
    const revision = art.revision
    art.disturb({ x: 10, y: 25 }, 0.3)
    art.advise(revision, 'break')
    until(art, () => !!art.gesture)
    expect(art.suggestionsUsed).toBe(0)
  })

  it('drops an accepted suggestion when the advisor is switched off', () => {
    const art = new Performance(27)
    until(art, () => !!art.request)
    art.disturb({ x: 0, y: 0 }, 0.2)
    art.step(0.01)
    art.advise(art.request!.revision, 'echo')
    art.invalidate()
    until(art, () => !!art.gesture)
    expect(art.suggestionsUsed).toBe(0)
  })

  it('changes the drawing immediately and skips credit for an interrupted gesture', () => {
    const art = new Performance(19)
    const learn = vi.spyOn(art.learner, 'learn')
    until(art, () => !!art.gesture)
    const interrupted = art.gesture
    const original = path(art.frame())
    art.disturb({ x: -120, y: 30 }, 0.7)
    expect(path(art.frame())).not.toBe(original)
    until(art, () => art.gesture !== interrupted)
    expect(art.frame().ripple).toBeUndefined()
    expect(learn).not.toHaveBeenCalled()
    expect(art.caption).toBeUndefined()

    const completed = art.gesture!
    until(art, () => art.gesture !== completed)
    expect(learn).toHaveBeenCalledExactlyOnceWith(
      completed.goal,
      completed.move,
      completed.before,
      expect.any(Object),
    )
    expect(art.learned).toBe(1)
  })

  it('ignores invalid palette choices', () => {
    const art = new Performance(11)
    const original = art.study
    for (const invalid of [-1, inks.length, 0.5, NaN]) art.setPalette(invalid)
    expect(art.study).toBe(original)
  })
})

describe('changing compositions', () => {
  it('can open with every combination of family and palette', () => {
    const combinations = new Set()
    for (let i = 0; i < 10000; i++) {
      const random = randomSequence(Math.imul(i, 2654435761))
      const study = chooseStudy(random, 1, { families: [], palettes: [] })
      combinations.add(study.family + ':' + study.palette.name)
    }
    expect(combinations.size).toBe(families.length * inks.length)
  })

  it('opens across the full set of geometries and palettes', () => {
    const openings = Array.from({ length: 1024 }, (_, seed) =>
      new Performance(Math.imul(seed, 2654435761)).frame(),
    )
    expect(new Set(openings.map((frame) => frame.shape.family))).toEqual(new Set(families))
    expect(new Set(openings.map((frame) => frame.colors.join()))).toHaveLength(inks.length)
  })

  it('gives 25 different compositions and palettes in a row, even on repeated seeds', () => {
    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value)
      },
    }
    let last = new Performance(42, storage)
    const familiesSeen = [last.study.family]
    const inksSeen = [last.study.palette.colors]
    for (let i = 0; i < 60; i++) {
      rememberStudy(last.study, storage)
      const next = new Performance(42, storage)
      expect(next.study.number).toBe(1)
      expect(next.study.title).not.toBe(last.study.title)
      expect(next.frame().shape.family).not.toBe(last.frame().shape.family)
      expect(next.study.palette.collection).not.toBe(last.study.palette.collection)
      expect(next.study.palette.colors).not.toEqual(last.study.palette.colors)
      expect(familiesSeen.slice(-24)).not.toContain(next.study.family)
      expect(inksSeen.slice(-24)).not.toContainEqual(next.study.palette.colors)
      familiesSeen.push(next.study.family)
      inksSeen.push(next.study.palette.colors)
      last = next
    }
    expect([...data.keys()]).toEqual(['artbot.lastStudy'])
  })

  it('starts a complete new drawing without carrying over an interruption or losing learning', () => {
    const current = new Performance(138)
    until(current, () => !!current.transition, 100)
    current.disturb({ x: 37, y: 25 }, 0.5)
    const next = new Performance(252, undefined, current)
    expect(next.learner).toBe(current.learner)
    expect(next.study.number).toBe(current.study.number + 1)
    expect(next.study.family).not.toBe(current.study.family)
    expect(next.study.palette.colors).not.toEqual(current.study.palette.colors)
    expect(next.transition).toBeUndefined()
    expect(next.request).toBeUndefined()
    expect(next.frame()).toMatchObject({
      growth: 1,
      opacity: 1,
      carry: false,
      ripple: undefined,
    })
    expect(path(next.frame()).length).toBeGreaterThan(0)
  })

  it('draws when style history is unreadable or storage is blocked', () => {
    const blocked = () => {
      throw new Error('storage denied')
    }
    for (const getItem of [blocked, () => '{', () => '{"fold":null}']) {
      const storage = { getItem, setItem: blocked }
      const art = new Performance(6, storage)
      rememberStudy(art.study, storage)
      expect(art.frame()).toEqual(new Performance(6).frame())
    }
  })

  it.each<Transition>(['carry', 'transform', 'fresh'])('completes %s before learning', (kind) => {
    const art = new Performance(18)
    const initial = art.study
    vi.spyOn(art.learner, 'chooseTransition').mockReturnValue(kind)
    const learn = vi.spyOn(art.learner, 'learnTransition')
    until(art, () => !!art.transition, 100)
    const { before, next } = art.transition!
    expect(art.request).toBeUndefined()
    expect(art.gesture).toBeUndefined()
    art.step(2.85)
    const mid = art.frame()
    expect(mid.opacity).toBe(kind === 'transform' ? 1 : 0)
    expect(mid.carry).toBe(kind === 'carry')
    expect(inkLayer(mid, 0, 90).opacity).toBe(kind === 'fresh' ? 0 : 1)
    expect(inkLayer(mid, 1, 90).opacity).toBe(mid.opacity)
    expect(path(mid).length > 0).toBe(kind !== 'fresh')
    expect(path(mid, 1).length > 0).toBe(kind === 'transform')
    expect(art.study).toEqual(initial)
    expect(learn).not.toHaveBeenCalled()
    until(art, () => !art.transition)
    expect(learn).toHaveBeenCalledExactlyOnceWith(kind, before, expect.any(Object))
    expect(art.study).toEqual(next)
    expect(art.study.title).not.toBe(initial.title)
    expect(art.frame().opacity).toBe(1)
    expect(art.frame().growth).toBe(1)
    expect(art.frame().colors).toEqual(next.palette.colors)
    expect(art.frame().shape.family).not.toBe(initial.family)
    expect(next.palette.colors).not.toEqual(initial.palette.colors)
    until(art, () => !!art.gesture)
  })

  it('keeps a palette chosen during a transition when the next drawing takes over', () => {
    const art = new Performance(18)
    until(art, () => !!art.transition, 100)
    art.step(1.5)
    const frame = art.frame()
    art.setPalette(3)
    expect(art.frame()).toEqual({
      ...frame,
      colors: inks[3].colors,
      paper: inks[3].paper,
      dark: false,
    })
    until(art, () => !art.transition)
    expect(art.frame().colors).toBe(inks[3].colors)
    expect(art.study.history.palettes.at(-1)).toBe(3)
  })

  it('carries the paper through a change of light and keeps it in sync with the ink', () => {
    const art = new Performance(123)
    art.setPalette(48)
    const first = art.frame()
    expect(first.dark).toBe(true)
    until(art, () => !!art.transition, 100)
    const { palette } = art.transition!.next
    expect(palette.collection).not.toBe('Night')
    art.step(3)
    const mid = art.frame()
    expect(mid.paper).toMatch(/^rgb\(/)
    expect(mid.colors).not.toEqual(first.colors)
    until(art, () => !art.transition)
    expect(art.frame()).toMatchObject({ colors: palette.colors, paper: palette.paper, dark: false })
  })

  it('resists consecutive resets and skips a transition score interrupted by touch', () => {
    const art = new Performance(18)
    vi.spyOn(art.learner, 'chooseTransition').mockReturnValue('fresh')
    const learn = vi.spyOn(art.learner, 'learnTransition')
    until(art, () => !!art.transition, 100)
    expect(art.transition?.kind).toBe('fresh')
    art.step(3)
    art.disturb({ x: 0, y: 0 }, 0.4)
    until(art, () => !art.transition)
    expect(learn).not.toHaveBeenCalled()
    until(art, () => !!art.transition, 100)
    expect(art.transition?.kind).not.toBe('fresh')
  })
})

describe('a long performance', () => {
  it('keeps paths bounded and captions tied to finished actions over ten simulated minutes', () => {
    let saved = ''
    const storage = {
      getItem: () => saved,
      setItem: (_: string, value: string) => {
        saved = value
      },
    }
    const art = new Performance(27, storage)
    const attempts: { goal: Intention; before: Observation }[] = []
    expect(art.frame().growth).toBe(0)
    let captions = 0
    let lastCaption = { at: -Infinity, text: '' }
    let longestPath = 0
    for (let i = 1; i <= 600 * 60; i++) {
      if (i % (60 * 43) === 0) art.disturb({ x: 80, y: -30 }, 0.85)
      const gesture = art.gesture
      const transition = art.transition
      art.step(1 / 60)
      if (gesture && gesture !== art.gesture && !gesture.disturbed) attempts.push(gesture)
      if (art.caption && art.caption.at !== lastCaption.at) {
        expect(art.caption.at - lastCaption.at).toBeGreaterThanOrEqual(21)
        expect(art.caption.text).not.toBe(lastCaption.text)
        const completed = gesture && gesture !== art.gesture && !gesture.disturbed
        expect(completed || (!!transition && !art.transition)).toBe(true)
        lastCaption = art.caption
        captions++
      }
      if (i % 120 !== 0) continue
      if (art.time - lastCaption.at > 6) expect(art.caption).toBeUndefined()
      const frame = art.frame()
      const measurements = [...Object.values(observe(frame, 0)), frame.opacity, frame.growth]
      expect(measurements.every((n) => n >= 0 && n <= 1)).toBe(true)
      for (const side of [0, 1]) {
        const d = path(frame, side, 200)
        const segments = d.split('Z')
        expect(segments.pop()).toBe('')
        expect(segments.every(validContour)).toBe(true)
        longestPath = Math.max(longestPath, segments.length)
        expect(segments.length > 0).toBe(frame.growth > 0 || (frame.carry && side === 0))
      }
    }
    expect(longestPath).toBeLessThanOrEqual(124)
    expect(captions).toBeGreaterThan(3)
    expect(art.study.number).toBeGreaterThan(5)
    expect(art.learned).toBeGreaterThan(40)
    art.learner.save()
    expect(saved.length).toBeLessThan(8192)
    const next = new Performance(28, storage)
    expect(next.frame().growth).toBe(0)
    expect(next.study.number).toBe(1)
    const fresh = new Performance(28)
    // Replay the decisions actually practiced. A long performance may never
    // have tried holding a gap in the specific scene it ends on.
    expect(attempts.length).toBeGreaterThan(30)
    const decisions = (session: Performance) =>
      attempts.flatMap(({ goal, before }) =>
        Array.from({ length: 20 }, () => session.learner.chooseMove(goal, before)),
      )
    expect(decisions(next)).not.toEqual(decisions(fresh))
  })
})
