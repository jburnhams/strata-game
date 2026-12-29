// What is said and shown. Every sentence is a clip of its own, so that a line is joined from a few of them.
import type { Fault, Order, Tin } from './rules'
import { rows } from './rules'

const mice = (n: number) => `${n} ${n === 1 ? 'mouse' : 'mice'}`

export const BEGUN = 'Batch has started this one.'
export const BOXED = 'It has to fit in this box.'
export const asks = (order: Order) => {
  if (order.kind === 'finish') return `${BEGUN} ${forMice(order.mice)}`
  return order.box_wide ? `${forMice(order.mice)} ${BOXED}` : forMice(order.mice)
}
export const forMice = (n: number) => `Cake for ${mice(n)}, please!`

export const inARow = (n: number) => `${n} in a row.`
export const rowsOf = (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}.`
export const total = (n: number) => `That makes ${n}.`
export const counted = (order: Order, tin: Tin) => `${inARow(tin.wide)} ${rowsOf(rows(order, tin))} ${total(tin.wide * rows(order, tin))}`

export const RIGHT = ['Not a crumb over. Lovely.', 'One each. Lovely.', 'Just right!'] as const
export const WRONG: Record<Fault, string> = {
  short: 'Some mice have none.',
  'far short': 'So many mice, and so little cake!',
  over: 'The goat will have the rest.',
  'far over': 'That is far too much cake!',
  'wont fit': 'It will not go in the box. Tap the tin to turn it round.',
}

export const NAMES = {
  wider: 'longer rows',
  narrower: 'shorter rows',
  more: 'one more row',
  fewer: 'one row less',
  handle: 'the big handle',
  tin: 'turn the tin round',
  batch: 'Batch',
} as const

/** A line in its sentences, each of which has its own clip. */
export const phrases = (text: string) => text.split(/(?<=[.!?])\s+/)
