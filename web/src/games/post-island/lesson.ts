// What Pip the glove says on the first delivery.
import { CARD_NAMES } from './cards'
import { type Card, type Level, run, solve } from './rules'
import type { Step } from '../../tutorial'

/** What Pip says between the things to press. */
export const LESSON = {
  hello: 'Hello! I am Pip, the helpful glove. Let’s post a parcel together!',
  who: 'This is Tuppence, the post robot.',
  mat: 'Her parcel goes here, on the red doormat.',
  plan: 'First we make a plan of her journey. We make it with cards, and each card is one step.',
  still: 'See? Tuppence has not moved. That card is only the first part of the plan.',
  whole: 'Now the cards show the whole journey, all the way to the doormat.',
  go: 'The plan is ready. Press Go, and Tuppence will follow it.',
  watch: 'Look! She does the first card, then the next, until there are no more.',
  yours: 'Ta-da! You made the plan, and Tuppence did the rest!',
} as const

const DECK: readonly Card[] = ['up', 'right', 'down', 'left']
const first = (card: Card) => `Tap ${CARD_NAMES[card]} to put down the first card.`
const next = (card: Card) => `Now tap ${CARD_NAMES[card]}, to plan the next step.`

/** Every line of Pip's, whatever the map. */
export const LESSON_LINES: readonly string[] = [...Object.values(LESSON), ...DECK.flatMap(card => [first(card), next(card)])]

/** Whether this is a delivery that the words are true of: an empty plan, buttons to press, and the one red doormat. */
export const suits = ({ kind, cards, given, stops, answer, hand, stacks }: Level) =>
  kind === 'deliver' && cards === 'point' && given.length === 0 && !stops && !answer && !hand?.length && !stacks

/** How the delivery is going. */
type Going = {
  /** How many cards are down, whether she has set off, and whether she has finished. */
  readonly laid: number
  readonly off: boolean
  readonly arrived: boolean
  /** Where a square of the map is in the picture. */
  readonly spot: (x: number, y: number) => readonly [left: number, top: number] | null
}

/** The quickest cards through a level, and where they start and end. Every level has some: one made by hand is tested, and the
 * server only sends a map that it has solved. */
export function routeOf(level: Level) {
  const answer = solve(level)!
  const { start, place } = run(level, answer)
  return { answer, start, place }
}

/** Pip's steps along a route. The player presses each card, and Go. */
export function lesson({ answer, start, place }: ReturnType<typeof routeOf>, { laid, off, arrived, spot }: Going): readonly Step[] {
  const tap = (card: Card, index: number): Step => ({
    say: index === 0 ? first(card) : next(card),
    at: card,
    todo: true,
    over: laid > index,
  })
  const [one, ...others] = answer.map(tap)
  return [
    { say: LESSON.hello, at: 'island', mood: 'wave' },
    { say: LESSON.who, at: 'island', spot: () => spot(start.x, start.y) },
    { say: LESSON.mat, at: 'island', spot: () => spot(place.x, place.y) },
    { say: LESSON.plan, at: 'square 0' },
    one!,
    { say: LESSON.still, at: 'square 0' },
    ...others,
    { say: LESSON.whole, at: `square ${answer.length - 1}` },
    { say: LESSON.go, at: 'go', todo: true, over: off },
    { say: LESSON.watch, at: `square ${answer.length - 1}`, mood: 'wave', over: arrived },
    { say: LESSON.yours, at: 'island', mood: 'cheer' },
  ]
}
