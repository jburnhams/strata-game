// A van floor in squares and the load on the apron. Pick a piece up, tap a square, turn it, and press Dispatch to find out
// whether it all goes, and whether it can all get out again in order.
import { RotateCw, Truck, Undo2 } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button, useLoad } from 'strata-react'
import { ChapterMap, ChapterSplash, useBookPlay } from '../../chapters'
import { type Act, createActs, type Room, RoomStage, SPOT, useSounds, useSpots } from '../../engine'
import { GamePage } from '../../screens/GamePage'
import { Loading } from '../../screens/Loading'
import { Notice } from '../../screens/Notice'
import { Narration, SayButtons, SayThings, Spoken } from '../../speech'
import { Tutorial, useTaught } from '../../tutorial'
import type { GameComponentProps } from '../registry'
import { loadWorldCatalog } from '../world'
import { soundUrls } from './assets'
import { CHAPTERS, type Level, LEVELS } from './chapters'
import { type Depot, openDepot, ROOM, type Scene } from './depot'
import { lesson, planFor } from './lesson'
import { blocked, clashes, hint, type Job, occupied, type Packed, type Piece, type Pose, squares } from './rules'
import { LINES, PARTS } from './voice'
import { harmOf } from './weights'
import { asks, CALLED, goes, inTheWay, LOOK, NO_ROOM, phrases, PLACES, RIGHT, stuck, waiting } from './words'

const EMPTY: Scene = { packed: {}, held: null, marked: [] }

const without = (packed: Packed, id: string): Packed => Object.fromEntries(Object.entries(packed).filter(([one]) => one !== id))

