import { useRef, useState } from 'react'
import { Button, SayAgain, useSayOnShow } from 'strata-react'
import { type BlockScene, createPlayhead, EngineStage, type Playhead, type Sequence } from '../../engine'
import { CHAPTERS, opening } from './chapters'
import { run } from './rules'
import { buildIsland, type Island } from './scene'
import { type Pose, tell } from './story'

const PAUSE = 1 // seconds between one go of the little show and the next

/** Her little show, over and over, with another ending each time. */
function Show({ at, webgpuAvailable }: { at: number; webgpuAvailable?: boolean }) {
  const { show, plan, title } = CHAPTERS[at]!
  const island = useRef<Island | null>(null)
  const now = useRef<{ story: Sequence<Pose>; head: Playhead; go: number; wait: number } | null>(null)
  const start = (go: number) => {
    const story = tell(run(show, plan), go)
    const head = createPlayhead(story.duration)
    head.play()
    now.current = { story, head, go, wait: PAUSE }
  }
  return (
    <EngineStage
      label={title}
      webgpuAvailable={webgpuAvailable}
      className="absolute inset-0 min-h-0"
      onOpen={(scene: BlockScene) => {
        island.current = buildIsland(scene, show)
        start(0)
      }}
      onFrame={dt => {
        const showing = now.current
        if (!showing) return
        showing.head.tick(dt)
        island.current?.show(showing.story.sample(showing.head.time))
        if (showing.head.playing) return
        showing.wait -= dt
        if (showing.wait <= 0) start(showing.go + 1)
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
}

/** A chapter's title on a post office sign, over an island where she meets the new thing. */
export function ChapterSplash({ chapter, muted, busy, choose, onGo, webgpuAvailable }: ChapterSplashProps) {
  const [at, setAt] = useState(chapter)
  const { id, title, hint } = CHAPTERS[at]!
  useSayOnShow(opening(at), { muted })
  return (
    <main className="grid grid-rows-[1fr_auto] gap-3">
      <div className="grid grid-rows-[auto_minmax(13rem,1fr)]">
        {/* An airmail edge round a pillar-box red sign. */}
        <div className="z-10 -mb-8 w-full max-w-xl justify-self-center rounded-surface bg-[repeating-linear-gradient(135deg,#d64545_0_14px,#ffffff_14px_28px,#3b74d9_28px_42px,#ffffff_42px_56px)] p-2 shadow-lg">
          <div className="grid justify-items-center gap-1 rounded-control bg-[#b3262d] px-4 py-3 text-center text-[#ffffff]">
            <p className="type-caption rounded-full bg-[#ffdf3d] px-3 py-0.5 text-[#1c1917]">Chapter {at + 1}</p>
            <h2 className="type-display">{title}</h2>
          </div>
        </div>
        <div className="relative overflow-hidden rounded-surface">
          <Show key={id} at={at} webgpuAvailable={webgpuAvailable} />
        </div>
      </div>
      <section
        aria-label="What is new"
        className="grid justify-items-center gap-3 rounded-surface border border-border bg-card p-4 text-center"
      >
        <div className="flex items-center gap-1">
          <p role="status" className="type-title">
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
                className="size-11 rounded-full aria-pressed:border-primary aria-pressed:bg-info-subtle"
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
