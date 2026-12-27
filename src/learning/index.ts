export type Intention = 'hold' | 'echo' | 'open' | 'break'
export type Move = 'shift' | 'turn' | 'weave' | 'simplify' | 'echo' | 'pause'
export type Transition = 'carry' | 'transform' | 'fresh'

export interface Observation {
  density: number
  gap: number
  overlap: number
  balance: number
  motion: number
  repetition: number
  visibility: number
  echo: number
}

type Store = Pick<Storage, 'getItem' | 'setItem'>
const storageKey = 'artbot.personality'
const version = 1
const clamp = (value: number) => Math.max(0, Math.min(1, value))

// Each entry is an initial preference, not a fixed action order.
const gestures: Record<Intention, Record<Move, number>> = {
  hold: { shift: 0.65, turn: 0.42, weave: 0.22, simplify: 0.25, echo: 0.12, pause: 0.45 },
  echo: { shift: 0.24, turn: 0.34, weave: 0.52, simplify: 0.09, echo: 0.78, pause: 0.18 },
  open: { shift: 0.53, turn: 0.32, weave: 0.12, simplify: 0.78, echo: 0.06, pause: 0.23 },
  break: { shift: 0.4, turn: 0.75, weave: 0.54, simplify: 0.15, echo: 0.17, pause: 0.08 },
}

// With a direction from Needle, the learner chooses how to carry it out.
const directedMoves: Record<Intention, Move[]> = {
  hold: ['shift', 'pause'],
  echo: ['echo', 'weave'],
  open: ['simplify', 'shift'],
  break: ['turn', 'weave'],
}

// A small tabular contextual bandit. The same move learns separately for
// different intentions and scenes, regardless of the shapes on screen.
type Arm = Intention | `${Intention}.${Move}` | Transition
const contexts = ['crowded', 'repeating', 'near', 'sparse', 'ordinary'] as const
const transitions = new Set<Arm>(['carry', 'transform', 'fresh'])
type Context = (typeof contexts)[number]
type Preference = Record<Context | 'recent', number>
type Profile = Record<Arm, Preference>

function context(scene: Observation): Context {
  if (scene.density > 0.68 || scene.overlap > 0.4) return 'crowded'
  if (scene.repetition > 0.65) return 'repeating'
  if (scene.gap < 0.09) return 'near'
  if (scene.density < 0.28) return 'sparse'
  return 'ordinary'
}

function load(storage?: Store): Profile {
  const arms = [...transitions, ...Object.keys(gestures)]
  for (const [goal, moves] of Object.entries(gestures)) {
    for (const move of Object.keys(moves)) arms.push(`${goal}.${move}`)
  }
  const profile = Object.fromEntries(
    arms.map((key) => [
      key,
      {
        crowded: 0,
        repeating: 0,
        near: 0,
        sparse: 0,
        ordinary: 0,
        recent: 0,
      },
    ]),
  ) as Profile
  try {
    const raw = storage?.getItem(storageKey)
    if (!raw) return profile
    const saved = JSON.parse(raw)
    if (saved?.version !== version) return profile
    // Only restore known numeric preferences. Ignore extra keys and invalid values.
    for (const [key, row] of Object.entries(profile)) {
      for (const field of Object.keys(row) as (keyof Preference)[]) {
        const value = saved.preferences?.[key]?.[field]
        if (Number.isFinite(value) && value <= 1 && value >= (field === 'recent' ? 0 : -1)) {
          row[field] = value
        }
      }
    }
  } catch {
    // Unavailable storage or unreadable data starts a new personality.
  }
  return profile
}

function quality(goal: Intention, s: Observation): number {
  switch (goal) {
    case 'hold':
      // A moving near miss, with a gap around 3% of the shorter viewport edge.
      return s.gap <= 0 ? 0 : clamp(1 - Math.abs(s.gap - 0.03) / 0.1) * (1 - s.overlap)
    case 'echo':
      return s.echo * (1 - s.overlap)
    case 'open':
      return (1 - s.overlap) * clamp(1 - Math.abs(s.density - 0.3) / 0.7)
    case 'break':
      return 0.6 * (1 - s.balance) + 0.4 * (1 - s.repetition)
  }
}

function reward(score: (s: Observation) => number, before: Observation, after: Observation) {
  if (after.visibility <= 0 || after.motion <= 0) return -1
  const result = score(after)
  // Reward both progress and holding a successful pattern. A vanishing or
  // motionless subject cannot score by simply making the composition emptier.
  const visible = after.visibility * clamp(after.motion / 0.05)
  const value = visible * (result + 0.7 * (result - score(before))) - 0.45 - 0.2 * after.repetition
  return Math.max(-1, Math.min(1, value))
}

