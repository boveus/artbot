import { families, type Family } from './geometry'
import { inks, type Palette } from './palettes'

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
  canopy: ['The Forking Tree', 'The Orchard', 'Between Branches'],
  sierpinski: ['Paper Wings', 'Split in Three', 'A Mountain of Air'],
  nautilus: ['Chamber Music', 'Inner Ear', 'The Shell Collector'],
  gasket: ['A World Within', 'Soap & Water', 'The Smaller Circle'],
  dragon: ['Folded River', 'A Crooked Path', 'The Sixth Fold'],
  harmonograph: ['Out of Phase', 'The Second Pendulum', 'A Trace of Sound'],
  scallops: ['Rising Tide', 'Six Small Seas', 'Along the Breakwater'],
  fronds: ['Understory', 'In the Fernery', 'A Wind Through Reeds'],
  medusae: ['Glass Bells', 'Drifters', 'Below the Surface'],
  vortex: ['The Eye', 'Inward Spiral', 'A Pull at the Edge'],
  labyrinth: ['The Long Way Home', 'Crossroads', 'Hidden Routes'],
  lens: ['The Looking Glass', 'Through Water', 'Checkmate'],
  facets: ['Corner Light', 'Sunlit Steps', 'The Third Face'],
  pleats: ['Paper Fans', 'Turning Point', 'Concertina'],
  keys: ['A Silent Chord', 'The Interval', 'On the Radio'],
  orrery: ['Small Hours', 'The Astronomer', 'Moving in Circles'],
  pinwheels: ['Weather Vane', 'A Light Breeze', 'The Wind Farm'],
  arcade: ['Keystone', 'Under the Bridge', 'A Doorway'],
  totems: ['Balancing Act', 'Totem Garden', 'Stacks of Stones'],
  helix: ['Two Strands', 'A Passing Wave', 'Chain Reaction'],
  herringbone: ['Running Stitch', 'Twin Peaks', 'A Bolt of Cloth'],
  geodes: ['Agate', 'Deep Time', 'The Marble Quarry'],
  inlay: ['Marquetry', 'A Cut of Light', 'Paper Rosettes'],
  floral: ['Wild Margins', 'A Garden in Ink', 'Tendril'],
  mosaic: ['A Quilt of Small Worlds', 'The Pattern Book', 'Pieces of a Whole'],
}

export type Store = Pick<Storage, 'getItem' | 'setItem'>
type History = { families: Family[]; palettes: number[] }
export type Study = {
  number: number
  title: string
  palette: Palette
  family: Family
  history: History
}
const lastStudyKey = 'artbot.lastStudy'
const historyLimit = 24

export function rememberStudy(study: Study, storage: Store) {
  try {
    storage.setItem(lastStudyKey, JSON.stringify(study.history))
  } catch {
    // Shuffle and automatic transitions still keep the recent history in memory.
  }
}

function isPalette(value: number) {
  return Number.isInteger(value) && value >= 0 && value < inks.length
}

export function recolorStudy(study: Study, index: number): Study {
  if (!isPalette(index) || study.palette === inks[index]) return study
  // Previewing several pairs still counts as a single study.
  return {
    ...study,
    palette: inks[index],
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
        palettes: saved.palettes.slice(-historyLimit).filter(isPalette),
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
export function chooseStudy(
  random: () => number,
  number: number,
  history: History,
  pattern?: string,
): Study {
  const lastPalette = inks[history.palettes.at(-1) ?? -1]
  // Alternate color collections, even when two consecutive seeds are identical.
  const availableInks = inks
    .map((_, i) => i)
    .filter((i) => !history.palettes.includes(i) && inks[i].collection !== lastPalette?.collection)
  const last = history.families.at(-1)
  const available = families.filter((family) => !history.families.includes(family))
  // The original three motifs share a paired layout. Space them apart, too.
  const choices =
    last && pairs.includes(last) ? available.filter((f) => !pairs.includes(f)) : available
  const titleRoll = random()
  const palette = availableInks[Math.floor(random() * availableInks.length)]
  const drawn = choices[Math.floor(random() * choices.length)]
  // A shared pattern may revisit a recent family. Keep the same random
  // sequence and record the opening so later studies still avoid it.
  const opening = number === 1 && pattern ? families.find((name) => name === pattern) : undefined
  const family = opening ?? drawn
  const names = titles[family]
  return {
    number,
    title: names[Math.floor(titleRoll * names.length)],
    palette: inks[palette],
    family,
    history: {
      families: [...history.families, family].slice(-historyLimit),
      palettes: [...history.palettes, palette].slice(-historyLimit),
    },
  }
}
