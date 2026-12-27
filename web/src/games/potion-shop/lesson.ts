// What Pip the glove says while the player makes a first potion.
import type { Step } from '../../tutorial'
import { type Jug, ladle, newJug, type Order, pour, poured, type Thing, warm } from './rules'
import { asks } from './words'

export const LESSON = {
  hello: 'Hello! I am Pip, the helpful glove. Let us mix a potion!',
  sign: 'This sign says what to pour.',
  tap: 'Tap this jar to pour some in. Glug!',
  more: 'Keep pouring. I will say when there is enough.',
  line: 'Keep pouring, up to the red line.',
  next: 'That is enough. Now pour some of this one on top.',
  out: 'There is too much in here. Tap the ladle to take some out.',
  dragon: 'Now it needs to be warmer. Tap the dragon.',
  penguin: 'Now it needs to be colder. Tap the penguin.',
  stuck: 'If you are ever stuck, tap the question mark. Bramble likes to help.',
  lever: 'It is ready! Pull the lever, and stand back.',
} as const

/** What is pressed, and what is in the jug after each press. */
type Presses = { readonly at: Thing | 'ladle' | 'dragon' | 'penguin'; readonly jugs: readonly Jug[] }

/** The presses that make an order, one lot for each thing that is pressed. */
export function pressesFor(order: Order): Presses[] {
  const lots: Presses[] = []
  let jug = newJug(order)
  const until = (at: Presses['at'], enough: () => boolean, press: () => Jug) => {
    const jugs: Jug[] = []
    while (!enough()) jugs.push((jug = press()))
    if (jugs.length > 0) lots.push({ at, jugs })
  }
  for (const { thing, amount } of order.parts) {
    const has = () => poured(jug)[thing] ?? 0
    until(
      'ladle',
      () => has() <= amount,
      () => ladle(jug, order.jug),
    )
    until(
      thing,
      () => has() >= amount,
      () => pour(jug, thing, order.jug),
    )
  }
  const { stove, warmth } = order
  if (stove && warmth !== null) {
    until(
      'dragon',
      () => jug.warmth >= warmth,
      () => warm(jug, stove, 1),
    )
    until(
      'penguin',
      () => jug.warmth <= warmth,
      () => warm(jug, stove, -1),
    )
  }
  return lots
}

/** How many of those presses have been made, or null when what is in the jug is not on the way to the potion. */
export function pressed(order: Order, jug: Jug): number | null {
  const same = ({ layers, warmth }: Jug) =>
    warmth === jug.warmth &&
    layers.length === jug.layers.length &&
    layers.every(({ thing, amount }, n) => thing === jug.layers[n]!.thing && amount === jug.layers[n]!.amount)
  const at = [newJug(order), ...pressesFor(order).flatMap(({ jugs }) => jugs)].findIndex(same)
  return at < 0 ? null : at
}

/** Pip's steps through an order, for what is in the jug now. The last is over when the lever is pulled, which ends them all.
 * `sign` is where the order hangs, on the picture. */
export function lesson(order: Order, jug: Jug, sign: () => readonly [left: number, top: number] | null): readonly Step[] {
  const made = pressed(order, jug)!
  let count = 0
  let first = true
  const pours = pressesFor(order).flatMap(({ at, jugs }): Step[] => {
    const one = count + 1
    count += jugs.length
    const step = (say: string, till = count): Step => ({ say, at, todo: true, over: made >= till })
    if (at === 'ladle') return [step(LESSON.out)]
    if (at === 'dragon' || at === 'penguin') return [step(LESSON[at])]
    if (!first) return [step(LESSON.next)]
    first = false
    return [step(LESSON.tap, one), ...(jugs.length > 1 ? [step(order.guide ? LESSON.line : LESSON.more)] : [])]
  })
  return [
    { say: LESSON.hello, at: 'picture', mood: 'wave' },
    { say: LESSON.sign, at: 'picture', spot: sign },
    { say: asks(order), at: 'picture', spot: sign },
    ...pours,
    { say: LESSON.stuck, at: 'help' },
    { say: LESSON.lever, at: 'lever', todo: true, over: false },
  ]
}
