import { type ReactNode, useState } from 'react'
import { Round } from '../runs'
import { ChapterMap } from './ChapterMap'
import { ChapterSplash } from './ChapterSplash'
import type { ChapterLevel, Standing } from './progress'
import type { BookState } from './useBook'

type BookProps<L extends ChapterLevel> = {
  book: BookState<L>
  /** "delivered", "found": what a finished level is called. */
  doneWord: string
  /** Draws one level, given its number in its chapter from 1, and the chapter from 0. */
  draw: (level: L, number: number, onTry: (done: boolean, helped?: boolean) => void, chapter: number) => ReactNode
  /** The picture on a chapter's splash screen: what is new, in play. */
  picture: (chapter: number) => ReactNode
  /** Starts fresh levels of a chapter, by its id. Left out where there is no server to make them. */
  onFresh?: (chapter: string) => void
  busy?: boolean
  muted: boolean
  /** Whether the game has the whole window. */
  wide: boolean
}

/** A game told in chapters, on whichever page `useBook` has open: the map of them all, a splash screen, or the levels. */
export function Book<L extends ChapterLevel>({ book, doneWord, draw, picture, onFresh, busy, muted, wide }: BookProps<L>) {
  const { page, chapters, standing, done, turn } = book
  if (page.on === 'map') return <ChapterMap book={book} praise={page.praise} muted={muted} wide={wide} onFresh={onFresh} busy={busy} />
  const { chapter } = page
  if (page.on === 'splash')
    return (
      <ChapterSplash chapter={chapters[chapter]!} at={chapter} muted={muted} wide={wide} onGo={() => book.goTo({ on: 'levels', chapter })}>
        {picture(chapter)}
      </ChapterSplash>
    )
  return (
    <Levels
      key={turn}
      levels={standing[chapter]!}
      done={done}
      from={page.level}
      doneWord={doneWord}
      wide={wide}
      draw={(level, number, onTry) => draw(level, number, onTry, chapter)}
      onDone={book.finish}
      onLeave={praised => book.leave(chapter, praised)}
    />
  )
}

type LevelsProps<L extends ChapterLevel> = {
  levels: Standing<L>
  done: readonly string[]
  /** The level to start at, by its id. */
  from?: string
  doneWord: string
  wide: boolean
  draw: (level: L, number: number, onTry: (done: boolean, helped?: boolean) => void) => ReactNode
  onDone: (level: string) => void
  onLeave: (praised: boolean) => void
}

/** The levels of one chapter in a row. Its bonus ones are among them only for someone who picked one, or has done the rest. */
function Levels<L extends ChapterLevel>({ levels, done, from, doneWord, wide, draw, onDone, onLeave }: LevelsProps<L>) {
  const { main, bonus } = levels
  const [turns] = useState(() => {
    const extra = bonus.some(({ id }) => id === from) || main.every(({ id }) => done.includes(id))
    return (extra ? [...main, ...bonus] : main).map(level => ({ puzzle: level, tries: 0, done: done.includes(level.id) }))
  })
  return (
    <Round
      turns={turns}
      from={from}
      doneWord={doneWord}
      floating={wide}
      draw={draw}
      onGo={go => {
        if (go.done) onDone(turns[go.position]!.puzzle.id)
      }}
      onEnd={() => onLeave(true)}
      onPast={() => onLeave(false)}
    />
  )
}
