// Turn the Day: set the town's clock, hang each bell on its hook, pull the lever, and watch the whole day unfold.
// The days are told in chapters. The town stays open behind all their pages, and has a day of its own on a splash screen.
import { Link2, Play, Pause, RotateCcw, Ticket, HelpCircle } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Button, NativeSelect, Slider, useLoad } from 'strata-react'
import { keys } from '../../api'
import { BookPages, PlayNotices, useBookPlay } from '../../chapters'
import { createPlayhead, type Playhead, RoomStage, type Sequence, useSounds } from '../../engine'
import { GamePage } from '../../screens/GamePage'
import { FLOATING } from '../../screens/immersive'
import { Loading } from '../../screens/Loading'
import { useKeys } from '../../screens/keys'
import { Narration, SayButtons } from '../../speech'
import {
  type CameraPreset,
  dayAt,
  loadTurnTheDayTown,
  openTown,
  OVERVIEW,
  type SeasonId,
  SKY_PRESETS,
  type TownDocument,
  type TownStage,
  TURN_THE_DAY_TOWN,
} from '../../town'
import type { GameComponentProps } from '../registry'
import { playBellNote, type SoundName, soundUrls } from './assets'
import { CHAPTERS, type Level, LEVELS } from './chapters'
import { ClockDial } from './ClockDial'
import { helpFor, type VisualHint } from './help'
import { type Day, formatClock, judge, jumpHour, late, looseBells, stepTime, toggleHalf } from './rules'
import { type DayFrame, tellDay } from './story'
import { FIXED_LINES, JOB_LABELS } from './words'

const FREE_DAY: Day = {
  id: 'free-day',
  name: 'Free day',
  bells: [
    { job: 'The bakery opens', says: 'Ring the bakery whenever you like.', answer: 420, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The market opens', says: 'Ring the market whenever you like.', answer: 480, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The potion shop opens', says: 'Ring the potion shop whenever you like.', answer: 540, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The band practises', says: 'Ring the band whenever you like.', answer: 660, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The train goes', says: 'Ring the train whenever you like.', answer: 840, ask: 'at', ticket: '', to: null, gap: 0 },
    {
      job: 'The street lamps come on',
      says: 'Ring the street lamps whenever you like.',
      answer: 1140,
      ask: 'at',
      ticket: '',
      to: null,
      gap: 0,
    },
  ],
  step: 30,
  halves: true,
  start: 480,
  steps: 1,
}

type ShowState = {
  readonly story: Sequence<DayFrame>
  readonly head: Playhead
  readonly plan: readonly number[]
  readonly time: number
  readonly playing: boolean
  readonly finished: boolean
  readonly solved: boolean
}

const MORNING = 480

const keepsKey = (target: EventTarget | null, key: string) =>
  target instanceof HTMLElement && target.closest(key === 'Enter' ? 'button, a, select' : 'input, select, [role=radiogroup]') !== null

