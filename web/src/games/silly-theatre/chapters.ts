// What the requests are grouped into. Each chapter brings in one new thing, and its splash screen shows the cast acting
// out a sentence of that kind. The ids are also those of `CHAPTERS` in src/strata_game/silly_theatre.py; a test there holds
// the two to the same list.
import type { Chapter as Shared } from '../../chapters'
import data from './chapters.json'

export type Chapter = Shared & {
  /** The sentence acted out on the splash screen, over and over, as word ids. */
  readonly plan: readonly string[]
}

export const CHAPTERS: readonly Chapter[] = data
