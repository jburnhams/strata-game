// Post Island's rules, with no graphics: a map and a plan in, what happens out. The reference is check_levels.py in the
// spec; tests/unit/post-island.test.ts holds the two to the same answers.
import data from './levels.json'

export type Heading = 'up' | 'right' | 'down' | 'left'
export type Card = Heading | 'forward' | 'turn_left' | 'turn_right'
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
}

/** Where the robot is: column, row from the far side, and the way it faces. */
export type Place = { readonly x: number; readonly y: number; readonly heading: Heading }
export type Move = { readonly card: Card; readonly from: Place; readonly to: Place; readonly what: What }
export type Run = { readonly start: Place; readonly moves: readonly Move[]; readonly place: Place; readonly end: End }

export const HEADINGS: readonly Heading[] = ['up', 'right', 'down', 'left']
export const MAX_CARDS = 8
export const LEVELS = data.levels as readonly Level[]
export const DECKS = data.cards as Record<Level['cards'], readonly Card[]>

const STEP: Record<Heading, readonly [number, number]> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }

export function tileAt(level: Level, x: number, y: number): string {
  return level.map[y]?.[x] ?? 'edge'
}

export function startOf(level: Level): Place {
  const y = level.map.findIndex(row => row.includes('S'))
  return { x: level.map[y]!.indexOf('S'), y, heading: level.facing }
}

export function step(level: Level, from: Place, card: Card): Move {
  if (card === 'turn_left' || card === 'turn_right') {
    const heading = HEADINGS[(HEADINGS.indexOf(from.heading) + (card === 'turn_left' ? 3 : 1)) % 4]!
    return { card, from, to: { ...from, heading }, what: 'ok' }
  }
  const heading = card === 'forward' ? from.heading : card
  const [dx, dy] = STEP[heading]
  const there = tileAt(level, from.x + dx, from.y + dy)
  if (there === 'H' || there === 'T' || there === 'edge') return { card, from, to: { ...from, heading }, what: 'bump' }
  return { card, from, to: { x: from.x + dx, y: from.y + dy, heading }, what: there === '~' ? 'splash' : 'ok' }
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
      const key = `${place.x},${place.y},${place.heading}`
      if (end !== 'stopped short' || seen.has(key)) continue
      seen.add(key)
      for (const card of DECKS[level.cards]) next.push([...plan, card])
    }
    edge = next
  }
  return null
}
