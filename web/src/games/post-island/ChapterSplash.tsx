import { useRef, useState } from 'react'
import { Button, SayAgain, useSayOnShow } from 'strata-react'
import { type BlockScene, createPlayhead, EngineStage } from '../../engine'
import { FLOATING } from '../../screens/immersive'
import { CHAPTERS, opening } from './chapters'
import { run } from './rules'
import { buildIsland, type Island, LOOK } from './scene'
import { tell } from './story'

const PAUSE = 1 // seconds between one go of the little show and the next

/** Her little show, over and over, with another ending each time. */
function Show({ at, wide, webgpuAvailable }: { at: number; wide: boolean; webgpuAvailable?: boolean }) {
  const { show, plan, title } = CHAPTERS[at]!
  const island = useRef<Island | null>(null)
  const begin = (go: number) => {
    const story = tell(run(show, plan), go)
    const head = createPlayhead(story.duration)
    head.play()
    return { story, head, go, wait: PAUSE }
  }
  const [first] = useState(() => begin(0))
  const now = useRef(first)
  return (
    <EngineStage
      label={title}
      webgpuAvailable={webgpuAvailable}
      className={wide ? 'absolute inset-0 min-h-0 rounded-none border-0' : 'absolute inset-0 min-h-0'}
      onOpen={(scene: BlockScene) => {
        island.current = buildIsland(scene, show)
      }}
      sceneOptions={LOOK}
      onFrame={dt => {
        const showing = now.current
        showing.head.tick(dt)
        island.current?.show(showing.story.sample(showing.head.time))
        if (showing.head.playing) return
        showing.wait -= dt
        if (showing.wait <= 0) now.current = begin(showing.go + 1)
      }}
    />
  )
}

type ChapterSplashProps = {
  /** The chapter to open with, from 0. */
  chapter: number
  muted: boolean
  busy?: boolean
  /** Another chapter can be looked at and chosen. Not when Flashtap has chosen the level. */
  choose: boolean
  onGo: (chapter: number) => void
  webgpuAvailable?: boolean
  /** Whether the game has the whole window. */
  wide: boolean
}

/** A chapter's title on a post office sign, over an island where she meets the new thing. */
export function ChapterSplash({ chapter, muted, busy, choose, onGo, webgpuAvailable, wide }: ChapterSplashProps) {
  const [at, setAt] = useState(chapter)
  const { id, title, hint } = CHAPTERS[at]!
  useSayOnShow(opening(at), { muted })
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
        <div className="relative overflow-hidden rounded-surface">
          <Show key={id} at={at} wide={wide} webgpuAvailable={webgpuAvailable} />
        </div>
      </div>
      <section
        aria-label="What is new"
        className={`grid justify-items-center text-center ${wide ? `${FLOATING} max-h-full gap-2 self-end overflow-y-auto p-2` : 'gap-3 rounded-surface border border-border bg-card p-4'}`}
      >
        <div className="flex items-center gap-1">
          <p role="status" className={wide ? 'type-heading' : 'type-title'}>
            {hint}
          </p>
          <SayAgain text={opening(at)} />
        </div>
        <Button size="lg" variant="default" autoFocus disabled={busy} onClick={() => onGo(at)} className="min-w-48">
          Let’s go!
        </Button>
        {choose && (
          <div role="group" aria-label="Chapters" className="flex flex-wrap justify-center gap-2">
            {CHAPTERS.map((other, index) => (
              <Button
                key={other.id}
                size="sm"
                variant="outline"
                aria-label={`Chapter ${index + 1}, ${other.title}`}
                data-say=""
                aria-pressed={index === at}
                className={`${wide ? 'size-9 min-w-0 px-0' : 'size-11'} rounded-full aria-pressed:border-primary aria-pressed:bg-info-subtle`}
                onClick={() => setAt(index)}
              >
                {index + 1}
              </Button>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
