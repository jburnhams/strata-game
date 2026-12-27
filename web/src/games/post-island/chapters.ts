// What the levels are grouped into. Each chapter brings in one new thing, and its splash screen shows Tuppence meeting it. The
// ids are also those of `CHAPTERS` in src/strata_game/post_island.py; a test there holds the two to the same list.
import data from './chapters.json'
import type { Chapter as Shared } from '../../chapters'
import type { Card, Level } from './rules'

export type Chapter = Shared & {
  /** The little island on the splash screen, and what she does there, over and over. */
  readonly show: Level
  readonly plan: readonly Card[]
}

export const CHAPTERS: readonly Chapter[] = data.map(({ show, plan, ...chapter }) => ({
  ...chapter,
  show: { id: chapter.id, name: chapter.title, given: [], kind: 'deliver', ...show } as Level,
  plan: plan as Card[],
}))