export function FreightShiftView({ onExit, playerId, storage, webgpuAvailable }: GameComponentProps) {
  const play = useBookPlay<Job, Level>({ slug: 'freight-shift', chapters: CHAPTERS, levels: LEVELS, playerId, storage })
  // Only for how a bump looks, so the game waits for nothing and says nothing if it does not come.
  const world = useLoad({ queryKey: ['world-catalog'], queryFn: () => loadWorldCatalog() })
  const [muted, setMuted] = useState(false)
  const sound = useSounds(soundUrls, muted)
  const [depot, setDepot] = useState<Depot | null>(null)
  const spotsRoom = useRef<Room>(null)
  const [van, setVan] = useState<Scene>(EMPTY)
  const [past, setPast] = useState<readonly Packed[]>([])
  const [testing, setTesting] = useState(false)
  const [sent, setSent] = useState(false)
  const [said, setSaid] = useState({ text: '', n: 0 })
  /** How much help has been asked for on this job: first a look at the space, then the piece that goes there. */
  const [helped, setHelped] = useState(0)
  const [acts] = useState(createActs)
  const spots = useSpots()
  const page = useRef<HTMLDivElement>(null)
  const [taught, setTaught] = useTaught('freight-shift', playerId)
  /** Where Pip has the pieces go, while Pip is guiding; and the one thing Pip has asked to be pressed. */
  const [plan, setPlan] = useState<Packed | null>(null)
  const [asked, setAsked] = useState<string | null>(null)
  /** While Pip guides, only what Pip has just asked for does anything. */
  const may = (what: string) => !plan || asked === what
  const named = useRef<(name: string) => void>(null)
  const job = play.puzzle
  const over = depot && play.on !== 'levels' ? play.on : null
  const showing = over === 'splash' ? play.chapter : null
  const playing = job !== null && !over

  const say = (text: string) => setSaid(before => ({ text, n: before.n + 1 }))

  const welcome = useEffectEvent((into: Depot, next: Job) => {
    acts.cut()
    into.welcome(next)
    into.show(EMPTY)
    setVan(EMPTY)
    setPast([])
    setTesting(false)
    setSent(false)
    setHelped(0)
    const lessonNow = taught ? null : planFor(next)
    setPlan(lessonNow)
    setAsked(null)
    say(lessonNow ? '' : asks(next))
  })
  // Before the welcome below: where one render both ends a test and brings the next job, `van` is still the last
  // job's, so it is drawn while the depot is still on that job, and the welcome then clears it.
  useEffect(() => {
    if (!testing) depot?.show(van)
  }, [depot, van, testing])
  useEffect(() => {
    if (!depot) return
    if (job) return welcome(depot, job)
    acts.cut()
    say('')
    // The splash screen stands in front of the chapter's first van.
    if (showing !== null) {
      depot.welcome(LEVELS.find(level => level.chapter === CHAPTERS[showing]!.id)!)
      depot.show(EMPTY) // the last job's load is not this van's
      setVan(EMPTY)
    }
  }, [depot, job, showing])

  const editable = playing && !testing && !sent
  /** A finished edit: the load as it was is kept to go back to. */
  const edit = (packed: Packed) => {
    setPast(before => [...before, van.packed])
    setVan({ packed, held: null, marked: [] })
  }
  const endLesson = () => {
    setPlan(null)
    setTaught()
  }
  const lift = (piece: Piece) => {
    const at = van.packed[piece.id] ?? null
    sound('lift')
    setVan({ packed: van.packed, held: { id: piece.id, pose: at, turn: at?.turn ?? piece.turn }, marked: [] })
  }
  const heldPiece = job?.pieces.find(piece => piece.id === van.held?.id) ?? null
  const tap = (x: number, z: number) => {
    if (!job || !editable) return
    if (!van.held || !heldPiece) {
      const id = occupied(job, van.packed).get(`${x},${z}`)
      const piece = job.pieces.find(one => one.id === id)
      if (piece && may(`piece-${piece.id}`)) lift(piece)
      return
    }
    if (!may(`square-${x}-${z}`)) return
    const pose: Pose = { x, z, turn: van.held.turn }
    if (clashes(job, heldPiece, pose, van.packed).length) {
      // It stays in the hand, over the square that was tried, so that what clashes can be seen.
      say(NO_ROOM)
      return setVan({ ...van, held: { ...van.held, pose } })
    }
    depot!.happen(heldPiece.id, 'dropped', () => sound('drop'))
    edit({ ...van.packed, [heldPiece.id]: pose })
  }
  const turn = () => {
    if (!editable || !van.held || !may('turn')) return
    const next = (van.held.turn + 1) % 4
    sound('turn', 0.6)
    setVan({ ...van, held: { ...van.held, turn: next, pose: van.held.pose && { ...van.held.pose, turn: next } } })
  }
  const unpack = () => {
    // Its button is off unless something is held and can be moved.
    if (!may('apron')) return
    const { id } = van.held!
    if (van.packed[id]) edit(without(van.packed, id))
    else setVan({ ...van, held: null })
  }
  const cancel = () => editable && may('cancel') && setVan({ ...van, held: null })
  const undo = () => {
    // Its button is off until something has been done.
    if (!may('undo')) return
    const before = past.at(-1)!
    setPast(past.slice(0, -1))
    setVan({ packed: before, held: null, marked: [] })
  }

  const dispatch = () => {
    if (testing) return acts.skip()
    if (!job || !depot || !editable || !may('dispatch')) return
    const guided = plan !== null
    if (guided) endLesson()
    const left = job.pieces.find(piece => !van.packed[piece.id])
    if (left) {
      depot.marlow('point')
      setVan({ ...van, held: null })
      return say(waiting(left.cargo))
    }
    const packed = van.packed
    const fault = blocked(job, packed)
    setTesting(true)
    setVan({ packed, held: null, marked: [] })
    depot.show({ packed, held: null, marked: [] })
    const by = (id: string) => job.pieces.find(piece => piece.id === id)!
    const acted: Act[] = [{ seconds: 0.4, start: () => depot.marlow('idle') }]
    // Stop by stop, what is due slides straight out of the doors.
    for (let stop = 1; stop < (fault?.[0] ?? job.stops.length + 1); stop += 1)
      for (const piece of job.pieces.filter(one => one.stop === stop).toSorted((a, b) => packed[b.id]!.x - packed[a.id]!.x))
        acted.push({
          seconds: 0.9,
          start: () => sound('lift'),
          step: t => depot.leave(piece.id, packed[piece.id]!, t),
          end: () => depot.gone(piece.id),
        })
    if (fault) {
      const [stop, wanted, other] = fault
      const front = Math.max(...squares(by(wanted), packed[wanted]!).map(c => c[0]))
      const gap = Math.max(0.1, Math.min(...squares(by(other), packed[other]!).map(c => c[0])) - front - 1)
      acted.push(
        {
          seconds: 0.9,
          step: t => depot.leave(wanted, packed[wanted]!, t, gap),
          end: () => {
            sound('bump')
            depot.happen(other, harmOf(world.status === 'ready' ? world.data : [], by(wanted).cargo, by(other).cargo))
            depot.show({ packed, held: null, marked: [], wrong: squares(by(other), packed[other]!) })
            depot.marlow('measure')
            say(`${stuck(by(wanted).cargo, job.stops[stop - 1]!)} ${inTheWay(by(other).cargo)}`)
          },
        },
        { seconds: 2.5 },
      )
    } else
      acted.push(
        { seconds: 1.5, start: () => sound('shutter'), step: t => depot.shutter(t) },
        {
          seconds: 2,
          start: () => {
            sound('bell')
            depot.marlow('pleased')
            say(RIGHT[(play.position + play.tries) % RIGHT.length]!)
          },
        },
      )
    acts.play(acted, () => {
      play.onTry(!fault, guided || helped > 1)
      depot.mend()
      setTesting(false)
      // A miss is mended from the load as it was, not packed again from nothing.
      if (fault) return setVan({ packed, held: null, marked: [], wrong: squares(by(fault[2]), packed[fault[2]]!) })
      setSent(true)
      if (play.next()) setSent(false)
    })
  }

  const help = () => {
    if (!job || !editable || !may('marlow')) return
    const found = hint(job, van.packed)
    if (!found) return
    const marked = squares(found.piece, found.pose)
    depot?.marlow('point')
    setHelped(helped + 1)
    if (helped === 0) {
      say(LOOK)
      return setVan({ ...van, held: null, marked })
    }
    say(goes(found.piece.cargo))
    // What stands where it belongs goes back to the apron.
    let packed = without(van.packed, found.piece.id)
    for (const cell of marked) {
      const id = occupied(job, packed).get(cell.join(','))
      if (id) packed = without(packed, id)
    }
    edit({ ...packed, [found.piece.id]: found.pose })
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const keys: Partial<Record<string, () => void>> = { r: turn, Escape: cancel, h: help }
    const does = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key]
    if (does) {
      event.preventDefault()
      return does()
    }
    // Arrows walk the floor's squares.
    const way = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key]
    if (!way || !job) return
    const at = document.activeElement?.getAttribute('data-square')?.split('-').map(Number)
    const [x, z] = at ? [at[0]! + way[0]!, at[1]! + way[1]!] : [0, 0]
    const next = document.querySelector<HTMLElement>(`[data-square="${x}-${z}"]`)
    if (!next) return
    event.preventDefault()
    next.focus()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const taken = job ? occupied(job, van.packed) : null
  const nameAt = (x: number, z: number) => {
    const piece = job?.pieces.find(one => one.id === taken?.get(`${x},${z}`))
    return `Square ${x + 1} from the cab, ${z + 1} across${piece ? `, ${CALLED[piece.cargo]}` : ''}`
  }
  const tag = (piece: Piece) => (job?.stops.length ? ` for the ${PLACES[job.stops[piece.stop - 1]!]}` : '')

  return (
    <Narration game="freight-shift" lines={LINES} parts={PARTS} split={phrases}>
      <Spoken key={said.n} text={said.text} muted={muted} />
      <SayThings muted={muted} of={job ? String(play.position) : undefined} tell={named}>
        <GamePage
          title="Freight Shift"
          onExit={onExit}
          muted={muted}
          onMuted={setMuted}
          onChapters={play.toMap}
          chaptersOff={over === 'map'}
        >
          <RoomStage
            label="Freight Shift"
            room={ROOM}
            loading={share => <Loading slug="freight-shift" title="Freight Shift" share={share} inPage />}
            webgpuAvailable={webgpuAvailable}
            className="absolute inset-0 rounded-none border-0"
            onOpen={(room: Room) => {
              spotsRoom.current = room
              setDepot(openDepot(room))
            }}
            onFrame={dt => {
              acts.step(dt)
              depot?.step(dt)
              /* v8 ignore next -- only the frames between the room opening and React hearing of it have no depot */
              if (depot) spots.place(spotsRoom.current!, depot.spots())
            }}
          />
          {playing && (
            <div ref={page} className="contents">
              <div data-teach="picture" className="pointer-events-none absolute inset-0" />
              <button
                ref={spots.ref('marlow')}
                type="button"
                aria-label="Ask Marlow for help"
                data-teach="marlow"
                className={SPOT}
                onClick={help}
              />
              {Array.from({ length: job.columns * job.rows }, (_, n) => {
                const [x, z] = [n % job.columns, Math.floor(n / job.columns)]
                return (
                  <button
                    key={`${x}-${z}`}
                    ref={spots.ref(`square-${x}-${z}`)}
                    type="button"
                    data-square={`${x}-${z}`}
                    data-teach={`square-${x}-${z}`}
                    aria-label={nameAt(x, z)}
                    className={SPOT}
                    onClick={() => tap(x, z)}
                  />
                )
              })}
              {job.pieces.map(piece => (
                <button
                  key={piece.id}
                  ref={spots.ref(`piece-${piece.id}`)}
                  type="button"
                  data-teach={`piece-${piece.id}`}
                  hidden={!!van.packed[piece.id]}
                  aria-label={`Pick up the ${CALLED[piece.cargo]}${tag(piece)}`}
                  aria-pressed={van.held?.id === piece.id}
                  className={SPOT}
                  onClick={() => editable && may(`piece-${piece.id}`) && lift(piece)}
                />
              ))}
              {job.stops.length > 0 && (
                <ol
                  aria-label="Stops, in order"
                  className="absolute inset-x-3 top-14 mx-auto flex w-fit gap-2 rounded-surface bg-card px-3 py-1 type-label"
                >
                  {job.stops.map((place, at) => (
                    <li key={place}>
                      {at + 1}. {PLACES[place]}
                    </li>
                  ))}
                </ol>
              )}
              <div className="absolute inset-x-3 bottom-3 mx-auto grid w-fit max-w-full justify-items-center gap-2">
                {plan && (
                  <div className="max-w-md">
                    <Tutorial
                      steps={lesson(job, plan, van, asks(job))}
                      within={page}
                      muted={muted}
                      onAsk={setAsked}
                      onEnd={() => {
                        endLesson()
                        say(asks(job))
                      }}
                    />
                  </div>
                )}
                {!plan && said.text && (
                  <p className="pointer-events-none max-w-md rounded-surface bg-card px-4 py-2 text-center type-heading">{said.text}</p>
                )}
                <div className="flex flex-wrap justify-center gap-2 rounded-surface bg-card p-2">
                  <Button variant="outline" data-teach="turn" disabled={!editable || !van.held} onClick={turn}>
                    <RotateCw aria-hidden />
                    Turn
                  </Button>
                  <Button variant="outline" disabled={!editable || !van.held} onClick={unpack}>
                    To the apron
                  </Button>
                  <Button variant="outline" disabled={!editable || !past.length} onClick={undo}>
                    <Undo2 aria-hidden />
                    Undo
                  </Button>
                  <Button variant="default" data-teach="dispatch" onClick={dispatch}>
                    <Truck aria-hidden />
                    {testing ? 'Skip' : 'Dispatch'}
                  </Button>
                </div>
              </div>
            </div>
          )}
          {over && (
            <div className="absolute inset-0 p-2" onPointerDown={event => event.stopPropagation()}>
              <SayButtons muted={muted}>
                {over === 'map' ? (
                  <ChapterMap book={play.book!} praise={play.praise} muted={muted} onFresh={play.surprise} busy={play.starting} />
                ) : (
                  <ChapterSplash chapter={CHAPTERS[showing!]!} at={showing!} muted={muted} onGo={play.begin}>
                    {null}
                  </ChapterSplash>
                )}
              </SayButtons>
            </div>
          )}
          <p role="status" className="sr-only">
            {said.text}
          </p>
          {play.failed && (
            <Notice text="The depot is shut. The jobs did not come.">
              <Button onClick={play.retry}>Try again</Button>
            </Notice>
          )}
          {play.refused && <Notice text="The surprises did not arrive. Try again." />}
          {play.unsaved && (
            <Notice text="That job was not saved.">
              <Button variant="outline" onClick={play.unsaved}>
                Save it again
              </Button>
            </Notice>
          )}
        </GamePage>
      </SayThings>
    </Narration>
  )
}
