// What Batch does when somebody is stuck. The mice are the first help, so nothing is said after one miss.
import { answer, cubes, type Order, rows, type Tin } from './rules'
import { counted, inARow } from './words'

export const thereAre = (n: number) => (n === 1 ? 'There is 1 mouse.' : `There are ${n} mice.`)
export const countIn = (n: number) => `Now count in ${n}s.`
export const tryRow = (n: number) => `Try ${n} in a row.`
export const COUNT = 'Count the mice, then count the squares in one row.'
export const ADD = 'Add one row, and count again.'
export const WATCH = 'Watch me. I will set it.'

/** The last stage, at which Batch sets every lever and the learner pulls the handle. */
export const SHOWS = 4

/** What he says at each stage, and where he sets the levers if he does. */
export function helpFor(order: Order, tin: Tin, stage: number): { readonly say: string; readonly set?: Tin } {
  const right = answer(order, tin)
  if (stage <= 1) return { say: `${counted(order, tin)} ${thereAre(order.mice)}` }
  if (stage === 2) return { say: order.kind === 'finish' ? ADD : COUNT }
  if (stage === 3) {
    // One lever, and one that can work: the width, or for a cake that is begun, one more row.
    if (order.kind === 'finish') {
      const deep = Math.min(right.deep, tin.deep + (cubes(order, tin) < order.mice ? 1 : -1))
      return { say: ADD, set: { ...tin, deep } }
    }
    return { say: `${tryRow(right.wide)} ${countIn(right.wide)}`, set: { ...tin, wide: right.wide } }
  }
  return { say: `${WATCH} ${inARow(right.wide)} ${rows(order, right) === 1 ? '1 row.' : `${rows(order, right)} rows.`}`, set: right }
}
