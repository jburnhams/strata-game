// Puzzles one after another, for any game: moving between them, counting tries, and how many are done. The game draws one
// puzzle and calls `onTry` at the end of each go.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { type ReactNode, useState } from 'react'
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
  /** The controls that choose which puzzles these are. */
  children?: ReactNode
}

export function Round<P extends { readonly id: string }>({ turns, doneWord, draw, onGo, children }: RoundProps<P>) {
  const [record, setRecord] = useState(() => turns.map(({ tries, done }) => ({ tries, done })))
  // Someone coming back goes on from the first puzzle they have not done.
  const [position, setPosition] = useState(() =>
    Math.max(
      0,
      turns.findIndex(turn => !turn.done),
    ),
  )
  const { puzzle } = turns[position]!
  const onTry = (done: boolean, helped = false) => {
    const before = record[position]!
    if (before.done) return
    const after = { tries: before.tries + 1, done }
    setRecord(record.with(position, after))
    onGo?.({ position, helped, ...after })
  }
  return (
    <div className="grid h-full grid-rows-[auto_1fr] gap-3">
      <nav aria-label="Puzzles" className="flex flex-wrap items-center gap-2">
        {children}
        <p className="type-caption ms-auto text-muted-foreground">
          {record.filter(({ done }) => done).length} of {turns.length} {doneWord}
        </p>
        <Button size="sm" variant="outline" disabled={position === 0} onClick={() => setPosition(position - 1)}>
          <ChevronLeft aria-hidden />
          Back
        </Button>
        <Button size="sm" variant="outline" disabled={position === turns.length - 1} onClick={() => setPosition(position + 1)}>
          Next
          <ChevronRight aria-hidden />
        </Button>
      </nav>
      <div key={puzzle.id} className="grid">
        {draw(puzzle, position + 1, onTry)}
      </div>
    </div>
  )
}
