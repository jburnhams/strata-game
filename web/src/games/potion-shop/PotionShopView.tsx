// How much shall I pour? One order after another in one shop, with nothing round it: what can be pressed is a thing in the
// picture, and an unseen button lies over each so that keys and screen readers can press it too.
import { FlaskConical, Hand, LayoutGrid, Volume2, VolumeX } from 'lucide-react'
import { type PointerEvent, type ReactNode, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Button, IconButton, useClips } from 'strata-react'
import { ChapterMap, ChapterSplash, useBookPlay } from '../../chapters'
import { createActs, type Act, type Room, RoomStage, useSounds } from '../../engine'
import { STATIC } from '../../publish'
import { HoldButton } from '../../screens/HoldButton'
import { Loading } from '../../screens/Loading'
import { Narration, SayButtons, SayThings } from '../../speech'
import { Tutorial, useTaught } from '../../tutorial'
import type { GameComponentProps } from '../registry'
import { soundUrls } from './assets'
import { CHAPTERS, type Level, LEVELS } from './chapters'
import { arrive, boil, chilled, finish, foomp, leave, reaction } from './effects'
import { helpFor, reads, factsFor } from './help'
import { lesson, pressed } from './lesson'
import { type Jug, judge, ladle, newJug, type Order, pour, strengths, type Thing, THINGS, total, warm } from './rules'
import { FIRST, openShop, ROOM, type Shop } from './shop'
import { LINES, PARTS } from './voice'
import { asks, CALLED, COLD, GRUMBLES, HAPPY, HOT, MIX, NAMES, phrases, SERVED, watch } from './words'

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
  ladle: 1,
  parts: [],
  stove: null,
  warmth: null,
})

/** The jug that is just what was asked for. */
const rightJug = ({ parts, warmth }: Order, otherwise: number): Jug => ({
  layers: parts.map(({ thing, amount }) => ({ thing, amount })),
  warmth: warmth ?? otherwise,
})
const QUIET = () => undefined

