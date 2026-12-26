import { families, type Family } from './geometry'

// Keep the original ink pairs first so earlier visitors retain their history.
const inks = [
  { name: 'Ultramarine & vermilion', colors: ['#113ac2', '#f13717'] },
  { name: 'Teal & tangerine', colors: ['#007c82', '#ee5024'] },
  { name: 'Violet & rose', colors: ['#48248d', '#de2852'] },
  { name: 'Cobalt & ochre', colors: ['#143ba6', '#dc8114'] },
  { name: 'Indigo & raspberry', colors: ['#1c359a', '#bd2752'] },
  { name: 'Petrol & orchid', colors: ['#005e62', '#973c99'] },
  { name: 'Charcoal & poppy', colors: ['#26232a', '#e74a22'] },
  { name: 'Pine & gold', colors: ['#22493e', '#bd8421'] },
  { name: 'Aubergine & copper', colors: ['#402354', '#d36a32'] },
  { name: 'Navy & turquoise', colors: ['#172d52', '#199590'] },
  { name: 'Carmine & slate', colors: ['#9c2938', '#262f39'] },
  { name: 'Brick & saffron', colors: ['#c33322', '#d58c15'] },
  { name: 'Iris & azure', colors: ['#3c1c94', '#2b84c0'] },
  { name: 'Forest & leaf', colors: ['#253829', '#799638'] },
  { name: 'Graphite & umber', colors: ['#303138', '#837258'] },
  { name: 'Emerald & magenta', colors: ['#006452', '#d23c72'] },
]
export const palettes = inks.map((ink) => ink.colors)
export const paletteNames = inks.map((ink) => ink.name)

const titles: Record<Family, string[]> = {
  fan: ['Between Two Lines', 'A Change of Air', 'Quiet Friction'],
  ribbon: ['After the Bend', 'Countercurrent', 'A Narrow Escape'],
  rosette: ['Mutual Orbit', 'Soft Collision', 'An Unfinished Circle'],
  bloom: ['Night Garden', 'The First Frost', 'Pressed Flowers'],
  shoal: ['In Passing', 'Swifts at Dusk', 'South for Winter'],
  dunes: ['Tidal Memory', 'The Far Edge', 'A Distant Range'],
  terraces: ['The Upper Floors', 'City of Glass', 'Stairwell'],
  prism: ['Split Light', 'A Fold in Space', 'Cut on the Bias'],
  loom: ['On the Loom', 'Cross Stitch', 'Loose Threads'],
  knot: ['Tangled Hours', 'A Turn Too Many', 'Loop Current'],
  eclipse: ['Borrowed Gravity', 'In the Shadow', 'A Smaller Moon'],
  atlas: ['High Water', 'Islands of Ink', 'Fault Lines'],
  tiles: ['Sunlit Tiles', 'Pattern Language', 'Courtyard'],
  phyllotaxis: ['Seed Head', 'Spiral Season', 'The Golden Angle'],
  chimes: ['Intervals', 'Echo Chamber', 'Pendulum Music'],
}

export type Store = Pick<Storage, 'getItem' | 'setItem'>
type History = { families: Family[]; palettes: number[] }
export type Study = {
  number: number
  title: string
  colors: string[]
  family: Family
  history: History
}
const lastStudyKey = 'artbot.lastStudy'
const historyLimit = 11

export function rememberStudy(study: Study, storage: Store) {
  try {
    storage.setItem(lastStudyKey, JSON.stringify(study.history))
  } catch {
    // Shuffle and automatic transitions still keep the recent history in memory.
  }
}

function isPalette(value: number) {
  return Number.isInteger(value) && value >= 0 && value < palettes.length
}

export function recolorStudy(study: Study, index: number): Study {
  if (!isPalette(index) || study.colors === palettes[index]) return study
  // Previewing several pairs still counts as a single study.
  return {
    ...study,
    colors: palettes[index],
    history: {
      ...study.history,
      palettes: [...study.history.palettes.slice(0, -1), index],
    },
  }
}

export function recentStudies(storage?: Store): History {
  try {
    const saved = JSON.parse(storage?.getItem(lastStudyKey) ?? 'null')
    if (Array.isArray(saved?.families) && Array.isArray(saved.palettes)) {
      return {
        families: saved.families
          .slice(-historyLimit)
          .filter((name: Family) => families.includes(name)),
        palettes: saved.palettes.slice(-5).filter(isPalette),
      }
    }
    // Read the last single study saved by the original three-family release.
    const legacy: Family[] = ['ribbon', 'fan', 'rosette']
    if (Number.isInteger(saved?.fold) && legacy[saved.fold + 1] && isPalette(saved.palette)) {
      return { families: [legacy[saved.fold + 1]], palettes: [saved.palette] }
    }
  } catch {
    // A missing or unreadable history leaves all starting styles available.
  }
  return { families: [], palettes: [] }
}

const pairs: Family[] = ['fan', 'ribbon', 'rosette']
export function chooseStudy(random: () => number, number: number, history: History): Study {
  const inks = palettes.map((_, i) => i).filter((i) => !history.palettes.includes(i))
  const last = history.families.at(-1)
  const available = families.filter((family) => !history.families.includes(family))
  // The original three motifs share a paired layout. Space them apart, too.
  const choices =
    last && pairs.includes(last) ? available.filter((f) => !pairs.includes(f)) : available
  const titleRoll = random()
  const palette = inks[Math.floor(random() * inks.length)]
  const family = choices[Math.floor(random() * choices.length)]
  const names = titles[family]
  return {
    number,
    title: names[Math.floor(titleRoll * names.length)],
    colors: palettes[palette],
    family,
    history: {
      families: [...history.families, family].slice(-historyLimit),
      palettes: [...history.palettes, palette].slice(-5),
    },
  }
}
