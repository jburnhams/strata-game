// Every line the shop can say, for any order there is, so that all of it is recorded before anybody hears it. Lines made only
// for the orders of one run were still being made when they were wanted, and the browser's own voice said them instead.
import { between, count, extraOf, HERE, lineFor, lookFor, more, onTop, ready, FACTS, share, sizes, unmarked, warmHelp } from './help'
import { chapterLines } from '../../chapters'
import { CHAPTERS } from './chapters'
import { LESSON } from './lesson'
import { type Order, type Scale, type Thing, THINGS } from './rules'
import { asks, CALLED, COLD, GRUMBLES, HAPPY, HOT, MIX, NAMES, phrases, SERVED, watch } from './words'

const scale = (top: number, mark: number, number: number, step: number, unit: string): Scale => ({ top, mark, number, step, unit })
/** The jugs with marks, and the thermometers, that `src/strata_game/potion_shop.py` makes orders for. */
const SCOOPS = scale(10, 1, 1, 1, 'scoops')
const JUGS = [
  SCOOPS,
  scale(10, 1, 2, 1, 'scoops'),
  scale(10, 1, 5, 1, 'scoops'),
  scale(20, 1, 5, 1, 'scoops'),
  scale(100, 10, 10, 5, 'ml'),
  scale(100, 10, 20, 5, 'ml'),
  scale(1000, 100, 100, 50, 'ml'),
  scale(1000, 100, 200, 50, 'ml'),
  scale(500, 50, 100, 25, 'ml'),
  scale(200, 10, 50, 5, 'ml'),
  scale(400, 20, 100, 10, 'ml'),
  scale(100, 5, 20, 5, 'ml'),
]
const STOVES = [scale(100, 10, 10, 5, '°C'), scale(50, 2, 10, 1, '°C'), scale(100, 5, 10, 5, '°C')]
const HALVES = [
  ...[2, 4, 6, 8, 10].map(whole => `half of ${whole} scoops`),
  ...[20, 40, 60, 80, 100, 200, 400, 600, 800, 1000].map(whole => `half of ${whole} ml`),
]
const QUARTERS = [
  ...[4, 8].map(whole => `a quarter of ${whole} scoops`),
  ...[40, 80, 100, 200, 400, 800, 1000].map(whole => `a quarter of ${whole} ml`),
]
const JUGFULS = [
  'half a jug',
  'a full jug',
  'a quarter of a jug',
  'three quarters of a jug',
  ...Object.entries({ third: 3, quarter: 4, fifth: 5 }).flatMap(([part, into]) =>
    ['a', 'two', 'three', 'four', 'five'].slice(0, into).map((count, n) => `${count} ${part}${n ? 's' : ''} of a jug`),
  ),
]

const upTo = (top: number, by: number) => Array.from({ length: top / by }, (_, n) => (n + 1) * by)
const marked = JUGS.flatMap(({ top, mark, unit }) => upTo(top, mark).map(amount => ({ amount, unit })))

const order = (parts: readonly (readonly [Thing, string])[], warmth: number | null = null): Order => ({
  id: '',
  name: '',
  customer: 'goat',
  shape: 'tall',
  jug: SCOOPS,
  start: 0,
  guide: false,
  ladle: 1,
  parts: parts.map(([thing, asked]) => ({ thing, amount: 1, asked })),
  stove: null,
  warmth,
})

/** The pieces that orders are said in. */
function pieces(): string[] {
  const amounts = [...marked.map(({ amount, unit }) => (amount === 1 ? '1 scoop' : `${amount} ${unit}`)), ...HALVES, ...QUARTERS]
  const orders = [
    ...[...amounts, ...JUGFULS].map(asked => order([['cloud', asked]])),
    ...amounts.map(asked =>
      order([
        ['cloud', '1 scoop'],
        ['echo', asked],
      ]),
    ),
    ...THINGS.flatMap(thing => [
      order([
        [thing, '1 scoop'],
        [thing, '1 scoop'],
      ]),
      order([[thing, '1 scoop']], 20),
    ]),
    ...STOVES.flatMap(({ top, mark }) => upTo(top, mark).map(warmth => order([['cloud', '1 scoop']], warmth))),
  ]
  return orders.flatMap(one => [...phrases(asks(one)), ...phrases(watch(one))])
}

/** What Bramble says to help. */
const helps = (): string[] => [
  ready.say,
  ...Object.values(FACTS),
  HERE,
  sizes(3, 1),
  sizes(5, 3),
  ...THINGS.flatMap(thing => [more(thing, true), more(thing, false), extraOf(thing)]),
  ...upTo(8, 1).map(unmarked),
  ...[scale(8, 2, 0, 1, ''), scale(6, 2, 0, 1, ''), scale(10, 2, 0, 1, '')].flatMap(jug =>
    upTo(jug.top, jug.mark).map(value => lineFor(jug, value)),
  ),
  ...HALVES.map(share),
  ...QUARTERS.map(share),
  ...marked.map(({ amount, unit }) => onTop(amount, unit)),
  ...JUGS.flatMap(jug => [
    ...upTo(jug.top, jug.step).map(value => count(jug, value)),
    ...upTo(jug.top, jug.step).map(value => lookFor(jug, value, 'jug')),
    ...upTo(jug.top, jug.number).map(near => between(jug, near - jug.number)),
  ]),
  ...STOVES.flatMap(stove =>
    upTo(stove.top, stove.mark).flatMap(warmth =>
      [1, 2, 3].flatMap(stage => [true, false].map(cold => warmHelp(stove, warmth, cold, stage).say)),
    ),
  ),
]

const once = (lines: readonly string[]) => [...new Set(lines)]

/** Lines said whole. */
export const LINES: readonly string[] = once([
  ...Object.values(NAMES),
  ...Object.values(CALLED),
  ...Object.values(LESSON),
  SERVED,
  MIX,
  'Just mix',
  ...chapterLines(CHAPTERS),
  ...HAPPY,
  ...COLD,
  ...HOT,
  ...Object.values(GRUMBLES).flatMap(({ little, much }) => [...little, ...much]),
  ...helps(),
])
/** Pieces said one after another. */
export const PARTS: readonly string[] = once(pieces())
