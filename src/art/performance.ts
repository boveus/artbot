import { Learner, type Intention, type Move, type Observation, type Transition } from '../learning'
import { clamp, ease, lerp, randomSequence } from './random'
import {
  contour,
  cos,
  createShape,
  morph,
  sin,
  type Mark,
  type Point,
  type Ripple,
  type Shape,
} from './geometry'

const palettes = [
  ['#113ac2', '#f13717'],
  ['#007c82', '#ee5024'],
  ['#48248d', '#de2852'],
  ['#143ba6', '#dc8114'],
  ['#1c359a', '#bd2752'],
  ['#005e62', '#973c99'],
]
const titles = [
  'Mutual Orbit',
  'A Narrow Escape',
  'Soft Collision',
  'Tidal Memory',
  'Quiet Friction',
  'After the Bend',
  'Borrowed Gravity',
  'In Passing',
  'Intervals',
  'An Unfinished Circle',
  'Countercurrent',
  'A Change of Air',
  'The Far Edge',
  'Between Two Lines',
  'Echo Chamber',
]
export const intentions: Intention[] = ['hold', 'echo', 'open', 'break']

export type Study = { number: number; title: string; colors: string[]; fold: number }
type Store = Pick<Storage, 'getItem' | 'setItem'>
const lastStudyKey = 'artbot.lastStudy'

// Remember only style choices, never a seed, drawing or pointer position.
export function rememberStudy(study: Study, storage: Store) {
  try {
    const style = {
      fold: study.fold,
      palette: palettes.indexOf(study.colors),
      title: titles.indexOf(study.title),
    }
    storage.setItem(lastStudyKey, JSON.stringify(style))
  } catch {
    // A new seed can still avoid the current study in memory.
  }
}

function lastStudy(storage?: Store) {
  try {
    const saved = JSON.parse(storage?.getItem(lastStudyKey) ?? 'null')
    if (Number.isInteger(saved?.fold) && Number.isInteger(saved.palette) && Number.isInteger(saved.title)) {
      return { fold: saved.fold, colors: palettes[saved.palette], title: titles[saved.title] }
    }
  } catch {
    // An unreadable history leaves all starting styles available.
  }
}

function chooseStudy(random: () => number, number: number, previous?: Omit<Study, 'number'>): Study {
  function pick<T>(options: T[], avoid?: T): T {
    const choices = options.filter((value) => value !== avoid)
    return choices[Math.floor(random() * choices.length)]
  }
  return {
    number,
    title: pick(titles, previous?.title),
    colors: pick(palettes, previous?.colors),
    fold: pick([-1, 0, 1], previous?.fold),
  }
}

export type Frame = {
  shape: Shape
  time: number
  growth: number
  opacity: number
  colors: string[]
  mark?: Mark
  ripple?: Ripple
  satellite: Point
  satelliteOpacity: number
}
export type Suggestion = { revision: number; text: string }
type Gesture = { goal: Intention; move: Move; before: Observation; at: number; disturbed: boolean }
type Change = { kind: Transition; next: Study; before: Observation; at: number; keeper: Point }
type Caption = { text: string; at: number }

