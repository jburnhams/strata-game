// Post Island's rules, with no graphics: a map and a plan in, what happens out. The reference is check_levels.py in the
// spec, and src/strata_game/post_island.py makes maps by the same rules; tests hold them to the same answers.
import data from './levels.json'

export type Heading = 'up' | 'right' | 'down' | 'left'
/** One square, or one turn. */
export type Basic = Heading | 'forward' | 'turn_left' | 'turn_right' | 'jump'
/** Two squares at once. */
export type Big = `${Heading}_two`
/** Does the card or cards after it so many times, or until something is in the way. */
export type Loop = 'loop_2' | 'loop_3' | 'loop_4' | 'until'
/** `if_low` does the first card after it with water or a log ahead of her, and otherwise the second. */
export type Card = Basic | Big | Loop | 'if_low'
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
  /** What is asked of a plan to predict: which door it stops at, whether it gets to the one it is for, how it ends, which card it
   * goes wrong at, which door it leaves out, or which card belongs in the gap. */
  readonly asks?: '' | 'door' | 'works' | 'end' | 'card' | 'miss' | 'gap' | 'extra'
  /** The square whose card is missing, where that is the question. `given` has the card that belongs there. */
  readonly gap?: number
  /** The cards to choose from for it. */
  readonly choices?: readonly Card[]
  /** The colour of the door that the parcel is for, or that is the answer, when it is one of several. */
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
  /** The cards to add are in stacks, not buttons: as many of each as the hand has, or no end of them without one. */
  readonly stacks?: boolean
  /** The cards dealt, each to be laid once, or none for as many of any as are wanted. */
  readonly hand?: readonly Card[]
  /** She does not set off until every card of the hand is laid. */
  readonly use_all?: boolean
  /** How many of the cards after a loop are in it: 1 unless it says. */
  readonly body?: number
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
export type Step = {
  readonly card: Basic
  readonly from: Place
  readonly to: Place
  readonly what: What
  readonly hit?: Solid
  readonly reach?: number
  /** The hazards on the way that what she carries deals with, though she may have done so before. */
  readonly deals?: readonly Spot[]
}
/** What a plan comes to is one of these at a time. `at` is the card in the plan that it is of, and `loop` the loop that is in, if
 * any, on this `pass` of it, from 1. */
export type Act = { readonly card: Basic; readonly at: number; readonly loop?: number; readonly pass?: number }
export type Move = Step & Act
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
export function maxCards(level: Level): number {
  const room = level.stops || level.lacks || HAZARDS.some(kind => has(level, ITEMS[kind])) ? 12 : 8
  if (!level.hand?.length) return level.squares || room
  return level.use_all ? level.hand.length : Math.min(level.hand.length, room)
}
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
const TIMES: Partial<Record<Card, number>> = { loop_2: 2, loop_3: 3, loop_4: 4, until: Infinity }
/** How many times a loop goes round, or undefined for any other card. */
export const timesOf = (card: Card) => TIMES[card]
/** How many cards go with this one. */
const roomOf = ({ body = 1 }: Level, card: Card) => (timesOf(card) ? body : card === 'if_low' ? 2 : 0)

/** A card at its place in the plan, with those that go with it. The last may not have them all yet. */
type Unit = { readonly card: Card; readonly at: number; readonly inside: readonly Unit[] }
function unitsOf(level: Level, plan: readonly Card[]): readonly Unit[] {
  let next = 0
  const read = (count: number): Unit[] => {
    const found: Unit[] = []
    while (found.length < count && next < plan.length) {
      const [card, at] = [plan[next]!, next]
      next += 1
      found.push({ card, at, inside: read(roomOf(level, card)) })
    }
    return found
  }
  return read(plan.length)
}

/** The first square after a card and all that goes with it, laid or not. */
function endOf(level: Level, plan: readonly Card[], at: number): number {
  let end = at + 1
  for (let room = at < plan.length ? roomOf(level, plan[at]!) : 0; room > 0; room -= 1) end = endOf(level, plan, end)
  return end
}
const groupAt = (level: Level, plan: readonly Card[], index: number, starts: (card: Card) => boolean) => {
  const at = plan.findIndex((card, square) => square <= index && starts(card) && index < endOf(level, plan, square))
  return at < 0 ? undefined : at
}
/** Which loop each square of a plan is in, by the square of its card, which counts as in it too. */
export const loopAt = (level: Level, plan: readonly Card[], index: number) =>
  groupAt(level, plan, index, card => timesOf(card) !== undefined)