export class Learner {
  private dirty = false
  private readonly random: () => number
  private readonly storage?: Store
  private readonly preferences: Profile

  constructor(random: () => number, storage?: Store) {
    this.random = random
    this.storage = storage
    this.preferences = load(storage)
  }

  // Weighted sampling with an exploration floor. Consume one random draw per
  // decision so matched performances can use an identical stream of numbers.
  private choose<T extends string>(
    scene: Observation,
    priors: Record<T, number>,
    arm: (choice: T) => Arm,
  ): T {
    const situation = context(scene)
    const options = (Object.keys(priors) as T[]).filter((key) => priors[key] > 0)
    const weights = options.map((key) => {
      const row = this.preferences[arm(key)]
      const score = priors[key] + 1.35 * row[situation] - 0.35 * row.recent
      return Math.exp(score * 2)
    })
    const sum = weights.reduce((total, w) => total + w, 0)
    let draw = this.random()
    for (let i = 0; i < options.length; i++) {
      draw -= (0.9 * weights[i]) / sum + 0.1 / options.length
      if (draw < 0) return options[i]
    }
    return options[options.length - 1]
  }

  chooseIntention(scene: Observation): Intention {
    return this.choose<Intention>(
      scene,
      {
        hold: 0.18 + 0.54 * clamp(1 - scene.gap / 0.3) * (1 - scene.overlap),
        echo: 0.16 + 0.52 * (1 - scene.density) * (1 - scene.echo),
        open: 0.12 + 0.65 * scene.density + 0.4 * scene.overlap,
        break: 0.08 + 0.4 * scene.balance + 0.46 * scene.repetition,
      },
      (key) => key,
    )
  }

  chooseMove(goal: Intention, scene: Observation, directed = false): Move {
    const priors = { ...gestures[goal] }
    if (directed) {
      for (const move of Object.keys(priors) as Move[]) {
        if (!directedMoves[goal].includes(move)) priors[move] = 0
      }
    }
    if (scene.motion <= 0) priors.pause = 0
    if (scene.density < 0.15 && scene.overlap < 0.1) priors.simplify = 0
    if (scene.visibility <= 0 || scene.density > 0.9) priors.echo = 0
    return this.choose(scene, priors, (move) => `${goal}.${move}`)
  }

  chooseTransition(scene: Observation): Transition {
    return this.choose<Transition>(
      scene,
      {
        carry: 0.36 + 0.28 * scene.echo,
        transform: 0.26 + 0.38 * (1 - scene.density),
        // Avoid successive resets, but leave a clean slate available.
        fresh:
          (0.12 + 0.48 * scene.repetition + 0.18 * scene.density) *
          Math.max(0.1, 1 - 1.8 * this.preferences.fresh.recent),
      },
      (key) => key,
    )
  }

  private record(arm: Arm, situation: Context, value: number) {
    this.dirty = true
    const row = this.preferences[arm]
    row[situation] += 0.22 * (value - row[situation])
    row.recent += 0.3 * (1 - row.recent)
  }

  private decay(kind: 'move' | 'transition') {
    for (const key of Object.keys(this.preferences) as Arm[]) {
      const row = this.preferences[key]
      // Many gestures may pass between transitions. Judge how recent a
      // transition was against other transitions, independently of gestures.
      if (transitions.has(key) === (kind === 'transition')) row.recent *= 0.72
      for (const field of contexts) row[field] *= 0.995
    }
  }

  learn(goal: Intention, move: Move, before: Observation, after: Observation): void {
    const value = reward((scene) => quality(goal, scene), before, after)
    if (!Number.isFinite(value)) return
    this.decay('move')
    const situation = context(before)
    this.record(goal, situation, value)
    this.record(`${goal}.${move}`, situation, value)
  }

  learnTransition(transition: Transition, before: Observation, after: Observation): void {
    const value = reward(
      (scene) => 0.6 * quality('open', scene) + 0.4 * (1 - scene.repetition),
      before,
      after,
    )
    if (!Number.isFinite(value)) return
    this.decay('transition')
    this.record(transition, context(before), value)
  }

  save(): void {
    if (!this.dirty || !this.storage) return
    try {
      this.storage.setItem(storageKey, JSON.stringify({ version, preferences: this.preferences }))
      this.dirty = false
    } catch {
      // The live learner continues to work even if a browser refuses the write.
    }
  }
}
