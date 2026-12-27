import { ChevronLeft, ChevronRight, CloudRain, Info, Play, Sun, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  Button,
  DataView,
  EmptyState,
  NativeSelect,
  SayAgain,
  Skeleton,
  Slider,
  stopSpeaking,
  ToggleGroup,
  useClips,
  useLoad,
  usePickPlace,
  useSayOnShow,
} from 'strata-react'
import { HoldToConfirmButton } from 'strata-react/game'
import { etchPictureUrl, type TheatreRequestOut } from '../../api'
import { createPlayhead, type Playhead, useSounds } from '../../engine'
import { Round, RunRound, useFromFlashtap, useRun } from '../../runs'
import { Narration, SayButtons } from '../../speech'
import type { GameComponentProps } from '../registry'
import { loadTheatreAssets, type TheatreAssets, type TheatreSoundName, theatreSoundUrls } from './assets'
import { direct, type Performance, type Verdict } from './director'
import { parseScript } from './parser'
import { BLANK, matchRequest, REQUESTS } from './requests'
import { TheatreStage3D } from './TheatreStage3D'
import {
  type BackdropName,
  BACKDROPS,
  displayWord,
  formatSentence,
  TRAY_GROUPS,
  type VerbTense,
  wordById,
  type WordDef,
  wordPicture,
} from './vocab'
import { FREE_STAGE_PROMPT, PHRASE_LINES, PROMPT_LINES, sayWord, splitTheatreSpeech } from './words'

type TileHints = TheatreRequestOut['hints']

const EMPTY_ASSETS: TheatreAssets = {
  world: [],
  metaByName: {},
  colouringById: {},
  live: false,
}

const STARTERS = REQUESTS.map(puzzle => ({ puzzle, tries: 0, done: false }))
const SLOT = 'rounded-control data-over:ring-4 data-over:ring-primary'
const TILE =
  'flex cursor-grab touch-none items-center gap-1.5 rounded-control border-2 border-border bg-background px-3 py-1.5 type-label aria-pressed:border-primary data-dragging:opacity-30'
const FIXED_TILE = 'flex cursor-pointer items-center gap-1.5 rounded-control border-2 border-transparent bg-muted/60 px-3 py-1.5 type-label'
const BLANK_SLOT =
  'grid min-h-12 min-w-16 cursor-pointer place-items-center rounded-control border-2 border-dashed border-border bg-background px-3 py-1.5 type-title text-muted-foreground aria-pressed:border-primary aria-pressed:text-primary'

/** Whether the focused control handles this key itself so keyboard shortcuts never hijack buttons, inputs, or toggles. */
const keepsKey = (target: EventTarget | null, key: string) =>
  target instanceof HTMLElement && target.closest(key === 'Enter' ? 'button, a' : 'input, select, [role=radiogroup]') !== null

type Show = { readonly performance: Performance; readonly head: Playhead; readonly verdict: Verdict }

function WordTileContent({
  word,
  tense,
  hints,
  defaultLook,
}: {
  readonly word: WordDef
  readonly tense: VerbTense
  readonly hints: TileHints
  readonly defaultLook: string
}) {
  const pic = hints === 'words' ? undefined : wordPicture(word)
  const label = displayWord(word, tense)
  if (hints === 'pictures' && pic) {
    return (
      <span className="flex flex-col items-center gap-1">
        <img src={etchPictureUrl(pic, 64, defaultLook)} alt="" width={40} height={40} className="size-10 shrink-0 object-contain" />
        <span className="type-label font-semibold">{label}</span>
      </span>
    )
  }
  return (
    <>
      {pic && <img src={etchPictureUrl(pic, 48, defaultLook)} alt="" width={20} height={20} className="size-5 shrink-0 object-contain" />}
      <span className={hints === 'words' ? 'type-body font-semibold' : undefined}>{label}</span>
    </>
  )
}

