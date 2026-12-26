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
  X,
} from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Button, Slider, ToggleGroup } from 'strata-react'
import { HoldToConfirmButton } from 'strata-react/game'
import { type BlockScene, createPlayhead, EngineStage, type Playhead, type Sequence, useSounds } from '../../engine'
import { Round, RunRound, useRun } from '../../runs'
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
  deliver: 'Lay out the cards that take Tuppence to the red doormat, then press Go.',
  fix: 'Somebody muddled this plan. Can you mend it?',
  predict: 'The plan is ready. Which door will Tuppence stop at?',
}

const BUMPED: Record<string, string> = {
  T: 'A tree was in the way.',
  H: 'A house was in the way.',
  L: 'A log was in the way.',
  X: 'The gate was shut.',
  edge: 'That is the edge of the island.',
}

/** What happened, and after a miss, what was in the way and where the parcel goes. */
function ending({ end, moves }: Run): string {
  if (end === 'delivered') return 'Delivered!'
  if (end === 'stopped short') return 'The cards ran out, and she is not on the red doormat yet.'
  const what = end === 'splash' ? 'Splash! She went in the water.' : `Bump! ${BUMPED[moves.at(-1)!.hit!]}`
  return `${what} The parcel goes to the red doormat.`
}

type Show = { readonly run: Run; readonly story: Sequence<Pose>; readonly head: Playhead }

/** Whether what has the focus uses this key itself: a button takes Enter, the slider and the doors take the arrows. */
const keepsKey = (target: EventTarget | null, key: string) =>
  target instanceof HTMLElement && target.closest(key === 'Enter' ? 'button, a' : 'input, [role=radiogroup]') !== null

const FIRST_TEN = LEVELS.map(puzzle => ({ puzzle, tries: 0, done: false }))

/** The ten made by hand, or a postbag: runs of fresh maps from the server (`post_island.py`). */
export function PostIslandView({ onExit, playerId, webgpuAvailable }: GameComponentProps) {
  const bag = useRun('post-island', playerId)
  const [muted, setMuted] = useState(false)
  const play = useSounds(soundUrls, muted)
  const draw = (level: Level, number: number, onTry: (done: boolean) => void) => (
    <Delivery level={level} number={number} onTry={onTry} play={play} webgpuAvailable={webgpuAvailable} />
  )
  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] gap-3 bg-background p-4">
      <header className="flex flex-wrap items-center gap-3">
        <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
        <h1 className="type-heading">Post Island</h1>
        <ToggleGroup
          label="Deliveries"
          value={bag.id === null ? 'first' : 'bag'}
          onChange={to => (to === 'bag' ? bag.start() : bag.close())}
          options={[
            { value: 'first', label: 'First ten' },
            { value: 'bag', label: 'Postbag' },
          ]}
        />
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
        <Button size="sm" variant="ghost" className="ms-auto" aria-label="Sound" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
          {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
        </Button>
      </header>
      {bag.id === null ? (
        <Round turns={FIRST_TEN} doneWord="delivered" draw={draw} />
      ) : (
        <RunRound id={bag.id} doneWord="delivered" draw={draw} onStart={bag.start} busy={bag.starting} />
      )}
    </div>
  )
}

type DeliveryProps = {
  level: Level
  number: number
  onTry: (done: boolean) => void
  play: (name: SoundName) => void
  webgpuAvailable?: boolean
}

function Delivery({ level, number, webgpuAvailable, play, onTry }: DeliveryProps) {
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
  const full = plan.length >= MAX_CARDS
  const add = (card: Card) => {
    if (locked || (picked === null && full)) return
    // It takes the place of the picked card, which stays picked so another can be tried.
    change(picked === null ? [...plan, card] : plan.with(picked, card), picked)
  }
  const remove = () => change(plan.toSpliced(picked ?? -1, 1), null) // the last one, if none is picked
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
    if (picked === index && !locked) return remove()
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
        onTry(locked ? guess === level.answer : show.run.end === 'delivered')
      }
    }
    island.current?.show(show ? show.story.sample(show.head.time) : rest)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (keepsKey(event.target, event.key)) return
    const card = KEYS[level.cards][event.key]
    if (card && deckOf(level).includes(card)) add(card)
    else if (event.key === 'Backspace' && !locked && plan.length > 0) remove()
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
    if (!locked) return ending(show!.run)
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
                    aria-description={picked === index && !locked ? 'Press again to take it off' : undefined}
                    aria-current={clip === index ? 'step' : undefined}
                    onClick={() => pick(index)}
                    className="group relative grid size-14 cursor-pointer place-items-center rounded-control border-2 border-border bg-background outline-offset-2 aria-pressed:border-primary aria-[current=step]:bg-info-subtle aria-[current=step]:ring-4 aria-[current=step]:ring-info [&>svg]:size-7"
                  >
                    <Icon aria-hidden />
                    {picked === index && !locked && (
                      // Always shown where there is no pointer to hover with.
                      <span className="absolute -end-2.5 -top-2.5 grid size-6 place-items-center rounded-full bg-danger text-background group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [&>svg]:size-4">
                        <X aria-hidden />
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
            {!locked && !full && (
              <li>
                <button
                  type="button"
                  aria-label="Next card"
                  aria-pressed={picked === null}
                  onClick={() => setPicked(null)}
                  className="block size-14 cursor-pointer rounded-control border-2 border-dashed border-border outline-offset-2 aria-pressed:border-primary aria-pressed:bg-info-subtle"
                />
              </li>
            )}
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
              <Button variant="outline" disabled={plan.length === 0} onClick={remove}>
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
                  disabled={full && picked === null}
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
