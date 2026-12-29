// Games told in chapters, for any game: `useBook` keeps the player's place, `Book` draws the map, the splash screens and the
// levels, and `chapterLines` is what they say. A game with one scene that stays open uses `useBookPlay`, and draws the levels itself.
export { Book } from './Book'
export { BookOverlay, BookPages } from './BookPages'
export { ChapterMap } from './ChapterMap'
export { ChapterSplash } from './ChapterSplash'
export { PlayNotices } from './PlayNotices'
export type { Chapter, ChapterLevel } from './progress'
export { useBook } from './useBook'
export { useBookPlay } from './useBookPlay'
export { chapterLines, opening } from './words'
