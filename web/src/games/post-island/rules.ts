// Post Island's rules, with no graphics: a map and a plan in, what happens out. The reference is check_levels.py in the
// spec, and src/strata_game/post_island.py makes maps by the same rules; tests hold them to the same answers.
import data from './levels.json'

export type Heading = 'up' | 'right' | 'down' | 'left'
export type Card = Heading | 'forward' | 'turn_left' | 'turn_right' | 'jump'
export type What = 'ok' | 'bump' | 'splash' | 'too soon' | 'caught'
export type End = 'delivered' | 'stopped short' | 'bump' | 'splash' | 'too soon' | 'caught'

export type Level = {
  readonly id: string
  readonly name: string
  /** For one made by hand: the id of its chapter (`chapters.ts`). */
  readonly chapter?: string
  /** One more for whoever has opened the next chapter. */
  readonly bonus?: boolean
  /** Cards that say where to go on the map, cards from her own point of view, or both. */
  readonly cards: 'point' | 'both' | 'turn'
  readonly facing: Heading
  readonly map: readonly string[]
  readonly given: readonly Card[]
  readonly kind: 'deliver' | 'fix' | 'predict'
  /** The colour of the door that the parcel is for, or that a plan to predict stops at, when it is one of several. */
  readonly answer?: string
  /** There is a jump card as well. */
  readonly jump?: boolean
  /** Shows which way is forward for her, on the ground and on the cards. */
  readonly compass?: boolean
  /** The turning card that there is none of. */
  readonly lacks?: string
  /** The doors to visit when there are several, in their order if they have one. */
  readonly stops?: string
  readonly in_order?: boolean
  /** The most cards the plan may have, each with a square to fill, or 0 for as many as the strip holds. */
  readonly squares?: number
  /** The cards dealt, each to be laid once, or none for as many of any as are wanted. */
  readonly hand?: readonly Card[]
  /** She does not set off until every card of the hand is laid. */
  readonly use_all?: boolean
}

/** Where the robot is: column, row from the far side, the way it faces, whether it has stepped on the button, and which of
 * several doors have their parcel, in the order of the alphabet. */
export type Place = {
  readonly x: number
  readonly y: number
  readonly heading: Heading
  readonly open: boolean
  readonly got: string
  /** The things fetched, in the order of the alphabet. */
  readonly kit: string
}
/** A bump has the tile that it was against (`hit`), and how many squares away that was (`reach`, 2 for the far side of a jump). */
export type Move = {
  readonly card: Card
  readonly from: Place
  readonly to: Place
  readonly what: What
  readonly hit?: Solid
  readonly reach?: number
  /** The hazards on the way that what she carries deals with, though she may have done so before. */
  readonly deals?: readonly Spot[]
}
/** A square, as the story and the scene write it. */
export const spot = (x: number, y: number) => `(${x},${y})`
export type Spot = { readonly x: number; readonly y: number; readonly kind: Hazard }
/** `mat` is the square she ends on. */
export type Run = {
  readonly start: Place
  readonly moves: readonly Move[]
  readonly place: Place
  readonly end: End
  readonly mat: string
  /** Every hazard on the island, which says when a thing has nothing left to do. */
  readonly wild: readonly Spot[]
}

export const HEADINGS: readonly Heading[] = ['up', 'right', 'down', 'left']
/** What deals with each hazard: a feather for the dragon, a bucket for fire, a plank for a hole and a mop for slime. */
export const ITEMS = { R: 'r', F: 'f', P: 'p', M: 'm' } as const
export type Hazard = keyof typeof ITEMS
export const HAZARDS = Object.keys(ITEMS) as Hazard[]
export const isHazard = (tile: string): tile is Hazard => tile in ITEMS
/** Whether the level has this tile. */
export const has = (level: Level, tile: string) => level.map.some(row => row.includes(tile))

/** What the strip holds: the squares there are, or else more for several doors or with something to fetch. */
export const maxCards = (level: Level) =>
  level.hand?.length || level.squares || (level.stops || level.lacks || HAZARDS.some(kind => has(level, ITEMS[kind])) ? 12 : 8)
export const LEVELS = data.levels as readonly Level[]
const DECKS = data.cards as Record<Level['cards'], readonly Card[]>
export function deckOf(level: Level): readonly Card[] {
  const deck = DECKS[level.cards].filter(card => card !== level.lacks)
  return level.jump ? [...deck, 'jump'] : deck
}
/** The cards that can still be laid: with a hand, those of it that are not in the plan. */
export function leftOf(level: Level, plan: readonly Card[]): readonly Card[] {
  if (!level.hand?.length) return deckOf(level)
  const left = [...level.hand]
  for (const card of plan) if (left.includes(card)) left.splice(left.indexOf(card), 1)
  return left
}
/** Whether there are cards in the hand that have to be laid before she sets off. */
export const unplayed = (level: Level, plan: readonly Card[]) => level.use_all === true && leftOf(level, plan).length > 0
/** Whether a card is from her own point of view. */
export const isHers = (card: Card) => !(HEADINGS as readonly Card[]).includes(card)

