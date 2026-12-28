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

/** A question about a plan that Pip brings in: every kind but none at all. */
export type Question = Exclude<NonNullable<Level['asks']>, ''>

/** What Pip says the first time each question comes up: what is new, how to work it out, and where to answer. */
const INTROS: Record<Question, readonly [hello: string, how: string, answer: string]> = {
  door: [
    'Something new! This time the plan is already made.',
    'Put your finger on Tuppence, and move it one square for each card.',
    'Where does your finger stop? Press the colour of that door.',
  ],
  works: [
    'Here is a new puzzle. Will this plan work?',
    'Follow the cards with your finger, one square for each card.',
    'Does she end on the doormat? Press yes, or no.',
  ],
  end: [
    'Now plans can go wrong in different ways!',
    'Follow the cards with your finger, and watch out for what is in the way.',
    'What will happen to her? Press the picture.',
  ],
  gap: [
    'Uh oh, a card has fallen out of this plan!',
    'Follow the cards up to the question mark. Where does she need to go next?',
    'Press the card that belongs in the gap.',
  ],
  miss: [
    'This plan visits some doors, but not all of them.',
    'Follow the cards, and remember each door she comes to.',
    'Which door gets no parcel? Press its colour.',
  ],
  card: [
    'This plan has a mistake in it. Can you spot it?',
    'Follow the cards one at a time, until something goes wrong.',
    'Press the card where it goes wrong.',
  ],
  extra: [
    'Somebody put one card too many in this plan!',
    'Follow the cards, and find the one that sends her the wrong way.',
    'Press that card to take it out.',
  ],
}

export const INTRO_LINES: readonly string[] = Object.values(INTROS).flat()

/** Pip's steps through a new question. Those answered in the plan are pointed at there, and the rest at the answers. */
export function intro(asks: Question, answered: boolean): readonly Step[] {
  const [hello, how, answer] = INTROS[asks]
  const where = asks === 'card' || asks === 'extra' ? 'cards' : 'answers'
  return [
    { say: hello, at: 'island', mood: 'wave' },
    { say: how, at: 'cards' },
    { say: answer, at: where, todo: true, over: answered },
  ]
}
