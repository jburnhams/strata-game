// How heavy the cargo really is. Taxonomy's world model says, and this only says which of its things each piece is, so that a
// weight is put right there and not here.
import type { WorldConcept } from '../world'

/** What Taxonomy calls each piece of cargo. */
export const REAL: Record<string, string> = {
  piano: 'grand piano',
  'chaise-sofa': 'chaise sofa',
  'corner-seat': 'corner sofa',
  'corner-seat-b': 'corner sofa',
  'corner-desk': 'corner desk',
  'corner-counter': 'corner counter',
  'curly-seat': 'conversation seat',
  'stage-plane': 'stage aeroplane',
  canoe: 'canoe',
  bench: 'piano bench',
  'long-bench': 'station bench',
  sofa: 'sofa',
  crate: 'packing crate',
  'tea-chest': 'tea chest',
  harp: 'harp',
  'bread-trolley': 'bread trolley',
  wardrobe: 'wardrobe',
  'rolled-rug': 'rolled carpet',
  'trunk-mask': 'flight case',
  'trunk-drum': 'flight case',
  'trunk-crown': 'flight case',
}

const massOf = (known: readonly WorldConcept[], cargo: string) => known.find(one => one.name === REAL[cargo])?.world?.mass_kg ?? 0

export type Heft = 'light' | 'medium' | 'heavy'
/** How a piece takes a fall. Without Taxonomy to say what it weighs, the more squares the heavier. */
export function heftOf(known: readonly WorldConcept[], cargo: string, squares: number): Heft {
  const mass = massOf(known, cargo)
  if (!mass) return squares > 2 ? 'heavy' : squares > 1 ? 'medium' : 'light'
  return mass >= 90 ? 'heavy' : mass >= 30 ? 'medium' : 'light'
}

/** What running into a piece does to it: the heavier breaks the lighter, and anything else only shakes it. Not knowing how
 * heavy they are, as when Taxonomy is away, it shakes. */
export function harmOf(known: readonly WorldConcept[], hitting: string, hit: string): 'bumped' | 'broken' {
  const mass = massOf(known, hit)
  return mass > 0 && massOf(known, hitting) > mass ? 'broken' : 'bumped'
}
