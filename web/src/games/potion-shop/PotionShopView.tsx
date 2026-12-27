// How much shall I pour? One order after another in one shop, with nothing round it: what can be pressed is a thing in the
// picture, and an unseen button lies over each so that keys and screen readers can press it too.
import { Volume2, VolumeX } from 'lucide-react'
import { type PointerEvent, type ReactNode, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Button, IconButton, useClips } from 'strata-react'
import { HoldToConfirmButton } from 'strata-react/game'
import { type Room, RoomStage, useSounds } from '../../engine'
import { usePlay, useRun } from '../../runs'
import { Narration, SayButtons } from '../../speech'
import { Loading } from '../../screens/Loading'
import type { GameComponentProps } from '../registry'
import { soundUrls } from './assets'
import { type Act, arrive, boil, chilled, finish, foomp, leave, reaction } from './effects'
import { helpFor, helpLines, reads } from './help'
import { type Jug, judge, ladle, newJug, type Order, pour, strengths, type Thing, THINGS, total, warm } from './rules'
import { FIRST, openShop, ROOM, type Shop } from './shop'
import { asks, COLD, GRUMBLES, HAPPY, HOT, NAMES, phrases, THINGS_ABOUT, TOOLS } from './words'

/** The first press pours once. Held longer than this many seconds it is a stream, of this many steps a second. */
const HOLD = 0.3
const STREAM = 6
/** Bramble pours it herself after this many misses, and says it after one fewer each. */
const SHOWS = 4

type Phase = 'opening' | 'arriving' | 'pouring' | 'serving'
type Said = { readonly text: string; readonly by: 'customer' | 'bramble'; readonly n: number }

/** The jars on the counter: what is asked for, among others that are not. */
export function jarsFor(order: Order): Thing[] {
  const asked = order.parts.map(({ thing }) => thing)
  const others = THINGS.filter(thing => !asked.includes(thing))
  const from = Array.from(order.id).reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
  const jars = [...asked]
  const many = order.stove ? 3 : 4 // the dragon and the penguin need the room
  for (let n = 0; jars.length < many; n += 1) jars.push(others[(from + n * 5) % others.length]!) // by fives, so never one twice
  return jars.sort((a, b) => ((THINGS.indexOf(a) + from) % 8) - ((THINGS.indexOf(b) + from) % 8))
}

/** When the shop is shut anything may be made, and nobody has to get an order wrong to see gravity go off. */
const closedOrder = (n: number): Order => ({
  id: `closed-${n * 3}`,
  name: 'Closed',
  customer: (['goat', 'penguin', 'cow', 'owl', 'bear', 'frog', 'fox', 'hedgehog'] as const)[n % 8]!,
  shape: 'wide',
  jug: { top: 10, mark: 1, number: 1, step: 1, unit: 'scoops' },
  start: 0,
  guide: false,
  parts: [],
  stove: null,
  warmth: null,
})

