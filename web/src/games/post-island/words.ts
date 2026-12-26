// Everything the game says, on the screen and aloud.
import type { Level, Run, Solid } from './rules'
import { type DoorMark, DOORS } from './scene'

export const ASK: Record<Level['kind'], string> = {
  deliver: 'Lay out the cards that take Tuppence to the red doormat, then press Go.',
  fix: 'Somebody muddled this plan. Can you mend it?',
  predict: 'The plan is ready. Which door will Tuppence stop at?',
}

const DELIVERED = 'Delivered!'
const SHORT = 'The cards ran out, and she is not on the red doormat yet.'
const SPLASH = 'Splash! She went in the water.'
const REMINDER = 'The parcel goes to the red doormat.'
const BUMPED: Record<Solid, string> = {
  T: 'A tree was in the way.',
  H: 'A house was in the way.',
  L: 'A log was in the way.',
  X: 'The gate was shut.',
  edge: 'She fell off the edge of the island.',
}

/** What happened, and after a miss, what was in the way and where the parcel goes. */
export function ending({ end, moves }: Run): string {
  if (end === 'delivered') return DELIVERED
  if (end === 'stopped short') return SHORT
  return `${end === 'splash' ? SPLASH : `Bump! ${BUMPED[moves.at(-1)!.hit!]}`} ${REMINDER}`
}

const door = (mark: string) => `${DOORS[mark as DoorMark].toLowerCase()} door`

/** What is said about a door that was guessed. */
export const guessed = (guess: string | null, answer: string) =>
  guess === answer ? `Yes, the ${door(answer)}!` : `She stopped at the ${door(answer)}. Rewind and watch.`

/** Every line the game says, so each has its clip. */
export const LINES: readonly string[] = [
  ...Object.values(ASK),
  DELIVERED,
  SHORT,
  `${SPLASH} ${REMINDER}`,
  ...Object.values(BUMPED).map(what => `Bump! ${what} ${REMINDER}`),
  ...Object.keys(DOORS).flatMap(mark => [guessed(mark, mark), guessed(null, mark)]),
]
