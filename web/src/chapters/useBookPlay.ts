// A game told in chapters whose scene stays open while the levels change, so that it draws them itself and `Book` cannot. It
// says which page is open and which puzzle is played, whether it was made by hand or came in a run from the server.
import type { StorageBackend } from '@ignifx/core'
import { useRef, useState } from 'react'
import { after, usePlay, useRun } from '../runs'
import { type Chapter, type ChapterLevel, levelsFrom } from './progress'
import { type BookState, useBook } from './useBook'

type Options<L> = {
  slug: string
  chapters: readonly Chapter[]
  levels: readonly L[]
  playerId?: number
  storage?: StorageBackend
}

/** The levels being played, since the page was turned to them. */
type Going<L> = {
  readonly turn: number
  readonly levels: readonly L[]
  readonly position: number
  /** Shown only what is not yet done. */
  readonly catchingUp: boolean
  readonly record: readonly { readonly tries: number; readonly done: boolean }[]
}

/** `P` is a puzzle, and `L` the same made by hand, in its chapter. */
export function useBookPlay<P extends object, L extends P & ChapterLevel>({ slug, chapters, levels, playerId, storage }: Options<L>) {
  const { id, startChapter, starting, failed: refused, close } = useRun(slug, playerId)
  const played = usePlay<P>(id)
  const book = useBook<L>({ slug, chapters, levels, playerId, storage })
  const { flashtap, run } = played
  // Flashtap's run opens with its chapter's splash screen. Surprise levels from the map do not: that has been seen.
  const [opened, setOpened] = useState(!flashtap)

  const page = id === null ? book?.page : undefined
  const [state, setState] = useState<Going<L>>()
  let going = page?.on === 'levels' ? state : undefined
  if (page?.on === 'levels' && going?.turn !== book!.turn) {
    const own = levelsFrom(book!.standing[page.chapter]!, book!.done, page.level)
    const record = own.map(level => ({ tries: 0, done: book!.done.includes(level.id) }))
    // Someone coming back to the game goes on from the first they have not done. A chapter gone to is played from its start.
    const first = own.findIndex((level, at) => (page.level ? level.id === page.level : !page.resume || !record[at]!.done))
    going = { turn: book!.turn, levels: own, position: Math.max(0, first), record, catchingUp: !page.level && !!page.resume }
    setState(going)
  }
  // A game answers seconds after the press that led to it, so it works from what is so then.
  const latest = useRef<{ book: BookState<L> | null; going?: Going<L> }>({ book })
  latest.current = { book, going }
  const set = (next: Going<L>) => {
    latest.current = { ...latest.current, going: next }
    setState(next)
  }
  const toMap = () => {
    close()
    latest.current.book?.goTo({ on: 'map' })
  }

  const chapter = id === null ? (page && page.on !== 'map' ? page.chapter : null) : (run?.chapter ?? null)
  return {
    book,
    /** What to show, or null until that is known. */
    on: id === null ? (page?.on ?? null) : !run ? null : opened ? ('levels' as const) : ('splash' as const),
    /** The chapter just done, for the map to praise. */
    praise: page?.on === 'map' ? page.praise : undefined,
    chapter,
    puzzle: id === null ? ((going?.levels[going.position] ?? null) as P | null) : opened ? played.puzzle : null,
    position: going?.position ?? played.position,
    tries: going?.record[going.position]!.tries ?? played.tries,
    count: going?.levels.length ?? run?.puzzles.length ?? 0,
    flashtap,
    /** Surprise levels are on their way. */
    starting,
    /** They did not come. */
    refused,
    /** The run in the address did not come. */
    failed: played.failed,
    retry: played.retry,
    unsaved: played.unsaved,
    /** From the splash screen to the levels. */
    begin: () =>
      id === null ? book!.goTo({ on: 'levels', chapter: chapter!, resume: page?.on === 'splash' && page.resume }) : setOpened(true),
    toMap,
    /** Surprise levels of a chapter, by its id. */
    surprise: startChapter,
    onTry: (done: boolean, helped = false) => {
      const { going, book } = latest.current
      if (!going) return played.onTry(done, helped)
      const before = going.record[going.position]!
      if (before.done) return // playing it again is for fun
      set({ ...going, record: going.record.with(going.position, { tries: before.tries + 1, done }) })
      if (done) book!.finish(going.levels[going.position]!.id)
    },
    /** On to the level that follows, or out of the chapter after the last. Answers false when a run for Flashtap is over:
     * there is no map then. */
    next: () => {
      const { going, book } = latest.current
      if (!going) {
        if (played.next()) return true
        if (!flashtap) toMap()
        return !flashtap
      }
      const position = after(going.record, going.position, going.catchingUp)
      if (position < 0) book!.leave(chapter!, true)
      // Round to the start again is for what was passed over.
      else set({ ...going, position, catchingUp: going.catchingUp || position <= going.position })
      return true
    },
  }
}