export function PotionShopView({ onExit, playerId, webgpuAvailable }: GameComponentProps) {
  const { id, start, starting, failed } = useRun('potion-shop', playerId)
  const play = usePlay<Order>(id, start)
  const [muted, setMuted] = useState(false)
  const heard = useSounds(soundUrls, muted)
  const hush = useRef(false)
  const sound = useCallback<typeof heard>(
    (...one) => {
      if (!hush.current) heard(...one)
    },
    [heard],
  )
  const open = useEffectEvent(() => {
    if (id === null && !starting) start()
  })
  useEffect(() => open(), []) // straight in: there is nothing to choose first

  const run = play.run

  const [shop, setShop] = useState<Shop | null>(null)
  const [phase, setPhase] = useState<Phase>('opening')
  const [jug, setJug] = useState<Jug>({ layers: [], warmth: 10 })
  const [chosen, setChosen] = useState(0)
  /** The last thing on a shelf to be pressed, to be said. */
  const [named, setNamed] = useState({ text: '', n: 0 })
  const [said, setSaid] = useState<Said>({ text: '', by: 'customer', n: 0 })
  /** The shop is shut once everyone in this run is served, and this many have come in since. */
  const [shut, setShut] = useState<{ of: number; count: number } | null>(null)
  const closed = run && shut?.of === run.id ? shut.count : null
  /** The run that another was asked for from. */
  const [left, setLeft] = useState<number>()
  const [choosing, setChoosing] = useState(false)
  /** How far help has gone with this order by being asked, besides what the misses bring. */
  const [asking, setAsking] = useState(0)
  const stage = Math.max(asking, play.tries - 1)
  const acts = useRef<Act[]>([])
  const time = useRef(0)
  const holding = useRef<{ again: () => void; seconds: number; times: number } | null>(null)
  const spots = useRef(new Map<string, HTMLElement>())
  const order = useMemo(() => (closed === null ? play.puzzle : closedOrder(closed)), [closed, play.puzzle])
  const jars = useMemo(() => (order ? jarsFor(order) : []), [order])

  const say = (text: string, by: Said['by'] = 'customer') => {
    setSaid(before => ({ text, by, n: before.n + 1 }))
    shop?.bramble.talk(by === 'bramble' && text !== '')
  }

  const act = (next: readonly Act[], then: () => void) => {
    acts.current = [...next, { seconds: 0, end: then }]
    time.current = 0
    acts.current[0]!.start?.()
  }
  /** Ends each act as if it had been watched. */
  const skip = (left = acts.current) => {
    acts.current = []
    left.forEach((one, n) => {
      if (n > 0) one.start?.()
      one.step?.(1, 0)
      one.end?.()
    })
  }

  /** Drops what was going on for an order that is gone. Each act still ends, as they put the room back, but nothing comes of it. */
  const cut = () => {
    if (acts.current.length === 0) return
    hush.current = true
    skip(acts.current.slice(0, -1))
    hush.current = false
    say('')
  }

  const ready = (into: Shop, next: Order) => {
    into.sign(true)
    into.look('pour', 0.7)
    setPhase('pouring')
    if (closed === null) say(asks(next))
  }
  const welcome = useEffectEvent((into: Shop, next: Order) => {
    cut()
    const first = newJug(next)
    setJug(first)
    setChosen(0)
    setAsking(0)
    setPhase('arriving')
    into.welcome(next, jars, first)
    into.sign(false)
    into.look('shop', 0.5)
    act(arrive(into, sound), () => ready(into, next))
  })
  useEffect(() => {
    if (shop && order) welcome(shop, order)
  }, [shop, order])

  const change = (next: Jug) => {
    setJug(next)
    shop!.show(next)
  }
  const add = (thing: Thing) => {
    if (!order || phase !== 'pouring') return
    const next = pour(jug, thing, order.jug)
    if (next === jug) return sound('slop')
    change(next)
    sound('glug', 0.8, 0.8 + (0.9 * total(next)) / order.jug.top) // each step a little higher than the last
  }
  const take = () => {
    if (!order || phase !== 'pouring') return
    shop!.dip()
    change(ladle(jug, order.jug))
    sound('slop', 0.6)
  }
  const heat = (by: 1 | -1) => {
    if (!order?.stove || phase !== 'pouring') return
    shop!.breathe(by > 0 ? 'dragon' : 'penguin')
    change(warm(jug, order.stove, by))
    sound(by > 0 ? 'puff' : 'fan', 0.7)
  }

  const serve = (what = jug, helped = stage >= SHOWS - 1) => {
    if (phase === 'serving' || phase === 'arriving') return skip()
    if (!shop || !order || phase !== 'pouring') return
    if (total(what) === 0) return sound('tap')
    const wrong = judge(order, what)
    const right = Object.keys(wrong).length === 0
    const served = strengths(order, what)
    holding.current = null
    setPhase('serving')
    say('')
    shop.tip(null)
    shop.sign(false)
    shop.hint('jug', {})
    shop.look('shop', 0.45)
    const empty: Jug = { ...what, layers: [] }
    const nth = play.position + play.tries
    const speak: Act = {
      seconds: 1.9,
      start: () => {
        say(right ? HAPPY[nth % HAPPY.length]! : grumble(wrong, nth))
        shop.customer().act(right ? 'pleased' : 'talk')
      },
    }
    const show = reaction(shop, served, sound)
    act(
      [
        ...foomp(
          shop,
          served.map(({ thing }) => thing),
          sound,
        ).map((one, n) => (n === 1 ? { ...one, start: () => (one.start?.(), shop.show(empty)) } : one)),
        ...(wrong.warmth === 'too hot' ? boil(shop, sound) : []),
        ...(wrong.warmth === 'too cold' ? chilled(shop, show, sound) : show),
        ...(right ? finish(shop, sound) : []),
        ...(closed === null ? [speak] : []),
        ...(right || closed !== null ? leave(shop) : []),
      ],
      () => {
        say('')
        if (closed !== null) return setShut({ of: run!.id, count: closed + 1 })
        play.onTry(right, helped)
        if (right) {
          if (play.next()) return
          shop.tidy()
          return setShut({ of: run!.id, count: 0 })
        }
        // They stay, and the jug still has what was in it, so it can be put right.
        shop.show(what)
        shop.customer().paint()
        shop.customer().act('idle')
        ready(shop, order)
      },
    )
  }

  /** Bramble does what this stage of help does. The last is to pour it and serve it, saying what it is. */
  const help = useEffectEvent((at: number, shop: Shop, order: Order) => {
    if (at < SHOWS) {
      const { say: text, on, hint } = helpFor(order, jug, at)
      say(text, 'bramble')
      shop.hint(on, hint)
      return
    }
    say(`Watch. ${asks(order).replace(', please!', '.')}`, 'bramble')
    shop.hint('jug', {})
    const right: Jug = { layers: order.parts.map(({ thing, amount }) => ({ thing, amount })), warmth: order.warmth ?? jug.warmth }
    act(
      [
        { seconds: 0.8, start: () => (shop.dip(), shop.show({ ...jug, layers: [] })) },
        ...order.parts.map(({ thing, amount }, n) => ({
          seconds: 1.6,
          start: () => shop.tip(thing),
          step: (t: number) =>
            shop.show({ ...jug, layers: [...right.layers.slice(0, n), { thing, amount: amount * Math.min(1, t * 1.2) }] }),
          end: () => shop.tip(null),
        })),
        { seconds: 0.9, start: () => shop.show(right) },
      ],
      () => {
        setJug(right)
        serve(right, true)
      },
    )
  })
  const coming = useRef<ReturnType<typeof setTimeout>>(undefined)
  // Help comes by itself after the second miss, a little after the customer has asked again.
  useEffect(() => {
    if (phase !== 'pouring' || closed !== null || play.tries < 2) return
    const timer = setTimeout(() => help(stage, shop!, order!), 2600)
    coming.current = timer
    return () => clearTimeout(timer)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `stage` moves by itself only when a miss does
  }, [phase, play.tries])
  const askBramble = () => {
    clearTimeout(coming.current) // she has just been asked, so she does not also speak up by herself
    const next = Math.min(SHOWS, stage + 1)
    setAsking(next)
    help(next, shop!, order!)
  }

  const onFrame = (dt: number) => {
    const now = acts.current[0]
    if (now) {
      time.current += dt
      now.step?.(Math.min(1, time.current / now.seconds), dt)
      if (time.current >= now.seconds) {
        acts.current.shift()
        time.current = 0
        now.end?.()
        if (acts.current[0] !== undefined && acts.current[0] !== now) acts.current[0].start?.()
      }
    }
    const held = holding.current
    if (held) {
      held.seconds += dt
      if (held.seconds > HOLD && held.times < (held.seconds - HOLD) * STREAM) {
        held.times += 1
        held.again()
      }
    }
    shop?.step(dt)
    shop?.spots().forEach(place(shop.room))
  }

  /** Puts each unseen button over the thing it presses. */
  const place =
    (room: Room) =>
    ([name, [x, y, z], [wide, tall]]: ReturnType<Shop['spots']>[number]) => {
      const button = spots.current.get(name)
      if (!button) return
      const [a, b] = [room.onPicture(x - wide / 2, y + tall / 2, z), room.onPicture(x + wide / 2, y - tall / 2, z)]
      if (!a || !b) return
      const { style } = button
      style.left = `${a[0] * 100}%`
      style.top = `${a[1] * 100}%`
      if (button.tagName !== 'BUTTON') {
        // What is said stays in the picture, whoever says it.
        const [across, box] = [button.parentElement!.clientWidth, button.firstElementChild!.clientWidth]
        style.left = `${Math.max(12, Math.min(across - box - 12, a[0] * across))}px`
        return
      }
      style.width = `${(b[0] - a[0]) * 100}%`
      style.height = `${(b[1] - a[1]) * 100}%`
    }
  const spot = (name: string) => (element: HTMLElement | null) => {
    if (element) spots.current.set(name, element)
    else spots.current.delete(name)
  }

  // What is held goes on being done, by whatever the jug has come to since.
  const doing = { add: useEffectEvent(add), take: useEffectEvent(take), heat: useEffectEvent(heat) }
  const press = (does: () => void) => (event: PointerEvent) => {
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    holding.current = { again: does, seconds: 0, times: 0 }
    does()
  }
  const letGo = () => {
    holding.current = null
    shop?.tip(null)
  }
  /** For a button that is held: a click with no pointer comes from a key or a screen reader. */
  const held = (does: () => void) => ({
    onPointerDown: press(does),
    onPointerUp: letGo,
    onPointerCancel: letGo,
    onClick: (event: { detail: number }) => event.detail === 0 && does(),
  })

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.target instanceof HTMLElement && event.target.closest('button') && (event.key === 'Enter' || event.key === ' ')) return
    const keys: Partial<Record<string, () => void>> = {
      ArrowLeft: () => setChosen((chosen + jars.length - 1) % jars.length),
      ArrowRight: () => setChosen((chosen + 1) % jars.length),
      ArrowUp: () => {
        shop?.tip(jars[chosen]!)
        add(jars[chosen]!)
        setTimeout(() => holding.current ?? shop?.tip(null), 250)
      },
      ArrowDown: take,
      w: () => heat(1),
      c: () => heat(-1),
      ' ': () => order && phase === 'pouring' && closed === null && say(asks(order)),
      Enter: () => serve(),
    }
    const does = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key]
    if (!does) return
    event.preventDefault()
    does()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const poke = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    const thing = shop?.room.under((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height)
    if (!thing) return
    thing.push([0.6, 1.8, 0.4], [2, 1, 3])
    sound('tap')
    const name = (event.target as Element).closest('button') ? undefined : shop!.nameOf(thing) // a button says its own
    if (name) setNamed(({ n }) => ({ text: name, n: n + 1 }))
  }

  const pouring = phase === 'pouring'
  const orders = useMemo(() => (run?.puzzles ?? []).map(({ puzzle }) => puzzle as unknown as Order), [run])
  const go = (level?: number) => {
    setChoosing(false)
    setLeft(run?.id)
    void play.again(level).then(going => going || setLeft(undefined))
  }
  return (
    <Narration
      game={`potion-shop ${run?.id}`}
      lines={[...LINES, ...ITEM_LINES, ...orders.flatMap(helpLines)]}
      parts={[...new Set(orders.flatMap(one => phrases(asks(one))))]}
      split={phrases}
    >
      <Spoken key={said.n} text={said.text} muted={muted} />
      <Spoken key={`thing ${named.n}`} text={named.text} muted={muted} />
      <SayButtons muted={muted}>
        <main className="relative h-dvh overflow-hidden bg-background" onPointerDown={poke}>
          <RoomStage
            label="Potion Shop"
            room={ROOM}
            first={FIRST}
            loading={share => <Loading slug="potion-shop" title="Potion Shop" share={share} />}
            webgpuAvailable={webgpuAvailable}
            className="absolute inset-0"
            onOpen={(room: Room) => setShop(openShop(room, (name, loud) => sound(name, loud)))}
            onFrame={onFrame}
          />
          {pouring && (
            <>
              {jars.map((thing, n) => (
                <button
                  key={thing}
                  ref={spot(thing)}
                  type="button"
                  data-say={NAMES[thing]}
                  aria-label={`Pour ${NAMES[thing]}`}
                  {...held(() => {
                    setChosen(n)
                    if (holding.current) shop?.tip(thing)
                    doing.add(thing)
                  })}
                  data-chosen={n === chosen || undefined}
                  className={`${SPOT} data-chosen:border-b-4 data-chosen:border-warning`}
                />
              ))}
              <button
                ref={spot('ladle')}
                type="button"
                aria-label="Take some out"
                data-say={TOOLS.ladle}
                {...held(() => doing.take())}
                className={SPOT}
              />
              {order?.stove && (
                <>
                  <button
                    ref={spot('dragon')}
                    type="button"
                    aria-label="Warmer"
                    data-say={TOOLS.dragon}
                    {...held(() => doing.heat(1))}
                    className={SPOT}
                  />
                  <button
                    ref={spot('penguin')}
                    type="button"
                    aria-label="Colder"
                    data-say={TOOLS.penguin}
                    {...held(() => doing.heat(-1))}
                    className={SPOT}
                  />
                </>
              )}
              {closed === null && (
                <button
                  ref={spot('help')}
                  type="button"
                  aria-label="Ask Bramble for help"
                  data-say={TOOLS.help}
                  onClick={askBramble}
                  className={SPOT}
                />
              )}
            </>
          )}
          {phase !== 'opening' && (
            <button
              ref={spot('lever')}
              type="button"
              aria-label={pouring ? 'Pull the lever' : 'Skip'}
              data-say={pouring ? TOOLS.lever : ''}
              onClick={() => serve()}
              className={SPOT}
            />
          )}
          {said.text && (said.by === 'bramble' || !pouring) && (
            <div ref={spot(said.by === 'bramble' ? 'bramble' : 'face')} className="pointer-events-none absolute">
              <p className="absolute bottom-0 left-0 w-max max-w-64 rounded-surface bg-card px-4 py-2 type-heading">{said.text}</p>
            </div>
          )}
          <p role="status" className="sr-only">
            {said.text}
          </p>
          <p aria-live="polite" className="sr-only">
            {pouring &&
              order &&
              `${reads(order.jug, total(jug), 'The potion', order.guide ? order.parts[0]!.amount : null)} ${order.stove ? reads(order.stove, jug.warmth, 'The thermometer') : ''}`}
          </p>
          <div className="absolute inset-x-3 top-3 flex items-center gap-2" onPointerDown={event => event.stopPropagation()}>
            {!play.flashtap && <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={800} onConfirm={onExit} size="sm" />}
            {!play.flashtap && run && (
              <HoldToConfirmButton
                label={`Level ${run.level}`}
                holdingLabel="Hold…"
                holdMs={800}
                onConfirm={() => setChoosing(!choosing)}
                size="sm"
              />
            )}
            {!play.flashtap && run && choosing && (
              <>
                <Button size="sm" variant="outline" disabled={run.level <= 1} onClick={() => go(run.level - 1)}>
                  Easier
                </Button>
                <Button size="sm" variant="outline" disabled={run.level >= run.levels} onClick={() => go(run.level + 1)}>
                  Harder
                </Button>
              </>
            )}
            <IconButton
              className="ms-auto"
              size="sm"
              variant="outline"
              label={muted ? 'Turn sound on' : 'Turn sound off'}
              icon={muted ? VolumeX : Volume2}
              onClick={() => setMuted(!muted)}
            />
          </div>
          {(failed || play.failed) && (
            <Notice text="The shop is shut. The orders did not come.">
              <Button onClick={() => go()}>Try again</Button>
            </Notice>
          )}
          {play.unsaved && (
            <Notice text="That order was not saved.">
              <Button variant="outline" onClick={play.unsaved}>
                Save it again
              </Button>
            </Notice>
          )}
          {closed !== null && pouring && !play.unsaved && !play.flashtap && !failed && (
            <Notice>
              <Button disabled={left === run?.id} onClick={() => go()}>
                Open the shop
              </Button>
            </Notice>
          )}
        </main>
      </SayButtons>
    </Narration>
  )
}

