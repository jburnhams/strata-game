// Post Island's rules, with no graphics: a map and a plan in, what happens out. The reference is check_levels.py in the
// spec, and src/strata_game/post_island.py makes maps by the same rules; tests hold them to the same answers.
import data from './levels.json'

export type Heading = 'up' | 'right' | 'down' | 'left'
export type Card = Heading | 'forward' | 'turn_left' | 'turn_right' | 'jump'
export type What = 'ok' | 'bump' | 'splash'
export type End = 'delivered' | 'stopped short' | 'bump' | 'splash'

export type Level = {
  readonly id: string
  readonly name: string
  readonly cards: 'point' | 'turn'
  readonly facing: Heading
  readonly map: readonly string[]
  readonly given: readonly Card[]
  readonly kind: 'deliver' | 'fix' | 'predict'
  readonly answer?: string
  /** There is a jump card as well. */
  readonly jump?: boolean
}

/** Where the robot is: column, row from the far side, the way it faces, and whether it has stepped on the button. */
export type Place = { readonly x: number; readonly y: number; readonly heading: Heading; readonly open: boolean }
/** A bump has the tile that it was against (`hit`), and how many squares away that was (`reach`, 2 for the far side of a jump). */
export type Move = {
  readonly card: Card
  readonly from: Place
  readonly to: Place
  readonly what: What
  readonly hit?: Solid
  readonly reach?: number
}
export type Run = { readonly start: Place; readonly moves: readonly Move[]; readonly place: Place; readonly end: End }

export const HEADINGS: readonly Heading[] = ['up', 'right', 'down', 'left']
export const MAX_CARDS = 8
export const LEVELS = data.levels as readonly Level[]
const DECKS = data.cards as Record<Level['cards'], readonly Card[]>
export const deckOf = (level: Level): readonly Card[] => (level.jump ? [...DECKS[level.cards], 'jump'] : DECKS[level.cards])

const STEP: Record<Heading, readonly [number, number]> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }

export function tileAt(level: Level, x: number, y: number): string {
  return level.map[y]?.[x] ?? 'edge'
}

export function startOf(level: Level): Place {
  const y = level.map.findIndex(row => row.includes('S'))
  return { x: level.map[y]!.indexOf('S'), y, heading: level.facing, open: false }
}

const SOLID = ['H', 'T', 'L', 'X', 'edge'] as const
export type Solid = (typeof SOLID)[number]

/** The button opens every gate, and they stay open. */
const blocks = (tile: string, open: boolean): tile is Solid => (SOLID as readonly string[]).includes(tile) && !(tile === 'X' && open)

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
  return { card, from, to: { x, y, heading, open: from.open || there === 'o' }, what: there === '~' ? 'splash' : 'ok' }
}

/** A bump or a splash ends the run. Delivered means stopped on the doormat after the last card. */
export function run(level: Level, plan: readonly Card[]): Run {
  const start = startOf(level)
  const moves: Move[] = []
  let place = start
  for (const card of plan) {
    const move = step(level, place, card)
    moves.push(move)
    place = move.to
    if (move.what !== 'ok') return { start, moves, place, end: move.what }
  }
  const mat = tileAt(level, place.x, place.y)
  return { start, moves, place, end: mat === (level.answer ?? 'G') ? 'delivered' : 'stopped short' }
}

/** One shortest plan that delivers, or null when the strip is too short for any. */
export function solve(level: Level): Card[] | null {
  let edge: Card[][] = [[]]
  const seen = new Set<string>()
  for (let length = 0; length <= MAX_CARDS; length += 1) {
    const next: Card[][] = []
    for (const plan of edge) {
      const { place, end } = run(level, plan)
      if (end === 'delivered') return plan
      const key = `${place.x},${place.y},${place.heading},${place.open}`
      if (end !== 'stopped short' || seen.has(key)) continue
      seen.add(key)
      for (const card of deckOf(level)) next.push([...plan, card])
    }
    edge = next
  }
  return null
}
