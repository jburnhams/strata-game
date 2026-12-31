// The Treasure Maze: look at it, then walk to the treasure. Later chapters bring the camera down into the hedges, time
// the look and ration what helps (learning-research `games/treasure-maze/README.md`).
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye, ScanEye } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button, SayAgain, useSayOnShow } from 'strata-react'
import { type BlockScene, EngineStage, type Lens, openLens, useSounds } from '../../engine'
import type { MazeOut } from '../../api'
import { Book, ChapterSplash, useBook } from '../../chapters'
import { STATIC } from '../../publish'
import { RunRound, useFromFlashtap, useRun } from '../../runs'
import { GamePage } from '../../screens/GamePage'
import { FLOATING } from '../../screens/immersive'
import { Narration, SayButtons } from '../../speech'
import { Tutorial, useTaught } from '../../tutorial'
import type { GameComponentProps } from '../registry'
import { type SoundName, soundUrls } from './assets'
import { ChapterShow } from './ChapterShow'
import { CHAPTERS } from './chapters'
import { glide, type Pose, poseFor, toWorld, type View } from './camera'
import { type Move, MOVES } from './cast'
import { MiniMap } from './MiniMap'
import {
  type Heading,
  headingOf,
  hop,
  LEVELS,
  type Level,
  locked,
  reach,
  same,
  type Spot,
  step,
  towards,
  type Turn,
  type Walk,
  ahead,
  goesOn,
} from './rules'
import { buildMaze, type Maze } from './scene'
import { LESSON, LINES, SAY, SAY_BUTTON } from './words'

/** Seconds to walk from one cell to the next. */
export const PACE = 0.22
/** The same from behind the hero, slow enough to be walked and to let go in time. */
export const STRIDE = 0.6

const ARROWS: readonly { readonly way: Heading; readonly turn: Turn; readonly key: string; readonly Icon: typeof ArrowUp }[] = [
  { way: 'west', turn: 'left', key: 'ArrowLeft', Icon: ArrowLeft },
  { way: 'north', turn: 'ahead', key: 'ArrowUp', Icon: ArrowUp },
  { way: 'south', turn: 'back', key: 'ArrowDown', Icon: ArrowDown },
  { way: 'east', turn: 'right', key: 'ArrowRight', Icon: ArrowRight },
]
const TURN_NAMES: Record<Turn, string> = { ahead: 'Ahead', back: 'Turn back', left: 'Left', right: 'Right' }
const WAY_NAMES: Record<Heading, string> = { north: 'Up', south: 'Down', west: 'Left', east: 'Right' }

/** A walk under way. `back` is where mud sends the hero; `seen` counts the cells already put on the trail. */
type Going = Walk & { readonly from: Spot; readonly back: Spot; time: number; seen: number }

type GameProps = {
  level: Level
  number: number
  onFound: () => void
  muted: boolean
  play: (name: SoundName) => void
  lesson?: { readonly taught: boolean; readonly onTaught: () => void }
  webgpuAvailable?: boolean
  /** Looking through the hero's eyes, wherever a level watches from behind. */
  firstPerson: boolean
  onFirstPerson: (on: boolean) => void
}

