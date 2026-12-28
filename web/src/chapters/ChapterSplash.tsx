import type { ReactNode } from 'react'
import { Button, SayAgain, useSayOnShow } from 'strata-react'
import { FLOATING } from '../screens/immersive'
import type { Chapter } from './progress'
import { useCountdown } from './useCountdown'
import { opening } from './words'

type ChapterSplashProps = {
  chapter: Chapter
  /** Which it is, from 0. */
  at: number
  muted: boolean
  /** Whether the game has the whole window. */
  wide: boolean
  onGo: () => void
  /** The picture: what is new, in play. It fills the space it is given. */
  children: ReactNode
}

/** A chapter's title on a sign, over a picture of the new thing it brings. */
export function ChapterSplash({ chapter, at, muted, wide, onGo, children }: ChapterSplashProps) {
  const { title, hint } = chapter
  const says = opening(chapter, at)
  useSayOnShow(says, { muted })
  const left = useCountdown(says, onGo)
  return (
    // Full screen, what is new stands under the picture of a phone held upright and beside that of one held sideways.
    <main
      className={
        wide
          ? 'grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-2 pt-13 landscape:grid-cols-[minmax(0,1fr)_minmax(13rem,18rem)] landscape:grid-rows-[minmax(0,1fr)]'
          : 'grid grid-rows-[1fr_auto] gap-3'
      }
    >
      <div className={wide ? 'grid min-h-0 grid-rows-[auto_minmax(0,1fr)]' : 'grid grid-rows-[auto_minmax(13rem,1fr)]'}>
        {/* An airmail edge round a pillar-box red sign. */}
        <div className="z-10 -mb-8 w-full max-w-xl justify-self-center rounded-surface bg-[repeating-linear-gradient(135deg,#d64545_0_14px,#ffffff_14px_28px,#3b74d9_28px_42px,#ffffff_42px_56px)] p-2 shadow-lg">
          <div className="grid justify-items-center gap-1 rounded-control bg-[#b3262d] px-4 py-3 text-center text-[#ffffff]">
            <p className="type-caption rounded-full bg-[#ffdf3d] px-3 py-0.5 text-[#1c1917]">Chapter {at + 1}</p>
            <h2 className={wide ? 'type-title' : 'type-display'}>{title}</h2>
          </div>
        </div>
        <div className="relative overflow-hidden rounded-surface">{children}</div>
      </div>
      <section
        aria-label="What is new"
        className={`grid justify-items-center text-center ${wide ? `${FLOATING} max-h-full gap-2 self-end overflow-y-auto p-2` : 'gap-3 rounded-surface border border-border bg-card p-4'}`}
      >
        <div className="flex items-center gap-1">
          <p role="status" className={wide ? 'type-heading' : 'type-title'}>
            {hint}
          </p>
          <SayAgain text={says} />
        </div>
        <Button size="lg" variant="default" data-say="Let’s go!" autoFocus onClick={onGo} className="min-w-48">
          Let’s go!
          {/* Seen and not said: the button keeps its name while it counts. */}
          {left !== null && (
            <span aria-hidden className="tabular-nums">
              {left}
            </span>
          )}
        </Button>
      </section>
    </main>
  )
}
