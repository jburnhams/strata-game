// What the days are grouped into. Each chapter brings in one new thing, and behind its title the town has a day of that kind.
// The ids are also those of `CHAPTERS` in src/strata_game/turn_the_day.py, and the days made by hand are written by
// tests/utils/turn_the_day_levels.py; tests there hold them all to each other.
import type { Chapter as Shared, ChapterLevel } from '../../chapters'
import data from './chapters.json'
import levels from './levels.json'
import type { Day } from './rules'

/** A day made by hand, in its chapter. */
export type Level = Day & ChapterLevel

export const LEVELS = levels as readonly Level[]

export type Chapter = Shared & {
  /** The day the town has on the splash screen, over and over. */
  readonly show: Day
}

export const CHAPTERS: readonly Chapter[] = data.map(({ show, ...chapter }) => ({
  ...chapter,
  show: LEVELS.find(level => level.id === show)!,
}))
