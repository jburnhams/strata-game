// The chapters and the jobs made by hand. The ids are also those of `CHAPTERS` in src/strata_game/freight_shift.py, and the
// jobs are written by tests/utils/freight_shift_levels.py; tests there hold them to each other.
import type { Chapter, ChapterLevel } from '../../chapters'
import data from './chapters.json'
import levels from './levels.json'
import type { Job } from './rules'

export type Level = Job & ChapterLevel

export const LEVELS = levels as unknown as readonly Level[]
export const CHAPTERS: readonly Chapter[] = data
