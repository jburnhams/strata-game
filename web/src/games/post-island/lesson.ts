// What Pip the glove says on the first delivery.
import { type Card, type Level, run, solve } from './rules'
import type { Step } from '../../tutorial'

export const LESSON = {
  hello: 'Hello! I am Pip, the helpful glove. Watch me post a parcel!',
  who: 'This is Tuppence, the post robot.',
  mat: 'Her parcel goes here, on the red doormat.',
  card: 'I tap a card, and Tuppence gets a step. Boop!',
  more: 'And another step. Boop!',
  go: 'Now for my favourite button. Go!',
  watch: 'Off she trots. Good luck, Tuppence!',
  yours: 'Ta-da! Parcel delivered. Now it is your turn!',
} as const

/** Whether this is a delivery that the words are true of: an empty plan, and the one red doormat. */
export const suits = ({ kind, stops, answer }: Level) => kind === 'deliver' && !stops && !answer

/** What the lesson does to the game. */
type Hands = {
  readonly add: (card: Card) => void
  readonly go: () => void
  readonly arrived: boolean
  readonly spot: (x: number, y: number) => readonly [left: number, top: number] | null
}

/** Pip's steps through this delivery. */
export function lesson(level: Level, { add, go, arrived, spot }: Hands): readonly Step[] {
  const answer = solve(level)!
  const { start, place } = run(level, answer)
  return [
    { say: LESSON.hello, at: 'island', mood: 'wave' },
    { say: LESSON.who, at: 'island', spot: () => spot(start.x, start.y) },
    { say: LESSON.mat, at: 'island', spot: () => spot(place.x, place.y) },
    ...answer.map((card, index) => ({ say: index === 0 ? LESSON.card : LESSON.more, at: card, act: () => add(card) })),
    { say: LESSON.go, at: 'go', act: go },
    { say: LESSON.watch, at: 'go', mood: 'wave', over: arrived },
    { say: LESSON.yours, at: 'island', mood: 'cheer' },
  ]
}
