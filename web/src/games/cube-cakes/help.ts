// What Batch does when somebody is stuck. The mice are the first help, so nothing is said after one miss.
import { answer, judge, type Order, rows, type Tin } from './rules'
import { counted, inARow, WRONG } from './words'

export const thereAre = (n: number) => (n === 1 ? 'There is 1 mouse.' : `There are ${n} mice.`)
export const countIn = (n: number) => `Now count in ${n}s.`
export const tryRow = (n: number) => `Try ${n} in a row.`
export const COUNT = 'Count the mice, then count the squares in one row.'
export const ADD = 'Add one row, and count again.'
export const FEWER = 'Take one row away, and count again.'
export const WATCH = 'Watch me. I will set it.'

/** The last stage, at which Batch sets every lever and the learner pulls the handle. */
export const SHOWS = 4

/** What he says at each stage, and where he sets the levers if he does. */
export function helpFor(order: Order, tin: Tin, stage: number): { readonly say: string; readonly set?: Tin } {
  const right = answer(order, tin)
  // Enough cake in the wrong shape: counting it again would only say that all is well.
  if (stage <= 2 && judge(order, tin) === 'wont fit') return { say: WRONG['wont fit'] }
  if (stage <= 1) return { say: `${counted(order, tin)} ${thereAre(order.mice)}` }
  // For a cake that is begun, what he says is the way the rows really need to go, if they need to go at all.
  const way = Math.sign(right.deep - tin.deep)
  const mend = way > 0 ? ADD : way < 0 ? FEWER : COUNT
  // With the width settled, by a cake begun or by a box, only the rows are left to say anything about.
  const settled = order.kind === 'finish' || order.kind === 'side'
  if (stage === 2) return { say: settled ? mend : COUNT }
  if (stage === 3) {
    // One lever, and one that can work: the width, or for a cake that is begun, one row.
    if (settled) return { say: mend, set: { ...tin, deep: tin.deep + way } }
    return { say: `${tryRow(right.wide)} ${countIn(right.wide)}`, set: { ...tin, wide: right.wide } }
  }
  return { say: `${WATCH} ${inARow(right.wide)} ${rows(order, right) === 1 ? '1 row.' : `${rows(order, right)} rows.`}`, set: right }
}
