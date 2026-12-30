// A van floor in squares and the load on the apron. Pick a piece up, tap a square, turn it, and press Dispatch to find out
// whether it all goes, and whether it can all get out again in order.
import { Truck } from 'lucide-react'
import { type MouseEvent, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button, useLoad } from 'strata-react'
import { BookOverlay, PlayNotices, useBookPlay } from '../../chapters'
import { type Act, createActs, type Room, RoomStage, SPOT, useSounds, useSpots } from '../../engine'
import { GamePage } from '../../screens/GamePage'
import { doKey, useKeys } from '../../screens/keys'
import { Loading } from '../../screens/Loading'
import { Narration, SayThings, Spoken } from '../../speech'
import { Tutorial, useTaught } from '../../tutorial'
import type { GameComponentProps } from '../registry'
import { loadWorldCatalog } from '../world'
import { soundUrls } from './assets'
import { CHAPTERS, type Level, LEVELS } from './chapters'
import { type Depot, middle, openDepot, ROOM, type Scene } from './depot'
import { aimed, floorUnder, marlowsSquare, onCab, onVan, parked, pieceAt, type Sight } from './handling'
import { lesson, planFor } from './lesson'
import { blocked, type Cell, clashes, hint, type Job, occupied, type Packed, type Piece, type Pose, squares } from './rules'
import { LINES, PARTS } from './voice'
import { harmOf, type Heft, heftOf } from './weights'
import { asks, CALLED, goes, GRUMBLES, inTheWay, LOOK, MISHAPS, NO_ROOM, phrases, PLACES, RIGHT, stuck, waiting } from './words'

const EMPTY: Scene = { packed: {}, held: null, marked: [] }

/** How long a fall off what it was dropped on lasts, and what is heard of it. */
const FALLS: Record<Heft, { seconds: number; sound: 'bounce' | 'roll' | 'crash'; shake: number; marlow: string }> = {
  light: { seconds: 1.8, sound: 'bounce', shake: 0, marlow: 'laugh' },
  medium: { seconds: 1.8, sound: 'roll', shake: 0.05, marlow: 'startled' },
  heavy: { seconds: 2.4, sound: 'crash', shake: 0.18, marlow: 'startled' },
}

const without = (packed: Packed, id: string): Packed => Object.fromEntries(Object.entries(packed).filter(([one]) => one !== id))