export function TurnTheDayView({ onExit, playerId, storage, webgpuAvailable }: GameComponentProps) {
  const play = useBookPlay<Day, Level>({ slug: 'turn-the-day', chapters: CHAPTERS, levels: LEVELS, playerId, storage })
  // Latch the first resolved town (live slice or snapshot fallback) so refetches cannot desync playback from the open scene.
  const [townDoc, setTownDoc] = useState<TownDocument | null>(null)
  const sliceLoad = useLoad({
    queryKey: keys.worldTurnTheDay,
    queryFn: () => loadTurnTheDayTown(),
  })
  useEffect(() => {
    if (townDoc) return
    if (sliceLoad.status === 'ready') setTownDoc(sliceLoad.data)
    else if (sliceLoad.status === 'error') setTownDoc(TURN_THE_DAY_TOWN)
  }, [townDoc, sliceLoad])
  const [muted, setMuted] = useState(false)
  const heard = useSounds(soundUrls, muted)
  const [freeDay, setFreeDay] = useState(false)

  const day = freeDay ? FREE_DAY : play.puzzle
  /** The page over the town, if there is one, and then whose splash screen it is. */
  const over = freeDay || play.on === 'levels' ? null : play.on
  const showing = over === 'splash' ? play.chapter : null
  const demo = useMemo(() => {
    if (!townDoc || showing === null) return null
    const { show } = CHAPTERS[showing]!
    const story = tellDay(
      show,
      show.bells.map(({ answer }) => answer),
      townDoc,
    )
    const head = createPlayhead(story.duration)
    head.play()
    return { story, head }
  }, [showing, townDoc])
  const [clockMin, setClockMin] = useState(0)
  const [hung, setHung] = useState<(number | null)[]>([])
  const [locked, setLocked] = useState<boolean[]>([])
  const [message, setMessage] = useState('')
  const [visualHint, setVisualHint] = useState<VisualHint>('none')
  const [misses, setMisses] = useState(0)
  const [helped, setHelped] = useState(false)
  const [show, setShow] = useState<ShowState | null>(null)
  const [town, setTown] = useState<TownStage | null>(null)
  const [season, setSeason] = useState<SeasonId>('spring')
  const [roomReady, setRoomReady] = useState(false)
  const dragRef = useRef<{ x: number; y: number } | null>(null)
  const headRef = useRef<Playhead | null>(null)
  const storyRef = useRef<Sequence<DayFrame> | null>(null)
  const planRef = useRef<readonly number[]>([])
  const lastCueTime = useRef(0)
  const reported = useRef(false)

  /** The town as it is when nothing is going on, at this time. */
  const settle = (minutes: number) => {
    setShow(null)
    headRef.current = null
    storyRef.current = null
    town?.applyDay(minutes)
    town?.reset()
  }

  const loadDay = useEffectEvent((next: Day | null) => {
    if (!next) return settle(MORNING)
    setClockMin(next.start)
    setHung(next.bells.map(() => null))
    setLocked(next.bells.map(() => false))
    setMessage('Turn the clock and hang each bell. Then pull the lever.')
    setVisualHint('none')
    setMisses(0)
    setHelped(false)
    settle(next.start)
  })
  useEffect(() => loadDay(day), [day?.id, showing])

  const wake = useEffectEvent(() => void town?.applyDay(day ? clockMin : MORNING))
  useEffect(() => wake(), [town])

  const setClock = useCallback(
    (next: number) => {
      setClockMin(next)
      town?.applyDay(next)
    },
    [town],
  )

  const toggleBell = (index: number) => {
    if (!day || show || locked[index]) return
    heard('tap')
    setHung(prev => {
      const next = [...prev]
      next[index] = next[index] === null ? clockMin : null
      return next
    })
  }

  const allHung = day !== null && hung.length === day.bells.length && hung.every(v => v !== null)

  const applyAdvice = (advice: ReturnType<typeof helpFor>) => {
    setMessage(advice.say)
    setVisualHint(advice.visual)
    if (advice.helped) setHelped(true)
    if (advice.demoTime !== null) setClock(advice.demoTime)
    if (advice.solvedPlan) setHung([...advice.solvedPlan])
  }

  const finishShow = (solved: boolean, plan: number[]) => {
    if (!day || freeDay || reported.current) return
    reported.current = true
    if (solved) {
      play.onTry(true, helped)
      setMessage('Every bell rang right on time!')
      setLocked(day.bells.map(() => true))
      return
    }
    const nextMisses = misses + 1
    setMisses(nextMisses)
    play.onTry(false, helped)
    const loose = looseBells(day, plan)
    const looseSet = new Set(loose)
    setHung(plan.map((val, idx) => (looseSet.has(idx) ? null : val)))
    setLocked(plan.map((_val, idx) => !looseSet.has(idx)))
    applyAdvice(helpFor(day, plan, nextMisses))
  }

  const endShow = useEffectEvent((solved: boolean, plan: number[]) => finishShow(solved, plan))

  const askDot = () => {
    if (!day || show || freeDay) return
    const plan = hung.map((v, i) => (v !== null ? v : late(day, day.bells[i]!, clockMin) === 0 ? (clockMin + 1) % 1440 : clockMin))
    const stage = misses + 1
    setMisses(stage)
    applyAdvice(helpFor(day, plan, stage))
  }

  const pullLever = () => {
    if (!day || !allHung || show) return
    const plan = hung.map(v => v!)
    reported.current = false
    const solved = freeDay || judge(day, plan).every(off => off === 0)
    const story = tellDay(day, plan, townDoc!, freeDay)
    const head = createPlayhead(story.duration)
    head.play()
    headRef.current = head
    storyRef.current = story
    planRef.current = plan
    lastCueTime.current = 0
    heard('lever')
    const firstFrame = story.sample(0)
    town?.poseBeat(firstFrame.beat, true)
    setShow({ story, head, plan, time: 0, playing: true, finished: false, solved })
    setMessage(firstFrame.headline)
  }

  const replay = (active: ShowState) => {
    active.head.seek(0)
    active.head.play()
    lastCueTime.current = 0
    setShow({ ...active, time: 0, playing: true, finished: false })
  }

  const advanceNext = () => {
    setShow(null)
    headRef.current = null
    storyRef.current = null
    play.next()
  }

  const onFrame = useCallback(
    (dt: number) => {
      if (demo) {
        town?.step(dt)
        if (demo.head.tick(dt)) demo.head.play() // over and over, without a sound
        const { beat } = demo.story.sample(demo.head.time)
        town?.poseBeat(beat.stage ? beat : { ...beat, focus: 'overview' }) // the whole town, where there is no scene to see
        return
      }
      const head = headRef.current
      const story = storyRef.current
      const paused = Boolean(head && story && !head.playing)
      town?.step(paused ? 0 : dt)
      if (!head || !story || !head.playing) return
      const before = head.time
      const ended = head.tick(dt)
      const after = head.time
      for (const cue of story.cuesIn(lastCueTime.current, after)) {
        if (cue.startsWith('bell:')) playBellNote(cue.slice(5), muted)
        else heard(cue as SoundName)
      }
      lastCueTime.current = after
      const frame = story.sample(after)
      town?.poseBeat(frame.beat)
      if (Math.abs(after - before) > 0 || ended) {
        setShow(prev => ({ ...prev!, time: after, playing: !ended, finished: ended || prev!.finished }))
        setMessage(frame.headline)
      }
      if (ended) {
        const activePlan = planRef.current
        endShow(freeDay || judge(day!, activePlan).every(off => off === 0), [...activePlan])
      }
    },
    [day, demo, freeDay, heard, muted, town],
  )

  const tickFallback = useEffectEvent((dt: number) => onFrame(dt))
  // Drive playback when WebGPU cannot open a room (explicit false or internally detected hardware failure).
  useEffect(() => {
    if (!show?.playing || roomReady) return
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      tickFallback(dt)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [show?.playing, roomReady])

  useKeys(ev => {
    if (!townDoc || !day || keepsKey(ev.target, ev.key)) return
    if (ev.key === 'ArrowLeft') {
      ev.preventDefault()
      setClock(stepTime(clockMin, -1, day.step))
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault()
      setClock(stepTime(clockMin, 1, day.step))
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault()
      setClock(jumpHour(clockMin, 1))
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault()
      setClock(jumpHour(clockMin, -1))
    } else if (ev.key === 'm' || ev.key === 'M') {
      if (day.halves) setClock(toggleHalf(clockMin))
    } else if (ev.key === 'h' || ev.key === 'H') {
      askDot()
    } else if (ev.key === 'Enter') {
      pullLever()
    } else if (/^[1-6]$/.test(ev.key)) {
      const idx = Number(ev.key) - 1
      if (idx < day.bells.length) toggleBell(idx)
    }
  })

  const narrationLines = useMemo(() => (day ? [...FIXED_LINES, ...day.bells.map(bell => bell.says)] : FIXED_LINES), [day])

  const activeFrame = show ? show.story.sample(show.time) : null
  const activeLocation = SKY_PRESETS[season]
  const activeLight = useMemo(() => dayAt(clockMin, activeLocation), [clockMin, activeLocation])
  const roomOptions = useMemo(() => {
    const start = dayAt(300, SKY_PRESETS.spring)
    return {
      view: OVERVIEW,
      finish: 'luminous' as const,
      lens: true,
      dusk: start.skyColour,
      duskStrength: start.skyIntensity,
      moon: { from: start.sunAt, colour: start.sunColour, strength: start.sunIntensity },
    }
  }, [])
  const cameraButtons: readonly { readonly id: CameraPreset; readonly label: string }[] = [
    { id: 'overview', label: 'Town' },
    { id: 'bakery', label: 'Bakery' },
    { id: 'potion_shop', label: 'Potion Shop' },
    { id: 'east', label: 'Sunrise' },
    { id: 'west', label: 'Sunset' },
    { id: 'sky', label: 'Sky' },
  ]

  return (
    <Narration game="turn-the-day" lines={narrationLines}>
      <SayButtons muted={muted}>
        <GamePage
          title="Turn the Day"
          onExit={onExit}
          muted={muted}
          onMuted={setMuted}
          onChapters={() => {
            setFreeDay(false)
            play.toMap()
          }}
          chaptersOff={!play.book || over === 'map' || play.starting}
          controls={
            over === 'map' && (
              <Button size="sm" variant="ghost" disabled={play.starting || !townDoc} onClick={() => setFreeDay(true)}>
                Free day
              </Button>
            )
          }
          className="bg-[#cfe6ee]"
        >
          {(!townDoc || (!day && !over)) && !play.failed && <Loading slug="turn-the-day" title="Turn the Day" share={0.25} inPage />}
          {townDoc && (day || over) && (
            // The town is the same one under every page, so what is round it only changes its shape: an upright screen has
            // the clock and the bells below it, and any other has them over its sides.
            <div
              className={`absolute inset-0 -z-10 touch-none ${over ? '' : 'portrait:bottom-[calc(min(20.5rem,45dvh)+5rem)]'}`}
              onPointerDown={ev => {
                dragRef.current = { x: ev.clientX, y: ev.clientY }
                ev.currentTarget.setPointerCapture(ev.pointerId)
              }}
              onPointerMove={ev => {
                if (!dragRef.current) return
                const dx = ev.clientX - dragRef.current.x
                const dy = ev.clientY - dragRef.current.y
                dragRef.current = { x: ev.clientX, y: ev.clientY }
                town?.orbit(dx * 0.25, -dy * 0.22)
              }}
              onPointerUp={() => {
                dragRef.current = null
              }}
              onPointerCancel={() => {
                dragRef.current = null
              }}
            >
              <RoomStage
                label="Clock Tower Square"
                room={roomOptions}
                webgpuAvailable={webgpuAvailable}
                className={`size-full rounded-none border-0 ${over && webgpuAvailable === false ? 'invisible' : ''}`}
                onFrame={onFrame}
                onOpen={room => {
                  const stage = openTown(room, townDoc)
                  stage.setLocation(activeLocation)
                  setTown(stage)
                  setRoomReady(true)
                }}
              />
            </div>
          )}
          {townDoc && over && <BookPages play={play} onFresh={play.surprise} chapters={CHAPTERS} showing={showing} muted={muted} />}
          {townDoc && day && (
            <main className="pointer-events-none grid h-full min-h-0 grid-cols-[11rem_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto_min(20.5rem,45dvh)_auto] gap-2 *:pointer-events-auto landscape:grid-cols-[min(13rem,30vw)_minmax(0,1fr)_min(13rem,30vw)] landscape:grid-rows-[auto_minmax(0,1fr)_auto] landscape:min-[1100px]:grid-cols-[18rem_minmax(0,1fr)_16rem]">
              <div
                className={`${FLOATING} col-span-2 max-w-xl self-start justify-self-center px-3 py-1 text-center portrait:mt-14 landscape:col-span-1 landscape:col-start-2 landscape:row-start-1 landscape:max-[720px]:mt-14`}
              >
                <p role="status" aria-live="polite" className="type-body">
                  {message}
                </p>
                {webgpuAvailable === false && (
                  <p className="type-caption text-muted-foreground">Playing in clock mode (3D view needs WebGPU).</p>
                )}
              </div>

              <div className="col-span-2 row-start-3 grid max-w-full grid-cols-[minmax(0,1fr)] justify-items-center gap-2 self-end justify-self-center landscape:col-span-1 landscape:col-start-2">
                {show && (
                  <div className={`${FLOATING} flex flex-wrap items-center justify-center gap-2 p-1`}>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        if (show.head.playing) show.head.pause()
                        else show.head.play()
                        setShow({ ...show, playing: show.head.playing })
                      }}
                    >
                      {show.playing ? <Pause aria-hidden /> : <Play aria-hidden />}
                      {show.playing ? 'Pause' : 'Play'}
                    </Button>
                    <div className="w-32 landscape:min-[1100px]:w-64">
                      <Slider
                        aria-label="Day time"
                        hideValue
                        min={0}
                        max={show.story.duration}
                        step={0.1}
                        value={show.time}
                        onChange={val => {
                          show.head.seek(val)
                          lastCueTime.current = val
                          const frame = show.story.sample(val)
                          town?.poseBeat(frame.beat, true)
                          setShow({ ...show, time: val, playing: false })
                          setMessage(frame.headline)
                        }}
                      />
                    </div>
                    <Button size="sm" variant="outline" onClick={() => replay(show)}>
                      <RotateCcw aria-hidden />
                      Again!
                    </Button>
                  </div>
                )}

                <div
                  className={`${FLOATING} flex max-w-full flex-wrap items-center justify-center gap-1 p-1 [@media(max-height:700px)]:flex-nowrap [@media(max-height:700px)]:justify-start [@media(max-height:700px)]:overflow-x-auto ${show ? '[@media(max-height:700px)]:hidden' : ''}`}
                >
                  <div
                    className="flex flex-wrap items-center gap-1 [@media(max-height:700px)]:flex-nowrap"
                    role="group"
                    aria-label="Camera views"
                  >
                    {cameraButtons.map(btn => (
                      <Button key={btn.id} size="sm" variant="outline" onClick={() => town?.setView(btn.id)}>
                        {btn.label}
                      </Button>
                    ))}
                  </div>
                  <div className="w-28 shrink-0">
                    <NativeSelect
                      aria-label="Season"
                      value={season}
                      onChange={ev => {
                        const next = ev.target.value as SeasonId
                        setSeason(next)
                        town?.setLocation(SKY_PRESETS[next])
                      }}
                    >
                      <option value="spring">Spring</option>
                      <option value="summer">Summer</option>
                      <option value="autumn">Autumn</option>
                      <option value="winter">Winter</option>
                    </NativeSelect>
                  </div>
                  <span className="max-[900px]:sr-only [@media(max-height:500px)]:sr-only type-caption text-muted-foreground">
                    {activeLocation.label} · Sunrise {formatClock(activeLight.sky.sun.sunriseMinutes, true)} · Sunset{' '}
                    {formatClock(activeLight.sky.sun.sunsetMinutes, true)} · {activeLight.sky.moon.phaseName}
                  </span>
                </div>
              </div>

              <section
                aria-label="Bells"
                className={`${FLOATING} col-start-2 row-start-4 grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-1 p-2 landscape:col-start-1 landscape:row-span-3 landscape:row-start-1 landscape:mt-14 landscape:max-h-[calc(100%-3.5rem)] landscape:self-start`}
              >
                <h2 className="type-label">{freeDay ? 'Free day' : `${day.name} (${play.position + 1}/${play.count})`}</h2>
                <ol aria-label="Today's bells" className="grid grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto">
                  {day.bells.map((bell, idx) => {
                    const value = hung[idx] ?? null
                    const isLocked = locked[idx] ?? false
                    const isActive = activeFrame?.activeIndex === idx
                    const shortLabel = JOB_LABELS[bell.job]!
                    return (
                      <li
                        key={bell.job}
                        className={`flex flex-col gap-1.5 rounded-control border p-2 ${
                          isActive ? 'border-primary bg-info-subtle' : 'border-border bg-surface'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 type-heading">
                            {bell.to !== null && <Link2 aria-hidden className="size-4 text-muted-foreground" />}
                            {idx + 1}. {shortLabel}
                          </span>
                          {bell.ticket && (
                            <span className="flex items-center gap-1 rounded-control border border-border bg-background px-1.5 py-0.5 type-body-sm tabular-nums">
                              <Ticket aria-hidden className="size-3.5" />
                              {bell.ticket}
                            </span>
                          )}
                        </div>
                        <p className="type-body-sm text-muted-foreground">{bell.says}</p>
                        <Button
                          size="sm"
                          variant={value === null ? 'outline' : 'secondary'}
                          disabled={Boolean(show) || isLocked}
                          onClick={() => toggleBell(idx)}
                          data-say={value === null ? 'Hang the bell' : 'Take the bell off'}
                          aria-label={
                            value === null
                              ? `Hang bell ${idx + 1} (${shortLabel}) at ${formatClock(clockMin, day.halves)}`
                              : isLocked
                                ? `Bell ${idx + 1} locked at ${formatClock(value, day.halves)}`
                                : `Take bell ${idx + 1} (${shortLabel}) off ${formatClock(value, day.halves)}`
                          }
                        >
                          {value === null
                            ? `Hang at ${formatClock(clockMin, day.halves)}`
                            : isLocked
                              ? `Done: ${formatClock(value, day.halves)}`
                              : `Take off (${formatClock(value, day.halves)})`}
                        </Button>
                      </li>
                    )
                  })}
                </ol>
              </section>

              <div
                className={`${FLOATING} col-start-1 row-start-4 grid max-h-full min-h-0 content-start overflow-y-auto landscape:col-start-3 landscape:row-span-2 landscape:row-start-1 landscape:self-end`}
              >
                <ClockDial
                  minutes={clockMin}
                  step={day.step}
                  halves={day.halves}
                  disabled={Boolean(show)}
                  visualHint={visualHint}
                  onChange={setClock}
                />
              </div>
              <div className="col-span-2 row-start-5 grid grid-cols-2 gap-2 *:only:col-span-2 landscape:col-span-1 landscape:col-start-3 landscape:row-start-3 landscape:grid-cols-1 landscape:*:only:col-span-1">
                {show && show.solved && show.finished && !freeDay && !(play.flashtap && play.position === play.count - 1) ? (
                  <Button className="h-13" variant="default" disabled={Boolean(play.unsaved)} onClick={advanceNext}>
                    Next day
                  </Button>
                ) : show && show.finished && freeDay ? (
                  <Button
                    className="h-13"
                    variant="default"
                    onClick={() => {
                      setShow(null)
                      headRef.current = null
                      storyRef.current = null
                    }}
                  >
                    Plan another day
                  </Button>
                ) : show && show.finished && !show.solved ? (
                  <Button
                    className="h-13"
                    variant="default"
                    onClick={() => {
                      setShow(null)
                      headRef.current = null
                      storyRef.current = null
                    }}
                  >
                    Mend loose bells
                  </Button>
                ) : (
                  <Button className="h-13" variant="default" disabled={!allHung || Boolean(show)} onClick={pullLever}>
                    Pull the lever
                  </Button>
                )}

                {!freeDay && (
                  <Button className="h-13 landscape:h-10" variant="outline" disabled={Boolean(show)} onClick={askDot}>
                    <HelpCircle aria-hidden />
                    Ask Dot
                  </Button>
                )}
              </div>
            </main>
          )}
          <PlayNotices
            play={play}
            shut="Could not start the day. Try again."
            unsaved="That day was not saved yet."
            surprises={over !== null}
          />
        </GamePage>
      </SayButtons>
    </Narration>
  )
}