export function PotionShopView({ onExit, playerId, storage, webgpuAvailable }: GameComponentProps) {
  const play = useBookPlay<Order, Level>({ slug: 'potion-shop', chapters: CHAPTERS, levels: LEVELS, playerId, storage })
  // Surprise orders are made by the server, which the static edition does without.
  const surprise = STATIC ? undefined : play.surprise
  const [muted, setMuted] = useState(false)
  const heard = useSounds(soundUrls, muted)
  const hush = useRef(false)
  const sound = useCallback<typeof heard>(
    (...one) => {
      if (!hush.current) heard(...one)
    },
    [heard],
  )
  const [shop, setShop] = useState<Shop | null>(null)
  const [phase, setPhase] = useState<Phase>('opening')
  const [jug, setJug] = useState<Jug>({ layers: [], warmth: 10 })
  const [chosen, setChosen] = useState(0)
  const [said, setSaid] = useState<Said>({ text: '', by: 'customer', n: 0 })
  /** How many have come in since the shop was shut and anything may be made, or null while it is open. */
  const [closed, setClosed] = useState<number | null>(null)
  /** How far help has gone with this order by being asked, besides what the misses bring. */
  const [asking, setAsking] = useState(0)
  const stage = Math.max(asking, play.tries - 1)
  /** Pip is saying how it is done: unasked the first time, and then when asked. */
  const [watching, setWatching] = useState(false)
  const [taught, setTaught] = useTaught('potion-shop', playerId)
  const page = useRef<HTMLDivElement>(null)
  const [acts] = useState(createActs)
  const holding = useRef<{ again: () => void; seconds: number; times: number } | null>(null)
  const named = useRef<(name: string) => void>(null)
  const spots = useRef(new Map<string, HTMLElement>())
  const order = useMemo(() => (closed === null ? play.puzzle : closedOrder(closed)), [closed, play.puzzle])
  /** The page over the shop, if there is one, and then whose splash screen it is. */
  const over = closed === null && shop && play.on !== 'levels' ? play.on : null
  const showing = over === 'splash' ? play.chapter : null
  const showingMap = over === 'map'
  const jars = useMemo(() => (order ? jarsFor(order) : []), [order])

  const say = (text: string, by: Said['by'] = 'customer') => {
    setSaid(before => ({ text, by, n: before.n + 1 }))
    shop?.bramble.talk(by === 'bramble' && text !== '')
  }

  /** Drops what was going on for an order that is gone. Each act still ends, as they put the room back, but nothing comes of it. */
  const cut = () => {
    if (!acts.busy()) return
    hush.current = true
    acts.cut()
    hush.current = false
    say('')
  }

  /** The customer asks, and on an early jug Bramble adds what it comes to: spoken only, so that it hides no jar. */
  const ask = (next: Order) => say([asks(next), factsFor(next)].filter(Boolean).join(' '))

  const ready = (into: Shop, next: Order) => {
    into.sign(true)
    into.look('pour', 0.7)
    setPhase('pouring')
    if (closed === 0) say(play.flashtap ? SERVED : MIX, 'bramble')
    if (closed === null && taught) ask(next)
    setWatching(closed === null && !taught)
  }
  /** Pip starts from the beginning, with the jug as it first was. */
  const showMe = () => {
    clearTimeout(coming.current)
    change(newJug(order!))
    shop!.hint('jug', {})
    say('')
    setWatching(true)
  }
  const endLesson = () => {
    setWatching(false)
    setTaught()
    setAsking(Math.max(asking, SHOWS - 1)) // Pip has given it all away
  }
  const welcome = useEffectEvent((into: Shop, next: Order) => {
    cut()
    const first = newJug(next)
    setJug(first)
    setChosen(0)
    setAsking(0)
    setWatching(false)
    setPhase('arriving')
    into.tidy() // what the last potion shook off the shelves is put back, so that it can all come down again
    into.welcome(next, jars, first)
    into.sign(false)
    into.look('shop', 0.5)
    acts.play(arrive(into, sound), () => ready(into, next))
  })
  /** With nothing to serve, whoever is there goes, and the shop is as it was. */
  const clear = useEffectEvent((into: Shop) => {
    const standing = phase === 'arriving' || phase === 'pouring'
    cut()
    holding.current = null
    setPhase('opening')
    setWatching(false)
    say('')
    into.tip(null)
    into.hint('jug', {})
    into.sign(false)
    into.look('shop', 0.5)
    into.tidy()
    if (standing) acts.play(leave(into), QUIET)
  })
  /** The little show on a splash screen: somebody is given what the chapter is about, over and over, without a sound. */
  const perform = (into: Shop, asked: Order) => {
    const jug = rightJug(asked, 10)
    const served = strengths(asked, jug)
    into.welcome(asked, jarsFor(asked), jug)
    acts.play(
      [
        ...arrive(into, QUIET),
        { seconds: 0.6 },
        ...foomp(
          into,
          served.map(({ thing }) => thing),
          QUIET,
        ).map((one, n) => (n === 1 ? { ...one, start: () => (one.start?.(), into.show({ ...jug, layers: [] })) } : one)),
        ...reaction(into, served, QUIET),
        ...finish(into, QUIET),
        ...leave(into),
        { seconds: 1 },
      ],
      () => perform(into, asked),
    )
  }
  useEffect(() => {
    if (!shop) return
    if (order) return welcome(shop, order)
    clear(shop)
    if (showing !== null) perform(shop, CHAPTERS[showing]!.show)
  }, [shop, order, showing])

  /** Whether this may be done to the jug: while Pip is saying how, only what leads to the potion. */
  const may = (next: Jug) => {
    if (!watching || pressed(order!, next) !== null) return true
    sound('tap')
    return false
  }
  const change = (next: Jug) => {
    setJug(next)
    shop!.show(next)
  }
  const add = (thing: Thing) => {
    if (!order || phase !== 'pouring') return
    const next = pour(jug, thing, order.jug)
    if (next === jug) return sound('slop')
    if (!may(next)) return
    change(next)
    sound('glug', 0.8, 0.8 + (0.9 * total(next)) / order.jug.top) // each step a little higher than the last
  }
  const take = () => {
    if (!order || phase !== 'pouring') return
    const next = ladle(jug, order.jug, order.ladle)
    if (!may(next)) return
    shop!.dip()
    change(next)
    sound('slop', 0.6)
  }
  const heat = (by: 1 | -1) => {
    if (!order?.stove || phase !== 'pouring') return
    const next = warm(jug, order.stove, by)
    if (!may(next)) return
    shop!.breathe(by > 0 ? 'dragon' : 'penguin')
    change(next)
    sound(by > 0 ? 'puff' : 'fan', 0.7)
  }

  const serve = (what = jug, helped = stage >= SHOWS - 1) => {
    if (phase === 'serving' || phase === 'arriving') return acts.skip()
    if (!shop || !order || phase !== 'pouring') return
    if (total(what) === 0) return sound('tap')
    const wrong = judge(order, what)
    const right = Object.keys(wrong).length === 0
    if (watching) {
      if (!right) return sound('tap')
      endLesson()
      helped = true
    }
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
    acts.play(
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
        if (closed !== null) return setClosed(closed + 1)
        play.onTry(right, helped)
        if (right) {
          if (play.next()) return
          shop.tidy()
          return setClosed(0)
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
    say(watch(order), 'bramble')
    shop.hint('jug', {})
    const right = rightJug(order, jug.warmth)
    acts.play(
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
    if (phase !== 'pouring' || closed !== null || watching || play.tries < 2) return
    const timer = setTimeout(() => help(stage, shop!, order!), 2600)
    coming.current = timer
    return () => clearTimeout(timer)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `stage` moves by itself only when a miss does
  }, [phase, play.tries, watching])
  const askBramble = () => {
    clearTimeout(coming.current) // she has just been asked, so she does not also speak up by herself
    const next = Math.min(SHOWS, stage + 1)
    setAsking(next)
    help(next, shop!, order!)
  }

  const onFrame = (dt: number) => {
    acts.step(dt)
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

  const pouring = phase === 'pouring'
  const choose = (n: number) => {
    const next = n % jars.length
    setChosen(next)
    named.current!(NAMES[jars[next]!])
  }
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.target instanceof HTMLElement && event.target.closest('button') && (event.key === 'Enter' || event.key === ' ')) return
    const keys: Partial<Record<string, () => void>> = {
      ArrowLeft: () => pouring && choose(chosen + jars.length - 1),
      ArrowRight: () => pouring && choose(chosen + 1),
      ArrowUp: () => {
        shop?.tip(jars[chosen]!)
        add(jars[chosen]!)
        setTimeout(() => holding.current ?? shop?.tip(null), 250)
      },
      ArrowDown: take,
      w: () => heat(1),
      c: () => heat(-1),
      ' ': () => order && phase === 'pouring' && closed === null && ask(order),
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
    named.current!(CALLED[shop!.kind(thing)])
  }

  const sign = () => {
    const [, [x, y, z]] = shop!.spots().find(([name]) => name === 'sign')!
    return shop!.room.onPicture(x, y, z)
  }

  const toMap = () => {
    setClosed(null)
    play.toMap()
  }
  return (
    <Narration game="potion-shop" lines={LINES} parts={PARTS} split={phrases}>
      <Spoken key={said.n} text={said.text} muted={muted} />
      <SayThings muted={muted} of={order?.id} tell={named}>
        <div ref={page} className="relative h-dvh overflow-hidden bg-background" onPointerDown={poke}>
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
                  aria-label={`Pour ${NAMES[thing]}`}
                  data-say={NAMES[thing]}
                  data-teach={thing}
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
                data-say={CALLED.ladle}
                data-teach="ladle"
                {...held(() => doing.take())}
                className={SPOT}
              />
              {order?.stove && (
                <>
                  <button
                    ref={spot('dragon')}
                    type="button"
                    aria-label="Warmer"
                    data-say={CALLED.dragon}
                    data-teach="dragon"
                    {...held(() => doing.heat(1))}
                    className={SPOT}
                  />
                  <button
                    ref={spot('penguin')}
                    type="button"
                    aria-label="Colder"
                    data-say={CALLED.penguin}
                    data-teach="penguin"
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
                  data-say={CALLED.bramble}
                  data-teach="help"
                  data-speaks=""
                  onClick={askBramble}
                  className={SPOT}
                />
              )}
            </>
          )}
          {pouring && closed === null && (
            <button
              ref={spot('sign')}
              type="button"
              aria-label="Hear the order again"
              data-speaks=""
              onClick={() => ask(order!)}
              className={SPOT}
            />
          )}
          {phase !== 'opening' && (
            <button
              ref={spot('lever')}
              type="button"
              aria-label={pouring ? 'Pull the lever' : 'Skip'}
              data-say={pouring ? CALLED.lever : undefined}
              data-teach="lever"
              data-speaks=""
              onClick={() => serve()}
              className={SPOT}
            />
          )}
          {!watching && said.text && (said.by === 'bramble' || !pouring) && (
            <div ref={spot(said.by === 'bramble' ? 'bramble' : 'face')} className="pointer-events-none absolute">
              <p className="absolute bottom-0 left-0 w-max max-w-64 rounded-surface bg-card px-4 py-2 type-heading">{said.text}</p>
            </div>
          )}
          <div data-teach="picture" className="pointer-events-none absolute inset-0" />
          {watching ? (
            <div className="absolute inset-x-3 bottom-3 mx-auto max-w-xl" onPointerDown={event => event.stopPropagation()}>
              <Tutorial steps={lesson(order!, jug, sign)} within={page} muted={muted} onEnd={endLesson} />
            </div>
          ) : (
            !over && (
              <p role="status" className="sr-only">
                {said.text}
              </p>
            )
          )}
          {over && (
            <div className="absolute inset-0 p-2" onPointerDown={event => event.stopPropagation()}>
              <SayButtons muted={muted}>
                {showingMap ? (
                  <ChapterMap book={play.book!} praise={play.praise} muted={muted} wide onFresh={surprise} busy={play.starting} />
                ) : (
                  // The picture is the shop itself, behind it.
                  <ChapterSplash chapter={CHAPTERS[showing!]!} at={showing!} muted={muted} wide onGo={play.begin}>
                    {null}
                  </ChapterSplash>
                )}
              </SayButtons>
            </div>
          )}
          <p aria-live="polite" className="sr-only">
            {pouring && order && `${reads(order.jug, total(jug))} ${order.stove ? reads(order.stove, jug.warmth, 'The thermometer') : ''}`}
          </p>
          <div className="absolute inset-x-3 top-3 flex items-center gap-2" onPointerDown={event => event.stopPropagation()}>
            {/* On the public site a tap goes home; at home a hold stops a child leaving by accident. */}
            {!play.flashtap &&
              (STATIC ? (
                <Button size="sm" variant="outline" onClick={onExit}>
                  Games
                </Button>
              ) : (
                <HoldButton onHold={onExit}>Games</HoldButton>
              ))}
            {!play.flashtap && (
              <Button size="sm" variant="outline" disabled={showingMap} onClick={toMap}>
                <LayoutGrid aria-hidden />
                <span className="max-sm:sr-only">Chapters</span>
              </Button>
            )}
            {showingMap && (
              <Button size="sm" variant="outline" disabled={play.starting} onClick={() => setClosed(0)}>
                <FlaskConical aria-hidden />
                Just mix
              </Button>
            )}
            {pouring && !watching && closed === null && (
              <Button size="sm" variant="outline" onClick={showMe}>
                <Hand aria-hidden />
                Show me
              </Button>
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
          {play.failed && (
            <Notice text="The shop is shut. The orders did not come.">
              <Button onClick={play.retry}>Try again</Button>
            </Notice>
          )}
          {play.refused && <Notice text="The surprises did not arrive. Try again." />}
          {play.unsaved && (
            <Notice text="That order was not saved.">
              <Button variant="outline" onClick={play.unsaved}>
                Save it again
              </Button>
            </Notice>
          )}
        </div>
      </SayThings>
    </Narration>
  )
}

const SPOT = 'absolute touch-none rounded-surface border-transparent focus-visible:outline-warning'

/** What the customer makes of a potion that is not what they asked for. */
function grumble(wrong: ReturnType<typeof judge>, nth: number): string {
  const [name, fault] = Object.entries(wrong)[0]!
  if (name === 'warmth') return (fault === 'too cold' ? COLD : HOT)[nth % 2]!
  const { little, much } = GRUMBLES[name as Thing]
  return (fault === 'too little' ? little : much)[nth % 2]!
}

function Notice({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div
      className="absolute inset-x-3 bottom-2 mx-auto flex w-fit items-center gap-3 rounded-surface bg-card px-4 py-2"
      onPointerDown={event => event.stopPropagation()}
    >
      <p role="alert">{text}</p>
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
