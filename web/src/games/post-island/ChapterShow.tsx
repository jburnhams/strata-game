import { useRef, useState } from 'react'
import { type BlockScene, createPlayhead, EngineStage } from '../../engine'
import { CHAPTERS } from './chapters'
import { run } from './rules'
import { buildIsland, type Island, LOOK } from './scene'
import { tell } from './story'

const PAUSE = 1 // seconds between one go of the little show and the next

/** Her little show, over and over, with another ending each time. */
export function ChapterShow({ at, wide, webgpuAvailable }: { at: number; wide: boolean; webgpuAvailable?: boolean }) {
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
