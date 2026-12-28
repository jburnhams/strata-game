// What the orders are grouped into. Each chapter brings in one new thing, and its splash screen shows what a potion of that
// kind does to somebody. The ids are also those of `CHAPTERS` in src/strata_game/potion_shop.py, and the orders made by hand
// are written by tests/utils/potion_shop_levels.py; tests there hold them all to each other.
import type { Chapter as Shared, ChapterLevel } from '../../chapters'
import data from './chapters.json'
import levels from './levels.json'
import type { Order } from './rules'

/** An order made by hand, in its chapter. */
export type Level = Order & ChapterLevel

export const LEVELS = levels as readonly Level[]

export type Chapter = Shared & {
  /** The order served on the splash screen, over and over. */
  readonly show: Order
}

export const CHAPTERS: readonly Chapter[] = data.map(({ show, ...chapter }) => ({
  ...chapter,
  show: LEVELS.find(level => level.id === show)!,
}))
