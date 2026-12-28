// Turn the Day: set the town's clock, hang each bell on its hook, pull the lever, and watch the whole day unfold.
import { Link2, Play, Pause, RotateCcw, Ticket, Volume2, VolumeX, HelpCircle } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Button, NativeSelect, Slider } from 'strata-react'
import { createPlayhead, type Playhead, RoomStage, type Sequence, useSounds } from '../../engine'
import { usePlay, useRun } from '../../runs'
import { HoldButton } from '../../screens/HoldButton'
import { Loading } from '../../screens/Loading'
import { Narration, SayButtons } from '../../speech'
import {
  type CameraPreset,
  dayAt,
  openTown,
  OVERVIEW,
  placeForJob,
  type SeasonId,
  SKY_PRESETS,
  type TownStage,
  TURN_THE_DAY_TOWN,
} from '../../town'
import type { GameComponentProps } from '../registry'
import { playBellNote, soundUrls } from './assets'
import { ClockDial } from './ClockDial'
import { helpFor, type VisualHint } from './help'
import { type Day, formatClock, judge, jumpHour, looseBells, stepTime, toggleHalf } from './rules'
import { type DayFrame, tellDay } from './story'
import { FIXED_LINES, JOB_LABELS } from './words'

const FREE_DAY: Day = {
  id: 'free-day',
  name: 'Free day',
  bells: [
    { job: 'The bakery opens', says: 'Ring the bakery whenever you like.', answer: 420, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The band practises', says: 'Ring the band whenever you like.', answer: 660, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The ferry sails', says: 'Ring the ferry whenever you like.', answer: 900, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The show starts', says: 'Ring the show whenever you like.', answer: 1080, ask: 'at', ticket: '', to: null, gap: 0 },
    { job: 'The owl gets up', says: 'Ring the owl whenever you like.', answer: 1260, ask: 'at', ticket: '', to: null, gap: 0 },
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

const keepsKey = (target: EventTarget | null, key: string) =>
  target instanceof HTMLElement && target.closest(key === 'Enter' ? 'button, a, select' : 'input, select, [role=radiogroup]') !== null

export function TurnTheDayView({ onExit, playerId, webgpuAvailable }: GameComponentProps) {
  const { id, start, starting, failed } = useRun('turn-the-day', playerId)
  const play = usePlay<Day>(id)
  const [muted, setMuted] = useState(false)
  const heard = useSounds(soundUrls, muted)
  const [freeDay, setFreeDay] = useState(false)

  const open = useEffectEvent(() => {
    if (id === null && !starting) start()
  })
  useEffect(() => open(), [])

  const day = freeDay ? FREE_DAY : play.puzzle
  const run = play.run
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

  const requiredPlaces = useMemo(() => (day ? day.bells.map(bell => placeForJob(TURN_THE_DAY_TOWN, bell.job).id) : []), [day])

  const loadDay = useEffectEvent((next: Day) => {
    setClockMin(next.start)
    setHung(next.bells.map(() => null))
    setLocked(next.bells.map(() => false))
    setMessage('Turn the clock and hang each bell. Then pull the lever.')
    setVisualHint('none')
    setMisses(0)
    setHelped(false)
    setShow(null)
    headRef.current = null
    storyRef.current = null
    town?.applyDay(next.start)
    town?.reset()
  })

  useEffect(() => {
    if (day) loadDay(day)
  }, [day?.id])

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
    const plan = hung.map((v, i) => (v !== null ? v : clockMin === day.bells[i]!.answer ? (clockMin + 1) % 1440 : clockMin))
    const stage = misses + 1
    setMisses(stage)
    applyAdvice(helpFor(day, plan, stage))
  }

  const pullLever = () => {
    if (!day || !allHung || show) return
    const plan = hung.map(v => v!)
    reported.current = false
    const solved = freeDay || judge(day, plan).every(off => off === 0)
    const story = tellDay(day, plan, TURN_THE_DAY_TOWN, freeDay)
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
    if (!play.next() && !play.flashtap) setFreeDay(true)
  }

  const onFrame = useCallback(
    (dt: number) => {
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
        else heard(cue as 'miss' | 'cheer' | 'retry')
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
    [day, freeDay, heard, muted, town],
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

  const onKey = useEffectEvent((ev: KeyboardEvent) => {
    if (!day || keepsKey(ev.target, ev.key)) return
    if (ev.key === 'ArrowLeft') {
      ev.preventDefault()
      setClock(stepTime(clockMin, -1, day.step, day.halves))
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault()
      setClock(stepTime(clockMin, 1, day.step, day.halves))
    } else if (ev.key === 'ArrowUp') {
      ev.preventDefault()
      setClock(jumpHour(clockMin, 1, day.halves))
    } else if (ev.key === 'ArrowDown') {
      ev.preventDefault()
      setClock(jumpHour(clockMin, -1, day.halves))
    } else if (ev.key === 'm' || ev.key === 'M') {
      if (day.halves) setClock(toggleHalf(clockMin))
    } else if (ev.key === 'h' || ev.key === 'H') {
      askDot()
    } else if (ev.key === 'Enter') {
      pullLever()
    } else if (/^[1-5]$/.test(ev.key)) {
      const idx = Number(ev.key) - 1
      if (idx < day.bells.length) toggleBell(idx)
    }
  })
  useEffect(() => {
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const narrationLines = useMemo(() => (day ? [...FIXED_LINES, ...day.bells.map(bell => bell.says)] : FIXED_LINES), [day])

  const activeFrame = show ? show.story.sample(show.time) : null
  const activeLocation = SKY_PRESETS[season]
  const activeLight = useMemo(() => dayAt(clockMin, activeLocation), [clockMin, activeLocation])
  const roomOptions = useMemo(() => {
    const start = dayAt(300, SKY_PRESETS.spring)
    return {
      view: OVERVIEW,
      dusk: start.skyColour,
      duskStrength: start.skyIntensity,
      moon: { from: start.sunAt, colour: start.sunColour, strength: start.sunIntensity },
    }
  }, [])
  const cameraButtons: readonly { readonly id: CameraPreset; readonly label: string }[] = [
    { id: 'overview', label: 'Town' },
    { id: 'bakery', label: 'Bakery' },
    { id: 'east', label: 'Sunrise' },
    { id: 'west', label: 'Sunset' },
    { id: 'sky', label: 'Sky' },
  ]

  return (
    <Narration game="turn-the-day" lines={narrationLines}>
      <SayButtons muted={muted}>
        <div className="grid min-h-screen grid-rows-[auto_1fr] gap-3 bg-background p-3 sm:p-4">
          <header className="flex flex-wrap items-center gap-2 sm:gap-3">
            {!play.flashtap && <HoldButton onHold={onExit}>Games</HoldButton>}
            <h1 className="type-heading">Turn the Day</h1>
            {run && !freeDay && (
              <span className="rounded-control bg-info-subtle px-2 py-0.5 type-body-sm">
                Level {run.level}: {run.name} ({play.position + 1}/{run.puzzles.length})
              </span>
            )}
            {freeDay && <span className="rounded-control bg-info-subtle px-2 py-0.5 type-body-sm">Free day</span>}
            <Button
              size="sm"
              variant="ghost"
              className="ms-auto"
              aria-label="Sound"
              data-say=""
              aria-pressed={!muted}
              onClick={() => setMuted(prev => !prev)}
            >
              {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
            </Button>
          </header>

          {(failed || play.failed) && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 rounded-control border border-danger bg-surface px-3 py-2 type-body"
            >
              <span>Could not start the day. Try again.</span>
              <Button size="sm" variant="outline" disabled={starting} onClick={() => start()}>
                Try again
              </Button>
            </div>
          )}
          {play.unsaved && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 rounded-control border border-danger bg-surface px-3 py-2 type-body-sm"
            >
              <span>That day was not saved yet.</span>
              <Button size="sm" variant="outline" onClick={play.unsaved}>
                Save it again
              </Button>
            </div>
          )}
          {!day && !failed && !play.failed && <Loading slug="turn-the-day" title="Turn the Day" share={0.25} />}

          {day && (
            <main className="grid gap-3 lg:grid-cols-[1fr_20rem]">
              <section className="flex flex-col gap-3">
                <div
                  className="relative h-64 touch-none sm:h-80 lg:h-96"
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
                    className="size-full"
                    onFrame={onFrame}
                    onOpen={room => {
                      const stage = openTown(room, TURN_THE_DAY_TOWN, run!.level, requiredPlaces)
                      stage.setLocation(activeLocation)
                      stage.applyDay(day.start)
                      setTown(stage)
                      setRoomReady(true)
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Camera views">
                    {cameraButtons.map(btn => (
                      <Button key={btn.id} size="sm" variant="outline" onClick={() => town?.setView(btn.id)}>
                        {btn.label}
                      </Button>
                    ))}
                  </div>
                  <div className="w-32 shrink-0">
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
                  <span className="ms-auto type-body-sm text-muted-foreground">
                    {activeLocation.label} · Sunrise {formatClock(activeLight.sky.sun.sunriseMinutes, true)} · Sunset{' '}
                    {formatClock(activeLight.sky.sun.sunsetMinutes, true)} · {activeLight.sky.moon.phaseName}
                  </span>
                </div>
                {webgpuAvailable === false && (
                  <p className="rounded-control border border-border bg-surface px-3 py-2 type-body-sm text-muted-foreground">
                    Playing in clock mode (3D view needs WebGPU).
                  </p>
                )}

                <p role="status" aria-live="polite" className="rounded-control border border-border bg-surface px-3 py-2 type-body">
                  {message}
                </p>

                {show && (
                  <div className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-surface p-2">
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
                    <Button size="sm" variant="outline" onClick={() => replay(show)}>
                      <RotateCcw aria-hidden />
                      Again!
                    </Button>
                  </div>
                )}

                <ol aria-label="Today's bells" className="grid gap-2 sm:grid-cols-2">
                  {day.bells.map((bell, idx) => {
                    const value = hung[idx] ?? null
                    const isLocked = locked[idx] ?? false
                    const isActive = activeFrame?.activeIndex === idx
                    const shortLabel = JOB_LABELS[bell.job]!
                    return (
                      <li
                        key={bell.job}
                        className={`flex flex-col gap-1.5 rounded-control border p-2.5 ${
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

              <aside className="flex flex-col gap-3">
                <ClockDial
                  minutes={clockMin}
                  step={day.step}
                  halves={day.halves}
                  disabled={Boolean(show)}
                  visualHint={visualHint}
                  onChange={setClock}
                />

                <div className="flex flex-col gap-2">
                  {show &&
                  show.solved &&
                  show.finished &&
                  !freeDay &&
                  !(play.flashtap && play.run && play.run.puzzles.every(p => p.done)) ? (
                    <Button variant="default" disabled={Boolean(play.unsaved)} onClick={advanceNext}>
                      Next day
                    </Button>
                  ) : show && show.finished && freeDay ? (
                    <Button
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
                    <Button variant="default" disabled={!allHung || Boolean(show)} onClick={pullLever}>
                      Pull the lever
                    </Button>
                  )}

                  {!freeDay && (
                    <Button variant="outline" disabled={Boolean(show)} onClick={askDot}>
                      <HelpCircle aria-hidden />
                      Ask Dot
                    </Button>
                  )}
                </div>
              </aside>
            </main>
          )}
        </div>
      </SayButtons>
    </Narration>
  )
}