export function FreightShiftView({ onExit, playerId, storage, webgpuAvailable }: GameComponentProps) {
  const play = useBookPlay<Job, Level>({ slug: 'freight-shift', chapters: CHAPTERS, levels: LEVELS, playerId, storage })
  // Only for how a bump looks, so the game waits for nothing and says nothing if it does not come.
  const world = useLoad({ queryKey: ['world-catalog'], queryFn: () => loadWorldCatalog() })
  const known = world.status === 'ready' ? world.data : []
  const [muted, setMuted] = useState(false)
  const sound = useSounds(soundUrls, muted)
  const [depot, setDepot] = useState<Depot | null>(null)
  const spotsRoom = useRef<Room>(null)
  const [van, setVan] = useState<Scene>(EMPTY)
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
  const may = (what: string) => !plan || (what === 'turn' ? !!asked?.startsWith('turn-') : asked === what)
  const named = useRef<(name: string) => void>(null)
  const job = play.puzzle
  const over = depot && play.on !== 'levels' ? play.on : null
  const showing = over === 'splash' ? play.chapter : null
  const playing = job !== null && !over

  const say = (text: string) => setSaid(before => ({ text, n: before.n + 1 }))

  const welcome = useEffectEvent((into: Depot, next: Job) => {
    acts.cut()
    flown.current = null
    into.welcome(next)
    into.show(EMPTY)
    setVan(EMPTY)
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
  /** As it was before the last press of the picture, so that a second press can turn a piece instead of putting it down. */
  const before = useRef<Scene | null>(null)
  /** The load as it was before a press that sent a piece flying, for as long as it flies. */
  const flown = useRef<Scene | null>(null)
  const edit = (packed: Packed, waiting = van.waiting) => setVan({ packed, held: null, marked: [], waiting })
  const endLesson = () => {
    setPlan(null)
    setTaught()
  }
  const lift = (piece: Piece) => {
    const at = van.packed[piece.id] ?? null
    sound('lift')
    const turn = at?.turn ?? van.waiting?.[piece.id]?.turn ?? piece.turn
    setVan({ ...van, held: { id: piece.id, pose: at, turn }, marked: [], wrong: undefined })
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
    put({ x, z, turn: van.held.turn })
  }
  const put = (pose: Pose) => {
    if (clashes(job!, heldPiece!, pose, van.packed).length) return crash(heldPiece!, pose, 'piece')
    depot!.happen(heldPiece!.id, 'dropped', () => sound('drop'))
    edit({ ...van.packed, [heldPiece!.id]: pose })
  }
  /** Dropped where it cannot be: it comes off worse, and goes back to where it waited. */
  const crash = (piece: Piece, pose: Pose, on: 'piece' | 'cab') => {
    const heft = heftOf(known, piece.cargo, piece.cells.length)
    const fall = FALLS[heft]
    const packed = without(van.packed, piece.id)
    const scene: Scene = { packed, held: null, marked: [], waiting: van.waiting }
    const taken = occupied(job!, packed)
    const hit = squares(piece, pose)
      .map(cell => taken.get(cell.join(',')))
      .find(Boolean)
    depot!.show(scene)
    setVan(scene)
    const home = depot!.homes()[piece.id]!
    say(on === 'cab' ? MISHAPS[1] : `${NO_ROOM} ${MISHAPS[0]}`)
    setTesting(true)
    const flung = (t: number) => depot!.fling(piece.id, pose, home, heft, on, t)
    acts.play(
      [
        { seconds: 0.3, start: () => flung(0), step: t => flung(t / 4) },
        {
          seconds: fall.seconds,
          start: () => {
            sound(fall.sound)
            spotsRoom.current!.shake(fall.shake)
            depot!.marlow(fall.marlow)
            if (hit) depot!.happen(hit, harmOf(known, piece.cargo, job!.pieces.find(one => one.id === hit)!.cargo))
          },
          step: t => flung(0.25 + 0.75 * t),
        },
      ],
      () => {
        flown.current = null
        flung(1)
        depot!.mend()
        depot!.marlow('idle')
        setTesting(false)
      },
    )
  }
  /** Where each piece waits on the apron: where it started, unless it has been put down elsewhere there. */
  const homes = () => depot!.homes()
  /** What is in the hand, over a point of the floor. */
  const aim = (held: NonNullable<Scene['held']>, at: Cell): NonNullable<Scene['held']> => {
    const piece = job!.pieces.find(one => one.id === held.id)!
    // While Pip guides, the pointer's square is the one Pip means, as a press of its button is.
    const square: Cell = [Math.round(at[0]), Math.round(at[1])]
    const pose = plan
      ? { x: square[0], z: square[1], turn: held.turn }
      : onVan(job!, at)
        ? aimed(job!, piece, held.turn, at)
        : onCab(job!, at)
          ? { x: square[0], z: square[1], turn: held.turn }
          : parked(job!, piece, held.turn, at, others(piece.id))
    return { ...held, pose, over: at }
  }
  /** The squares of what else waits on the apron. */
  const others = (id: string) => [
    marlowsSquare(job!),
    ...job!.pieces.filter(one => one.id !== id && !van.packed[one.id]).flatMap(one => squares(one, homes()[one.id]!)),
  ]
  const sightAt = ({ clientX, clientY, currentTarget }: MouseEvent): Sight | null => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect()
    const seen = spotsRoom.current!.sight((clientX - left) / width, (clientY - top) / height)
    if (!seen) return null
    const [x0, z0] = middle(job!, [0, 0])
    // The world counts x the other way.
    return { from: [x0 - seen.from[0], seen.from[1], seen.from[2] - z0], way: [-seen.way[0], seen.way[1], seen.way[2]] }
  }
  const turnOf = (scene: Scene): Scene => {
    const held = { ...scene.held!, turn: (scene.held!.turn + 1) % 4 }
    const pose = held.over ? aim(held, held.over).pose : held.pose && { ...held.pose, turn: held.turn }
    return { ...scene, held: { ...held, pose } }
  }
  const turn = () => {
    if (!editable || !van.held || !may('turn')) return
    sound('turn', 0.6)
    setVan(turnOf(van))
  }
  /** A press anywhere on the picture: picks up what is under it, puts down what is in the hand, and a second press straight
   * after turns it. */
  const press = (event: MouseEvent) => {
    // The first of two quick presses may have let go where it cannot be: the second calls it back and turns it.
    const back = event.detail === 2 ? flown.current : null
    if (back && may('turn')) {
      flown.current = null
      acts.play([], () => {}) // without seeing the fall through
      depot!.mend()
      depot!.marlow('idle')
      setTesting(false)
      say('')
      sound('turn', 0.6)
      before.current = turnOf(back)
      return setVan(before.current)
    }
    if (!job || !depot || !editable) return
    const sight = sightAt(event)
    const at = sight && floorUnder(sight)
    if (!at) return
    if (event.detail > 1) {
      // Every other press of a run of them turns.
      const last = before.current
      if (event.detail % 2 || !last || !may('turn')) return
      const from = last.held ? last : van
      if (!from.held) return
      sound('turn', 0.6)
      before.current = turnOf(from)
      return setVan(before.current)
    }
    before.current = van
    if (!van.held || !heldPiece) {
      const stand = Object.fromEntries(job.pieces.map(one => [one.id, van.packed[one.id] ?? homes()[one.id]!]))
      const piece = pieceAt(job, stand, sight)
      if (piece && may(`piece-${piece.id}`)) lift(piece)
      return
    }
    const held = aim(van.held, at)
    if (!plan && onCab(job, at)) {
      crash(heldPiece, held.pose!, 'cab')
      flown.current = van
      return
    }
    // While Pip guides, only the square asked for takes it, wherever the press is.
    if (plan || onVan(job, at)) {
      if (may(`square-${held.pose!.x}-${held.pose!.z}`)) {
        if (clashes(job, heldPiece, held.pose!, van.packed).length) flown.current = van
        put(held.pose!)
      }
      return
    }
    // On the apron it finds room.
    const waiting = { ...van.waiting, [heldPiece.id]: held.pose! }
    depot.happen(heldPiece.id, 'dropped', () => sound('drop'))
    if (van.packed[heldPiece.id]) edit(without(van.packed, heldPiece.id), waiting)
    else setVan({ ...van, held: null, waiting })
  }
  const follow = (event: MouseEvent) => {
    if (!job || !editable || !van.held) return
    const sight = sightAt(event)
    const at = sight && floorUnder(sight)
    if (at) setVan({ ...van, held: aim(van.held, at), marked: [] })
  }
  /** Back to the apron, for keys: a press on the apron does it too. */
  const unpack = () => {
    if (!editable || !van.held || !may('apron')) return
    const { id } = van.held
    if (van.packed[id]) edit(without(van.packed, id))
    else setVan({ ...van, held: null })
  }
  const cancel = () => editable && may('cancel') && setVan({ ...van, held: null })

  /** Marlow goes over to what has been left behind and says what he thinks of that. */
  const grumble = (left: readonly Piece[]) => {
    const scene: Scene = { ...van, held: null, marked: [] }
    depot!.show(scene)
    setVan(scene)
    setTesting(true)
    const home = depot!.homes()[left[0]!.id]!
    say(`${GRUMBLES[left.length % GRUMBLES.length]!} ${waiting(left[0]!.cargo)}`)
    acts.play(
      [
        { seconds: 0.9, start: () => depot!.marlow('walk'), step: t => depot!.stride(home, t) },
        {
          seconds: 2.4,
          start: () => {
            sound('grumble')
            depot!.marlow('impatient')
            for (const piece of left) depot!.happen(piece.id, 'bumped')
          },
        },
        {
          seconds: 0.4,
          start: () => {
            sound('grumble', 1, 0.8)
            depot!.marlow('grumpy')
          },
        },
        { seconds: 0.9, start: () => depot!.marlow('walk'), step: t => depot!.stride(home, 1 - t) },
      ],
      () => {
        depot!.stride(home, 0)
        depot!.marlow('idle')
        setTesting(false)
      },
    )
  }

  const dispatch = () => {
    if (testing) return acts.skip()
    if (!job || !depot || !editable || !may('dispatch')) return
    const guided = plan !== null
    if (guided) endLesson()
    const left = job.pieces.filter(piece => !van.packed[piece.id])
    if (left.length) return grumble(left)
    const packed = van.packed
    const fault = blocked(job, packed)
    setTesting(true)
    setVan({ packed, held: null, marked: [], waiting: van.waiting })
    depot.show({ packed, held: null, marked: [], waiting: van.waiting })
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
            depot.happen(other, harmOf(known, by(wanted).cargo, by(other).cargo))
            depot.show({ packed, held: null, marked: [], waiting: van.waiting, wrong: squares(by(other), packed[other]!) })
            depot.marlow('grumpy')
            say(`${stuck(by(wanted).cargo, job.stops[stop - 1]!)} ${inTheWay(by(other).cargo)}`)
          },
        },
        { seconds: 2.5 },
      )
    } else
      acted.push(
        { seconds: 1.2, start: () => sound('shutter'), step: t => depot.shutter(t) },
        {
          seconds: 2.4,
          start: () => {
            sound('bell')
            sound('drive')
            depot.marlow('dance')
            say(RIGHT[(play.position + play.tries) % RIGHT.length]!)
          },
          // Slowly away, then gathering speed.
          step: t => depot.drive(packed, t * t),
        },
        { seconds: 0.6 },
      )
    acts.play(acted, () => {
      play.onTry(!fault, guided || helped > 1)
      depot.mend()
      setTesting(false)
      // A miss is mended from the load as it was, not packed again from nothing.
      if (fault) return setVan({ packed, held: null, marked: [], waiting: van.waiting, wrong: squares(by(fault[2]), packed[fault[2]]!) })
      setSent(true)
      // It has driven off with its load, and there is nothing left to draw of either.
      setVan({ packed, held: null, marked: [], gone: true })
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

  useKeys(event => {
    const keys: Partial<Record<string, () => void>> = { r: turn, a: unpack, Escape: cancel, h: help }
    if (doKey(keys, event)) return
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
              {/* The pointer is read from the picture itself, so the buttons over the cargo and floor are for keys and readers. */}
              <div
                data-teach="picture"
                data-testid="picture"
                role="presentation"
                className={`absolute inset-0 touch-none ${van.held ? 'cursor-grabbing' : 'cursor-pointer'}`}
                onClick={press}
                onPointerMove={follow}
              />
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
                    className={`${SPOT} pointer-events-none`}
                    onClick={() => tap(x, z)}
                  />
                )
              })}
              {job.pieces.map(piece => (
                <button
                  key={piece.id}
                  ref={spots.ref(`piece-${piece.id}`)}
                  type="button"
                  data-teach={plan && van.held?.id === piece.id ? `turn-${piece.id}` : `piece-${piece.id}`}
                  hidden={!!van.packed[piece.id]}
                  aria-label={`Pick up the ${CALLED[piece.cargo]}${tag(piece)}`}
                  aria-pressed={van.held?.id === piece.id}
                  className={`${SPOT} pointer-events-none`}
                  // Pressed again in the hand it turns, so that keys have a way that is on the screen.
                  onClick={() => (van.held?.id === piece.id ? turn() : editable && may(`piece-${piece.id}`) && lift(piece))}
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
                <Button
                  variant="default"
                  data-teach="dispatch"
                  className="h-16 bg-success px-12 type-heading text-white! shadow-lg hover:bg-success/90 [&_svg]:size-7"
                  onClick={dispatch}
                >
                  <Truck aria-hidden />
                  {testing ? 'Skip' : 'Dispatch'}
                </Button>
              </div>
            </div>
          )}
          {over && <BookOverlay play={play} onFresh={play.surprise} chapters={CHAPTERS} showing={showing} muted={muted} />}
          <p role="status" className="sr-only">
            {said.text}
          </p>
          <PlayNotices play={play} shut="The depot is shut. The jobs did not come." unsaved="That job was not saved." />
        </GamePage>
      </SayThings>
    </Narration>
  )
}
