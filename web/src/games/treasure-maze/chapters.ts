// What the mazes are grouped into. Each chapter brings in one new thing, and its splash screen shows the hero walking one
// of its mazes. The ids are also those of `CHAPTERS` in src/strata_game/treasure_maze.py; a test there holds the two to the
// same list.
import data from './chapters.json'
import type { Chapter as Shared } from '../../chapters'
import { type Heading, LEVELS, type Level } from './rules'

export type Chapter = Shared & {
  /** The maze on the splash screen, and the way the hero walks it, over and over. */
  readonly show: Level
  readonly plan: readonly Heading[]
}

export const CHAPTERS: readonly Chapter[] = data.map(({ show, plan, ...chapter }) => ({
  ...chapter,
  show: LEVELS.find(level => level.id === show)!,
  plan: plan as Heading[],
}))
