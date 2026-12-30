// A game told in chapters: where the player is in it, and moving about. `Book` draws what this says.
import type { StorageBackend } from '@ignifx/core'
import { useState } from 'react'
import { type Chapter, type ChapterLevel, current, type Standing, standings } from './progress'
import { useKept } from './useKept'

/** The map of chapters, one's splash screen, or its levels: from the one with this id, else from the first, or with `resume`,
 * which is how the game opens, from the first not yet done. */
export type Page =
  | { readonly on: 'map'; readonly praise?: number }
  | { readonly on: 'splash' | 'levels'; readonly chapter: number; readonly level?: string; readonly resume?: boolean }

export type BookState<L extends ChapterLevel = ChapterLevel> = {
  readonly chapters: readonly Chapter[]
  readonly standing: readonly Standing<L>[]
  readonly done: readonly string[]
  readonly page: Page
  /** Goes up at each turn of the page, so that a chapter opened again starts afresh. */
  readonly turn: number
  readonly unsaved: boolean
  readonly goTo: (page: Page) => void
  /** Away from a chapter's levels. With its last just done, on to the next chapter's splash screen, or after the very last to
   * the map with praise; otherwise to the map. */
  readonly leave: (chapter: number, praised: boolean) => void
  readonly finish: (level: string) => void
  /** Opens a chapter before its time. */
  readonly unlock: (chapter: number) => void
}

type BookOptions<L extends ChapterLevel> = {
  /** The game's. */
  slug: string
  chapters: readonly Chapter[]
  levels: readonly L[]
  playerId?: number
  /** Where a player's progress is kept. A guest's is kept on the device. */
  storage?: StorageBackend
}

/** Null until the player's progress has come. */
export function useBook<L extends ChapterLevel>({ slug, chapters, levels, playerId, storage }: BookOptions<L>): BookState<L> | null {
  const { kept, change, unsaved } = useKept(slug, playerId, storage)
  const [turned, setTurned] = useState<{ page: Page; turn: number } | null>(null)
  if (!kept) return null
  const standing = standings(chapters, levels, kept)
  // It opens at the chapter to go on with, and the page then stays until it is turned.
  if (!turned) setTurned({ page: { on: 'splash', chapter: current(chapters, standing, kept), resume: true }, turn: 0 })
  const now = turned ?? { page: { on: 'map' } as const, turn: 0 }
  const goTo = (page: Page) => {
    if (page.on === 'levels') change(before => ({ ...before, last: chapters[page.chapter]!.id }))
    setTurned({ page, turn: now.turn + 1 })
  }
  return {
    chapters,
    standing,
    done: kept.done,
    page: now.page,
    turn: now.turn,
    unsaved,
    goTo,
    leave: (chapter, praised) => {
      if (praised && chapter + 1 < chapters.length) goTo({ on: 'splash', chapter: chapter + 1 })
      else goTo({ on: 'map', praise: praised ? chapter : undefined })
    },
    finish: level => change(before => ({ ...before, done: [...new Set([...before.done, level])] })),
    unlock: chapter => change(before => ({ ...before, opened: [...before.opened, chapters[chapter]!.id] })),
  }
}
