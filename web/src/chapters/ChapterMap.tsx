import { ArrowRight, Check, Dices, Lock, Star } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Button, SayAgain, useSayOnShow } from 'strata-react'
import { HoldButton } from '../screens/HoldButton'
import { FLOATING } from '../screens/immersive'
import type { BookState } from './useBook'
import { ALL_DONE, NEXT_OPEN, PICK } from './words'

const SPOT = 'relative size-11 min-w-0 rounded-full px-0'

type ChapterMapProps = {
  book: BookState
  /** The chapter whose last levels have just been done, if any. */
  praise?: number
  muted: boolean
  /** Whether the game has the whole window. */
  wide: boolean
  /** Fresh levels of a chapter, by its id, where there is a server to make them. */
  onFresh?: (chapter: string) => void
  /** While they are on their way, there is nowhere else to go. */
  busy?: boolean
}

/** Every chapter with its levels, to go to any of them. A chapter that is not open yet can be opened by holding its button. */
export function ChapterMap({ book, praise, muted, wide, onFresh, busy }: ChapterMapProps) {
  const { chapters, standing, done, goTo } = book
  const last = praise === chapters.length - 1
  const says = praise === undefined ? PICK : last ? ALL_DONE : NEXT_OPEN
  useSayOnShow(says, { muted })
  const here = useRef<HTMLLIElement>(null)
  useEffect(() => {
    here.current?.scrollIntoView?.({ block: 'center' }) // jsdom has no such thing
  }, [])
  // The first that is open and not done, or the one just done, is brought into view.
  const near = praise ?? standing.findIndex(({ open, left }) => open && left > 0)
  return (
    <main className={wide ? 'grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-2 pt-13' : 'grid content-start gap-3'}>
      <div className={`flex flex-wrap items-center gap-2 ${wide ? `${FLOATING} p-2` : ''}`}>
        <h2 className="sr-only">Chapters</h2>
        <p role="status" className="type-heading">
          {says}
        </p>
        <SayAgain text={says} />
        {praise !== undefined && !last && (
          <Button size="lg" variant="default" autoFocus className="ms-auto" onClick={() => goTo({ on: 'splash', chapter: praise + 1 })}>
            Next chapter
            <ArrowRight aria-hidden />
          </Button>
        )}
        {book.unsaved && (
          <p role="alert" className="type-body-sm text-danger">
            Your ticks could not be saved. They will be with the next one, if the connection is back.
          </p>
        )}
      </div>
      <ol aria-label="All chapters" className="grid content-start gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
        {chapters.map(({ id, title }, chapter) => {
          const { main, bonus, open, left } = standing[chapter]!
          const passed = left === 0
          return (
            <li
              key={id}
              ref={chapter === near ? here : undefined}
              aria-label={title}
              className={`grid content-start gap-2 rounded-surface border bg-card p-3 ${chapter === near ? 'border-2 border-primary' : 'border-border'}`}
            >
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  data-say=""
                  aria-label={`Chapter ${chapter + 1}, ${title}`}
                  disabled={!open || busy}
                  className="h-auto min-w-0 flex-1 justify-start gap-3 px-1 py-1 text-start whitespace-normal"
                  onClick={() => goTo({ on: 'splash', chapter })}
                >
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-full type-heading ${passed ? 'bg-[#2f7d4f] text-[#ffffff]' : 'bg-[#ffdf3d] text-[#1c1917]'}`}
                  >
                    {passed ? <Check aria-hidden className="size-5" /> : chapter + 1}
                  </span>
                  <span className="type-heading">{title}</span>
                </Button>
                {!open && (
                  <>
                    <Lock aria-label="Not open yet" className="size-5 text-muted-foreground" />
                    <HoldButton onHold={() => book.unlock(chapter)}>Open</HoldButton>
                  </>
                )}
              </div>
              {open && (
                <div role="group" aria-label={`Levels of ${title}`} className="flex flex-wrap items-center gap-2">
                  {main.map((level, index) => (
                    <Button
                      key={level.id}
                      variant="outline"
                      data-say=""
                      aria-label={`Level ${index + 1}, ${level.name}${done.includes(level.id) ? ', done' : ''}`}
                      disabled={busy}
                      className={`${SPOT} ${done.includes(level.id) ? 'border-[#2f7d4f] bg-[#dff3e4] text-[#1c4a2e]' : ''}`}
                      onClick={() => goTo({ on: 'levels', chapter, level: level.id })}
                    >
                      {done.includes(level.id) ? <Check aria-hidden /> : index + 1}
                    </Button>
                  ))}
                  {passed &&
                    bonus.map(level => (
                      <Button
                        key={level.id}
                        variant="outline"
                        data-say=""
                        aria-label={`Bonus level, ${level.name}${done.includes(level.id) ? ', done' : ''}`}
                        disabled={busy}
                        className={`${SPOT} border-[#c98a00] bg-[#fff3c4] text-[#8a5a00]`}
                        onClick={() => goTo({ on: 'levels', chapter, level: level.id })}
                      >
                        <Star aria-hidden fill={done.includes(level.id) ? 'currentColor' : 'none'} />
                      </Button>
                    ))}
                  {onFresh && (
                    <Button
                      variant="outline"
                      data-say=""
                      aria-label={`Surprise levels of ${title}`}
                      className={`${SPOT} ms-auto`}
                      disabled={busy}
                      onClick={() => onFresh(id)}
                    >
                      <Dices aria-hidden />
                    </Button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </main>
  )
}