/** Quick, playful 3D rigged theatre driven by live `strata-taxonomy` facts, `strata-etch` GLBs/sounds, and shared game plumbing. */
export function SillyTheatreView(props: GameComponentProps) {
  return (
    <Narration game="silly-theatre" lines={PROMPT_LINES} parts={PHRASE_LINES} split={splitTheatreSpeech}>
      <TheatrePlay {...props} />
    </Narration>
  )
}

function TheatrePlay({ onExit, playerId, defaultLook = 'child-vivid', webgpuAvailable }: GameComponentProps) {
  const run = useRun('silly-theatre', playerId)
  const flashtap = useFromFlashtap()
  const [freeStage, setFreeStage] = useState(false)
  const [weather, setWeather] = useState<'sunny' | 'rainy'>('sunny')
  const [backdrop, setBackdrop] = useState<BackdropName>('stage')
  const [muted, setMuted] = useState(false)
  const [showFacts, setShowFacts] = useState(false)

  const assetsLoad = useLoad({
    queryKey: ['theatre-assets', defaultLook],
    queryFn: ({ signal }) => loadTheatreAssets(undefined, signal),
  })
  const assets = assetsLoad.status === 'ready' ? assetsLoad.data : EMPTY_ASSETS
  const playSound = useSounds(theatreSoundUrls, muted)
  const onWeatherDefault = useCallback((next: 'sunny' | 'rainy') => setWeather(next), [])

  useEffect(() => () => stopSpeaking(), [])

  const mode = freeStage ? 'free' : run.id === null ? 'requests' : 'levels'
  const switchMode = (nextMode: string) => {
    if (nextMode === 'free') {
      run.close()
      setFreeStage(true)
    } else if (nextMode === 'levels') {
      setFreeStage(false)
      run.start()
    } else {
      setFreeStage(false)
      run.close()
    }
  }

  const draw = (request: TheatreRequestOut, number: number, onTry: (done: boolean) => void) => (
    <TheatreAct
      request={request}
      number={number}
      assets={assets}
      defaultLook={defaultLook}
      weather={weather}
      onWeatherDefault={onWeatherDefault}
      backdrop={backdrop}
      muted={muted}
      showFacts={showFacts}
      playSound={playSound}
      onTry={onTry}
      webgpuAvailable={webgpuAvailable}
    />
  )

  const soundButton = (
    <Button
      size="sm"
      variant="ghost"
      className={flashtap ? '' : 'ms-auto'}
      aria-label="Sound"
      data-say=""
      aria-pressed={!muted}
      onClick={() =>
        setMuted(m => {
          if (!m) stopSpeaking()
          return !m
        })
      }
    >
      {muted ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
    </Button>
  )

  return (
    <SayButtons muted={muted}>
      <div className={`grid min-h-screen gap-2 bg-background p-3 sm:gap-3 sm:p-4 ${flashtap ? 'grid-rows-1' : 'grid-rows-[auto_1fr]'}`}>
        <header className={flashtap ? 'sr-only' : 'flex flex-wrap items-center gap-2'}>
          {!flashtap && (
            <>
              <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
              <h1 className="type-heading">The Silly Theatre</h1>
              <ToggleGroup
                label="Stage mode"
                value={mode}
                onChange={switchMode}
                options={[
                  { value: 'requests', label: 'Requests' },
                  { value: 'levels', label: 'Levels' },
                  { value: 'free', label: 'Free stage' },
                ]}
              />
              {run.starting && (
                <p role="status" className="type-body-sm">
                  Setting the stage…
                </p>
              )}
              {run.failed && (
                <p role="alert" className="type-body-sm text-danger">
                  Could not start a new show. Try again.
                </p>
              )}
              <Button
                size="sm"
                variant="outline"
                aria-label="Weather"
                aria-pressed={weather === 'rainy'}
                onClick={() => setWeather(w => (w === 'sunny' ? 'rainy' : 'sunny'))}
              >
                {weather === 'rainy' ? <CloudRain aria-hidden /> : <Sun aria-hidden />}
                <span className="max-sm:sr-only">{weather === 'rainy' ? 'Rainy' : 'Sunny'}</span>
              </Button>
              <NativeSelect
                aria-label="Backdrop"
                value={backdrop}
                onChange={e => setBackdrop(e.target.value as BackdropName)}
                className="w-28"
              >
                {BACKDROPS.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </NativeSelect>
              <Button
                size="sm"
                variant="ghost"
                className="ms-auto"
                aria-label="Real-world facts"
                aria-pressed={showFacts}
                onClick={() => setShowFacts(s => !s)}
              >
                <Info aria-hidden />
              </Button>
              {soundButton}
            </>
          )}
        </header>

        <main className="grid gap-3">
          <DataView
            state={assetsLoad}
            isEmpty={loaded => loaded.world.length === 0}
            empty={<EmptyState title="No concepts available" />}
            skeleton={
              <div role="status" aria-label="Loading stage" className="grid gap-3">
                <Skeleton className="mx-auto h-64 w-full max-w-2xl" />
                <Skeleton className="h-24 w-full" />
              </div>
            }
          >
            {() =>
              freeStage ? (
                <TheatreAct
                  request={null}
                  number={0}
                  assets={assets}
                  defaultLook={defaultLook}
                  weather={weather}
                  onWeatherDefault={onWeatherDefault}
                  backdrop={backdrop}
                  muted={muted}
                  showFacts={showFacts}
                  playSound={playSound}
                  webgpuAvailable={webgpuAvailable}
                />
              ) : run.id === null ? (
                <Round turns={STARTERS} doneWord="played" draw={draw} />
              ) : (
                <RunRound<TheatreRequestOut> id={run.id} doneWord="played" draw={draw} onStart={run.start} busy={run.starting}>
                  {flashtap && soundButton}
                </RunRound>
              )
            }
          </DataView>
        </main>
      </div>
    </SayButtons>
  )
}

type TheatreActProps = {
  readonly request: TheatreRequestOut | null
  readonly number: number
  readonly assets: TheatreAssets
  readonly defaultLook: string
  readonly weather: 'sunny' | 'rainy'
  readonly onWeatherDefault: (weather: 'sunny' | 'rainy') => void
  readonly backdrop: BackdropName
  readonly muted: boolean
  readonly showFacts: boolean
  readonly playSound: (name: TheatreSoundName) => void
  readonly onTry?: (done: boolean) => void
  readonly webgpuAvailable?: boolean
}

function TheatreAct({
  request,
  number,
  assets,
  defaultLook,
  weather,
  onWeatherDefault,
  backdrop,
  muted,
  showFacts,
  playSound,
  onTry,
  webgpuAvailable,
}: TheatreActProps) {
  const hints: TileHints = request?.hints ?? 'mixed'
  const blankPositions = useMemo(() => (request ? request.given.flatMap((tok, idx) => (tok === BLANK ? [idx] : [])) : []), [request])
  const isBlank = blankPositions.length > 0

  const [tense, setTense] = useState<VerbTense>('present')
  const [fills, setFills] = useState<readonly (string | null)[]>(() => blankPositions.map(() => null))
  const [activeBlank, setActiveBlank] = useState(0)
  const [tiles, setTiles] = useState<readonly string[]>(() => (isBlank ? [] : (request?.given ?? [])))
  const [picked, setPicked] = useState<number | null>(null)
  const [show, setShow] = useState<Show | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [statusText, setStatusText] = useState(() => request?.ask ?? FREE_STAGE_PROMPT)

  const clips = useClips()
  const promptText = request?.ask ?? FREE_STAGE_PROMPT
  useSayOnShow(promptText, { muted })

  const playSoundRef = useRef(playSound)
  playSoundRef.current = playSound
  const showRef = useRef<Show | null>(show)
  showRef.current = show
  const playingRef = useRef(playing)
  playingRef.current = playing

  useEffect(() => {
    onWeatherDefault(request?.weather ?? 'sunny')
  }, [request?.id, request?.weather, onWeatherDefault])

  const stopLoop = () => {
    showRef.current?.head.pause()
    setPlaying(false)
  }

  useEffect(() => {
    showRef.current?.head.pause()
    setPlaying(false)
    setShow(null)
    setTime(0)
  }, [weather])

  const effectiveTiles = useMemo(() => {
    if (!isBlank) return tiles
    let k = 0
    return request!.given.flatMap(tok => {
      if (tok !== BLANK) return [tok]
      const chosen = fills[k++]!
      return chosen === null ? [] : [chosen]
    })
  }, [isBlank, request, fills, tiles])

  const canGo = isBlank ? fills.every(f => f !== null) : tiles.length > 0

  const previewPerformance = useMemo(
    () => direct(parseScript(effectiveTiles), assets, weather, tense),
    [effectiveTiles, assets, weather, tense],
  )
  const activePerf = show?.performance ?? previewPerformance
  // Curtain stays closed while building the sentence and opens when Go is pressed.
  const pose = activePerf.story.sample(show ? time : 0)

  const clearShow = () => {
    stopLoop()
    setShow(null)
    setTime(0)
  }

  const resetTiles = (nextTiles: readonly string[], nextPicked: number | null = null) => {
    clearShow()
    setTiles(nextTiles)
    setPicked(nextPicked)
  }

  const setBlank = (idx: number, wordId: string) => {
    clearShow()
    const next = fills.with(idx, wordId)
    setFills(next)
    const nextEmpty = next.findIndex(f => f === null)
    setActiveBlank(nextEmpty >= 0 ? nextEmpty : idx)
  }

  const clearBlank = (idx: number) => {
    clearShow()
    setFills(fills.with(idx, null))
    setActiveBlank(idx)
  }

  const clearAll = () => {
    clearShow()
    if (isBlank) {
      setFills(blankPositions.map(() => null))
      setActiveBlank(0)
    } else {
      setTiles([])
      setPicked(null)
    }
  }

  const chooseWord = (id: string) => {
    if (isBlank) {
      setBlank(activeBlank, id)
      return
    }
    const at = picked === null ? tiles.length : picked + 1
    resetTiles([...tiles.slice(0, at), id, ...tiles.slice(at)], picked === null ? null : at)
  }

  const removeTile = (at: number) => resetTiles(tiles.toSpliced(at, 1), null)
  const shiftTile = (at: number, by: 1 | -1) => {
    const next = [...tiles]
    next.splice(at + by, 0, ...next.splice(at, 1))
    resetTiles(next, at + by)
  }

  const drag = usePickPlace({
    locked: false,
    snap: () => 56,
    onDrop: (what, slot) => {
      const from = Number(what)
      const to = Number(slot)
      if (isBlank) {
        if (Number.isNaN(from)) {
          setBlank(to, what)
          return
        }
        if (from === to) return
        clearShow()
        const next = [...fills]
        const tmp = next[from]!
        next[from] = next[to]!
        next[to] = tmp
        setFills(next)
        const nextEmpty = next.findIndex(f => f === null)
        setActiveBlank(nextEmpty >= 0 ? nextEmpty : to)
        return
      }
      if (Number.isNaN(from)) {
        const next = tiles.length < 12 ? tiles.toSpliced(to, 0, what) : tiles.toSpliced(Math.min(to, tiles.length - 1), 1, what)
        resetTiles(next, null)
        return
      }
      const dest = Math.min(to, tiles.length - 1)
      if (from === dest) return
      const next = [...tiles]
      next.splice(dest, 0, ...next.splice(from, 1))
      resetTiles(next, null)
    },
  })
  const dragIdx = drag.drag ? Number(drag.drag.id) : NaN
  const heldWord = drag.drag ? wordById(Number.isNaN(dragIdx) ? drag.drag.id : isBlank ? fills[dragIdx]! : tiles[dragIdx]!) : undefined

  const runShow = () => {
    stopLoop()
    const script = parseScript(effectiveTiles)
    const trial = direct(script, assets, weather, tense, 'free')
    const matched = request !== null && matchRequest(request, script, trial.outcomes)
    const verdict: Verdict = request !== null ? (matched ? 'right' : 'wrong') : 'free'
    const performance = direct(script, assets, weather, tense, verdict)
    const head = createPlayhead(performance.story.duration)
    head.play()
    const nextShow: Show = { performance, head, verdict }
    showRef.current = nextShow
    setShow(nextShow)
    setTime(0)
    setPlaying(true)
    setPicked(null)
    if (!muted) clips.say(formatSentence(effectiveTiles, tense))

    const summary = performance.notes.join(' ')
    setStatusText(verdict === 'right' ? `${summary} You did it!` : verdict === 'wrong' ? 'Boo! Not quite — try again!' : summary)
  }

  const onStageFrame = (dt: number) => {
    const current = showRef.current
    if (!current || !playingRef.current) return
    const before = current.head.time
    const ended = current.head.tick(Math.min(0.05, Math.max(0, dt)))
    for (const cue of current.performance.story.cuesIn(before, current.head.time)) {
      playSoundRef.current(cue as TheatreSoundName)
    }
    setTime(current.head.time)
    if (ended) {
      setPlaying(false)
      onTry?.(current.verdict === 'right')
    }
  }

  const seekTo = (to: number) => {
    stopLoop()
    show!.head.seek(to)
    setTime(show!.head.time)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (keepsKey(event.target, event.key)) return
    if (event.key === 'Backspace') {
      if (isBlank) {
        const at = fills[activeBlank] !== null ? activeBlank : fills.findLastIndex(f => f !== null)
        if (at < 0) return
        clearBlank(at)
      } else {
        if (tiles.length === 0) return
        removeTile(picked ?? tiles.length - 1)
      }
    } else if (event.key === 'Enter' && canGo) {
      runShow()
    } else {
      return
    }
    event.preventDefault()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const sentence = formatSentence(effectiveTiles, tense)
  const deckButtonClass = hints === 'pictures' ? 'h-auto min-h-18 min-w-18 flex-col px-3 py-2' : 'min-h-12 px-4'

  let blankCursor = 0

  return (
    <div className="grid gap-1.5 sm:gap-2">
      {request && (
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <h2 className="type-title">
              {number}. {request.title}
              {request.is_check ? ' (check)' : ''}
            </h2>
            <p className="type-body-sm text-muted-foreground">{request.skill}</p>
          </div>
          <SayAgain text={request.ask} />
        </div>
      )}

      <p role="status" className="type-body">
        {playing ? pose.caption : statusText}
      </p>

      <div className="mx-auto w-full max-w-2xl">
        <TheatreStage3D
          label={sentence ? `Stage showing: ${sentence}` : 'Empty theatre stage'}
          pose={pose}
          metaByName={activePerf.metaByName}
          backdrop={backdrop}
          onFrame={onStageFrame}
          webgpuAvailable={webgpuAvailable}
        />
      </div>

      {showFacts && (
        <section aria-label="Real-world facts" className="grid gap-1 rounded-surface border border-border bg-card p-3 type-body-sm">
          <p className="type-label">
            {assets.live ? 'Live strata-taxonomy & strata-etch facts' : 'Live strata-taxonomy facts (Etch metadata unavailable)'}
          </p>
          {activePerf.factsUsed.length > 0 ? (
            <ul className="list-inside list-disc text-muted-foreground">
              {activePerf.factsUsed.map(fact => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Add an actor or prop to see the facts driving it.</p>
          )}
        </section>
      )}

      <section aria-label="Your sentence" className="grid gap-1.5 rounded-surface border border-border bg-card p-2.5 sm:gap-2 sm:p-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <ol aria-label="Words in order" className="flex min-h-14 flex-1 flex-wrap items-center gap-2">
            {isBlank ? (
              request!.given.map((tok, i) => {
                if (tok !== BLANK) {
                  const word = wordById(tok)!
                  return (
                    <li key={`fixed-${i}`}>
                      <button type="button" data-say={sayWord(word, tense)} className={FIXED_TILE}>
                        <WordTileContent word={word} tense={tense} hints={hints} defaultLook={defaultLook} />
                      </button>
                    </li>
                  )
                }
                const k = blankCursor++
                const filled = fills[k]!
                const slot = drag.target(String(k))
                if (filled !== null) {
                  const word = wordById(filled)!
                  return (
                    <li key={`blank-${k}`} ref={slot.ref} data-over={slot['data-over']} className={SLOT}>
                      <button
                        type="button"
                        aria-label={`Blank ${k + 1}, ${displayWord(word, tense)}`}
                        data-say={sayWord(word, tense)}
                        aria-pressed={activeBlank === k}
                        data-dragging={drag.drag?.id === String(k) || undefined}
                        onPointerDown={drag.source(String(k)).onPointerDown}
                        onClick={() => !drag.dragged() && (activeBlank === k ? clearBlank(k) : setActiveBlank(k))}
                        className={`${TILE} ${hints === 'pictures' ? 'min-h-18 min-w-18 flex-col px-3 py-2' : ''}`}
                      >
                        <WordTileContent word={word} tense={tense} hints={hints} defaultLook={defaultLook} />
                      </button>
                    </li>
                  )
                }
                return (
                  <li key={`blank-${k}`} ref={slot.ref} data-over={slot['data-over']} className={SLOT}>
                    <button
                      type="button"
                      aria-label={`Blank ${k + 1}`}
                      data-say=""
                      aria-pressed={activeBlank === k}
                      onClick={() => setActiveBlank(k)}
                      className={`${BLANK_SLOT} ${hints === 'pictures' ? 'min-h-18 min-w-18' : ''}`}
                    >
                      ?
                    </button>
                  </li>
                )
              })
            ) : (
              <>
                {tiles.map((id, i) => {
                  const word = wordById(id)!
                  const slot = drag.target(String(i))
                  return (
                    <li key={`${i}-${id}`} ref={slot.ref} data-over={slot['data-over']} className={SLOT}>
                      <button
                        type="button"
                        aria-label={`Word ${i + 1}, ${displayWord(word, tense)}`}
                        data-say={sayWord(word, tense)}
                        aria-pressed={picked === i}
                        data-dragging={drag.drag?.id === String(i) || undefined}
                        onPointerDown={drag.source(String(i)).onPointerDown}
                        onClick={() => !drag.dragged() && setPicked(picked === i ? null : i)}
                        className={TILE}
                      >
                        <WordTileContent word={word} tense={tense} hints={hints} defaultLook={defaultLook} />
                      </button>
                    </li>
                  )
                })}
                {tiles.length < 12 &&
                  (() => {
                    const slot = drag.target(String(tiles.length))
                    return (
                      <li ref={slot.ref} data-over={slot['data-over']} className={SLOT}>
                        <button
                          type="button"
                          aria-label="Next word"
                          data-say=""
                          aria-pressed={picked === null}
                          onClick={() => setPicked(null)}
                          className="block h-9 min-w-10 cursor-pointer rounded-control border-2 border-dashed border-border px-2 type-caption text-muted-foreground aria-pressed:border-primary"
                        >
                          {tiles.length === 0 ? 'Tap or drop words' : '+'}
                        </button>
                      </li>
                    )
                  })()}
              </>
            )}
          </ol>
          <Button size="lg" data-say="" disabled={!canGo} className="max-sm:h-12" onClick={runShow}>
            <Play aria-hidden />
            {show ? 'Go again' : 'Go'}
          </Button>
        </div>

        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <div className="grid min-w-44 flex-1 gap-1">
            <span className="type-caption text-muted-foreground">Rewind</span>
            <Slider
              aria-label="Rewind"
              hideValue
              disabled={!show}
              min={0}
              max={show?.performance.story.duration ?? 1}
              step={0.01}
              value={time}
              onChange={seekTo}
            />
          </div>
          <div role="group" aria-label="Change the picked word" className="flex flex-wrap gap-2">
            {!isBlank && (
              <>
                <Button size="sm" variant="outline" disabled={!picked} onClick={() => shiftTile(picked!, -1)}>
                  <ChevronLeft aria-hidden />
                  Earlier
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={picked === null || picked === tiles.length - 1}
                  onClick={() => shiftTile(picked!, 1)}
                >
                  Later
                  <ChevronRight aria-hidden />
                </Button>
                <Button size="sm" variant="outline" disabled={picked === null} onClick={() => removeTile(picked!)}>
                  <Trash2 aria-hidden />
                  Take off
                </Button>
              </>
            )}
            <Button size="sm" variant="outline" disabled={isBlank ? fills.every(f => f === null) : tiles.length === 0} onClick={clearAll}>
              Clear
            </Button>
          </div>
        </div>

        {request === null && (
          <div className="flex flex-wrap items-center gap-3">
            <ToggleGroup
              label="Tense"
              value={tense}
              onChange={val => {
                clearShow()
                setTense(val as VerbTense)
              }}
              options={[
                { value: 'present', label: 'Now' },
                { value: 'past', label: 'Before' },
                { value: 'progressive', label: 'Happening' },
              ]}
            />
            {sentence && <p className="type-body-sm text-muted-foreground">{sentence}</p>}
          </div>
        )}

        {request ? (
          <div className="grid gap-2">
            {hints === 'words' && <p className="type-caption text-muted-foreground">Hover or tap any word to hear it.</p>}
            <div role="group" aria-label="Add a word" className="flex flex-wrap gap-2">
              {request.deck.map(id => {
                const word = wordById(id)!
                return (
                  <div key={id} role="presentation" className="flex touch-none" onPointerDownCapture={drag.source(id).onPointerDown}>
                    <Button
                      variant="outline"
                      data-say={sayWord(word, tense)}
                      disabled={!isBlank && tiles.length >= 12}
                      className={deckButtonClass}
                      onClick={() => !drag.dragged() && chooseWord(id)}
                    >
                      <WordTileContent word={word} tense={tense} hints={hints} defaultLook={defaultLook} />
                    </Button>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="grid gap-2">
            {TRAY_GROUPS.map(group => (
              <div key={group.id} role="group" aria-label={group.title} className="flex flex-wrap items-center gap-1.5">
                <span className="w-20 shrink-0 type-caption text-muted-foreground">{group.title}</span>
                {group.words.map(word => (
                  <div
                    key={word.id}
                    role="presentation"
                    className="flex touch-none"
                    onPointerDownCapture={drag.source(word.id).onPointerDown}
                  >
                    <Button
                      size="sm"
                      variant="outline"
                      data-say={sayWord(word, tense)}
                      disabled={tiles.length >= 12}
                      onClick={() => !drag.dragged() && chooseWord(word.id)}
                    >
                      <WordTileContent word={word} tense={tense} hints="mixed" defaultLook={defaultLook} />
                    </Button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
      {heldWord && (
        <span
          data-testid="held-word"
          aria-hidden
          className={`${TILE} pointer-events-none z-50 -translate-1/2 rotate-3 border-primary shadow-lg`}
          style={{ position: 'fixed', left: drag.drag!.x, top: drag.drag!.y }}
        >
          {displayWord(heldWord, tense)}
        </span>
      )}
    </div>
  )
}
