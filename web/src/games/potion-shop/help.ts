// What Bramble the toad does for somebody who is stuck: a word, then a mark to look at, then a line to stop at. The last of
// all, pouring it, is in PotionShopView.tsx. It says what to do with the potion, and never that somebody was wrong.
import { type Jug, judge, type Order, poured, type Scale, slip, type Thing, total } from './rules'
import { spoken } from './words'

/** Drawn on a scale: marks that glow, spaces lit between two values, and a line to stop at. */
export type Hint = { readonly glow?: readonly number[]; readonly spaces?: readonly [number, number]; readonly line?: number }
export type Help = { readonly say: string; readonly on: 'jug' | 'stove'; readonly hint: Hint }

/** The numbers and marks to count through: from the last printed number that is not past it. */
export function countTo(scale: Scale, value: number): number[] {
  const from = Math.floor((value - 1) / scale.number) * scale.number
  const counted: number[] = []
  // Counted in whole numbers when it is on one, since every mark on the way would be a long list.
  const by = value % scale.number === 0 ? scale.number : scale.mark
  for (let at = by === scale.number ? by : Math.max(from, by); at <= value; at += by) counted.push(at)
  return counted
}

export function count(scale: Scale, value: number): string {
  const way = countTo(scale, value)
  if (way.length === 0) return 'Stop at the line.' // it is below the first mark
  return way.length > 1 ? `Count up: ${way.join(', ')}. Stop at the line.` : `The first mark is ${way[0]}. Stop at the line.`
}

export function unmarked(eighths: number): string {
  if (eighths === 8) return 'Fill it right to the top.'
  if (eighths === 4) return 'Half full has as much potion as empty space.'
  return eighths === 2 ? 'Find half way up. Then half of that.' : 'Find half way up. Then half of what is left above it.'
}

/** Where the top has to come to for this much of it, with everything else that is in: poured on top, or taken down to. */
function stopFor(jug: Jug, thing: Thing, amount: number): number {
  const over = (poured(jug)[thing] ?? 0) - amount
  if (over <= 0) return total(jug) - over
  let [height, still] = [0, amount]
  for (const layer of jug.layers) {
    const stays = layer.thing === thing ? Math.min(still, layer.amount) : layer.amount
    height += stays
    if (stays < layer.amount) break
    if (layer.thing === thing) still -= stays
  }
  return height
}

const scoopsOf = (amount: number, unit: string) => (amount === 1 && unit === 'scoops' ? '1 scoop' : `${amount} ${spoken(unit)}`)

/** The help for what is in the jug now. Stage 1 is a word, 2 says where to look, and 3 leaves a line. */
export function helpFor(order: Order, jug: Jug, stage: number): Help {
  const wrong = judge(order, jug)
  const extra = jug.layers.find(({ thing }) => wrong[thing] === 'not asked for')
  if (extra) return { say: extraOf(extra.thing), on: 'jug', hint: {} }
  // What is too much comes out first, so that the line for what is still to go in is never past the top.
  const next = order.parts.find(({ thing }) => wrong[thing] === 'too much') ?? order.parts.find(({ thing }) => wrong[thing])
  if (!next) return order.stove && wrong.warmth ? warmHelp(order.stove, order.warmth!, wrong.warmth === 'too cold', stage) : ready
  const { thing, amount, asked } = next
  if (stage <= 1) return { say: more(thing, wrong[thing] === 'too little'), on: 'jug', hint: {} }
  const stop = stopFor(jug, thing, amount)
  const { jug: scale } = order
  if (stage === 2) {
    const why = slip(order, jug)
    if (why === 'poured up to it') {
      const [first] = order.parts // and as much again of the second is missing
      return {
        say: onTop(first!.amount, scale.unit),
        on: 'jug',
        hint: { line: first!.amount },
      }
    }
    if (why === 'poured the whole') {
      return { say: share(asked), on: 'jug', hint: {} }
    }
    if (why === 'miscounted the marks') {
      const below = Math.floor(amount / scale.number) * scale.number
      return {
        say: between(scale, below),
        on: 'jug',
        hint: { spaces: [below, below + scale.number] },
      }
    }
    // A jar and a ladle of different sizes: what each does is the thing to know.
    if (order.ladle !== scale.step) return { say: sizes(scale.step, order.ladle), on: 'jug', hint: { glow: around(scale, stop) } }
    if (marked(scale)) return { say: lineFor(stop, scale), on: 'jug', hint: { glow: [stop] } }
    if (!scale.number) return { say: unmarked(stop), on: 'jug', hint: {} }
    return { say: lookFor(scale, stop, 'jug'), on: 'jug', hint: { glow: around(scale, stop) } }
  }
  if (!scale.number) return { say: HERE, on: 'jug', hint: { line: stop } }
  return { say: count(scale, stop), on: 'jug', hint: { line: stop } }
}

/** A jug with lines and no numbers: one at each quarter. */
export const marked = ({ number, mark, top }: Scale) => !number && mark < top

const ORDINALS = ['first', 'second', 'third', 'fourth']

