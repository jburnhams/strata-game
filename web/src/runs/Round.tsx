// Puzzles one after another, for any game: moving between them, counting tries, and how many are done. The game draws one
// puzzle and calls `onTry` at the end of each go.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react'
import { Button } from 'strata-react'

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
  /** Told when it would go on to the next puzzle and every one is done. */
  onEnd?: () => void
  /** Where Next goes from the last one. Without it there is no Next there. */
  onPast?: () => void
  /** The puzzle to start at, by its id, in place of the first that is not done. */
  from?: string
  /** Set where the puzzle has the whole window: moving between them then floats in its bottom corner. */
  floating?: boolean
  /** The controls that choose which puzzles these are. */
  children?: ReactNode
}

/** Milliseconds to enjoy a finished puzzle, and hear what is said about it, before the next. */
export const REST = 2500

export function Round<P extends { readonly id: string }>({
  turns,
  doneWord,
  draw,
  onGo,
  onEnd,
  onPast,
  from,
  floating = false,
  children,
}: RoundProps<P>) {
  const [record, setRecord] = useState(() => turns.map(({ tries, done }) => ({ tries, done })))
  // Someone coming back goes on from the first puzzle they have not done.
  const [position, setPosition] = useState(() =>
    Math.max(
      0,
      turns.findIndex(({ puzzle, done }) => (from ? puzzle.id === from : !done)),
    ),
  )
  const { puzzle } = turns[position]!
  const last = position === turns.length - 1
  const [leaving, setLeaving] = useState(false)
  const goOn = useEffectEvent(() => {
    setLeaving(false)
    const later = record.findIndex(({ done }, at) => at > position && !done)
    const next = later < 0 ? record.findIndex(({ done }) => !done) : later
    if (next < 0) onEnd?.()
    else setPosition(next)
  })
  useEffect(() => {
    if (!leaving) return
    const timer = setTimeout(() => goOn(), REST)
    // Someone who does anything first, such as rewinding to watch it again, stays.
    const stay = () => setLeaving(false)
    window.addEventListener('pointerdown', stay, true)
    window.addEventListener('keydown', stay, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', stay, true)
      window.removeEventListener('keydown', stay, true)
    }
  }, [leaving])
  const onTry = (done: boolean, helped = false) => {
    if (done) setLeaving(true)
    const before = record[position]!
    if (before.done) return
    const after = { tries: before.tries + 1, done }
    setRecord(record.with(position, after))
    onGo?.({ position, helped, ...after })
  }
  return (
    <div className={floating ? 'grid h-full min-h-0 grid-rows-[minmax(0,1fr)]' : 'grid h-full grid-rows-[auto_1fr] gap-3'}>
      <nav
        aria-label="Puzzles"
        className={
          floating
            ? 'absolute end-2 top-2 z-10 flex items-center gap-1 rounded-surface border border-border bg-card/90 p-1 shadow-lg'
            : 'flex flex-wrap items-center gap-2'
        }
      >
        {children}
        <p className="type-caption ms-auto text-muted-foreground">
          {floating
            ? `${record.filter(({ done }) => done).length}/${turns.length}`
            : `${record.filter(({ done }) => done).length} of ${turns.length} ${doneWord}`}
        </p>
        <Button size="sm" variant="outline" disabled={position === 0} onClick={() => setPosition(position - 1)}>
          <ChevronLeft aria-hidden />
          <span className={floating ? 'sr-only' : ''}>Back</span>
        </Button>
        <Button size="sm" variant="outline" disabled={last && !onPast} onClick={() => (last ? onPast?.() : setPosition(position + 1))}>
          <span className={floating ? 'sr-only' : ''}>Next</span>
          <ChevronRight aria-hidden />
        </Button>
      </nav>
      <div key={puzzle.id} className={floating ? 'grid min-h-0 grid-rows-[minmax(0,1fr)]' : 'grid'}>
        {draw(puzzle, position + 1, onTry)}
      </div>
    </div>
  )
}
