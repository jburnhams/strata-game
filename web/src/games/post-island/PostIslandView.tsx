import {
  ArrowBigUpDash,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Redo2,
  type LucideIcon,
  Play,
  RotateCcw,
  RotateCw,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { type ReactNode, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Button, DataView, EmptyState, Skeleton, Slider, ToggleGroup, useLoad, useSearchParam } from 'strata-react'
import { HoldToConfirmButton } from 'strata-react/game'
import { type BlockScene, createPlayhead, EngineStage, type Playhead, type Sequence, useSounds } from '../../engine'
import { api, keys } from '../../api'
import type { GameComponentProps } from '../registry'
import { type SoundName, soundUrls } from './assets'
import { type Card, deckOf, type Level, LEVELS, MAX_CARDS, type Run, run } from './rules'
import { buildIsland, type DoorMark, DOORS, type Island, waiting } from './scene'
import { type Pose, tell } from './story'

const CARDS: Record<Card, { name: string; icon: LucideIcon }> = {
  up: { name: 'Up', icon: ArrowUp },
  right: { name: 'Right', icon: ArrowRight },
  down: { name: 'Down', icon: ArrowDown },
  left: { name: 'Left', icon: ArrowLeft },
  forward: { name: 'Forward', icon: ArrowBigUpDash },
  turn_left: { name: 'Turn left', icon: RotateCcw },
  turn_right: { name: 'Turn right', icon: RotateCw },
  jump: { name: 'Jump', icon: Redo2 },
}

const KEYS: Record<Level['cards'], Partial<Record<string, Card>>> = {
  point: { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' },
  turn: { ArrowUp: 'forward', ArrowRight: 'turn_right', ArrowLeft: 'turn_left', j: 'jump' },
}

const ASK: Record<Level['kind'], string> = {
  deliver: 'Lay out the cards that take Tuppence to the doormat, then press Go.',
  fix: 'Somebody muddled this plan. Can you mend it?',
  predict: 'The plan is ready. Which door will Tuppence stop at?',
}

const ENDING: Record<Run['end'], string> = {
  delivered: 'Delivered!',
  'stopped short': 'The cards ran out, and she is not on the doormat.',
  bump: 'Bump! Something was in the way.',
  splash: 'Splash! She went in the water.',
}

type Show = { readonly run: Run; readonly story: Sequence<Pose>; readonly head: Playhead }

/** Whether what has the focus uses this key itself: a button takes Enter, the slider and the doors take the arrows. */
const keepsKey = (target: EventTarget | null, key: string) =>
  target instanceof HTMLElement && target.closest(key === 'Enter' ? 'button, a' : 'input, [role=radiogroup]') !== null

const isBag = (value: string) => /^\d{1,2}-\d{1,9}$/.test(value)

/** The ten made by hand, or a bag of fresh maps: `?bag=<level>-<seed>` always opens the same bag. */
export function PostIslandView({ onExit, webgpuAvailable }: GameComponentProps) {
  const [bag, setBag] = useSearchParam<string>('bag', { default: '', parse: isBag })
  const [muted, setMuted] = useState(false)
  const play = useSounds(soundUrls, muted)
  const open = (level: number) => setBag(`${level}-${Math.floor(Math.random() * 1e9)}`)
  const [level, seed] = bag.split('-').map(Number)
  const shared = { play, webgpuAvailable }
  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] gap-3 bg-background p-4">
      <header className="flex flex-wrap items-center gap-3">
        <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
        <h1 className="type-heading">Post Island</h1>
        <ToggleGroup
          label="Deliveries"
          value={bag ? 'bag' : 'first'}
          onChange={to => (to === 'bag' ? open(1) : setBag(''))}
          options={[
            { value: 'first', label: 'First ten' },
            { value: 'bag', label: 'Postbag' },
          ]}
        />
        <Button size="sm" variant="ghost" className="ms-auto" aria-label="Sound" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
          {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
        </Button>
      </header>
      {bag ? <Postbag level={level!} seed={seed!} onOpen={open} {...shared} /> : <Round levels={LEVELS} {...shared} />}
    </div>
  )
}

type Shared = { play: (name: SoundName) => void; webgpuAvailable?: boolean }

/** Fresh maps from the server, which makes and proves them (`post_island.py`). */
function Postbag({ level, seed, onOpen, ...shared }: Shared & { level: number; seed: number; onOpen: (level: number) => void }) {
  const load = useLoad({
    queryKey: keys.postIslandRun(level, seed),
    queryFn: () => api.get('/api/post-island/runs/{level}', { path: { level }, query: { seed } }),
  })
  return (
    <DataView
      state={load}
      isEmpty={run => run.maps.length === 0}
      skeleton={<Skeleton className="h-96" />}
      empty={<EmptyState title="This bag is empty." />}
    >
      {({ maps, levels, name }) => (
        <Round key={`${level}-${seed}`} levels={maps} {...shared}>
          <Button size="sm" variant="outline" disabled={level === 1} onClick={() => onOpen(level - 1)}>
            Easier
          </Button>
          <span className="type-body-sm">
            Level {level} of {levels}: {name}
          </span>
          <Button size="sm" variant="outline" disabled={level === levels} onClick={() => onOpen(level + 1)}>
            Harder
          </Button>
          <Button size="sm" variant="outline" onClick={() => onOpen(level)}>
            New bag
          </Button>
        </Round>
      )}
    </DataView>
  )
}

/** Deliveries one after another. `children` are the controls that choose which ones. */
function Round({ levels, children, ...shared }: Shared & { levels: readonly Level[]; children?: ReactNode }) {
  const [number, setNumber] = useState(0)
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const level = levels[number]!
  return (
    <div className="grid h-full grid-rows-[auto_1fr] gap-3">
      <nav aria-label="Deliveries" className="flex flex-wrap items-center gap-2">
        {children}
        <p className="type-caption ms-auto text-muted-foreground">
          {done.size} of {levels.length} delivered
        </p>
        <Button size="sm" variant="outline" disabled={number === 0} onClick={() => setNumber(number - 1)}>
          <ChevronLeft aria-hidden />
          Back
        </Button>
        <Button size="sm" variant="outline" disabled={number === levels.length - 1} onClick={() => setNumber(number + 1)}>
          Next
          <ChevronRight aria-hidden />
        </Button>
      </nav>
      <Delivery
        key={level.id}
        level={level}
        number={number + 1}
        onDelivered={() => setDone(before => new Set(before).add(level.id))}
        {...shared}
      />
    </div>
  )
}

type DeliveryProps = Shared & { level: Level; number: number; onDelivered: () => void }

function Delivery({ level, number, webgpuAvailable, play, onDelivered }: DeliveryProps) {
  const [plan, setPlan] = useState<readonly Card[]>(level.given)
  const [picked, setPicked] = useState<number | null>(null)
  const [guess, setGuess] = useState<DoorMark | null>(null)
  const [show, setShow] = useState<Show | null>(null)
  const [time, setTime] = useState(0)
  const [finished, setFinished] = useState(false)
  const island = useRef<Island | null>(null)
  const locked = level.kind === 'predict'
  const rest = useMemo(() => waiting(level), [level])
  const clip = show ? show.story.clipAt(time) : -1

  const change = (next: readonly Card[], pick: number | null) => {
    play('tap')
    setPlan(next)
    setPicked(pick)
    setTime(0)
    setShow(null) // the old run no longer matches the cards, so there is nothing to rewind
    setFinished(false)
  }
  const add = (card: Card) => {
    if (locked || plan.length >= MAX_CARDS) return
    const index = picked === null ? plan.length : picked + 1
    change([...plan.slice(0, index), card, ...plan.slice(index)], picked === null ? null : index)
  }
  const remove = (index: number) => change(plan.toSpliced(index, 1), null)
  const shift = (index: number, by: 1 | -1) => {
    const next = [...plan]
    next.splice(index + by, 0, ...next.splice(index, 1))
    change(next, index + by)
  }
  const ready = plan.length > 0 && (!locked || guess !== null)
  const go = () => {
    if (!ready) return
    const result = run(level, plan)
    const story = tell(result)
    const head = createPlayhead(story.duration)
    head.play()
    setShow({ run: result, story, head })
    setTime(0)
    setFinished(false)
    setPicked(null)
  }
  const look = (to: number) => {
    show!.head.seek(to)
    setTime(show!.head.time)
  }
  const pick = (index: number) => {
    setPicked(picked === index ? null : index)
    // A card shows its own moment, just before it is over. Cards after a splash or a bump were never done.
    if (show && index < show.run.moves.length) look(show.story.starts[index + 1]! - 0.01)
  }

  const onFrame = (dt: number) => {
    if (show) {
      const before = show.head.time
      const ended = show.head.tick(dt)
      if (show.head.playing || ended) {
        setTime(show.head.time)
        for (const name of show.story.cuesIn(before, show.head.time)) play(name as SoundName)
      }
      if (ended) {
        setFinished(true)
        // The plan to predict always arrives, so there it is the answer that counts.
        if (locked ? guess === level.answer : show.run.end === 'delivered') onDelivered()
      }
    }
    island.current?.show(show ? show.story.sample(show.head.time) : rest)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (keepsKey(event.target, event.key)) return
    const card = KEYS[level.cards][event.key]
    if (card && deckOf(level).includes(card)) add(card)
    else if (event.key === 'Backspace' && !locked && plan.length > 0) remove(plan.length - 1)
    else if (event.key === 'Enter') go()
    else return
    event.preventDefault()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const said = () => {
    if (!finished) return ASK[level.kind]
    const { end } = show!.run
    if (!locked) return ENDING[end]
    const answer = DOORS[level.answer as DoorMark]
    return guess === level.answer
      ? `Yes, the ${answer.toLowerCase()} door!`
      : `She stopped at the ${answer.toLowerCase()} door. Rewind and watch.`
  }

  return (
    <main className="grid grid-rows-[auto_minmax(16rem,1fr)_auto] gap-3">
      <div>
        <h2 className="type-title">
          {number}. {level.name}
        </h2>
        <p role="status" className="type-body">
          {said()}
        </p>
      </div>
      {/* The canvas is out of the flow, or its own height would stretch the row that it is sized from. */}
      <div className="relative min-h-64">
        <EngineStage
          label={`Delivery ${number}, ${level.name}`}
          webgpuAvailable={webgpuAvailable}
          className="absolute inset-0"
          onOpen={(scene: BlockScene) => {
            island.current = buildIsland(scene, level)
          }}
          onFrame={onFrame}
        />
      </div>
      <section aria-label="Your plan" className="grid gap-3 rounded-surface border border-border bg-card p-3">
        <div className="flex flex-wrap items-center gap-3">
          <ol aria-label="Cards in order" className="flex min-h-16 flex-1 flex-wrap items-center gap-2">
            {plan.map((card, index) => {
              const { name, icon: Icon } = CARDS[card]
              return (
                <li key={`${index}-${card}`}>
                  <button
                    type="button"
                    aria-label={`Card ${index + 1}, ${name}`}
                    aria-pressed={picked === index}
                    aria-current={clip === index ? 'step' : undefined}
                    onClick={() => pick(index)}
                    className="grid size-14 cursor-pointer place-items-center rounded-control border-2 border-border bg-background outline-offset-2 aria-pressed:border-primary aria-[current=step]:bg-info-subtle aria-[current=step]:ring-4 aria-[current=step]:ring-info [&>svg]:size-7"
                  >
                    <Icon aria-hidden />
                  </button>
                </li>
              )
            })}
            {plan.length === 0 && <li className="type-body-sm text-muted-foreground">No cards yet</li>}
          </ol>
          <Button size="lg" disabled={!ready} onClick={go}>
            <Play aria-hidden />
            {show ? 'Go again' : 'Go'}
          </Button>
        </div>
        {/* Always here, greyed out until they are any use, so the picture never changes size. */}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="grid min-w-48 flex-1 gap-1">
            <span className="type-caption text-muted-foreground">Rewind</span>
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
                Earlier
              </Button>
              <Button variant="outline" disabled={picked === null || picked === plan.length - 1} onClick={() => shift(picked!, 1)}>
                Later
                <ChevronRight aria-hidden />
              </Button>
              <Button variant="outline" disabled={picked === null} onClick={() => remove(picked!)}>
                <Trash2 aria-hidden />
                Take off
              </Button>
            </div>
          )}
        </div>
        {locked ? (
          <ToggleGroup
            label="Which door?"
            value={guess ?? ''}
            onChange={mark => {
              setGuess(mark as DoorMark)
              change(plan, null)
            }}
            options={Object.entries(DOORS).map(([value, label]) => ({ value, label }))}
          />
        ) : (
          <div role="group" aria-label="Add a card" className="flex flex-wrap gap-2">
            {deckOf(level).map(card => {
              const { name, icon: Icon } = CARDS[card]
              return (
                <Button
                  key={card}
                  size="lg"
                  variant="outline"
                  className="min-w-fit flex-1 px-4"
                  disabled={plan.length >= MAX_CARDS}
                  onClick={() => add(card)}
                >
                  <Icon aria-hidden />
                  <span className="max-sm:sr-only">{name}</span>
                </Button>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}