/** The same for an if. */
export const ifAt = (level: Level, plan: readonly Card[], index: number) => groupAt(level, plan, index, card => card === 'if_low')

const isBig = (card: Card): card is Big => card.endsWith('_two')
/** The squares or turns that a card with none inside it comes to. */
const stepsOf = (card: Card): readonly Basic[] => {
  if (!isBig(card)) return [card as Basic]
  const small = card.slice(0, -4) as Heading
  return [small, small]
}
/** Whether a card is from her own point of view. */
const HERS: readonly Card[] = ['forward', 'turn_left', 'turn_right', 'jump']
export const isHers = (card: Card) => HERS.includes(card)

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

export function step(level: Level, from: Place, card: Basic): Step {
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
  /** The one of its two cards that an if comes to here, or any other card itself. */
  const picked = (unit: Unit | undefined): Unit | undefined => {
    if (unit?.card !== 'if_low') return unit
    const [dx, dy] = STEP[place.heading]
    return picked(unit.inside['~L'.includes(tileAt(level, place.x + dx, place.y + dy)) ? 0 : 1])
  }
  const stuck = (unit: Unit) => {
    const now = picked(unit)
    return now !== undefined && !timesOf(now.card) && step(level, place, stepsOf(now.card)[0]!).what === 'bump'
  }
  /** Does one, and says whether she can go on after. */
  const go = (unit: Unit | undefined, round?: { readonly loop: number; readonly pass: number }): boolean => {
    const now = picked(unit)
    if (!now) return true
    const times = timesOf(now.card)
    if (times === undefined)
      return stepsOf(now.card).every(card => {
        const move = { ...step(level, place, card), at: now.at, ...round }
        moves.push(move)
        place = move.to
        return move.what === 'ok'
      })
    const been = new Set<string>() // going round and round for ever is no use to anyone
    for (let pass = 1; pass <= times; pass += 1) {
      if (times === Infinity && been.size === been.add(JSON.stringify(place)).size) return true
      for (const inside of now.inside) {
        if (times === Infinity && stuck(inside)) return true
        if (!go(inside, round ?? { loop: now.at, pass })) return false
      }
    }
    return true
  }
  const through = unitsOf(level, plan).every(unit => go(unit))
  const mat = tileAt(level, place.x, place.y)
  if (!through) return { start, moves, place, end: moves.at(-1)!.what as End, mat, wild }
  const home = level.stops ? level.stops.includes(mat) && place.got.length === level.stops.length : mat === (level.answer || 'G')
  return { start, moves, place, end: home ? 'delivered' : 'stopped short', mat, wild }
}

/** Every way to lay so many of these cards, each with all that goes with it. */
function parts(level: Level, left: readonly Card[], count: number): Card[][] {
  if (count === 0) return [[]]
  return [...new Set(left)].flatMap(card => {
    const rest = without(left, [card])
    return parts(level, rest, roomOf(level, card)).flatMap(inside =>
      parts(level, without(rest, inside), count - 1).map(more => [card, ...inside, ...more]),
    )
  })
}
const without = (cards: readonly Card[], laid: readonly Card[]) => laid.reduce((left, card) => left.toSpliced(left.indexOf(card), 1), cards)

/** One shortest plan that delivers, or null when the strip is too short for any. */
export function solve(level: Level): Card[] | null {
  const most = maxCards(level)
  const reached: Card[][][] = Array.from({ length: most + 1 }, () => []) // by how many cards that takes
  reached[0]!.push([])
  const seen = new Set<string>()
  for (const plans of reached) {
    for (const plan of plans) {
      const { place, end } = run(level, plan)
      if (end === 'delivered' && !unplayed(level, plan)) return plan
      const left = leftOf(level, plan)
      const key = `${place.x},${place.y},${place.heading},${place.open},${place.got},${place.kit},${left.join()}`
      if (!['stopped short', 'delivered'].includes(end) || seen.has(key)) continue
      seen.add(key)
      for (const part of parts(level, left, 1)) reached[plan.length + part.length]?.push([...plan, ...part])
    }
  }
  return null
}