/** Which line to look for, on such a jug: eighths of one cut in quarters, or else one of its thirds or fifths. */
export function lineFor(value: number, { top, mark }: Pick<Scale, 'top' | 'mark'> = { top: 8, mark: 2 }): string {
  if (value === top) return 'Fill it right to the top.'
  if (top !== 8) return `Look for the ${ORDINALS[value / mark - 1]} line from the bottom.`
  if (value === 4) return 'Look for the long line in the middle. That is half.'
  if (value === 2) return 'Look for the first line. That is a quarter.'
  return value === 6 ? 'Look for the third line. That is three quarters.' : unmarked(value)
}

const nearest = (scale: Scale, value: number) => Math.max(scale.number, Math.round(value / scale.number) * scale.number)
const halfWay = (scale: Scale, value: number) => (value % scale.number) * 2 === scale.number

/** The printed numbers that lead to a value: its own, the two it is half way between, or the nearest. */
function around(scale: Scale, value: number): number[] {
  if (!halfWay(scale, value)) return [nearest(scale, value)]
  const below = value - scale.number / 2
  return below ? [below, below + scale.number] : [scale.number]
}

export function lookFor(scale: Scale, value: number, on: 'jug' | 'thermometer'): string {
  if (value % scale.number === 0) return `Look for ${value} on the ${on}.`
  if (!halfWay(scale, value)) return `It is close to ${nearest(scale, value)} on the ${on}.`
  const [first, second] = around(scale, value)
  return second ? `It is half way between ${first} and ${second} on the ${on}.` : `It is half way up to ${first} on the ${on}.`
}
/** For stopping at the second number, with the first thing in already: what is missing is as much as was in. */
export const onTop = (amount: number, unit: string) =>
  `There ${amount === 1 ? 'was' : 'were'} ${scoopsOf(amount, unit)} in already. Pour ${scoopsOf(amount, unit)} more on top.`
export const share = (asked: string) =>
  `That is all ${/of (\d+)/.exec(asked)![1]}. Now share it into ${asked.startsWith('half') ? 'two' : 'four'}.`
export const between = ({ number, mark }: Scale, below: number) =>
  `From ${below} to ${below + number} there are ${number / mark} spaces. So each space is ${mark}.`
export const extraOf = (thing: Thing) => `Nobody asked for ${thing}. Take it out with the ladle.`

/** What Bramble adds to an order on an early jug: what so much of it comes to, or is the same as. */
export const FACTS: Readonly<Record<string, string>> = {
  'a quarter of a jug': 'One quarter is half of a half.',
  'half a jug': 'A half is the same as two quarters.',
  'two quarters of a jug': 'Two quarters is the same as a half.',
  'three quarters of a jug': 'Three quarters is a half and one more quarter.',
  'four quarters of a jug': 'Four quarters make one whole jug.',
  'a full jug': 'Two halves make one whole jug.',
  'a third of a jug': 'Three thirds make a whole. This is one of them.',
  'two thirds of a jug': 'Two thirds leaves one third empty.',
  'three thirds of a jug': 'Three thirds make one whole jug.',
  'a fifth of a jug': 'Five fifths make a whole. This is one of them.',
  'two fifths of a jug': 'Two fifths is one fifth and one more.',
  'three fifths of a jug': 'Three fifths leaves two fifths empty.',
  'four fifths of a jug': 'Four fifths leaves one fifth empty.',
  'five fifths of a jug': 'Five fifths make one whole jug.',
}

/** Said with the order on a jug that has lines and no numbers, which is where fractions are being learnt. */
export const factsFor = (order: Order) => (marked(order.jug) ? order.parts.flatMap(({ asked }) => FACTS[asked] ?? []).join(' ') : '')

export const sizes = (tap: number, ladle: number) => `One tap pours ${tap}. The ladle takes ${ladle}.`

export const ready: Help = { say: 'That looks right to me. Pull the lever.', on: 'jug', hint: {} }
export const HERE = 'Here is a line. Stop there.'
export const more = (thing: Thing, little: boolean) =>
  little ? `It needs more ${thing}.` : `That is too much ${thing}. Take some out with the ladle.`

export function warmHelp(scale: Scale, warmth: number, cold: boolean, stage: number): Help {
  if (stage <= 1) {
    return { say: cold ? 'It is too cold. Poke the dragon.' : 'It is too hot. Poke the penguin.', on: 'stove', hint: {} }
  }
  if (stage === 2) return { say: lookFor(scale, warmth, 'thermometer'), on: 'stove', hint: { glow: around(scale, warmth) } }
  return { say: count(scale, warmth), on: 'stove', hint: { line: warmth } }
}

/** Where the top of the potion stands, for somebody who cannot see it: against the marks, never the amount itself. */
export function reads(scale: Scale, value: number, what = 'The potion'): string {
  if (value === 0) return `${what} is at the bottom.`
  if (value === scale.top) return `${what} is at the top.`
  if (marked(scale) && value % scale.mark === 0 && value !== scale.top / 2)
    return `${what} is at the ${ORDINALS[value / scale.mark - 1]} line.`
  if (!scale.number) return `${what} is ${value === scale.top / 2 ? '' : value < scale.top / 2 ? 'below ' : 'above '}half way up.`
  const below = Math.floor(value / scale.number) * scale.number
  const marks = (value - below) / scale.mark
  if (marks === 0) return `${what} is at ${below}.`
  const above = `above ${below}`
  if (marks < 1) return `${what} is less than a mark ${above}.`
  return `${what} is ${Math.floor(marks)}${marks % 1 ? ' and a half' : ''} ${marks === 1 ? 'mark' : 'marks'} ${above}.`
}
