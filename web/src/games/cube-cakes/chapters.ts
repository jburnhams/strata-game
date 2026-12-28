// The chapters and the orders made by hand. The ids are also those of `CHAPTERS` in src/strata_game/cube_cakes.py, and the
// orders are written by tests/utils/cube_cakes_levels.py; tests there hold them to each other.
import type { Chapter as Shared, ChapterLevel } from '../../chapters'
import data from './chapters.json'
import levels from './levels.json'
import type { Order } from './rules'

export type Level = Order & ChapterLevel

export const LEVELS = levels as readonly Level[]

export type Chapter = Shared & {
  /** The order baked on the splash screen, over and over. */
  readonly show: Order
}

export const CHAPTERS: readonly Chapter[] = data.map(({ show, ...chapter }) => ({
  ...chapter,
  show: LEVELS.find(level => level.id === show)!,
}))
