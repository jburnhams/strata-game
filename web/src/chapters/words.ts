// What the screens of chapters say, for any game: each game adds `chapterLines` to its own lines.
import type { Chapter } from './progress'

/** All that a chapter's splash screen says. */
export const opening = ({ title, hint }: Chapter, at: number) => `Chapter ${at + 1}. ${title}${/[!?]$/.test(title) ? '' : '.'} ${hint}`

export const PICK = 'Where shall we go? Pick a chapter.'
export const ALL_DONE = 'Hooray! You have done the very last chapter. Pick anything you like.'

export const chapterLines = (chapters: readonly Chapter[]): string[] => [
  ...chapters.map(opening),
  PICK,
  ALL_DONE,
  'Chapters',
  // Buttons every game has.
  'Games',
  'Skip',
  'Let’s go!',
  'Open',
  'Back',
  'Next',
]
