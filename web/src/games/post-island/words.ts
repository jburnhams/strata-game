// Everything the game says, on the screen and aloud.
import type { Card, Level, Run, Solid } from './rules'
import { type DoorMark, DOORS } from './scene'

const colour = (mark: string) => DOORS[mark as DoorMark].toLowerCase()
const door = (mark: string) => `${colour(mark)} door`

/** The colour of the one door for the parcel: red when there is no other. */
const home = (answer?: string) => colour(answer || 'A')

const DELIVER = 'Lay out the cards that take Tuppence to the red doormat, then press Go.'
const FIX = 'There is a mistake in this plan. Press Go to see what goes wrong. Then change the cards until it works.'
const deliverTo = (to: string) => `The parcel is for the ${door(to)}. Lay out the cards that take Tuppence there, then press Go.`
const fixTo = (to: string) =>
  `This plan should go to the ${door(to)}, but there is a mistake in it. Press Go to see what goes wrong. Then change the cards until it works.`
const PREDICT = 'Follow the cards with your finger. Which door will Tuppence stop at? Press its colour.'
const DELIVER_ALL = 'There is a parcel for every coloured doormat. Visit them all, in any order you like, then press Go.'
const inOrder = (stops: readonly string[]) =>
  `Take the parcels in this order: first the ${stops.map(door).join(', then the ')}. Lay out the cards, then press Go.`

const squaresFor = (squares: number, all: boolean) =>
  all
    ? `You only have ${squares} squares for cards. Every coloured doormat gets a parcel. Find the quickest way round, then press Go.`
    : `You only have ${squares} squares for cards. Find the quickest way to the red doormat, then press Go.`

/** What to do. */
export function ask({ kind, stops, in_order, squares, answer }: Level): string {
  if (kind === 'fix') return answer ? fixTo(answer) : FIX
  if (kind === 'predict') return PREDICT
  if (squares) return squaresFor(squares, Boolean(stops))
  if (!stops) return answer ? deliverTo(answer) : DELIVER
  return in_order ? inOrder(stops.split('')) : DELIVER_ALL
}

const DELIVERED = 'Delivered!'
const DELIVERED_ALL = 'Every parcel delivered!'
const short = (to: string) => `The cards ran out, and she is not on the ${to} doormat yet.`
const wrongDoor = (went: string, to: string) => `That is the ${door(went)}. The parcel is for the ${door(to)}.`
const SHORT_ALL = 'The cards ran out, and there are still parcels to deliver.'
const FULL = 'That way needs more squares than you have. Look for a quicker way.'
const PAST = 'Every parcel is delivered, but she walked on. Stop on the last doormat.'
const SPLASH = 'Splash! She went in the water.'
const reminder = (to: string) => `The parcel goes to the ${to} doormat.`
const REMINDERS = {
  all: 'Every coloured doormat gets a parcel.',
  order: 'Remember which door comes first.',
}
const BUMPED: Record<Solid, string> = {
  T: 'A tree was in the way.',
  H: 'A house was in the way.',
  L: 'A log was in the way.',
  X: 'The gate was shut.',
  edge: 'She fell off the edge of the island.',
}
const tooSoon = (went: string, due: string) => `Not the ${door(went)} yet! The ${door(due)} comes first.`

/** What happened, and after a miss, what was in the way and where the parcel goes. */
export function ending({ stops, in_order, squares, answer }: Level, { end, moves, mat, place }: Run): string {
  if (end === 'delivered') return stops ? DELIVERED_ALL : DELIVERED
  if (end === 'too soon') return tooSoon(mat, stops![place.got.length]!)
  if (end === 'stopped short') {
    if (answer && mat in DOORS) return wrongDoor(mat, answer)
    if (moves.length === squares) return FULL
    if (!stops) return short(home(answer))
    return place.got.length === stops.length ? PAST : SHORT_ALL
  }
  const target = stops ? REMINDERS[in_order ? 'order' : 'all'] : reminder(home(answer))
  return `${end === 'splash' ? SPLASH : `Bump! ${BUMPED[moves.at(-1)!.hit!]}`} ${target}`
}

/** What is said about a door that was guessed. */
export const guessed = (guess: string | null, answer: string) =>
  guess === answer ? `Yes, the ${door(answer)}!` : `She stopped at the ${door(answer)}. Rewind and watch.`

export const CARD_NAMES: Record<Card, string> = {
  up: 'Up',
  right: 'Right',
  down: 'Down',
  left: 'Left',
  forward: 'Forward',
  turn_left: 'Turn left',
  turn_right: 'Turn right',
  jump: 'Jump',
}

/** The other buttons on the screen. */
const BUTTONS =
  'Go,Go again,Next card,Empty square,Earlier,Later,Take off,Back,Next,Games,Starters,Postbag,Easier,Harder,New set,Next level,Save it again'.split(
    ',',
  )

/** Every way to pick doors one after another, from two to three of them. */
const MARKS = Object.keys(DOORS)
const pairs = MARKS.flatMap(a => MARKS.filter(b => b !== a).map(b => [a, b] as const))
const threes = pairs.flatMap(two => MARKS.filter(c => !two.includes(c)).map(c => [...two, c] as const))

/** Every line the game says, so each has its clip. */
export const LINES: readonly string[] = [
  DELIVER,
  FIX,
  PREDICT,
  DELIVER_ALL,
  DELIVERED,
  DELIVERED_ALL,
  ...[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap(squares => [squaresFor(squares, false), squaresFor(squares, true)]),
  FULL,
  ...MARKS.flatMap(mark => [deliverTo(mark), fixTo(mark), short(colour(mark))]),
  ...pairs.map(([went, to]) => wrongDoor(went, to)),
  SHORT_ALL,
  PAST,
  ...[...pairs, ...threes].map(inOrder),
  ...pairs.map(([went, due]) => tooSoon(went, due)),
  ...[...Object.values(REMINDERS), ...MARKS.map(mark => reminder(colour(mark)))].flatMap(target => [
    `${SPLASH} ${target}`,
    ...Object.values(BUMPED).map(what => `Bump! ${what} ${target}`),
  ]),
  ...MARKS.flatMap(mark => [guessed(mark, mark), guessed(null, mark)]),
  ...Object.values(CARD_NAMES),
  ...Object.values(DOORS),
  ...BUTTONS,
]