const SPOT = 'absolute touch-none rounded-surface border-transparent focus-visible:outline-warning'

const ITEM_LINES = [...Object.values(NAMES), ...Object.values(TOOLS), ...Object.values(THINGS_ABOUT)]
const LINES = [...HAPPY, ...COLD, ...HOT, ...Object.values(GRUMBLES).flatMap(({ little, much }) => [...little, ...much])]

/** What the customer makes of a potion that is not what they asked for. */
function grumble(wrong: ReturnType<typeof judge>, nth: number): string {
  const [name, fault] = Object.entries(wrong)[0]!
  if (name === 'warmth') return (fault === 'too cold' ? COLD : HOT)[nth % 2]!
  const { little, much } = GRUMBLES[name as Thing]
  return (fault === 'too little' ? little : much)[nth % 2]!
}

function Notice({ text, children }: { text?: string; children: ReactNode }) {
  return (
    <div
      className={`absolute inset-x-3 bottom-2 mx-auto flex w-fit items-center gap-3 rounded-surface ${text ? 'bg-card px-4 py-2' : ''}`}
      onPointerDown={event => event.stopPropagation()}
    >
      {text && <p role="alert">{text}</p>}
      {children}
    </div>
  )
}

/** Says a line once, when it is shown. */
function Spoken({ text, muted }: { text: string; muted: boolean }) {
  const clips = useClips()
  const done = useRef(false)
  const speak = useEffectEvent(() => {
    if (done.current || !text || muted) return
    done.current = true
    clips.say(text)
  })
  useEffect(() => {
    if (clips.ready) speak()
  }, [clips.ready])
  return null
}
