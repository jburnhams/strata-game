// Everything the game says, on the screen and aloud.
import { has, type Hazard, HAZARDS, ITEMS, type Level, type Run, type Solid, timesOf } from './rules'
import { chapterLines } from '../../chapters/words'
import { CHAPTERS } from './chapters'
import { CARD_NAMES } from './cards'
import { INTRO_LINES, LESSON_LINES } from './lesson'
import { type Guessable, type Outcome, outcomeOf } from './reading'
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
// About a plan to read.
const FOLLOW = 'Follow the cards with your finger.'
const PREDICT = `${FOLLOW} Which door will Tuppence stop at? Press its colour.`
const worksFor = (to: string) => `${FOLLOW} Will Tuppence get to the ${to} doormat? Press Yes or No.`
const HAPPENS = `${FOLLOW} What will happen to Tuppence? Press your answer.`
const TROUBLE = 'This plan goes wrong on the way. Press the card where it happens.'
const MISSED = `${FOLLOW} One door gets no parcel. Press its colour.`
const EXTRA = 'This plan has one card too many. Press the card to take out, to make it work.'
const gapTo = (where: string) => `One card is missing. Press the card that takes ${where}.`
const GAP_ALL = gapTo('a parcel to every coloured doormat')
const gapFor = (to: string) => gapTo(`Tuppence to the ${to} doormat`)
/** The question about the plan. */
const question = ({ asks, answer, stops }: Level) =>
  ({
    works: worksFor(home(answer)),
    end: HAPPENS,
    card: TROUBLE,
    miss: MISSED,
    extra: EXTRA,
    door: PREDICT,
    gap: stops ? GAP_ALL : gapFor(home(answer)),
  })[asks as Exclude<Level['asks'], '' | undefined>]
/** The answers, on their buttons. */
export const YES_NO = ['Yes', 'No'] as const
export const OUTCOME_NAMES: Record<Guessable, string> = {
  there: 'She gets there',
  short: 'The cards run out',
  splash: 'Splash!',
  bump: 'Bump!',
  caught: 'Caught!',
}
const DELIVER_ALL = 'There is a parcel for every coloured doormat. Visit them all, in any order you like, then press Go.'
const inOrder = (stops: readonly string[]) =>
  `Take the parcels in this order: first the ${stops.map(door).join(', then the ')}. Lay out the cards, then press Go.`

const squaresFor = (squares: number, all: boolean) =>
  all
    ? `You only have ${squares} squares for cards. Every coloured doormat gets a parcel. Find the quickest way round, then press Go.`
    : `You only have ${squares} squares for cards. Find the quickest way to the red doormat, then press Go.`

// With a hand of cards.
const dealt = (useAll: boolean, all: boolean) => {
  const where = all ? 'take a parcel to every coloured doormat' : 'take Tuppence to the red doormat'
  return useAll
    ? `Play every card in your hand to ${where}. Then press Go.`
    : `You have more cards than you need. Pick the ones that ${where}, then press Go.`
}
/** What the clever cards do, when there are any. */
const LOOPY = ['The purple card does the next card again and again.', 'The purple card does the next two cards, over and over.'] as const
const ON = [
  'The purple card keeps on doing the next card, until something is in the way.',
  'The purple card keeps on doing the next two cards, until something is in the way.',
] as const
const LOOK_AHEAD = 'The orange card looks ahead. Water or a log? Do the next card. If not, the one after.'
/** What is said of them, before what to do. An if comes in loops that have been met already, so only it is new. */
function clever({ hand = [], given, body = 1 }: Level): string {
  const cards = [...hand, ...given]
  if (cards.includes('if_low')) return `${LOOK_AHEAD} `
  if (cards.includes('until')) return `${ON[body - 1]} `
  return cards.some(card => timesOf(card)) ? `${LOOPY[body - 1]} ` : ''
}
/** Said for pressing Go with cards still in a hand that has to be played. */
export const NOT_YET = 'Not yet! Play every card in your hand first.'

const NAMES: Record<Hazard, string> = { R: 'dragon', F: 'fire', P: 'hole', M: 'slime' }
const THINGS: Record<Hazard, readonly [name: string, use: string]> = {
  R: ['feather', 'tickle the dragon'],
  F: ['bucket', 'put out the fire'],
  P: ['plank', 'cover the hole'],
  M: ['mop', 'clean up the slime'],
}
const THEN = 'take the parcel to the red doormat.'
const fetch = (kinds: readonly Hazard[]) =>
  `Fetch the ${kinds.map(kind => `${THINGS[kind][0]} to ${THINGS[kind][1]}`).join(' and the ')}. Then ${THEN}`
