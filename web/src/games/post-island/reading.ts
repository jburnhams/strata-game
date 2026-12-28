// Levels where the plan is there to be read: what can be asked of it, and what the answer is.
import { type Card, type End, has, HAZARDS, type Level, type Run, run } from './rules'

/** What happens to her, for whoever has to say so. Falling off the edge is no bump to look at. */
export type Outcome = 'there' | 'short' | 'splash' | 'bump' | 'caught' | 'edge'

/** Those there is a button for. */
export type Guessable = Exclude<Outcome, 'edge'>

const OUTCOMES: Partial<Record<End, Outcome>> = { delivered: 'there', splash: 'splash', bump: 'bump', caught: 'caught' }
export const outcomeOf = ({ end, moves }: Run): Outcome => (moves.at(-1)?.hit === 'edge' ? 'edge' : (OUTCOMES[end] ?? 'short'))

/** What can be answered where the question is what will happen. Nothing can catch her on an island with nothing nasty. */
export const outcomesFor = (level: Level): readonly Guessable[] =>
  HAZARDS.some(kind => has(level, kind)) ? ['there', 'short', 'splash', 'bump', 'caught'] : ['there', 'short', 'splash', 'bump']

/** Whether taking out the card in this square leaves a plan that delivers. */
const mends = (level: Level, at: number) => run(level, level.given.toSpliced(at, 1)).end === 'delivered'

/** Whether an answer is right. Of two cards of a kind side by side, either can be the one to take out. */
export const isRight = (level: Level, answer: string) =>
  level.asks === 'extra' ? mends(level, Number(answer)) : answer === answerTo(level)

/** The right answer: a door's mark, yes or no, an outcome, the square of a card, or the card for the gap. */
export function answerTo(level: Level): string {
  if (level.asks === 'door' || level.asks === 'miss') return level.answer!
  if (level.asks === 'gap') return level.given[level.gap!]!
  if (level.asks === 'extra') return String(level.given.findIndex((_, at) => mends(level, at)))
  const found = run(level, level.given)
  if (level.asks === 'works') return found.end === 'delivered' ? 'yes' : 'no'
  return level.asks === 'end' ? outcomeOf(found) : String(found.moves.at(-1)!.at)
}

/** The plan that is played once this is the answer: with the card in its gap, or with the one taken out. */
export const filled = (level: Level, answer: string): readonly Card[] => {
  if (level.asks === 'gap') return level.given.with(level.gap!, answer as Card)
  return level.asks === 'extra' ? level.given.toSpliced(Number(answer), 1) : level.given
}
