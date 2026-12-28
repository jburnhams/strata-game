import { useMemo, useRef, useState } from 'react'
import type { TheatreAssets } from './assets'
import { CHAPTERS } from './chapters'
import { direct } from './director'
import { parseScript } from './parser'
import { TheatreStage3D } from './TheatreStage3D'

const PAUSE = 1 // seconds between one performance and the next

type ChapterShowProps = { at: number; assets: TheatreAssets; webgpuAvailable?: boolean; wide?: boolean }

/** The cast acting out this chapter's own sentence to applause, over and over. */
export function ChapterShow({ at, assets, webgpuAvailable, wide }: ChapterShowProps) {
  const { plan, title } = CHAPTERS[at]!
  const { story, metaByName } = useMemo(() => direct(parseScript(plan), assets, 'sunny', 'present', 'right'), [plan, assets])
  const time = useRef(0)
  const [shown, setShown] = useState(0)
  return (
    <div className="absolute inset-0">
      <TheatreStage3D
        label={title}
        pose={story.sample(shown)}
        metaByName={metaByName}
        webgpuAvailable={webgpuAvailable}
        wide={wide}
        onFrame={dt => {
          time.current = (time.current + dt) % (story.duration + PAUSE)
          setShown(Math.min(time.current, story.duration))
        }}
      />
    </div>
  )
}
