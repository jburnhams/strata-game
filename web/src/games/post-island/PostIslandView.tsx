import {
  ArrowBigUpDash,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Hand,
  House,
  LayoutGrid,
  Maximize,
  Minimize,
  Redo2,
  type LucideIcon,
  Play,
  RotateCcw,
  RotateCw,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { type PointerEventHandler, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Button, SayAgain, Slider, ToggleGroup, useClips, usePickPlace, useSayOnShow } from 'strata-react'
import type { MapOut } from '../../api'
import { type BlockScene, createPlayhead, EngineStage, type Playhead, type Sequence, useSounds } from '../../engine'
import { lowSpec } from '../../engine/quality'
import { STATIC } from '../../publish'
import { Round, RunRound, useFromFlashtap, useRun } from '../../runs'
import { FLOATING, useImmersive, useMedia } from '../../screens/immersive'
import { Narration, SayButtons } from '../../speech'
import { Tutorial, useTaught } from '../../tutorial'
import { HoldButton } from '../../screens/HoldButton'
import type { GameComponentProps } from '../registry'
import { type SoundName, soundUrls } from './assets'
import { CHAPTERS, FIRSTS } from './chapters'
import { ChapterSplash } from './ChapterSplash'
import { CARD_NAMES } from './cards'
import { lesson, routeOf, suits } from './lesson'
import { type Card, deckOf, type Heading, isHers, leftOf, type Level, LEVELS, maxCards, moved, type Run, run, unplayed } from './rules'
import { buildIsland, DOOR_COLOURS, type DoorMark, DOORS, type Island, waiting } from './scene'
import { type Pose, tell } from './story'
import { ask, ending, guessed, LINES, NOT_YET } from './words'

const ICONS: Record<Card, LucideIcon> = {
  up: ArrowUp,
  right: ArrowRight,
  down: ArrowDown,
  left: ArrowLeft,
  forward: ArrowBigUpDash,
  turn_left: RotateCcw,
  turn_right: RotateCw,
  jump: Redo2,
}

const KEYS: Record<Level['cards'], Partial<Record<string, Card>>> = {
  point: { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' },
  both: {
    ArrowUp: 'up',
    ArrowRight: 'right',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    f: 'forward',
    l: 'turn_left',
    r: 'turn_right',
  },
  turn: {
    ArrowUp: 'forward',
    ArrowRight: 'turn_right',
    ArrowLeft: 'turn_left',
    f: 'forward',
    l: 'turn_left',
    r: 'turn_right',
    j: 'jump',
  },
}

type Show = { readonly run: Run; readonly story: Sequence<Pose>; readonly head: Playhead }

/** Whether what has the focus uses this key itself: a button takes Enter, the slider and the doors take the arrows. */
const keepsKey = (target: EventTarget | null, key: string) =>
  target instanceof HTMLElement && target.closest(key === 'Enter' ? 'button, a' : 'input, [role=radiogroup]') !== null

/** A screen as small as a phone's, either way up. */
const PHONE = '(max-width: 639px), (max-height: 500px)'

const STARTERS = LEVELS.map(puzzle => ({ puzzle, tries: 0, done: false }))
const chapterOf = (level: Level) => CHAPTERS.findIndex(({ id }) => id === level.chapter)

/** The ones made by hand, or a postbag: runs of fresh maps from the server (`post_island.py`). */
export function PostIslandView({ onExit, playerId, webgpuAvailable }: GameComponentProps) {
  const bag = useRun('post-island', playerId)
  const flashtap = useFromFlashtap()
  const [muted, setMuted] = useState(false)
  // The chapter whose splash screen has been seen. Any other opens with its own.
  const [opened, setOpened] = useState<number | null>(null)
  const [taught, setTaught] = useTaught('post-island', playerId)
  const play = useSounds(soundUrls, muted)
  // Flashtap's page decides how much of the screen a game has.
  const { full, toggle } = useImmersive(!flashtap)
  const draw = (level: Level, number: number, onTry: (done: boolean) => void, chapter: number, toChapter: (chapter: number) => void) =>
    opened === chapter ? (
      <Delivery
        level={level}
        number={number}
        onTry={onTry}
        play={play}
        muted={muted}
        lesson={chapter === 0 && number === 1 && suits(level) ? { taught, onTaught: setTaught } : undefined}
        webgpuAvailable={webgpuAvailable}
        wide={full}
      />
    ) : (
      <ChapterSplash
        chapter={chapter}
        muted={muted}
        busy={bag.starting}
        choose={!flashtap}
        webgpuAvailable={webgpuAvailable}
        wide={full}
        onGo={to => {
          setOpened(to)
          if (to !== chapter) toChapter(to)
        }}
      />
    )
  const sound = (
    <Button
      size="sm"
      variant="ghost"
      className={flashtap ? '' : 'ms-auto'}
      aria-label="Sound"
      data-say=""
      aria-pressed={!muted}
      onClick={() => setMuted(!muted)}
    >
      {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
    </Button>
  )
  return (
    <Narration game="post-island" lines={LINES}>
      <SayButtons muted={muted}>
        {/* Full screen, the page is the sky the island sits in, and everything else floats on it. */}
        <div
          data-full={full || undefined}
          className={
            full
              ? // The page is the colour the sky comes out as under the light the device can manage.
                `fixed inset-0 grid grid-rows-[minmax(0,1fr)] overflow-y-auto p-2 ${lowSpec() ? 'bg-[#2c5fac]' : 'bg-[#2d59a4]'}`
              : `grid min-h-screen gap-3 bg-background p-4 ${flashtap ? 'grid-rows-1' : 'grid-rows-[auto_1fr]'}`
          }
        >
          {/* Flashtap's page around this one shows the name, and every line of a tablet's height counts. */}
          <header
            className={
              flashtap
                ? 'sr-only'
                : full
                  ? `${FLOATING} absolute start-2 top-2 z-10 flex items-center gap-1 p-1`
                  : 'flex flex-wrap items-center gap-3'
            }
          >
            {/* On the public site a tap goes home; at home a hold stops a child leaving by accident. */}
            {!flashtap &&
              (STATIC ? (
                <Button size="sm" variant={full ? 'ghost' : 'outline'} onClick={onExit}>
                  {full && <House aria-hidden />}
                  <span className={full ? 'sr-only' : ''}>Games</span>
                </Button>
              ) : (
                <HoldButton onHold={onExit}>Games</HoldButton>
              ))}
            <h1 className={full ? 'sr-only' : 'type-heading'}>Post Island</h1>
            {/* A postbag is made by the server, so the static edition has the ones made by hand only. Full screen, there is
                room for this on the splash screens only. */}
            {!STATIC && !flashtap && !(full && opened !== null) && (
              <div className={full ? 'max-sm:portrait:hidden' : ''}>
                <ToggleGroup
                  label="Deliveries"
                  value={bag.id === null ? 'first' : 'bag'}
                  onChange={to => (to === 'bag' ? bag.start() : bag.close())}
                  options={[
                    { value: 'first', label: 'Starters' },
                    { value: 'bag', label: 'Postbag' },
                  ]}
                />
              </div>
            )}
            {!flashtap && (
              <Button size="sm" variant={full ? 'ghost' : 'outline'} disabled={opened === null} onClick={() => setOpened(null)}>
                {full && <LayoutGrid aria-hidden />}
                <span className={full ? 'sr-only' : ''}>Chapters</span>
              </Button>
            )}
            {bag.starting && (
              <p role="status" className="type-body-sm">
                Packing the postbag…
              </p>
            )}
            {bag.failed && (
              <p role="alert" className="type-body-sm text-danger">
                The postbag did not arrive. Try again.
              </p>
            )}
            {!flashtap && sound}
            {!flashtap && (
              <Button size="sm" variant="ghost" aria-label="Full screen" data-say="" aria-pressed={full} onClick={toggle}>
                {full ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
              </Button>
            )}
          </header>
          {STATIC || bag.id === null ? (
            <Round
              turns={STARTERS}
              doneWord="delivered"
              floating={full}
              draw={(level, number, onTry, goTo) => draw(level, number, onTry, chapterOf(level), to => goTo(FIRSTS[to]!))}
            />
          ) : (
            <RunRound<MapOut>
              id={bag.id}
              doneWord="delivered"
              floating={full}
              // The chapter is the run's own. Some of its maps come from others.
              draw={(level, number, onTry, run) => draw(level, number, onTry, run.chapter!, to => bag.start(run.chapters[to]!.first))}
              onStart={bag.start}
              busy={bag.starting}
            >
              {flashtap && sound}
            </RunRound>
          )}
        </div>
      </SayButtons>
    </Narration>
  )
}

const CARD =
  'relative grid size-14 place-items-center rounded-control border-2 outline-offset-2 aria-[current=step]:ring-4 aria-[current=step]:ring-info [&>svg]:size-7'

const PLAIN = 'border-border bg-background aria-[current=step]:bg-info-subtle'

/** Her own cards are in her colour, so they are not taken for the ones that go by the map. */
const HERS = 'bg-[#cdeeea] text-[#134e4a] border-[#2f9d92]'

const lookOf = (card: Card, paper = false) => `${CARD} ${isHers(card) ? HERS : paper ? PAPER : PLAIN}`

/** A card in the hand, and the gap it leaves when it is laid. Those of a kind lie over each other. */
const DEALT =
  'relative grid h-20 w-14 shrink-0 place-items-center rounded-[10px] border-2 not-first:-ms-9 transition-[translate] duration-200 motion-reduce:transition-none'

/** Paper, for the cards of a hand, wherever they are. */
const PAPER = 'border-[#c9b68f] bg-[#fffaf0] text-[#1c1917]'

/** The cards of the hand, those of a kind together. A press lays the top one, or it can be dragged. */
function HandOfCards({
  hand,
  left,
  wide,
  onLay,
  onHold,
}: {
  hand: readonly Card[]
  left: readonly Card[]
  wide: boolean
  onLay: (card: Card) => void
  onHold: (card: Card) => PointerEventHandler
}) {
  return [...new Set(hand)].map(card => {
    const Icon = ICONS[card]
    const more = left.filter(one => one === card).length
    const all = hand.filter(one => one === card)
    // They go from underneath, so the one on top is there until the last.
    const gone = all.length - more
    return (
      <div key={card} role="presentation" className="touch-none" onPointerDownCapture={more > 0 ? onHold(card) : undefined}>
        <button
          type="button"
          aria-label={`${CARD_NAMES[card]}, ${more} left`}
          data-say={CARD_NAMES[card]}
          disabled={more === 0}
          onClick={() => onLay(card)}
          className="group flex cursor-grab rounded-[10px] p-0.5 outline-offset-2 disabled:cursor-default"
        >
          {all.map((_, index) => (
            <span
              key={index}
              className={`${DEALT} ${wide ? 'landscape:h-[clamp(2.5rem,10.5dvh,5rem)]' : ''} ${
                index < gone
                  ? 'border-dashed border-border opacity-50'
                  : `${isHers(card) ? HERS : PAPER} shadow-[0_2px_5px_rgb(0_0_0/0.35)] group-hover:-translate-y-1`
              }`}
            >
              {index >= gone && (
                <>
                  <Icon aria-hidden className="absolute start-1 top-1 size-3" />
                  <Icon aria-hidden className="size-8" />
                </>
              )}
            </span>
          ))}
        </button>
      </div>
    )
  })
}

/** Which way she faces after a card, in its corner. */
function Faces({ way }: { way: Heading }) {
  const Icon = ICONS[way]
  return (
    <span
      data-faces={way}
      className="absolute -end-1 -bottom-1 grid size-6 place-items-center rounded-full border border-[#2f9d92] bg-[#fff3c4] text-[#134e4a] [&>svg]:size-4"
    >
      <Icon aria-hidden />
    </span>
  )
}

/** What Pip asks for. */
const WANTED = 'ring-4 ring-[#ffb703] ring-offset-2'

/** A place in the strip, lit while a card is held over it. */
const SQUARE = 'rounded-control data-over:ring-4 data-over:ring-primary'

/** Full screen a card never gets too small to see or press: a long plan carries on to another row. */
const SIZED = 'w-12 flex-none min-[900px]:w-14'
const FITS = 'aspect-square h-auto! w-full! [&>svg]:max-w-[70%]'

/** The colour of a door, with words that show up on it. */
const paint = (mark: string) => ({ backgroundColor: DOOR_COLOURS[mark], color: mark === 'C' ? '#1c1917' : '#ffffff' })

/** The doors that get a parcel, ticked as they do, with arrows between them if they have an order. */
function Stops({ stops, inOrder, given }: { stops: string; inOrder: boolean; given: string }) {
  return (
    <ol
      aria-label={stops.length === 1 ? 'The door' : inOrder ? 'Doors, in order' : 'Doors, in any order'}
      className="flex flex-wrap items-center gap-2 pt-1"
    >
      {stops.split('').map((mark, index) => (
        <li key={mark} className="flex items-center gap-2">
          {inOrder && index > 0 && <ArrowRight aria-hidden className="size-5" />}
          <span style={paint(mark)} className="flex h-9 min-w-20 items-center justify-center gap-1 rounded-control px-3 type-heading">
            {DOORS[mark as DoorMark]}
            {given.includes(mark) && <Check aria-label="delivered" className="size-5" />}
          </span>
        </li>
      ))}
    </ol>
  )
}

type DeliveryProps = {
  level: Level
  number: number
  onTry: (done: boolean) => void
  play: (name: SoundName) => void
  muted: boolean
  /** Pip can guide the player through this one, and does so unasked until that has been done or skipped. */
  lesson?: { readonly taught: boolean; readonly onTaught: () => void }
  webgpuAvailable?: boolean
  /** Whether the game has the whole window. */
  wide: boolean
}

function Delivery({ level, number, webgpuAvailable, play, muted, lesson: taught, onTry, wide }: DeliveryProps) {
  const [watching, setWatching] = useState(taught?.taught === false && webgpuAvailable !== false)
  const [open, setOpen] = useState(false)
  // What Pip has asked for, which is then all that works.
  const [asked, setAsked] = useState<string | null>(null)
  const off = (what: string) => watching && asked !== what
  // A phone has the cards, Go and a bin, and nothing else: cards are still dragged into order.
  const phone = useMedia(PHONE)
  const page = useRef<HTMLElement>(null)
  const [plan, setPlan] = useState<readonly Card[]>(level.given)
  const [picked, setPicked] = useState<number | null>(null)
  const [guess, setGuess] = useState<DoorMark | null>(null)
  const [show, setShow] = useState<Show | null>(null)
  const [time, setTime] = useState(0)
  const [finished, setFinished] = useState(false)
  const [untouched, setUntouched] = useState(true)
  const [early, setEarly] = useState(false) // Go was pressed with cards still to play
  const goes = useRef(number) // so each go, and each delivery, ends in a different way
  const island = useRef<Island | null>(null)
  const locked = level.kind === 'predict'
  const route = useMemo(() => (watching ? routeOf(level) : null), [level, watching])
  const rest = useMemo(() => waiting(level), [level])
  // Which way each card leaves her facing. None is shown past a miss, as those cards are never done.
  const faced = useMemo(() => (level.compass ? run(level, plan).moves.map(({ to }) => to.heading) : []), [level, plan])
  const clips = useClips()
  const clip = show ? show.story.clipAt(time) : -1

  const change = (next: readonly Card[], pick: number | null) => {
    play('tap')
    setUntouched(false)
    setPlan(next)
    setEarly(false)
    setPicked(pick)
    setTime(0)
    setShow(null) // the old run no longer matches the cards, so there is nothing to rewind
    setFinished(false)
  }
  const full = plan.length >= maxCards(level)
  const dealt = Boolean(level.hand?.length)
  const left = leftOf(level, plan)
  const waits = unplayed(level, plan)
  const add = (card: Card) => {
    if ((picked === null && full) || !left.includes(card)) return
    // It takes the place of the picked card, which stays picked so another can be tried.
    change(picked === null ? [...plan, card] : plan.with(picked, card), picked)
  }
  const remove = () => change(plan.toSpliced(picked ?? -1, 1), null) // the last one, if none is picked
  const shift = (index: number, by: 1 | -1) => change(moved(plan, index, index + by), index + by)
  // A card of the strip goes where it is dropped. One from below takes the place of what is there, or goes on the end.
  const drag = usePickPlace({
    locked,
    snap: () => 64,
    onDrop: (what, square) => {
      const [from, to] = [Number(what), Number(square)]
      if (Number.isNaN(from)) change(plan.toSpliced(to, 1, what as Card), null)
      else if (phone && to === plan.length) change(plan.toSpliced(from, 1), null) // dropped in the bin
      else if (from !== Math.min(to, plan.length - 1)) change(moved(plan, from, to), null)
    },
  })
  const held = drag.drag && (plan[Number(drag.drag.id)] ?? (drag.drag.id as Card))
  const Held = held && ICONS[held]
  const counted = level.use_all ? maxCards(level) : level.squares
  const spaces = locked ? 0 : counted ? counted - plan.length : full ? 0 : 1
  // On a phone the place for the next card is also the bin, unless a card is picked; a full plan has a bin of its own.
  const bin = phone && !locked && !watching && plan.length > 0 && picked === null
  const binOnly = phone && !locked && spaces === 0 && plan.length > 0
  // On a phone held sideways there is room for only a few cards between the buttons in the corners, so more go below.
  const crowded = phone && plan.length + (binOnly ? 1 : spaces) > 4
  const go = () => {
    if (plan.length === 0) return
    if (waits) {
      setUntouched(false)
      return setEarly(true)
    }
    const result = run(level, plan)
    const story = tell(result, goes.current)
    goes.current += 1
    const head = createPlayhead(story.duration)
    head.play()
    setShow({ run: result, story, head })
    setUntouched(false)
    setTime(0)
    setFinished(false)
    setPicked(null)
  }
  /** From an empty plan, with Pip. */
  const teach = () => {
    setPlan(level.given)
    setPicked(null)
    setShow(null)
    setTime(0)
    setFinished(false)
    setWatching(true)
  }
  /** The end of the lesson, or as much of it as was wanted. The plan is the player's own, so it stays, and counts. */
  const taughtIt = () => {
    setWatching(false)
    taught!.onTaught()
    if (finished) onTry(true)
  }
  const answer = (mark: DoorMark) => {
    setGuess(mark)
    go()
  }
  const look = (to: number) => {
    show!.head.seek(to)
    setTime(show!.head.time)
  }
  const pick = (index: number) => {
    if (picked === index) return remove()
    setPicked(index)
    // A card shows its own moment, just before it is over. Cards after a splash or a bump were never done.
    if (show && index < show.run.moves.length) look(show.story.starts[index + 1]! - 0.01)
  }

  const onFrame = (dt: number) => {
    if (show) {
      const before = show.head.time
      const ended = show.head.tick(dt)
      if (show.head.playing || ended) {
        setTime(show.head.time)
        const [was, is] = [before === 0 ? -1 : show.story.clipAt(before), show.story.clipAt(show.head.time)]
        // On the first levels with her own cards, each is said as she does it. How it ends is a clip too, with no move.
        const move = is !== was && show.run.moves[is]
        if (level.compass && !muted && move) clips.say(CARD_NAMES[move.card])
        for (const name of show.story.cuesIn(before, show.head.time)) play(name as SoundName)
      }
      if (ended) {
        setFinished(true)
        // The plan to predict always arrives, so there it is the answer that counts.
        if (!watching) onTry(locked ? guess === level.answer : show.run.end === 'delivered')
      }
    }
    island.current?.show(show ? show.story.sample(show.head.time) : rest)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const card = KEYS[level.cards][event.key]
    if (locked || keepsKey(event.target, event.key) || (watching && asked !== (event.key === 'Enter' ? 'go' : card))) return
    if (card && deckOf(level).includes(card)) add(card)
    else if (event.key === 'Backspace' && plan.length > 0) remove()
    else if (event.key === 'Enter') go()
    else return
    event.preventDefault()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  // The parcels given by the moment on show.
  const pose = show?.story.sample(time)
  const given = pose ? pose.given + (pose.door === 1 ? pose.at : '') : ''

  const visits = level.stops || (!locked && level.answer) // the doors to go to, where they have colours

  const said = () => {
    if (early) return NOT_YET
    if (!finished) return ask(level)
    if (!locked) return ending(level, show!.run)
    return guessed(guess, level.answer!)
  }
  // What to do is said on opening, and what happened at the end of each go; not what to do again at every card.
  useSayOnShow(!watching && (finished || untouched || early) ? said() : null, { muted })

  return (
    <main
      ref={page}
      // Full screen, the island has everything the controls do not need: the plan runs along the top, and the cards to add
      // stand along the bottom of a phone held upright and down the side of one held sideways.
      className={
        wide
          ? 'grid h-full min-h-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-2 landscape:grid-cols-[minmax(0,1fr)_8rem]'
          : 'grid grid-rows-[auto_minmax(13rem,1fr)_auto] gap-3'
      }
    >
      {/* Full screen it lies over the sky, and only while there is something to say: saying it needs no room. */}
      <div
        className={
          wide
            ? `${FLOATING} z-10 col-start-1 col-end-3 row-start-2 max-w-xl self-start justify-self-center px-3 py-1 landscape:col-end-2 ${watching || untouched || finished ? '' : 'sr-only'}`
            : ''
        }
      >
        <h2 className={wide ? 'sr-only' : 'type-title'}>
          {number}. {level.name}
        </h2>
        {watching && open ? (
          <Tutorial
            steps={lesson(route!, { laid: plan.length, off: show !== null, arrived: finished, spot: island.current!.spot })}
            within={page}
            muted={muted}
            onAsk={setAsked}
            onEnd={taughtIt}
          />
        ) : (
          <div className="flex items-center gap-1">
            <p role="status" className={wide ? 'type-body-sm' : 'type-body'}>
              {said()}
            </p>
            <SayAgain text={said()} />
            {taught && (
              <Button size="sm" variant="outline" disabled={!open} onClick={teach}>
                <Hand aria-hidden />
                Show me
              </Button>
            )}
          </div>
        )}
        {visits && <Stops stops={visits} inOrder={level.in_order === true} given={given} />}
      </div>
      {/* The canvas is out of the flow, or its own height would stretch the row that it is sized from. */}
      <div
        data-teach="island"
        className={
          wide ? 'relative col-start-1 col-end-3 row-start-2 min-h-0 landscape:col-end-2 landscape:row-end-4' : 'relative min-h-52'
        }
      >
        <EngineStage
          label={`Delivery ${number}, ${level.name}`}
          webgpuAvailable={webgpuAvailable}
          className={wide ? 'absolute inset-0 min-h-0 rounded-none border-0' : 'absolute inset-0 min-h-0'}
          onOpen={(scene: BlockScene) => {
            island.current = buildIsland(scene, level)
            setOpen(true)
          }}
          onFrame={onFrame}
        />
      </div>
      {/* Full screen, its rows run together, so it takes as little of the picture as it can. */}
      <section
        aria-label="Your plan"
        // Full screen it has no box of its own: its parts take their places round the picture.
        className={wide ? 'contents' : 'grid gap-3 rounded-surface border border-border bg-card p-3'}
      >
        <div className={wide ? 'contents' : 'flex flex-wrap items-center gap-3'}>
          <ol
            aria-label="Cards in order"
            inert={watching}
            className={
              wide
                ? `${FLOATING} col-start-1 col-end-3 row-start-1 flex min-h-16 flex-wrap items-center justify-center gap-1 p-1 portrait:mt-13 ${crowded ? 'landscape:col-end-2 landscape:mt-13' : 'landscape:ms-52 landscape:me-40'}`
                : 'flex min-h-16 flex-1 flex-wrap items-center gap-2 max-sm:basis-full'
            }
          >
            {plan.map((card, index) => {
              const Icon = ICONS[card]
              const name = `Card ${index + 1}, ${CARD_NAMES[card]}`
              const now = clip === index ? 'step' : undefined
              const square = drag.target(String(index))
              const look = `${lookOf(card, dealt)} ${wide ? FITS : ''}`
              return (
                <li
                  key={`${index}-${card}`}
                  ref={square.ref}
                  data-teach={`square ${index}`}
                  data-over={square['data-over']}
                  className={wide ? `${SQUARE} ${SIZED}` : SQUARE}
                >
                  {locked ? (
                    <span role="img" aria-label={name} aria-current={now} className={look}>
                      <Icon aria-hidden />
                    </span>
                  ) : (
                    <button
                      type="button"
                      aria-label={name}
                      data-say={CARD_NAMES[card]}
                      aria-pressed={picked === index}
                      aria-description={picked === index ? 'Press again to take it off' : undefined}
                      aria-current={now}
                      data-dragging={drag.drag?.id === String(index) || undefined}
                      onPointerDown={drag.source(String(index)).onPointerDown}
                      onClick={() => !drag.dragged() && pick(index)}
                      className={`${look} group cursor-grab touch-none aria-pressed:border-primary data-dragging:opacity-30`}
                    >
                      <Icon aria-hidden />
                      {isHers(card) && faced[index] && <Faces way={faced[index]} />}
                      {picked === index && (
                        // Always shown where there is no pointer to hover with.
                        <span className="absolute -end-2.5 -top-2.5 grid size-6 place-items-center rounded-full bg-danger text-background group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [&>svg]:size-4">
                          <X aria-hidden />
                        </span>
                      )}
                    </button>
                  )}
                </li>
              )
            })}
            {Array.from({ length: binOnly ? 1 : spaces }, (_, space) => {
              const binned = space === 0 && (bin || binOnly)
              const square = drag.target(String(plan.length + space))
              return (
                <li
                  key={`space-${plan.length + space}`}
                  ref={square.ref}
                  data-teach={`square ${plan.length + space}`}
                  data-over={square['data-over']}
                  className={wide ? `${SQUARE} ${SIZED}` : SQUARE}
                >
                  <button
                    type="button"
                    aria-label={binned ? 'Take off' : space === 0 ? 'Next card' : 'Empty square'}
                    aria-pressed={!binned && space === 0 ? picked === null : undefined}
                    onClick={() => (binned ? remove() : setPicked(null))}
                    className={`grid size-14 cursor-pointer place-items-center rounded-control border-2 border-dashed border-border text-foreground outline-offset-2 aria-pressed:border-primary aria-pressed:bg-info-subtle [&>svg]:size-6 ${wide ? FITS : ''}`}
                  >
                    {binned && <Trash2 aria-hidden />}
                  </button>
                </li>
              )
            })}
          </ol>
          {!locked && (
            <Button
              size="lg"
              data-teach="go"
              aria-label={phone ? (show ? 'Go again' : 'Go') : undefined}
              className={`${phone ? `min-w-24 [&>svg]:size-7! ${wide ? '' : 'w-full'}` : ''} ${wide ? 'col-start-2 row-start-3 min-h-14 w-24 self-end px-1 text-base! landscape:w-full' : ''} ${watching && !off('go') ? WANTED : ''} ${waits ? 'opacity-50' : ''}`}
              disabled={plan.length === 0 || off('go')}
              // It looks shut until the whole hand is played, and says why when pressed.
              aria-disabled={waits || undefined}
              data-say={waits ? '' : undefined}
              onClick={go}
            >
              <Play aria-hidden />
              {!phone && (show ? (wide ? 'Again' : 'Go again') : 'Go')}
            </Button>
          )}
        </div>
        {/* Always here, greyed out until they are any use, so the picture never changes size. */}
        {!phone && (
          <div
            inert={watching}
            // Full screen these lie over the foot of the picture once there is something for them to do.
            className={
              wide
                ? `${FLOATING} z-10 col-start-1 col-end-3 row-start-2 flex-wrap items-center gap-2 self-end justify-self-center p-1 landscape:col-end-2 landscape:row-start-3 landscape:justify-self-start ${plan.length > 0 && !watching ? 'flex' : 'hidden'}`
                : 'flex flex-wrap items-end gap-x-6 gap-y-3'
            }
          >
            <div className={wide ? 'grid w-32 gap-1' : 'grid min-w-48 flex-1 gap-1'}>
              <span className={wide ? 'sr-only' : 'type-caption text-muted-foreground'}>Rewind</span>
              <Slider
                aria-label="Rewind"
                hideValue
                disabled={!show}
                min={0}
                max={show?.story.duration ?? 1}
                step={0.01}
                value={time}
                onChange={look}
              />
            </div>
            {!locked && (
              <div role="group" aria-label="Change the picked card" className="flex flex-wrap gap-2">
                <Button variant="outline" disabled={!picked} onClick={() => shift(picked!, -1)}>
                  <ChevronLeft aria-hidden />
                  <span className={wide ? 'sr-only' : ''}>Earlier</span>
                </Button>
                <Button variant="outline" disabled={picked === null || picked === plan.length - 1} onClick={() => shift(picked!, 1)}>
                  <span className={wide ? 'sr-only' : ''}>Later</span>
                  <ChevronRight aria-hidden />
                </Button>
                <Button variant="outline" disabled={watching || plan.length === 0} onClick={remove}>
                  <Trash2 aria-hidden />
                  <span className={wide ? 'sr-only' : ''}>Take off</span>
                </Button>
              </div>
            )}
          </div>
        )}
        {locked ? (
          <div
            role="group"
            aria-label="Which door?"
            className={`flex flex-wrap gap-3 ${wide ? 'col-start-1 col-end-3 row-start-3 landscape:col-end-2 landscape:col-start-2 landscape:row-end-4 landscape:row-start-2 landscape:flex-col landscape:justify-center' : ''}`}
          >
            {(Object.keys(DOORS) as DoorMark[]).map(mark => (
              <button
                key={mark}
                type="button"
                aria-pressed={guess === mark}
                onClick={() => answer(mark)}
                style={paint(mark)}
                className="min-h-16 min-w-32 flex-1 cursor-pointer rounded-control type-title outline-offset-2 aria-pressed:ring-4 aria-pressed:ring-foreground aria-pressed:ring-offset-2"
              >
                {DOORS[mark]}
              </button>
            ))}
          </div>
        ) : (
          <div
            role="group"
            aria-label={dealt ? 'Your hand' : 'Add a card'}
            className={
              wide
                ? `col-start-1 row-start-3 flex flex-wrap justify-center gap-2 landscape:col-start-2 landscape:grid ${dealt ? 'landscape:grid-cols-1 landscape:justify-items-center' : 'landscape:grid-cols-2'} landscape:content-end landscape:overflow-y-auto ${crowded ? 'landscape:row-start-1 landscape:row-end-3 landscape:pt-13' : 'landscape:row-start-2'}`
                : 'flex flex-wrap gap-2'
            }
          >
            {level.hand && dealt ? (
              <HandOfCards
                hand={level.hand}
                left={left}
                wide={wide}
                onLay={card => !drag.dragged() && add(card)}
                onHold={card => drag.source(card).onPointerDown}
              />
            ) : (
              deckOf(level).map(card => {
                const Icon = ICONS[card]
                return (
                  // Round the button, so a card can still be dragged onto another when there is no room for more.
                  <div
                    key={card}
                    role="presentation"
                    data-teach={card}
                    className="flex flex-1 touch-none"
                    onPointerDownCapture={off(card) ? undefined : drag.source(card).onPointerDown}
                  >
                    <Button
                      size="lg"
                      variant="outline"
                      className={`${wide ? 'size-14 min-w-0 px-0' : 'min-w-fit flex-1 px-4'} ${isHers(card) ? HERS : ''} ${watching && !off(card) ? WANTED : ''}`}
                      disabled={(full && picked === null) || off(card)}
                      onClick={() => !drag.dragged() && add(card)}
                    >
                      <Icon aria-hidden />
                      <span className={wide ? 'sr-only' : 'max-sm:sr-only'}>{CARD_NAMES[card]}</span>
                    </Button>
                  </div>
                )
              })
            )}
          </div>
        )}
      </section>
      {held && Held && (
        <span
          data-testid="held-card"
          aria-hidden
          className={`${lookOf(held, dealt)} pointer-events-none z-50 -translate-1/2 rotate-6 shadow-lg`}
          style={{ position: 'fixed', left: drag.drag!.x, top: drag.drag!.y }}
        >
          <Held />
        </span>
      )}
    </main>
  )
}
