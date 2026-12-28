// The one layout every game has: its picture takes the window, and the controls float over it.
import { House, LayoutGrid, Maximize, Minimize, Volume2, VolumeX } from 'lucide-react'
import type { PointerEventHandler, ReactNode, Ref } from 'react'
import { Button } from 'strata-react'
import { STATIC } from '../publish'
import { useFromFlashtap } from '../runs'
import { HoldButton } from './HoldButton'
import { FLOATING, useFullScreen } from './immersive'

type GamePageProps = {
  title: string
  onExit: () => void
  /** Left out in a game that makes no sound. */
  muted?: boolean
  onMuted?: (muted: boolean) => void
  /** To the map of chapters. Left out in a game without them. */
  onChapters?: () => void
  /** There already, or not able to go. */
  chaptersOff?: boolean
  /** The game's own controls, beside the shared ones. */
  controls?: ReactNode
  /** Fresh levels are on their way, or did not come: what to say about it. */
  waiting?: string | false
  failed?: string | false
  /** The page behind the picture: its colour, usually. */
  className?: string
  onPointerDown?: PointerEventHandler<HTMLDivElement>
  ref?: Ref<HTMLDivElement>
  children: ReactNode
}

/** A game's page. The row of controls is in the top corner and is a line high: `pt-14` clears it. */
export function GamePage({
  title,
  onExit,
  muted,
  onMuted,
  onChapters,
  chaptersOff,
  controls,
  waiting,
  failed,
  className = 'bg-background',
  onPointerDown,
  ref,
  children,
}: GamePageProps) {
  // Flashtap's page around this one has the name and the way out, and decides how much of the screen a game has.
  const flashtap = useFromFlashtap()
  const { on, can, toggle } = useFullScreen(!flashtap)
  return (
    // What is shown in place of a game that did not load starts below the row of controls.
    <div
      ref={ref}
      data-full
      className={`fixed inset-0 isolate grid grid-rows-[minmax(0,1fr)] overflow-hidden p-2 *:min-h-0 [&_div>div[role=alert]]:mt-14 ${className}`}
      onPointerDown={onPointerDown}
    >
      <header
        className={`${FLOATING} absolute start-2 top-2 z-20 flex max-w-[calc(100%-1rem)] flex-wrap items-center gap-1 p-1 max-[380px]:gap-0 max-[380px]:[&_button]:px-2`}
        // A press here is not one on the picture.
        onPointerDown={event => event.stopPropagation()}
      >
        <h1 className="sr-only">{title}</h1>
        {/* On the public site a tap goes home; at home a hold stops a child leaving by accident. */}
        {!flashtap &&
          (STATIC ? (
            <Button size="sm" variant="ghost" onClick={onExit}>
              <House aria-hidden />
              <span className="sr-only">Games</span>
            </Button>
          ) : (
            <HoldButton onHold={onExit}>Games</HoldButton>
          ))}
        {!flashtap && onChapters && (
          <Button size="sm" variant="ghost" disabled={chaptersOff} onClick={onChapters}>
            <LayoutGrid aria-hidden />
            <span className="sr-only">Chapters</span>
          </Button>
        )}
        {controls}
        {waiting && (
          <p role="status" className="type-body-sm">
            {waiting}
          </p>
        )}
        {failed && (
          <p role="alert" className="type-body-sm text-danger">
            {failed}
          </p>
        )}
        {onMuted && (
          <Button size="sm" variant="ghost" aria-label="Sound" data-say="" aria-pressed={!muted} onClick={() => onMuted(!muted)}>
            {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
          </Button>
        )}
        {can && (
          <Button size="sm" variant="ghost" aria-label="Full screen" data-say="" aria-pressed={on} onClick={toggle}>
            {on ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
          </Button>
        )}
      </header>
      {children}
    </div>
  )
}