const avoid = (kind?: Hazard) => `Keep away from ${kind ? `the ${NAMES[kind]}` : 'anything nasty'}, and ${THEN}`

// Said before what to do, when the cards are not what they were.
const BOTH = 'There are new cards. Forward goes the way Tuppence is looking. The turn cards turn her on the spot.'
const HERS = 'These cards are from where Tuppence is looking. Follow the arrow on the ground.'
const ONE_WAY = {
  turn_right: 'She can only turn left! How can she end up facing right?',
  turn_left: 'She can only turn right! How can she end up facing left?',
} as Record<string, string>

/** What is different about the cards, if anything is. */
function cardsAre({ cards, compass, lacks }: Level): string {
  if (lacks) return `${ONE_WAY[lacks]} `
  if (!compass) return ''
  return `${cards === 'both' ? BOTH : HERS} `
}

/** What to do about the hazards, if there are any. */
function warn(level: Level): string | null {
  const kinds = HAZARDS.filter(kind => has(level, kind))
  const fetched = kinds.filter(kind => has(level, ITEMS[kind]))
  if (fetched.length > 0) return fetch(fetched)
  if (kinds.length === 0) return null
  return avoid(kinds.length === 1 ? kinds[0] : undefined)
}

/** What to do. */
export function ask(level: Level): string {
  const { kind, stops, in_order, squares, answer } = level
  if (kind === 'fix') return answer ? fixTo(answer) : FIX
  const first = clever(level)
  if (kind === 'predict') return first + question(level)
  // With cards to spare there may be something that matters more to say.
  const matters = in_order || answer || warn(level) || cardsAre(level)
  if (level.hand?.length && (level.use_all || !matters)) return first + dealt(level.use_all === true, Boolean(stops))
  if (squares) return squaresFor(squares, Boolean(stops))
  if (!stops) return answer ? deliverTo(answer) : (warn(level) ?? cardsAre(level) + DELIVER)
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
const CAUGHT: Record<Hazard, string> = {
  R: 'The dragon got her!',
  F: 'Ouch, that is hot!',
  P: 'She fell down the hole!',
  M: 'She is stuck in the slime!',
}
const caught = (kind: Hazard, fetched: boolean) =>
  `${CAUGHT[kind]} ${fetched ? `Fetch the ${THINGS[kind][0]} first.` : 'Find a way round.'}`
const tooSoon = (went: string, due: string) => `Not the ${door(went)} yet! The ${door(due)} comes first.`

/** What happened, and after a miss, what was in the way and where the parcel goes. */
export function ending(level: Level, { end, moves, mat, place }: Run): string {
  const { stops, in_order, squares, answer } = level
  if (end === 'delivered') return stops ? DELIVERED_ALL : DELIVERED
  if (end === 'caught') return caught(mat as Hazard, has(level, ITEMS[mat as Hazard]))
  if (end === 'too soon') return tooSoon(mat, stops![place.got.length]!)
  if (end === 'stopped short') {
    // Where there are several doors to visit, `answer` is the one left out, which is no place for a parcel.
    if (answer && !stops && mat in DOORS) return wrongDoor(mat, answer)
    if (moves.length === squares) return FULL
    if (!stops) return short(home(answer))
    return place.got.length === stops.length ? PAST : SHORT_ALL
  }
  const target = stops ? REMINDERS[in_order ? 'order' : 'all'] : reminder(home(answer))
  return `${end === 'splash' ? SPLASH : `Bump! ${BUMPED[moves.at(-1)!.hit!]}`} ${target}`
}

const RIGHT = 'You read it right!'
const WRONG = 'Not this time.'
const FILLED = 'That is the missing card! Delivered!'
const TAKEN_OUT = 'You took out the right card! Delivered!'
const HAPPENED: Record<Outcome | 'elsewhere', string> = {
  there: 'She gets there.',
  short: 'The cards run out before she gets there.',
  elsewhere: 'She stops at another door.',
  splash: 'She goes in the water.',
  bump: 'Something is in the way.',
  caught: 'Something nasty gets her.',
  edge: 'She falls off the island.',
}
const wrongAt = (square: number) => `It goes wrong at card ${square + 1}.`
const stoppedAt = (right: boolean, mark: string) => (right ? `Yes, the ${door(mark)}!` : `She stopped at the ${door(mark)}.`)
const leftOut = (right: boolean, mark: string) =>
  right ? `Yes, there is no parcel for the ${door(mark)}!` : `The ${door(mark)} gets no parcel.`

/** What is said once a plan that was read has been played. */
export function guessed(level: Level, right: boolean, run: Run): string {
  const { asks, answer = '' } = level
  if (asks === 'gap') return right ? FILLED : ending(level, run)
  if (asks === 'extra') return right ? TAKEN_OUT : ending(level, run)
  if (asks === 'miss') return leftOut(right, answer)
  if (asks === 'door') return stoppedAt(right, answer)
  const outcome = outcomeOf(run)
  const what =
    asks === 'card' ? wrongAt(run.moves.at(-1)!.at) : HAPPENED[outcome === 'short' && answer && run.mat in DOORS ? 'elsewhere' : outcome]
  return `${right ? RIGHT : WRONG} ${what}`
}

/** The other buttons on the screen. */
const BUTTONS = 'Go,Go again,Next card,Empty square,Earlier,Later,Take off,Save it again,Show me'.split(',')

/** Every way to pick doors one after another, from two to three of them. */
const MARKS = Object.keys(DOORS)
const pairs = MARKS.flatMap(a => MARKS.filter(b => b !== a).map(b => [a, b] as const))
const threes = pairs.flatMap(two => MARKS.filter(c => !two.includes(c)).map(c => [...two, c] as const))

/** Every line the game says, so each has its clip. */
export const LINES: readonly string[] = [
  DELIVER,
  FIX,
  PREDICT,
  HAPPENS,
  TROUBLE,
  MISSED,
  GAP_ALL,
  FILLED,
  EXTRA,
  TAKEN_OUT,
  ...INTRO_LINES,
  ...YES_NO,
  ...Object.values(OUTCOME_NAMES),
  DELIVER_ALL,
  DELIVERED,
  DELIVERED_ALL,
  ...[3, 4, 5, 6, 7, 8, 9, 10, 11, 12].flatMap(squares => [squaresFor(squares, false), squaresFor(squares, true)]),
  ...[BOTH, HERS, ...Object.values(ONE_WAY)].map(first => `${first} ${DELIVER}`),
  ...[true, false].flatMap(useAll => [dealt(useAll, true), dealt(useAll, false)]),
  ...[...LOOPY, ...ON, LOOK_AHEAD].flatMap(first =>
    [
      PREDICT,
      HAPPENS,
      TROUBLE,
      MISSED,
      GAP_ALL,
      EXTRA,
      gapFor(home()),
      worksFor(home()),
      ...[true, false].flatMap(useAll => [dealt(useAll, true), dealt(useAll, false)]),
    ].map(then => `${first} ${then}`),
  ),
  NOT_YET,
  FULL,
  avoid(),
  ...HAZARDS.flatMap(kind => [avoid(kind), fetch([kind]), caught(kind, true), caught(kind, false)]),
  ...HAZARDS.flatMap((kind, at) => HAZARDS.slice(at + 1).map(next => fetch([kind, next]))),
  ...MARKS.flatMap(mark => [deliverTo(mark), fixTo(mark), worksFor(colour(mark)), gapFor(colour(mark)), short(colour(mark))]),
  ...pairs.map(([went, to]) => wrongDoor(went, to)),
  SHORT_ALL,
  PAST,
  ...[...pairs, ...threes].map(inOrder),
  ...pairs.map(([went, due]) => tooSoon(went, due)),
  ...[...Object.values(REMINDERS), ...MARKS.map(mark => reminder(colour(mark)))].flatMap(target => [
    `${SPLASH} ${target}`,
    ...Object.values(BUMPED).map(what => `Bump! ${what} ${target}`),
  ]),
  ...[true, false].flatMap(right => [
    ...MARKS.flatMap(mark => [stoppedAt(right, mark), leftOut(right, mark)]),
    ...[...Object.values(HAPPENED), ...Array.from({ length: 12 }, (_, square) => wrongAt(square))].map(
      what => `${right ? RIGHT : WRONG} ${what}`,
    ),
  ]),
  ...LESSON_LINES,
  ...chapterLines(CHAPTERS),
  ...Object.values(CARD_NAMES),
  ...Object.values(DOORS),
  ...BUTTONS,
]
