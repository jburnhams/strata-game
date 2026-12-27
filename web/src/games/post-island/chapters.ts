// What the levels are grouped into. Each chapter brings in one new thing, and its splash screen shows Tuppence meeting it. The
// ids are also those of `CHAPTERS` in src/strata_game/post_island.py; a test there holds the two to the same list.
import data from './chapters.json'
import { type Card, type Level, LEVELS } from './rules'

export type Chapter = {
  readonly id: string
  readonly title: string
  /** A hint at the new thing, which does not say how it works. */
  readonly hint: string
  /** The little island on the splash screen, and what she does there, over and over. */
  readonly show: Level
  readonly plan: readonly Card[]
}

export const CHAPTERS: readonly Chapter[] = data.map(({ show, plan, ...chapter }) => ({
  ...chapter,
  show: { id: chapter.id, name: chapter.title, given: [], kind: 'deliver', ...show } as Level,
  plan: plan as Card[],
}))

/** Where each chapter starts among the levels made by hand. */
export const FIRSTS: readonly number[] = CHAPTERS.map(({ id }) => LEVELS.findIndex(({ chapter }) => chapter === id))

/** All that a chapter's splash screen says. */
export const opening = (at: number) =>
  `Chapter ${at + 1}. ${CHAPTERS[at]!.title}${/[!?]$/.test(CHAPTERS[at]!.title) ? '' : '.'} ${CHAPTERS[at]!.hint}`