export function summarize(s: Observation, visitor: boolean) {
  const subjects =
    s.overlap > 0
      ? 'The two shapes are overlapping.'
      : s.gap < 0.09
        ? 'Two forms are almost touching.'
        : 'The shapes are far apart.'
  return [
    visitor ? 'A visitor just bent a line.' : '',
    s.repetition > 0.55 ? 'The pattern is repeating.' : '',
    s.density > 0.68 ? 'The canvas is crowded.' : s.density < 0.4 ? 'The canvas is sparse.' : '',
    subjects,
    s.balance > 0.82 ? 'Curves appear balanced.' : 'One side carries more weight.',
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
  const tips: number[][][] = [[], []]
  for (const side of [0, 1]) {
    for (let n = 0; n < 9; n++) {
      const points = contour(shape, side, n / 8, time, ripple)
      const prior = contour(shape, side, n / 8, time - 0.25, ripple)
      for (let i = 0; i < points.length; i += 3) {
        const [x, y] = points[i]
        if (Math.abs(x) < 555 && Math.abs(y) < 345) visible++
        extent[side] += Math.hypot(x, y)
        travel += Math.hypot(prior[i][0] - x, prior[i][1] - y)
        samples++
      }
      tips[side].push(points[0])
      if (shape.fold > 0) tips[side].push(points[3], points[6], points[9])
    }
  }
  const [a, b] = shape.fans
  let separation = Infinity
  let overlap = 0
  for (const [x, y] of tips[0]) {
    for (const [u, v] of tips[1]) {
      separation = Math.min(separation, Math.hypot(x - u, y - v))
      // Opposing tips can pass one another vertically without colliding.
      overlap = Math.max(overlap, x - u - Math.abs(y - v) * 0.45)
    }
  }
  const openness = (a.breadth + b.breadth) / 310
  const symmetry = 1 - Math.abs(a.angle - b.angle) * 0.8 - Math.abs(a.spread - b.spread) * 0.4
  return {
    density: clamp(((extent[0] + extent[1]) / samples / 390) * openness * shape.detail),
    gap: overlap ? 0 : clamp(separation / 690),
    overlap: clamp(overlap / 90),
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

function satelliteAt(time: number) {
  const a = time * 0.071 + 1.75
  return { x: 433 * cos(a) - 72 * sin(a), y: 184 * sin(a) + 127 * cos(a) }
}

function mixColor(a: string, b: string, t: number) {
  const rgb = [1, 3, 5].map((start) =>
    Math.round(
      lerp(parseInt(a.slice(start, start + 2), 16), parseInt(b.slice(start, start + 2), 16), t),
    ),
  )
  return 'rgb(' + rgb.join(',') + ')'
}

function gestureTarget(current: Shape, goal: Intention, move: Move, rand: () => number) {
  const next = structuredClone(current)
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
  request?: Suggestion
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
  private mark?: Mark
  private lastTouch = -100
  private lastCaption = -8
  private suggestion?: Intention
  private lastTransition?: Transition
  private lastText = ''
  private captionRandom: () => number

  constructor(seed: number, storage?: Store, previous?: Performance) {
    this.random = randomSequence(seed)
    this.captionRandom = randomSequence(seed ^ 2398)
    this.learner = previous?.learner ?? new Learner(randomSequence(seed ^ 8342472), storage)
    const prior = previous?.study ?? lastStudy(storage)
    this.study = chooseStudy(this.random, (previous?.study.number ?? 0) + 1, prior)
    this.shape = this.target = createShape(this.random, this.study.fold)
    this.nextStudy = 56 + this.random() * 28
  }

  private get repetition() {
    return this.recent.length < 2 ? 0 : 1 - (new Set(this.recent).size - 1) / (this.recent.length - 1)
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
      for (let n = 0; n <= 6; n++) {
        const pts = contour(shape, side, n / 6, this.angleTime)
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
    this.bend = undefined
  }

  surprise() {
    this.invalidate()
    const types = ['orb', 'line', 'square', 'triangle'] as const
    const p = { x: (this.random() - 0.5) * 455, y: (this.random() - 0.5) * 300 }
    this.mark = {
      ...p,
      age: 0,
      type: types[Math.floor(this.random() * types.length)],
      size: 15 + this.random() * 31,
    }
    this.disturb(p, 0.85)
  }

  invalidate() {
    this.revision++
    this.request = undefined
    this.suggestion = undefined
  }

  advise(revision: number, intent: Intention) {
    if (revision === this.revision && !this.transition && intentions.includes(intent))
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
    const colors = tr
      ? this.study.colors.map((color, i) => mixColor(color, tr.next.colors[i], t))
      : this.study.colors
    const opacity = fading ? 1 - ease(dt / 2.55) + ease((dt - 3) / 2.85) : 1
    const growth =
      this.study.number === 1 && this.time < 2.25
        ? ease(this.time / 2.25)
        : fading
          ? 1 - ease(dt / 2.8) + ease((dt - 2.9) / 3)
          : 1
    const orbit = satelliteAt(this.angleTime)
    const keep = tr?.kind === 'carry'
    const blend = keep ? 1 - ease((dt - 3.5) / 2.5) : 0
    const satellite =
      tr && keep
        ? { x: lerp(orbit.x, tr.keeper.x, blend), y: lerp(orbit.y, tr.keeper.y, blend) }
        : orbit
    return {
      shape: this.currentShape(),
      time: this.angleTime,
      opacity,
      growth,
      colors,
      satellite,
      satelliteOpacity: keep ? 1 : opacity * ease(this.time / 1.6),
      mark: this.mark,
      ripple: this.ripple,
    }
  }

  private beginTransition(before: Observation) {
    this.bend = undefined
    let kind = this.learner.chooseTransition(before)
    if (kind === 'fresh' && this.lastTransition === kind) kind = 'carry'
    const next = chooseStudy(this.random, this.study.number + 1, this.study)
    this.transition = { kind, next, at: this.time, before, keeper: satelliteAt(this.angleTime) }
    if (kind !== 'transform') this.mark = undefined
    this.lastTransition = kind
    this.shape = this.target
    this.target = createShape(this.random, next.fold)
    this.invalidate()
  }

  private decide() {
    const now = observe(this.frame(), this.repetition)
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
    if (this.turn % 3 === 0) {
      const local = this.learner.chooseIntention(now)
      this.goal = this.suggestion ?? local
      if (this.suggestion) this.suggestionsUsed++
      this.invalidate()
    }
    const move = this.learner.chooseMove(this.goal, now)
    this.recent = [...this.recent.slice(-4), move]
    this.shape = this.target
    this.target = gestureTarget(this.shape, this.goal, move, this.random)
    // The last bend stays available for one decision even if the ripple
    // itself has already faded. No visitor positions enter the profile.
    if (move === 'echo' && this.bend) {
      this.ripple = { x: -this.bend.x, y: -this.bend.y, power: 0.58, age: 0 }
    } else if (this.mark && move === 'shift') {
      this.target.rise = clamp(this.mark.y * 0.5, -60, 60)
      this.target.gap = clamp(Math.abs(this.mark.x) * 0.65, 18, 114)
    } else if (this.mark && move === 'turn') {
      this.target.tilt = clamp(this.mark.y / (Math.abs(this.mark.x) + 60), -0.3, 0.3)
    }
    this.bend = undefined
    this.gesture = { goal: this.goal, move, before: now, at: this.time, disturbed: false }
    this.turn++
    this.nextGesture = this.time + 5 + this.random() * 1.8
  }

  step(seconds: number) {
    this.time += seconds
    this.angleTime += seconds * (this.gesture?.move === 'pause' ? 0.14 : 1)
    if (this.mark && (this.mark.age += seconds) > 8) this.mark = undefined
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
            carry: 'I kept the dot. It was the quietest part.',
            transform: 'I followed the lines somewhere new.',
            fresh: 'This one needed a clean sheet.',
          }[tr.kind],
        )
      }
      return
    }
    if (this.time >= this.nextGesture) this.decide()
    if (
      !this.transition &&
      this.turn % 3 === 0 &&
      !this.request &&
      this.nextGesture - this.time < 3.8
    ) {
      this.request = {
        revision: this.revision,
        text: summarize(observe(this.frame(), this.repetition), this.time - this.lastTouch < 5),
      }
    }
  }
}