function MazeGame({ level, number, onFound, muted, play, lesson, webgpuAvailable, firstPerson, onFirstPerson }: GameProps) {
  const page = useRef<HTMLElement>(null)
  const behind = level.camera === 'behind'
  const [at, setAt] = useState(level.start)
  const [facing, setFacing] = useState(level.facing)
  const [going, setGoing] = useState(false)
  const [set, setSet] = useState(false) // has set off, or pressed Go
  const [above, setAbove] = useState(false)
  const [looks, setLooks] = useState(level.zooms)
  const [left, setLeft] = useState(level.study)
  const [said, setSaid] = useState<string>(behind ? SAY.look : SAY.walk)
  const [found, setFound] = useState(false)
  const [hasKey, setHasKey] = useState(false)
  // Until the key is found the gate walks as hedge.
  const ground = hasKey ? level : locked(level)
  const [open, setOpen] = useState(lesson !== undefined && !lesson.taught)
  const [moved, setMoved] = useState(false)

  const maze = useRef<Maze | null>(null)
  const lens = useRef<Lens | null>(null)
  const scene = useRef<BlockScene | null>(null)
  const walk = useRef<Going | null>(null)
  const trail = useRef<Spot[]>([level.start])
  const pose = useRef<Pose | null>(null)
  const mapHero = useRef<SVGCircleElement>(null)
  const holding = useRef(false) // Ahead is being held down
  // Seconds into what Hazel is doing now, and whether she has just come out of the mud.
  const doing = useRef(0)
  const muddy = useRef(false)
  // Which move she is in and when it began, so each clip plays from its start.
  const playing = useRef<{ name: Move; since: number }>({ name: 'idle', since: 0 })
  const pace = behind ? STRIDE : PACE

  // From behind, the camera looks from above until the hero sets off, and again whenever asked.
  const mode: View = above || found || !set ? 'whole' : behind && firstPerson ? 'first' : level.camera

  useSayOnShow(open ? null : said, { muted })

  const setOff = () => {
    setSet(true)
    setSaid(SAY.walk)
  }
  const counting = behind && left !== null && !set && !open
  useEffect(() => {
    if (!counting) return
    const timer = setInterval(() => setLeft(now => now! - 1), 1000)
    return () => clearInterval(timer)
  }, [counting])
  useEffect(() => {
    if (counting && left === 0) setOff()
  }, [left])

  const start = (next: Walk, way: Heading) => {
    if (next.end === 'wall') {
      play('bump')
      const gate = level.gate
      // A hedge is met by holding a direction, which is fine: only a locked gate has something to say.
      if (!hasKey && gate && same(step(at, way), gate)) setSaid(SAY.locked)
      return
    }
    if (!set) setOff()
    else setSaid(SAY.walk)
    setAbove(false)
    setGoing(true)
    setMoved(true)
    play('tap')
    walk.current = { ...next, from: at, back: at, time: 0, seen: 0 }
    muddy.current = false
  }
  const busy = going || found || (behind && !set)
  const press = (arrow: (typeof ARROWS)[number]) => {
    if (busy) return
    if (!behind) return start(hop(ground, at, arrow.way), arrow.way)
    if (arrow.turn === 'ahead') return start(ahead(ground, at, facing), facing)
    // The other arrows only turn the hero where they stand, a quarter turn a press (or right round).
    setFacing(headingOf(facing, arrow.turn))
    setAbove(false)
    setSaid(SAY.walk)
    play('tap')
  }
  const tap = (spot: Spot) => {
    if (busy || !level.point) return
    const next = reach(ground, at, spot)
    if (next) start(next, next.facing)
  }
  const lookUp = () => {
    if (above) return setAbove(false)
    if (looks !== null) setLooks(looks - 1)
    setAbove(true)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const arrow = ARROWS.find(({ key }) => key === event.key)
    if (!arrow) return
    event.preventDefault()
    // From behind, a held key is one press: turning twice takes two, and Ahead watches for the key coming up.
    if (behind && event.repeat) return
    if (arrow.turn === 'ahead') holding.current = true
    press(arrow)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    const lift = (event: Event) => {
      if (!('key' in event) || event.key === 'ArrowUp') holding.current = false
    }
    window.addEventListener('keydown', listen)
    window.addEventListener('keyup', lift)
    window.addEventListener('blur', lift)
    return () => {
      window.removeEventListener('keydown', listen)
      window.removeEventListener('keyup', lift)
      window.removeEventListener('blur', lift)
    }
  }, [])

  const arrive = (now: Going) => {
    walk.current = null
    const last = now.cells[now.cells.length - 1]!
    if (now.end === 'trapped') {
      play('splash')
      muddy.current = true
      doing.current = 0
      setSaid(SAY.mud)
      setAt(now.back)
      setGoing(false)
      return
    }
    setFacing(now.facing)
    setAt(last)
    const key = level.key
    const fetched = !hasKey && key != null && now.cells.some(cell => same(cell, key))
    // Still held: on to the next square without a break, until a turning.
    if (behind && holding.current && !fetched && now.end === 'stopped' && goesOn(ground, last, now.facing)) {
      const spare = now.time - now.cells.length * pace
      walk.current = { ...ahead(ground, last, now.facing), from: last, back: now.back, time: spare, seen: 0 }
      return
    }
    setGoing(false)
    if (fetched) {
      play('cheer')
      setSaid(SAY.key)
      setHasKey(true)
      maze.current!.unlock()
    }
    if (now.end !== 'found') return
    play('cheer')
    setSaid(SAY.found)
    setFound(true)
    doing.current = 0
    onFound()
  }

  const frame = (dt: number) => {
    // The stage draws no frame before it has opened.
    const built = maze.current!
    built.live(dt)
    const open3d = scene.current!
    const side = level.grid.length
    let place = toWorld(at, side)
    let heading = facing
    const now = walk.current
    if (now) {
      now.time += dt
      const done = now.time / pace
      const whole = Math.min(Math.floor(done), now.cells.length)
      const from = whole === 0 ? now.from : now.cells[whole - 1]!
      const to = now.cells[whole] ?? from
      const share = whole < now.cells.length ? done - whole : 0
      const [a, b] = [toWorld(from, side), toWorld(to, side)]
      place = [a[0] + (b[0] - a[0]) * share, 0, a[2] + (b[2] - a[2]) * share]
      // Each leg is faced as it is walked, so the hero and the view turn at the bends.
      heading = whole < now.cells.length ? towards(from, to) : now.facing
      // Walking over a place again freshens its trail.
      trail.current.push(...now.cells.slice(now.seen, whole))
      now.seen = whole
      if (whole === now.cells.length) arrive(now)
    }
    built.stand(place, heading)
    // She hops at her treat, shivers after mud, walks while she walks, and peers about when left waiting.
    doing.current += dt
    const waited = !found && !walk.current
    // The shiver is three times its clip, and the peer window is exactly one of its own.
    const name: Move = found
      ? 'jump'
      : !waited
        ? 'walk'
        : muddy.current && doing.current < 3 * MOVES.shiver
          ? 'shiver'
          : doing.current % 9 > 9 - MOVES.peer
            ? 'peer'
            : 'idle'
    if (name !== playing.current.name || doing.current < playing.current.since) {
      playing.current = { name, since: doing.current }
    }
    built.move(name, doing.current - playing.current.since)
    if (found) built.raise(doing.current)
    // The map follows each frame, not each arrival: cells back from the scene's metres.
    mapHero.current?.setAttribute('cx', String(place[0] + side / 2))
    mapHero.current?.setAttribute('cy', String(side / 2 - place[2]))
    built.hero.visible(mode !== 'first')
    built.trail(trail.current, level.trail)
    const goal = poseFor(mode, place, heading, side, open3d.aspect())
    pose.current = pose.current ? glide(pose.current, goal, dt) : goal
    open3d.aim(pose.current.from, pose.current.at)
    // From high over the maze all of it is the puzzle, so all of it is sharp; from nearer, the far hedges go soft.
    const { from, at: seen } = pose.current
    lens.current!.focus(mode === 'whole' ? null : Math.hypot(from[0] - seen[0], from[1] - seen[1], from[2] - seen[2]))
  }

  const steps = [
    { say: LESSON.maze, at: 'maze' },
    { say: LESSON.arrow, at: 'arrows', todo: true, over: moved && !going },
    { say: LESSON.go, at: 'maze', mood: 'cheer' as const },
  ]

  return (
    // The words are along the top, between the corners, and what is pressed is along the bottom of an upright screen and
    // down the side of any other. The maze has the rest: nothing lies over a hedge that hides a turning.
    <main
      ref={page}
      className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-2 landscape:grid-cols-[minmax(0,1fr)_auto] landscape:grid-rows-[auto_minmax(0,1fr)]"
    >
      <div
        className={`${FLOATING} max-w-xl justify-self-center px-3 py-1 text-center portrait:mt-14 landscape:col-span-2 landscape:mx-56 landscape:max-[1100px]:me-36`}
      >
        <h2 className="sr-only">
          {number}. {level.name}
        </h2>
        <p className="sr-only">{CHAPTERS.find(({ id }) => id === level.chapter)!.hint}</p>
        {open ? (
          <Tutorial
            steps={steps}
            within={page}
            muted={muted}
            onEnd={() => {
              setOpen(false)
              lesson!.onTaught()
            }}
          />
        ) : (
          <div className="flex items-center justify-center gap-1">
            <p role="status" className="type-body">
              {said}
            </p>
            <SayAgain text={said} />
          </div>
        )}
      </div>
      <div data-teach="maze" className="relative min-h-0">
        <EngineStage
          label={`Maze ${number}, ${level.name}`}
          webgpuAvailable={webgpuAvailable}
          className="absolute inset-0 min-h-0 rounded-none border-0"
          sceneOptions={{ sky: '#aee1f9', camera: { position: [0, 12, -3], lookAt: [0, 0, 0] } }}
          postProcessing
          onOpen={(opened, app) => {
            scene.current = opened
            lens.current = openLens(app, null)
            maze.current = buildMaze(opened, level)
          }}
          onFrame={frame}
        />
        {/* Over the picture, so a child can press the maze itself where the chapter allows it. */}
        {level.point && <PressGrid level={level} onPress={tap} scene={scene} />}
        {/* From the start, wherever the view comes down into the maze. It lets presses through to the maze under it. */}
        {level.overview && level.camera !== 'whole' && (
          <div className="pointer-events-none absolute end-2 top-2 landscape:min-[900px]:translate-x-[calc(100%+1rem)]">
            <MiniMap level={level} hero={at} unlocked={hasKey} dot={mapHero} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2 landscape:w-40 landscape:flex-col landscape:flex-nowrap landscape:justify-end landscape:min-[900px]:w-56">
        {behind && !set ? (
          <Button size="lg" variant="default" data-say="Go" onClick={setOff}>
            {left === null ? 'Go' : `Go (${left})`}
          </Button>
        ) : (
          <div role="group" aria-label="Arrows" data-teach="arrows" className="grid grid-cols-4 gap-2 landscape:grid-cols-2">
            {ARROWS.map(arrow => (
              <Button
                key={arrow.key}
                size="lg"
                variant="outline"
                className="size-16 p-0 landscape:min-[900px]:size-20 landscape:min-[900px]:[&>svg]:size-9!"
                aria-label={behind ? TURN_NAMES[arrow.turn] : WAY_NAMES[arrow.way]}
                // Ahead stays live while walking, so letting go of it is heard.
                disabled={behind && arrow.turn === 'ahead' ? found : busy}
                {...(behind && arrow.turn === 'ahead'
                  ? {
                      onPressStart: () => {
                        holding.current = true
                        press(arrow)
                      },
                      onPressEnd: () => (holding.current = false),
                    }
                  : { onClick: () => press(arrow) })}
              >
                <arrow.Icon aria-hidden />
              </Button>
            ))}
          </div>
        )}
        {behind && set && !found && (
          <Button
            variant="outline"
            className="h-12 landscape:w-full"
            aria-pressed={firstPerson}
            onClick={() => onFirstPerson(!firstPerson)}
          >
            <ScanEye aria-hidden />
            Hero’s eyes
          </Button>
        )}
        {level.camera !== 'whole' && set && !found && (
          <Button
            variant="outline"
            className="h-12 landscape:w-full"
            data-say={above ? SAY_BUTTON.down : SAY_BUTTON.above}
            disabled={going || (!above && looks === 0)}
            onClick={lookUp}
          >
            <Eye aria-hidden />
            {above ? 'Come down' : looks === null ? 'Look from above' : `Look from above (${looks})`}
          </Button>
        )}
      </div>
    </main>
  )
}

/** A button on every open cell, laid where the camera draws it, so pointing works however the picture is shaped. */
function PressGrid({
  level,
  onPress,
  scene,
}: {
  level: Level
  onPress: (spot: Spot) => void
  scene: { readonly current: BlockScene | null }
}) {
  const side = level.grid.length
  const press = (event: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect()
    const share = [(event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height] as const
    // The nearest cell to where the press landed, as the picture shows them.
    const near = level.grid
      .flatMap((row, y) => Array.from(row).map((mark, x) => ({ x, y, mark })))
      .filter(({ mark }) => mark !== '#')
      .map(({ x, y }) => {
        const [wx, , wz] = toWorld({ x, y }, side)
        const seen = scene.current?.onPicture(wx, 0, wz)
        return { x, y, away: seen ? Math.hypot(seen[0] - share[0], seen[1] - share[1]) : Infinity }
      })
      .sort((a, b) => a.away - b.away)[0]!
    if (near.away < Infinity) onPress({ x: near.x, y: near.y })
  }
  return (
    <button type="button" aria-label="Walk to where you press" data-say="" className="absolute inset-0 cursor-pointer" onClick={press} />
  )
}

/** The mazes made by hand, in chapters, or fresh ones from the server (`treasure_maze.py`). */
export function TreasureMazeView({ onExit, playerId, storage, webgpuAvailable }: GameComponentProps) {
  // A run in the address (Flashtap's, say) is played and reported; otherwise the mazes made by hand.
  const run = useRun('treasure-maze', playerId)
  const flashtap = useFromFlashtap()
  const book = useBook({ slug: 'treasure-maze', chapters: CHAPTERS, levels: LEVELS, playerId, storage })
  // Flashtap's run opens with its chapter's splash screen. Surprise mazes from the map do not: that has been seen.
  const [opened, setOpened] = useState(!flashtap)
  const [muted, setMuted] = useState(false)
  const [firstPerson, setFirstPerson] = useState(false)
  const [taught, setTaught] = useTaught('treasure-maze', playerId)
  const play = useSounds(soundUrls, muted)
  const draw = (level: Level, number: number, onTry: (done: boolean) => void, chapter: number) => (
    <MazeGame
      level={level}
      number={number}
      onFound={() => onTry(true)}
      muted={muted}
      play={play}
      lesson={chapter === 0 && number === 1 && level.point ? { taught, onTaught: setTaught } : undefined}
      webgpuAvailable={webgpuAvailable}
      firstPerson={firstPerson}
      onFirstPerson={setFirstPerson}
    />
  )
  const picture = (chapter: number) => <ChapterShow key={chapter} at={chapter} webgpuAvailable={webgpuAvailable} />
  const toMap = () => {
    run.close()
    book?.goTo({ on: 'map' })
  }
  return (
    <Narration game="treasure-maze" lines={LINES}>
      <SayButtons muted={muted}>
        <GamePage
          title="The Treasure Maze"
          onExit={onExit}
          muted={muted}
          onMuted={setMuted}
          onChapters={toMap}
          chaptersOff={run.id === null && book?.page.on === 'map'}
          waiting={run.starting && 'Growing some surprises…'}
          failed={run.failed && 'The surprises did not arrive. Try again.'}
          className="bg-[#6cc0f2]"
        >
          {STATIC || run.id === null ? (
            book && (
              <Book
                book={book}
                doneWord="found"
                draw={draw}
                picture={picture}
                // Fresh mazes are made by the server, which the static edition does without.
                onFresh={STATIC ? undefined : run.startChapter}
                busy={run.starting}
                muted={muted}
              />
            )
          ) : (
            <RunRound<MazeOut>
              id={run.id}
              doneWord="found"
              draw={(level, number, onTry, made) =>
                opened ? (
                  draw(level, number, onTry, made.chapter!)
                ) : (
                  <ChapterSplash chapter={CHAPTERS[made.chapter!]!} at={made.chapter!} muted={muted} onGo={() => setOpened(true)}>
                    {picture(made.chapter!)}
                  </ChapterSplash>
                )
              }
              onEnd={toMap}
              busy={run.starting}
            />
          )}
        </GamePage>
      </SayButtons>
    </Narration>
  )
}
