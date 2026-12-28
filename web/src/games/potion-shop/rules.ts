// Potion Shop's rules, with no graphics: a jug to fill, and what is wrong with it when it is served. The orders and the same
// rules are in src/strata_game/potion_shop.py; tests hold the two to the same answers.
import type { Schema } from '../../api'

export type Order = Schema<'Order'>
export type Scale = Schema<'Scale'>
export type Thing = Order['parts'][number]['thing']
export type Fault = 'too little' | 'too much' | 'not asked for' | 'too cold' | 'too hot'
export type Slip = 'poured up to it' | 'poured the whole' | 'miscounted the marks'

export const THINGS: readonly Thing[] = ['giggles', 'moonlight', 'wobble', 'thunder', 'rainbow', 'cloud', 'feathers', 'echo']
/** What the thermometer says before the dragon is woken. */
export const SHOP_WARMTH = 10

/** What is in the jug, from the bottom. */
export type Layer = { readonly thing: Thing; readonly amount: number }
export type Jug = { readonly layers: readonly Layer[]; readonly warmth: number }

/** Where the potion's top is after each part, poured in the order asked. */
export function stops(order: Order): number[] {
  let sum = 0
  return order.parts.map(({ amount }) => (sum += amount))
}

export const newJug = (order: Order): Jug => ({
  layers: order.start ? [{ thing: order.parts[0]!.thing, amount: order.start }] : [],
  warmth: SHOP_WARMTH,
})

export const total = (jug: Jug) => jug.layers.reduce((sum, { amount }) => sum + amount, 0)

/** How much of each thing is in, wherever it lies. */
export function poured(jug: Jug): Partial<Record<Thing, number>> {
  const found: Partial<Record<Thing, number>> = {}
  for (const { thing, amount } of jug.layers) found[thing] = (found[thing] ?? 0) + amount
  return found
}

/** One tap of a jar. A full jug takes no more: the rest slops over. */
export function pour(jug: Jug, thing: Thing, scale: Scale): Jug {
  const amount = Math.min(scale.step, scale.top - total(jug))
  if (amount <= 0) return jug
  const top = jug.layers.at(-1)
  const layers =
    top && top.thing === thing ? jug.layers.with(-1, { thing, amount: top.amount + amount }) : [...jug.layers, { thing, amount }]
  return { ...jug, layers }
}

/** One tap of the ladle takes some off the top: as much as a tap pours, unless the order's ladle is another size. */
export function ladle(jug: Jug, scale: Scale, by = scale.step): Jug {
  const top = jug.layers.at(-1)
  if (!top) return jug
  const left = top.amount - by
  return { ...jug, layers: left > 0 ? jug.layers.with(-1, { ...top, amount: left }) : jug.layers.slice(0, -1) }
}

export function warm(jug: Jug, stove: Scale, by: 1 | -1): Jug {
  return { ...jug, warmth: Math.min(stove.top, Math.max(0, jug.warmth + by * stove.step)) }
}

/** What is wrong with what was served: nothing at all when it is right. */
export function judge(order: Order, jug: Jug): Partial<Record<Thing | 'warmth', Fault>> {
  const wrong: Partial<Record<Thing | 'warmth', Fault>> = {}
  const have = poured(jug)
  for (const { thing, amount } of order.parts) {
    const got = have[thing] ?? 0
    if (got !== amount) wrong[thing] = got < amount ? 'too little' : 'too much'
  }
  for (const { thing } of jug.layers) if (!order.parts.some(part => part.thing === thing)) wrong[thing] = 'not asked for'
  if (order.warmth !== null && jug.warmth !== order.warmth) wrong.warmth = jug.warmth < order.warmth ? 'too cold' : 'too hot'
  return wrong
}

/** A mix-up the amounts give away, so that help can speak to it. Null when it could be anything. */
export function slip(order: Order, jug: Jug): Slip | null {
  const got = poured(jug)
  const have = order.parts.map(({ thing }) => got[thing] ?? 0)
  const [first, second] = order.parts
  if (order.parts.length === 2) {
    return have[0] === first!.amount && have[0]! + have[1]! === second!.amount ? 'poured up to it' : null
  }
  const { mark, number } = order.jug
  if (second) return null
  const whole = /of (\d+)/.exec(first!.asked)
  if (whole && have[0] === Number(whole[1])) return 'poured the whole'
  if (number > mark && first!.amount % number !== 0) {
    const below = Math.floor(first!.amount / number) * number
    for (const worth of [1, 10, 100]) {
      const spaces = (first!.amount - below) / worth
      if (worth !== mark && Number.isInteger(spaces) && have[0] === below + spaces * mark) return 'miscounted the marks'
    }
  }
  return null
}

/** How strongly each thing works: 1 is just right, 0.5 is half of what was asked. One not asked for works as poured. */
export function strengths(order: Order, jug: Jug): { readonly thing: Thing; readonly strength: number }[] {
  return Object.entries(poured(jug)).map(([name, amount]) => {
    const thing = name as Thing
    const asked = order.parts.find(part => part.thing === thing)?.amount
    return { thing, strength: asked ? Math.min(amount / asked, 3) : (amount / order.jug.top) * 2 }
  })
}