const STEP: Record<Heading, readonly [number, number]> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }

export function tileAt(level: Level, x: number, y: number): string {
  return level.map[y]?.[x] ?? 'edge'
}

export function startOf(level: Level): Place {
  const y = level.map.findIndex(row => row.includes('S'))
  return { x: level.map[y]!.indexOf('S'), y, heading: level.facing, open: false, got: '', kit: '' }
}

const SOLID = ['H', 'T', 'L', 'X', 'edge'] as const
export type Solid = (typeof SOLID)[number]

/** The button opens every gate, and they stay open. */
const blocks = (tile: string, open: boolean): tile is Solid => (SOLID as readonly string[]).includes(tile) && !(tile === 'X' && open)

/** The plan with one card moved to another place; the ones between close up. */
export const moved = (plan: readonly Card[], from: number, to: number) => plan.toSpliced(from, 1).toSpliced(to, 0, plan[from]!)

export function step(level: Level, from: Place, card: Card): Move {
  if (card === 'turn_left' || card === 'turn_right') {
    const heading = HEADINGS[(HEADINGS.indexOf(from.heading) + (card === 'turn_left' ? 3 : 1)) % 4]!
    return { card, from, to: { ...from, heading }, what: 'ok' }
  }
  const heading = card === 'forward' || card === 'jump' ? from.heading : card
  const [dx, dy] = STEP[heading]
  const ahead = tileAt(level, from.x + dx, from.y + dy)
  const far = card === 'jump' ? 2 : 1
  const [x, y] = [from.x + dx * far, from.y + dy * far]
  const there = tileAt(level, x, y)
  // A jump clears anything low: water, a log or open ground.
  const hit = [far === 2 && ahead === 'L' ? '.' : ahead, there].find(tile => blocks(tile, from.open))
  if (hit)
    return {
      card,
      from,
      to: { ...from, heading },
      what: 'bump',
      hit,
      reach: blocks(ahead, from.open) && !(far === 2 && ahead === 'L') ? 1 : far,
    }
  // Not over a dragon either, unless it has been tickled.
  const met: Spot[] = []
  if (far === 2 && ahead === 'R') met.push({ x: from.x + dx, y: from.y + dy, kind: ahead })
  if (isHazard(there)) met.push({ x, y, kind: there })
  const foe = met.find(({ kind }) => !from.kit.includes(ITEMS[kind]))
  if (foe) return { card, from, to: { ...from, x: foe.x, y: foe.y, heading }, what: 'caught' }
  const picks = (Object.values(ITEMS) as string[]).includes(there) && !from.kit.includes(there)
  const kit = picks ? [...from.kit.split(''), there].sort().join('') : from.kit
  const to = { x, y, heading, open: from.open || there === 'o', got: from.got, kit }
  const { stops = '' } = level
  if (stops.includes(there) && !from.got.includes(there)) {
    if (level.in_order && there !== stops[from.got.length]) return { card, from, to, what: 'too soon' }
    return { card, from, to: { ...to, got: [...from.got.split(''), there].sort().join('') }, what: 'ok' }
  }
  return { card, from, to, what: there === '~' ? 'splash' : 'ok', deals: met }
}

/** A bump, a splash, a hazard or a door too soon ends the run. Delivered means stopped on the (last) doormat after the last card. */
export function run(level: Level, plan: readonly Card[]): Run {
  const start = startOf(level)
  const wild = level.map.flatMap((row, y) => row.split('').flatMap((kind, x) => (isHazard(kind) ? [{ x, y, kind }] : [])))
  const moves: Move[] = []
  let place = start
  for (const card of plan) {
    const move = step(level, place, card)
    moves.push(move)
    place = move.to
    if (move.what !== 'ok') return { start, moves, place, end: move.what, mat: tileAt(level, place.x, place.y), wild }
  }
  const mat = tileAt(level, place.x, place.y)
  const home = level.stops ? level.stops.includes(mat) && place.got.length === level.stops.length : mat === (level.answer || 'G')
  return { start, moves, place, end: home ? 'delivered' : 'stopped short', mat, wild }
}

/** One shortest plan that delivers, or null when the strip is too short for any. */
export function solve(level: Level): Card[] | null {
  let edge: Card[][] = [[]]
  const seen = new Set<string>()
  for (let length = 0; length <= maxCards(level); length += 1) {
    const next: Card[][] = []
    for (const plan of edge) {
      const { place, end } = run(level, plan)
      if (end === 'delivered' && !unplayed(level, plan)) return plan
      const left = leftOf(level, plan)
      const key = `${place.x},${place.y},${place.heading},${place.open},${place.got},${place.kit},${left.join()}`
      if (!['stopped short', 'delivered'].includes(end) || seen.has(key)) continue
      seen.add(key)
      for (const card of new Set(left)) next.push([...plan, card])
    }
    edge = next
  }
  return null
}
