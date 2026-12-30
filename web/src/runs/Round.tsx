// Puzzles one after another, for any game: moving between them, counting tries, and how many are done. The game draws one
// puzzle and calls `onTry` at the end of each go.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react'
import { Button } from 'strata-react'
import { FLOATING } from '../screens/immersive'
import { after as following } from './after'
import { useUnlessPressed } from './useUnlessPressed'

/** A puzzle, and how it has gone so far. */
export type Turn<P> = { readonly puzzle: P; readonly tries: number; readonly done: boolean }

/** How a puzzle has gone after a go. */
export type Go = { readonly position: number; readonly tries: number; readonly helped: boolean; readonly done: boolean }

type RoundProps<P> = {
  turns: readonly Turn<P>[]
  /** "delivered", "built": what a finished puzzle is called. */
  doneWord: string
  /** Draw one puzzle. It is given a `key`, so each starts afresh. */
  draw: (puzzle: P, number: number, onTry: (done: boolean, helped?: boolean) => void) => ReactNode
  /** Told after each go until the puzzle is done. Playing a done one again is for fun. */
  onGo?: (go: Go) => void
  /** Told when there is nothing to go on to and every puzzle is done. */
  onEnd?: () => void
  /** Where Next goes from the last one. Without it there is no Next there. */
  onPast?: () => void
  /** The puzzle to start at, by its id, in place of the first that is not done. */
  from?: string
  /** What there is to say about saving. */
  children?: ReactNode
}

/** Milliseconds to enjoy a finished puzzle, and hear what is said about it, before the next. */
export const REST = 2500

export function Round<P extends { readonly id: string }>({ turns, doneWord, draw, onGo, onEnd, onPast, from, children }: RoundProps<P>) {
  const [record, setRecord] = useState(() => turns.map(({ tries, done }) => ({ tries, done })))
  // Someone coming back goes on from the first puzzle they have not done.
  const [position, setPosition] = useState(() =>
    Math.max(
      0,
      turns.findIndex(({ puzzle, done }) => (from ? puzzle.id === from : !done)),
    ),
  )
  // Not for someone who asked for a puzzle by its id, or has pressed Back.
  const [catchingUp, setCatchingUp] = useState(!from)
  const { puzzle } = turns[position]!
  const last = position === turns.length - 1
  const [leaving, setLeaving] = useState(false)
  const goOn = useEffectEvent(() => {
    setLeaving(false)
    const next = following(record, position, catchingUp)
    if (next < 0) return onEnd?.()
    // Round to the start again, for what was passed over.
    if (next <= position) setCatchingUp(true)
    setPosition(next)
  })
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => goOn(), REST)
    return () => clearTimeout(timer)
  }, [leaving])
  // Someone who does something first, such as rewinding to watch it again, stays.
  useUnlessPressed(leaving, () => setLeaving(false))
  const onTry = (done: boolean, helped = false) => {
    if (done) setLeaving(true)
    const before = record[position]!
    if (before.done) return
    const after = { tries: before.tries + 1, done }
    setRecord(record.with(position, after))
    onGo?.({ position, helped, ...after })
  }
  return (
    <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)]">
      <nav
        aria-label="Puzzles"
        // In the top corner, across from the page's own controls.
        className={`${FLOATING} absolute end-2 top-2 z-10 flex items-center gap-1 p-1 max-[380px]:gap-0 max-[380px]:[&_button]:px-2`}
      >
        <p className="type-caption ms-auto text-muted-foreground">
          <span aria-hidden className="max-[380px]:hidden">
            {record.filter(({ done }) => done).length}/{turns.length}
          </span>
          <span className="sr-only">{`${record.filter(({ done }) => done).length} of ${turns.length} ${doneWord}`}</span>
        </p>
        <Button
          size="sm"
          variant="outline"
          disabled={position === 0}
          onClick={() => {
            setCatchingUp(false)
            setPosition(position - 1)
          }}
        >
          <ChevronLeft aria-hidden />
          <span className="sr-only">Back</span>
        </Button>
        <Button size="sm" variant="outline" disabled={last && !onPast} onClick={() => (last ? onPast?.() : setPosition(position + 1))}>
          <span className="sr-only">Next</span>
          <ChevronRight aria-hidden />
        </Button>
      </nav>
      {children}
      <div key={puzzle.id} className="grid min-h-0 grid-rows-[minmax(0,1fr)]">
        {draw(puzzle, position + 1, onTry)}
      </div>
    </div>
  )
}
