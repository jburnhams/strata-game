// A cake for a party of mice. The tin is set before anybody sees the cake; then the handle is pulled and everybody finds out.
import { Hand } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button, useSpeaking } from 'strata-react'
import { ChapterMap, ChapterSplash, useBookPlay } from '../../chapters'
import { type Act, createActs, type Room, RoomStage, SPOT, useSounds, useSpots } from '../../engine'
import { GamePage } from '../../screens/GamePage'
import { Loading } from '../../screens/Loading'
import { Notice } from '../../screens/Notice'
import { Narration, SayButtons, SayThings, Spoken } from '../../speech'
import { Tutorial, useTaught } from '../../tutorial'
import type { GameComponentProps } from '../registry'
import { soundUrls } from './assets'
import { CHAPTERS, type Level, LEVELS } from './chapters'
import { helpFor, SHOWS } from './help'
import { LESSON, lesson } from './lesson'
import { answer, cubes, depths, fresh, judge, type Order, rows, type Tin, widths } from './rules'
import { openCakeShop, ROOM, type Shop } from './shop'
import { LINES, PARTS } from './voice'
import { asks, counted, NAMES, phrases, RIGHT, WRONG } from './words'

type Phase = 'opening' | 'setting' | 'baking' | 'done'

/** A mouth goes only while its own words are heard: the customer's for the order, Batch's for the rest, and neither for
 * Pip's or a chapter's. */
function Talking({ shop, by }: { shop: Shop; by: 'batch' | 'customer' | 'pip' }) {
  const speaking = useSpeaking()
  useEffect(() => {
    if (!speaking || by === 'pip') return
    shop.act(by, 'talk')
    return () => shop.hush()
  }, [shop, speaking, by])
  return null
}

