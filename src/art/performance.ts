import { Learner, type Intention, type Move, type Observation, type Transition } from '../learning'
import { clamp, ease, lerp, randomSequence } from './random'
import {
  contour,
  createShape,
  lineCount,
  morph,
  type Point,
  type Ripple,
  type Shape,
} from './geometry'
import { chooseStudy, recentStudies, recolorStudy, type Store, type Study } from './studies'

export const intentions: Intention[] = ['hold', 'echo', 'open', 'break']

export type Frame = {
  shape: Shape
  time: number
  growth: number
  opacity: number
  colors: string[]
  paper: string
  dark: boolean
  carry: boolean
  ripple?: Ripple
}
export type Suggestion = { revision: number; text: string; options: Intention[] }
type Gesture = {
  goal: Intention
  directed: boolean
  move: Move
  before: Observation
  at: number
  disturbed: boolean
}
type Change = { kind: Transition; next: Study; before: Observation; at: number }
type Caption = { text: string; at: number }

export function summarize(s: Observation, visitor: boolean) {
  const subjects =
    s.overlap > 0
      ? s.overlap > 0.45
        ? 'Dense overlapping lines fill the center.'
        : 'The edges are overlapping.'
      : s.gap < 0.09
        ? 'Two forms are almost touching.'
        : 'The shapes are far apart.'
  return [
    visitor ? 'A new bend appears where a visitor touched the drawing.' : '',
    s.repetition > 0.55 ? 'The same movement repeats.' : '',
    s.motion > 0.24 ? 'A wave runs through the lines.' : '',
    s.density > 0.68 ? 'The canvas is crowded.' : s.density < 0.4 ? 'The canvas is sparse.' : '',
    subjects,
    s.balance > 0.82 ? 'The pattern is symmetrical.' : 'One side carries more weight.',
    s.echo > 0.82 ? 'The curves look nearly identical.' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

// Measure the geometry only at decision boundaries, never on each animation frame.
export function observe(frame: Frame, repetition: number): Observation {
  const { shape, time, ripple } = frame
  const extent = [0, 0]
  let visible = 0,
    travel = 0,
    samples = 0
  const samplesByInk: number[][][] = [[], []]
  for (const side of [0, 1]) {
    for (let n = 0; n < 9; n++) {
      const points = contour(shape, side, n / 8, time, ripple)
      const prior = contour(shape, side, n / 8, time - 0.25, ripple)
      for (let i = 0; i < points.length; i += 3) {
        const [x, y] = points[i]
        if (Math.abs(x) < 555 && Math.abs(y) < 345) visible++
        samplesByInk[side].push(points[i])
        extent[side] += Math.hypot(x, y)
        travel += Math.hypot(prior[i][0] - x, prior[i][1] - y)
        samples++
      }
    }
  }
  const [a, b] = shape.fans
  // Compare nearby strokes in both directions. In a spiral or a woven field
  // the inks can change sides without ever touching.
  const distances: number[] = []
  let contact = 0
  for (const side of [0, 1]) {
    for (const [x, y] of samplesByInk[side]) {
      let nearest = Infinity
      for (const [u, v] of samplesByInk[1 - side]) {
        nearest = Math.min(nearest, (x - u) ** 2 + (y - v) ** 2)
      }
      const distance = Math.sqrt(nearest)
      contact += clamp(1 - distance / 45)
      distances.push(distance)
    }
  }
  distances.sort((u, v) => u - v)
  const separation = distances[Math.floor(samples * 0.1)]
  const overlap = clamp((contact / samples - 0.1) * 3)
  const openness = (a.breadth + b.breadth) / 310
  const symmetry = 1 - Math.abs(a.angle - b.angle) * 0.8 - Math.abs(a.spread - b.spread) * 0.4
  return {
    density: clamp(((extent[0] + extent[1]) / samples / 390) * openness * shape.detail),
    gap: overlap ? 0 : clamp(separation / 690),
    overlap,
    balance: clamp(symmetry - Math.abs(extent[0] - extent[1]) / (extent[0] + extent[1])),
    motion: clamp(travel / samples / 10),
    visibility: visible / samples,
    repetition,
    echo: clamp(
      1 -
        Math.abs(a.curl - b.curl) * 0.5 -
        Math.abs(a.wave - b.wave) * 0.7 -
        Math.abs(a.breadth - b.breadth) / 190,
    ),
  }
}

function mixColor(a: string, b: string, t: number) {
  const rgb = [1, 3, 5].map((start) =>
    Math.round(
      lerp(parseInt(a.slice(start, start + 2), 16), parseInt(b.slice(start, start + 2), 16), t),
    ),
  )
  return 'rgb(' + rgb.join(',') + ')'
}

function gestureTarget(
  current: Shape,
  goal: Intention,
  move: Move,
  rand: () => number,
  strength: number,
) {
  const next = structuredClone(current)
  // Absolute targets ease back to neutral on a local gesture, without
  // accumulating distortions as Needle makes successive choices.
  next.spacing = goal === 'open' ? strength : goal === 'hold' ? -strength : 0
  next.wave = goal === 'echo' ? strength : 0
  next.twist = goal === 'break' ? strength : 0
  const side = rand() < 0.5 ? 0 : 1
  const f = next.fans[side]
  const direction = rand() < 0.5 ? 1 : -1
  const gap = goal === 'hold' ? 21 : goal === 'open' ? 78 : rand() * 112 - 42
  switch (move) {
    case 'shift':
      next.gap = gap
      next.rise = (rand() - 0.5) * 118
      f.angle = clamp(f.angle + direction * 0.27, -0.44, 0.27)
      break
    case 'weave':
      f.curl = rand() * 1.15 + 0.43
      f.wave = rand() * 1.2 + 0.75
      f.phase += direction * 2.1
      next.detail = clamp(next.detail + 0.15, 0.73, 1.16)
      next.gap = goal === 'hold' ? gap : -12 - 35 * rand()
      break
    case 'turn':
      next.tilt = clamp(next.tilt + direction * 0.29, -0.24, 0.19)
      f.angle = clamp(-f.angle + direction * 0.19, -0.38, 0.26)
      f.spread = rand() * 0.82 + 0.53
      break
    case 'simplify':
      f.spread = 0.43 + rand() * 0.39
      f.breadth = 91 + rand() * 43
      f.curl *= 0.67
      next.detail = Math.max(0.65, next.detail - 0.19)
      next.gap = gap
      break
    case 'echo':
      next.fans[1 - side] = { ...f, phase: f.phase + 0.25, angle: f.angle + 0.075 }
      next.detail = Math.min(1.12, next.detail + 0.1)
      break
    case 'pause':
      next.gap = gap
      next.rise *= 0.62
      break
  }
  return next
}

const lines: Record<Move, string[]> = {
  shift: ['I wanted to see them from here.', 'I moved the center of gravity.'],
  weave: ['One more turn of the thread.', 'I bent the lines a little further.'],
  turn: ['It looks different from here.', 'I turned the page a little.'],
  simplify: ['The quiet part needed more room.', 'I left some paper showing.'],
  echo: ['One curve asked for another.', 'I wanted to hear that line twice.'],
  pause: ['I held that thought for a moment.', 'A moment to breathe.'],
}

// Time is supplied by the host. The same sequence can be driven by an animation
// clock, a reduced-motion clock or a deterministic experiment without the DOM.
export class Performance {
  readonly learner: Learner
  readonly random: () => number
  study: Study
  time = 0
  goal: Intention = 'hold'
  revision = 0
  caption?: Caption
  gesture?: Gesture
  transition?: Change
  learned = 0
  suggestionsUsed = 0
  private angleTime = 0
  private shape: Shape
  private target: Shape
  private nextGesture = 4.8
  private nextStudy: number
  private start = 0
  private turn = 0
  private recent: Move[] = []
  private ripple?: Ripple
  private bend?: Point
  private lastTouch = -100
  private lastCaption = -8
  private suggestion?: Intention
  private pending?: Suggestion
  private repeated?: Intention
  private localGoal: Intention = 'hold'
  private lastTransition?: Transition
  private lastText = ''
  private captionRandom: () => number

  constructor(seed: number, storage?: Store, previous?: Performance, pattern?: string) {
    this.random = randomSequence(seed)
    this.captionRandom = randomSequence(seed ^ 2398)
    this.learner = previous?.learner ?? new Learner(randomSequence(seed ^ 8342472), storage)
    const prior = previous?.study.history ?? recentStudies(storage)
    this.study = chooseStudy(this.random, (previous?.study.number ?? 0) + 1, prior, pattern)
    this.shape = this.target = createShape(this.random, this.study.family)
    this.nextStudy = 56 + this.random() * 28
  }

  private get repetition() {
    return this.recent.length < 2
      ? 0
      : 1 - (new Set(this.recent).size - 1) / (this.recent.length - 1)
  }

  private say(text: string) {
    if (this.time - this.lastCaption < 21 || this.lastText === text) return
    this.caption = { text, at: this.time }
    this.lastCaption = this.time
    this.lastText = text
  }

  // Sample a few positions along each cubic. A pointer crossing empty
  // paper should not interrupt a gesture or invalidate the artist's goal.
  nearDrawing(p: Point) {
    const shape = this.currentShape()
    for (const side of [0, 1]) {
      const count = lineCount(shape, 24, side)
      for (let n = 0; n < count; n++) {
        const pts = contour(shape, side, n / (count - 1), this.angleTime)
        for (let j = 0; j < 12; j += 3) {
          const [a, b, c, d] = [pts[j], pts[j + 1], pts[j + 2], pts[(j + 3) % 12]]
          for (let t = 0; t < 1; t += 0.25) {
            const u = 1 - t
            const x = a[0] * u ** 3 + 3 * b[0] * u * u * t + 3 * c[0] * u * t * t + d[0] * t ** 3
            const y = a[1] * u ** 3 + 3 * b[1] * u * u * t + 3 * c[1] * u * t * t + d[1] * t ** 3
            if ((x - p.x) ** 2 + (y - p.y) ** 2 < 75 ** 2) return true
          }
        }
      }
    }
    return false
  }

  disturb(p: Point, power: number) {
    this.ripple = { ...p, age: 0, power }
    this.bend = p
    if (this.gesture) this.gesture.disturbed = true
    if (this.time - this.lastTouch > 1) this.invalidate()
    this.lastTouch = this.time
  }

  release() {
    this.ripple = undefined
    if (this.bend) this.invalidate()
    this.bend = undefined
  }

  setPalette(index: number) {
    this.study = recolorStudy(this.study, index)
    // Apply a choice made mid-morph to both ends of the color blend.
    if (this.transition) this.transition.next = recolorStudy(this.transition.next, index)
  }

  invalidate() {
    this.revision++
    this.pending = undefined
    this.suggestion = undefined
  }

  // Only sample a scene when an advisor is ready to read it. A bend stays
  // in the description until the next decision, even after the ripple fades.
  get request(): Suggestion | undefined {
    if (this.transition || this.nextGesture - this.time > 1.6) return
    if (!this.pending) {
      this.pending = {
        revision: this.revision,
        text: summarize(observe(this.frame(), this.repetition), !!this.bend),
        options: intentions.filter((goal) => this.bend || goal !== this.repeated),
      }
    }
    return this.pending
  }

  advise(revision: number, intent: Intention) {
    if (this.pending?.revision === revision && this.pending.options.includes(intent))
      this.suggestion = intent
  }

  private currentShape() {
    if (this.transition)
      return morph(this.shape, this.target, ease((this.time - this.transition.at) / 6))
    return this.gesture
      ? morph(this.shape, this.target, ease((this.time - this.gesture.at) / 4.15))
      : this.target
  }

  frame(): Frame {
    const tr = this.transition
    const dt = tr ? this.time - tr.at : 0
    const fading = tr && tr.kind !== 'transform'
    const t = ease(dt / 6)
    const { palette } = this.study
    const next = tr?.next.palette ?? palette
    const dark = palette.collection === 'Night'
    const nextDark = next.collection === 'Night'
    // As the paper changes from light to dark or back, stagger the inks so
    // both layers never blend into the paper at the same time.
    const colors =
      palette === next
        ? palette.colors
        : palette.colors.map((color, i) =>
            mixColor(color, next.colors[i], dark === nextDark ? t : ease((dt - 2 * i) / 4)),
          )
    const paper =
      palette.paper === next.paper ? palette.paper : mixColor(palette.paper, next.paper, t)
    const opacity = fading ? 1 - ease(dt / 2.55) + ease((dt - 3) / 2.85) : 1
    const growth =
      this.study.number === 1 && this.time < 2.25
        ? ease(this.time / 2.25)
        : fading
          ? 1 - ease(dt / 2.8) + ease((dt - 2.9) / 3)
          : 1
    return {
      shape: this.currentShape(),
      time: this.angleTime,
      opacity,
      growth,
      colors,
      paper,
      dark: t < 0.5 ? dark : nextDark,
      carry: tr?.kind === 'carry',
      ripple: this.ripple,
    }
  }

  private beginTransition(before: Observation) {
    this.bend = undefined
    let kind = this.learner.chooseTransition(before)
    if (kind === 'fresh' && this.lastTransition === kind) kind = 'carry'
    const next = chooseStudy(this.random, this.study.number + 1, this.study.history)
    this.transition = { kind, next, at: this.time, before }
    this.repeated = undefined
    this.lastTransition = kind
    this.shape = this.target
    this.target = createShape(this.random, next.family)
    this.invalidate()
  }

  private decide() {
    const now = observe(this.frame(), this.repetition)
    const previous = this.gesture
    if (this.gesture) {
      const { goal, move, before, disturbed } = this.gesture
      if (!disturbed) {
        this.learner.learn(goal, move, before, now)
        this.learned++
        const options = lines[move]
        if (this.captionRandom() < 0.68)
          this.say(options[Math.floor(this.captionRandom() * options.length)])
      }
      this.gesture = undefined
    }
    const age = this.time - this.start
    const resolved = age > 35 && (now.density > 0.79 || now.repetition > 0.64)
    if ((this.time >= this.nextStudy || resolved) && (this.time - this.lastTouch > 2 || age > 96)) {
      this.beginTransition(now)
      return
    }
    // Keep the learner's three-gesture phrase as the fallback. A timely
    // Needle decision governs exactly one gesture, never a later one.
    if (this.turn % 3 === 0) this.localGoal = this.learner.chooseIntention(now)
    const directed = !!this.suggestion
    this.goal = this.suggestion ?? this.localGoal
    this.repeated = previous?.directed && previous.goal === this.goal ? this.suggestion : undefined
    if (directed) this.suggestionsUsed++
    this.invalidate()
    const move = this.learner.chooseMove(this.goal, now, directed)
    this.recent = [...this.recent.slice(-4), move]
    this.shape = this.target
    const strength = directed ? (this.repeated ? 1.25 : 1) : 0
    this.target = gestureTarget(this.shape, this.goal, move, this.random, strength)
    // The last bend stays available for one decision even if the ripple
    // itself has already faded. No visitor positions enter the profile.
    if ((move === 'echo' || (directed && this.goal === 'echo')) && this.bend) {
      this.ripple = { x: -this.bend.x, y: -this.bend.y, power: 0.58, age: 0 }
    }
    this.bend = undefined
    this.gesture = { goal: this.goal, directed, move, before: now, at: this.time, disturbed: false }
    this.turn++
    this.nextGesture = this.time + 5 + this.random() * 1.8
  }

  step(seconds: number) {
    this.time += seconds
    const hold = this.gesture?.directed && this.gesture.goal === 'hold'
    this.angleTime += seconds * (this.gesture?.move === 'pause' ? 0.14 : hold ? 0.48 : 1)
    if (this.ripple && (this.ripple.age += seconds) > 4) this.ripple = undefined
    if (this.caption && this.time - this.caption.at > 5.8) this.caption = undefined
    const tr = this.transition
    if (tr) {
      const dt = this.time - tr.at
      if (dt >= 6) {
        this.study = tr.next
        this.transition = undefined
        this.shape = this.target
        this.turn = 0
        this.recent = []
        this.start = this.time
        this.nextStudy = this.time + 50 + this.random() * 34
        this.nextGesture = this.time + 4.5
        if (this.time - this.lastTouch > 6) {
          this.learner.learnTransition(tr.kind, tr.before, observe(this.frame(), 0))
          this.learned++
        }
        this.say(
          {
            carry: 'I kept one thread of the last drawing.',
            transform: 'I followed the lines somewhere new.',
            fresh: 'This one needed a clean sheet.',
          }[tr.kind],
        )
      }
      return
    }
    if (this.time >= this.nextGesture) this.decide()
  }
}
