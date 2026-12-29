// Every line the game can say, for any order there is, so that all of it is recorded before anybody hears it.
import { chapterLines } from '../../chapters'
import { CHAPTERS } from './chapters'
import { ADD, COUNT, countIn, FEWER, thereAre, tryRow, WATCH } from './help'
import { LESSON } from './lesson'
import { BEGUN, BOXED, forMice, inARow, NAMES, phrases, RIGHT, rowsOf, total, WRONG } from './words'

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

export const PARTS = [
  BEGUN,
  ...phrases(BOXED),
  ...upTo(12).flatMap(n => [...phrases(forMice(n)), thereAre(n)]),
  ...upTo(10).flatMap(n => [inARow(n), rowsOf(n), countIn(n), tryRow(n)]),
  ...upTo(50).map(total),
]

export const LINES = [
  ...[...chapterLines(CHAPTERS), ...RIGHT, ...Object.values(WRONG), COUNT, ADD, FEWER, WATCH, ...Object.values(LESSON)].flatMap(phrases),
  ...Object.values(NAMES),
]