export function CubeCakesView({ onExit, playerId, storage, webgpuAvailable }: GameComponentProps) {
  const play = useBookPlay<Order, Level>({ slug: 'cube-cakes', chapters: CHAPTERS, levels: LEVELS, playerId, storage })
  const [muted, setMuted] = useState(false)
  const sound = useSounds(soundUrls, muted)
  const [shop, setShop] = useState<Shop | null>(null)
  const [phase, setPhase] = useState<Phase>('opening')
  const [tin, setTin] = useState<Tin>({ wide: 1, deep: 1 })
  const [said, setSaid] = useState({ text: '', n: 0 })
  const [asking, setAsking] = useState(0)
  const [watching, setWatching] = useState(false)
  /** How many cakes have come out of the tin while Pip is showing how. */
  const [baked, setBaked] = useState(0)
  const [taught, setTaught] = useTaught('cube-cakes', playerId)
  const [acts] = useState(createActs)
  const spots = useSpots()
  const page = useRef<HTMLDivElement>(null)
  const named = useRef<(name: string) => void>(null)
  const order = play.puzzle
  const over = shop && play.on !== 'levels' ? play.on : null
  const showing = over === 'splash' ? play.chapter : null
  const stage = Math.max(asking, play.tries - 1)

  const say = (text: string) => {
    setSaid(before => ({ text, n: before.n + 1 }))
  }
  const change = (next: Tin) => {
    setTin(next)
    shop!.set(next)
  }
  /** Ends what was being acted out, with nothing coming of it. */
  const cut = () => acts.cut()

  /** One cube after another stretches out of the corner: along into a row, then row upon row. */
  const baking = (into: Shop, cake: Order, set: Tin, loud: boolean): Act[] => {
    const begun = cake.kind === 'finish' ? cake.wide * cake.begun : 0
    const made = cubes(cake, set)
    return [
      {
        seconds: 0.4,
        start: () => {
          into.pull()
          if (loud) sound('lever')
        },
      },
      ...Array.from({ length: made - begun }, (_, n): Act => {
        const count = begun + n + 1
        const rowDone = count % set.wide === 0
        return {
          seconds: rowDone ? 0.34 : 0.14,
          start: () => {
            into.bake(set, count)
            if (loud) sound('pop', 0.6, 0.8 + count * 0.04)
          },
        }
      }),
    ]
  }
  /** A cube for every mouse, to hover over it; whatever is over goes to the goat. */
  const sharing = (into: Shop, cake: Order, set: Tin, loud: boolean): Act[] => {
    const made = cubes(cake, set)
    const served = Math.min(made, cake.mice)
    // Enough cake, but not the box's shape: nobody is served.
    if (judge(cake, set) === 'wont fit')
      return [
        {
          seconds: 1.6,
          start: () => (into.act('batch', 'startled'), loud && sound('thud')),
          step: t => into.jam(set, t),
        },
      ]
    const acted: Act[] = [
      { seconds: 0.5, start: () => into.look('party', 0.5) },
      { seconds: 2.8, step: t => into.give(set, served, t) },
    ]
    if (made > cake.mice)
      acted.push({
        seconds: 1.3,
        start: () => into.act('goat', 'pleased'),
        step: t => into.feed(set, cake.mice, t),
        end: () => loud && sound('thud'),
      })
    if (made === cake.mice)
      acted.push({
        seconds: 1.2,
        start: () => {
          if (loud) sound('bell')
          into.act('batch', 'pleased')
          into.act('customer', 'pleased')
        },
        step: t => into.cheer(t),
      })
    // Everybody has a cube, so home they go.
    if (made === cake.mice) acted.push({ seconds: 1.6, step: t => into.leave(t) })
    else if (made < cake.mice) acted.push({ seconds: 0.6, start: () => (into.act('batch', 'startled'), loud && sound('gasp')) })
    return acted
  }

  const welcome = useEffectEvent((into: Shop, cake: Order) => {
    cut()
    const first = fresh(cake)
    setTin(first)
    setAsking(0)
    setBaked(0)
    into.welcome(cake, first)
    into.look('tin', 0.5)
    into.act('batch', 'idle')
    into.act('goat', 'idle')
    setPhase('setting')
    // Pip's words are about three mice and one lever, which the first order of all is.
    const lessonNow = !taught && cake.mice === 3 && cake.most_deep === 1 && cake.kind === 'bake'
    setWatching(lessonNow)
    say(lessonNow ? '' : asks(cake))
  })
  /** The little show on a splash screen: the chapter's cake is baked and shared, over and over, without a sound. */
  const perform = (into: Shop, cake: Order) => {
    const set = answer(cake, fresh(cake))
    into.welcome(cake, set)
    into.look('tin', 0.5)
    acts.play([...baking(into, cake, set, false), ...sharing(into, cake, set, false), { seconds: 1.5 }], () => perform(into, cake))
  }
  useEffect(() => {
    if (!shop) return
    if (order) return welcome(shop, order)
    cut()
    setPhase('opening')
    setWatching(false)
    say('')
    if (showing !== null) perform(shop, CHAPTERS[showing]!.show)
  }, [shop, order, showing])

  const endLesson = () => {
    setWatching(false)
    setTaught()
    setAsking(SHOWS) // Pip has given it away, so it does not count as their own
  }

  const serve = (what = tin, helped = stage >= SHOWS) => {
    if (phase === 'baking') return acts.skip()
    if (!shop || !order || phase !== 'setting') return
    const fault = judge(order, what)
    setPhase('baking')
    say('')
    const nth = play.position + play.tries
    acts.play(
      [
        ...baking(shop, order, what, true),
        { seconds: 1.8, start: () => say(counted(order, what)) },
        ...sharing(shop, order, what, true),
        { seconds: 2.2, start: () => say(fault ? WRONG[fault] : watching ? LESSON.done : RIGHT[nth % RIGHT.length]!) },
      ],
      () => {
        if (watching) {
          setBaked(before => before + 1)
          if (fault) return again(shop, order, what)
          endLesson()
          play.onTry(true, true)
        } else {
          play.onTry(!fault, helped)
          if (fault) return again(shop, order, what)
        }
        // A run for Flashtap has no map after its last order: nothing is left to pull.
        if (!play.next()) setPhase('done')
      },
    )
  }
  /** The mice stay, and so do the levers: a miss is mended, not started over. */
  const again = (into: Shop, cake: Order, set: Tin) => {
    into.welcome(cake, set)
    into.look('tin', 0.5)
    setPhase('setting')
  }

  const help = (at: number) => {
    if (!order || phase !== 'setting') return
    const { say: words, set } = helpFor(order, tin, at)
    say(words)
    if (set) change(set)
  }
  const coming = useRef<ReturnType<typeof setTimeout>>(undefined)
  const helpByItself = useEffectEvent(() => help(Math.min(SHOWS, stage)))
  // Batch speaks up after the second miss.
  useEffect(() => {
    if (phase !== 'setting' || watching || play.tries < 2) return
    coming.current = setTimeout(helpByItself, 1600)
    return () => clearTimeout(coming.current)
  }, [phase, play.tries, watching])
  const askBatch = () => {
    clearTimeout(coming.current)
    const next = Math.min(SHOWS, stage + 1)
    setAsking(next)
    help(next)
  }

  const turn = (lever: keyof Tin, by: 1 | -1) => {
    if (!order || phase !== 'setting') return
    // While Pip is showing how, only what leads on works: the handle first, then the lever up to three.
    if (watching && (lever !== 'wide' || by < 0 || baked === 0 || tin.wide >= 3)) return
    const [low, high] = (lever === 'wide' ? widths : depths)(order)
    const next = Math.min(high, Math.max(low, tin[lever] + by))
    if (next === tin[lever]) return
    change({ ...tin, [lever]: next })
    shop!.pull(lever, by)
    sound('tap', 0.8, 0.9 + next * 0.05)
  }
  /** The tin a quarter turn: as many rows as there were in a row, and the other way about. */
  const spin = () => {
    if (order?.kind !== 'box' || phase !== 'setting' || tin.wide === tin.deep) return
    change({ wide: tin.deep, deep: tin.wide })
    sound('tap', 0.8, 1.2)
  }
  const pull = () => {
    if (watching && phase === 'setting' && baked > 0 && tin.wide < 3) return
    serve()
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.target instanceof HTMLElement && event.target.closest('button') && (event.key === 'Enter' || event.key === ' ')) return
    const keys: Partial<Record<string, () => void>> = {
      ArrowRight: () => turn('wide', 1),
      ArrowLeft: () => turn('wide', -1),
      ArrowUp: () => turn('deep', 1),
      ArrowDown: () => turn('deep', -1),
      Enter: pull,
      ' ': () => order && phase === 'setting' && say(asks(order)),
      h: () => !watching && askBatch(),
      t: spin,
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

  const levers = order ? { wide: widths(order), deep: depths(order) } : null
  const playing = order !== null && (phase === 'setting' || phase === 'baking') && !over
  return (
    <Narration game="cube-cakes" lines={LINES} parts={PARTS} split={phrases}>
      <Spoken key={said.n} text={said.text} muted={muted} />
      {shop && <Talking shop={shop} by={watching || over ? 'pip' : order && said.text === asks(order) ? 'customer' : 'batch'} />}
      <SayThings muted={muted} of={order?.id} tell={named}>
        <GamePage
          ref={page}
          title="Cube Cakes"
          onExit={onExit}
          muted={muted}
          onMuted={setMuted}
          onChapters={play.toMap}
          chaptersOff={over === 'map'}
          controls={
            playing &&
            !watching &&
            order.mice === 3 &&
            order.most_deep === 1 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  cut()
                  again(shop!, order, fresh(order))
                  setTin(fresh(order))
                  setBaked(0)
                  say('')
                  setWatching(true)
                }}
              >
                <Hand aria-hidden />
                Show me
              </Button>
            )
          }
        >
          <RoomStage
            label="Cube Cakes"
            room={ROOM}
            loading={share => <Loading slug="cube-cakes" title="Cube Cakes" share={share} inPage />}
            webgpuAvailable={webgpuAvailable}
            className="absolute inset-0 rounded-none border-0"
            onOpen={(room: Room) => setShop(openCakeShop(room))}
            onFrame={dt => {
              acts.step(dt)
              shop?.step(dt)
              /* v8 ignore next -- only the frames between the room opening and React hearing of it have no shop */
              if (shop) spots.place(shop.room, shop.spots())
            }}
          />
          <div data-teach="picture" className="pointer-events-none absolute inset-0" />
          {playing && (
            <>
              {/* First, so that where Batch is behind a lever it is the lever that is pressed. */}
              <button
                ref={spots.ref('batch')}
                type="button"
                aria-label="Ask Batch for help"
                data-say={NAMES.batch}
                data-teach="help"
                data-speaks=""
                className={SPOT}
                onClick={() => !watching && askBatch()}
              />
              {(['wide', 'deep'] as const).map(
                lever =>
                  levers![lever][0] < levers![lever][1] &&
                  ([1, -1] as const).map(by => {
                    const name = by > 0 ? (lever === 'wide' ? NAMES.wider : NAMES.more) : lever === 'wide' ? NAMES.narrower : NAMES.fewer
                    return (
                      <button
                        key={`${lever}${by}`}
                        ref={spots.ref(`${lever}-${by > 0 ? 'up' : 'down'}`)}
                        type="button"
                        aria-label={name}
                        data-say={name}
                        data-teach={`${lever}-${by > 0 ? 'up' : 'down'}`}
                        className={SPOT}
                        onClick={() => turn(lever, by)}
                      />
                    )
                  }),
              )}
              {order.kind === 'box' && (
                <button ref={spots.ref('tin')} type="button" aria-label={NAMES.tin} data-say={NAMES.tin} className={SPOT} onClick={spin} />
              )}
              <button
                ref={spots.ref('handle')}
                type="button"
                aria-label={phase === 'baking' ? 'Skip' : 'Pull the handle'}
                data-say={phase === 'baking' ? undefined : NAMES.handle}
                data-teach="handle"
                data-speaks=""
                className={SPOT}
                onClick={pull}
              />
              <button
                ref={spots.ref('ticket')}
                type="button"
                aria-label="Hear the order again"
                data-speaks=""
                className={SPOT}
                onClick={() => say(asks(order!))}
              />
            </>
          )}
          {!watching && !over && said.text && (
            <p className="pointer-events-none absolute inset-x-3 bottom-3 mx-auto w-fit max-w-md rounded-surface bg-card px-4 py-2 text-center type-heading">
              {said.text}
            </p>
          )}
          {watching && (
            <div className="absolute inset-x-3 bottom-3 mx-auto max-w-xl">
              <Tutorial steps={lesson(tin.wide, baked)} within={page} muted={muted} onEnd={endLesson} />
            </div>
          )}
          {over && (
            <div className="absolute inset-0 p-2" onPointerDown={event => event.stopPropagation()}>
              <SayButtons muted={muted}>
                {over === 'map' ? (
                  <ChapterMap book={play.book!} praise={play.praise} muted={muted} onFresh={play.surprise} busy={play.starting} />
                ) : (
                  // The picture is the bakery itself, behind it.
                  <ChapterSplash chapter={CHAPTERS[showing!]!} at={showing!} muted={muted} onGo={play.begin}>
                    {null}
                  </ChapterSplash>
                )}
              </SayButtons>
            </div>
          )}
          <p role="status" className="sr-only">
            {watching ? '' : said.text}
          </p>
          <p aria-live="polite" className="sr-only">
            {playing &&
              `${order.mice} mice.${order.box_wide ? ` The box is ${order.box_wide} wide${order.box_deep ? ` and ${order.box_deep} deep` : ''}.` : ''} The tin is ${tin.wide} wide${order.kind === 'finish' ? ` with ${order.begun} rows baked and ${tin.deep} to add` : ` and ${rows(order, tin)} deep`}.`}
          </p>
          {play.failed && (
            <Notice text="The bakery is shut. The orders did not come.">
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
        </GamePage>
      </SayThings>
    </Narration>
  )
}
