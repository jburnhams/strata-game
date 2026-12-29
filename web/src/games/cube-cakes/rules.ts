// The server's rules (src/strata_game/cube_cakes.py), for the game to judge by. `mocks/cube-cakes-runs.json` holds the two
// to the same answers.
import type { Schema } from '../../api'

export type Order = Schema<'CakeOrder'>
export type Fault = 'short' | 'far short' | 'over' | 'far over' | 'wont fit'
/** What the levers are at: how wide, and how many rows to bake, or to add to a cake that is begun. */
export type Tin = { readonly wide: number; readonly deep: number }

export const widths = (order: Order): readonly [number, number] =>
  order.kind === 'finish' ? [order.wide, order.wide] : order.kind === 'side' ? [order.box_wide, order.box_wide] : [1, order.most_wide]
export const depths = (order: Order): readonly [number, number] =>
  order.kind === 'finish' ? [0, order.most_deep - order.begun] : [1, order.most_deep]

/** The tin as an order starts: the cake can be baked at once with nothing to read. */
export const fresh = (order: Order): Tin => ({ wide: widths(order)[0], deep: depths(order)[0] })

/** How many rows the baked cake has. */
export const rows = (order: Order, { deep }: Tin) => order.begun + deep
export const cubes = (order: Order, tin: Tin) => tin.wide * rows(order, tin)

export function judge(order: Order, tin: Tin): Fault | null {
  const made = cubes(order, tin)
  if (made === order.mice) return order.kind === 'box' && (tin.wide > order.box_wide || tin.deep > order.box_deep) ? 'wont fit' : null
  if (made < order.mice) return made * 2 <= order.mice ? 'far short' : 'short'
  return made >= order.mice * 2 ? 'far over' : 'over'
}

/** A setting that is right, for Batch to show: the one nearest to what is set. */
export function answer(order: Order, from: Tin): Tin {
  const [low, high] = widths(order)
  const [least, most] = depths(order)
  const found: Tin[] = []
  for (let wide = low; wide <= high; wide += 1)
    for (let deep = least; deep <= most; deep += 1) if (!judge(order, { wide, deep })) found.push({ wide, deep })
  const far = (tin: Tin) => Math.abs(tin.wide - from.wide) + Math.abs(tin.deep - from.deep)
  return found.toSorted((a, b) => far(a) - far(b))[0]!
}
