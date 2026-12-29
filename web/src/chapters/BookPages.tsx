// What a game with one open scene shows between levels: the map of chapters, or the splash screen of the one about to start.
import type { ComponentProps } from 'react'
import { SayButtons } from '../speech/SayButtons'
import { ChapterMap } from './ChapterMap'
import { ChapterSplash } from './ChapterSplash'
import type { Chapter } from './progress'

type MapProps = ComponentProps<typeof ChapterMap>

/** What of `useBookPlay` is drawn between levels. */
type Play = {
  /** Null only until it is known, when neither page is up. */
  book: MapProps['book'] | null
  praise: MapProps['praise']
  starting: MapProps['busy']
  begin: () => void
}

type BookPagesProps = {
  play: Play
  chapters: readonly Chapter[]
  /** The chapter whose splash screen is up, or null for the map. */
  showing: number | null
  muted: boolean
  /** Asks for surprise levels. Undefined where there can be none, so that the map has no button for them. */
  onFresh: MapProps['onFresh']
}

export function BookPages({ play, chapters, showing, muted, onFresh }: BookPagesProps) {
  if (showing === null) return <ChapterMap book={play.book!} praise={play.praise} muted={muted} onFresh={onFresh} busy={play.starting} />
  return (
    // The picture is the game's own scene, behind it.
    <ChapterSplash chapter={chapters[showing]!} at={showing} muted={muted} onGo={play.begin}>
      {null}
    </ChapterSplash>
  )
}

/** The same, over the whole of the game's page. */
export function BookOverlay(props: BookPagesProps) {
  return (
    <div className="absolute inset-0 p-2" onPointerDown={event => event.stopPropagation()}>
      <SayButtons muted={props.muted}>
        <BookPages {...props} />
      </SayButtons>
    </div>
  )
}
