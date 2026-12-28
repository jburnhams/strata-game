import { useRef } from 'react'
import { type BlockScene, EngineStage } from '../../engine'
import { poseFor, toWorld } from './camera'
import { CHAPTERS } from './chapters'
import { step } from './rules'
import { buildMaze, type Maze } from './scene'

const PACE = 0.3 // seconds a cell
const REST = 4 // cells' worth of standing by the treasure before setting off again

/** The hero walking a maze of this chapter from start to treasure, over and over. */
export function ChapterShow({ at, webgpuAvailable }: { at: number; webgpuAvailable?: boolean }) {
  const { show, plan, title } = CHAPTERS[at]!
  const maze = useRef<Maze | null>(null)
  const scene = useRef<BlockScene | null>(null)
  const time = useRef(0)
  // Every cell walked over, with the way faced on getting there: each step of the plan is a whole room, so two cells.
  const way = plan
    .flatMap(heading => [heading, heading])
    .reduce((cells, heading) => [...cells, { ...step(cells.at(-1)!, heading), facing: heading }], [{ ...show.start, facing: show.facing }])
  const side = show.grid.length
  return (
    <EngineStage
      label={title}
      webgpuAvailable={webgpuAvailable}
      className="absolute inset-0 min-h-0 rounded-none border-0"
      sceneOptions={{ sky: '#aee1f9', camera: { position: [0, 12, -3], lookAt: [0, 0, 0] } }}
      onOpen={opened => {
        scene.current = opened
        maze.current = buildMaze(opened, show)
      }}
      onFrame={dt => {
        time.current = (time.current + dt) % ((way.length + REST) * PACE)
        const done = time.current / PACE
        const whole = Math.min(Math.floor(done), way.length - 1)
        const [from, to] = [way[whole]!, way[whole + 1] ?? way[whole]!]
        const [a, b] = [toWorld(from, side), toWorld(to, side)]
        const share = Math.min(1, done - whole)
        const place = [a[0] + (b[0] - a[0]) * share, 0, a[2] + (b[2] - a[2]) * share] as const
        maze.current!.stand(place, to.facing)
        maze.current!.trail(way.slice(0, whole + 1), null)
        const pose = poseFor('whole', place, to.facing, side, scene.current!.aspect())
        scene.current!.aim(pose.from, pose.at)
      }}
    />
  )
}
