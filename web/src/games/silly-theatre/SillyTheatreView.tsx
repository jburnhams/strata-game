import { ChevronLeft, ChevronRight, CloudRain, Info, Play, Square, Sun, Trash2, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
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
  useSayOnShow,
} from 'strata-react'
import { HoldToConfirmButton } from 'strata-react/game'
import { etchPictureUrl, taxonomyBaseUrl } from '../../api'
import { createPlayhead, type Playhead, useSounds } from '../../engine'
import { Narration } from '../../speech'
import type { GameComponentProps } from '../registry'
import { loadTheatreAssets, type TheatreAssets, type TheatreSoundName, theatreSoundUrls } from './assets'
import { direct, type Performance, type Verdict } from './director'
import { parseScript } from './parser'
import { REQUESTS } from './requests'
import { TheatreStage3D } from './TheatreStage3D'
import { type BackdropName, BACKDROPS, displayWord, formatSentence, TRAY_GROUPS, type VerbTense, wordById } from './vocab'
import { FREE_STAGE_PROMPT, PHRASE_LINES, PROMPT_LINES, splitTheatreSpeech } from './words'

const EMPTY_ASSETS: TheatreAssets = {
  world: [],
  metaByName: {},
  colouringById: {},
  live: false,
}

type Show = { readonly performance: Performance; readonly head: Playhead }

/** Quick, playful 3D rigged theatre driven directly by live `strata-taxonomy` facts, `strata-etch` GLBs/sounds, and shared `Narration`. */
export function SillyTheatreView(props: GameComponentProps) {
  return (
    <Narration game="silly-theatre" lines={PROMPT_LINES} parts={PHRASE_LINES} split={splitTheatreSpeech}>
      <TheatrePlay {...props} />
    </Narration>
  )
}

function TheatrePlay({ onExit, defaultLook = 'child-vivid', webgpuAvailable }: GameComponentProps) {
  const [mode, setMode] = useState<'requests' | 'free'>('requests')
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState<ReadonlySet<string>>(new Set())
  const [weather, setWeather] = useState<'sunny' | 'rainy'>('sunny')
  const [backdrop, setBackdrop] = useState<BackdropName>('stage')
  const [tense, setTense] = useState<VerbTense>('present')
  const [muted, setMuted] = useState(false)
  const [showFacts, setShowFacts] = useState(false)
  const taxonomyUrl = taxonomyBaseUrl()
  const assetsLoad = useLoad({
    queryKey: ['theatre-assets', taxonomyUrl, defaultLook],
    queryFn: ({ signal }) => loadTheatreAssets(taxonomyUrl, signal),
  })
  const assets = assetsLoad.status === 'ready' ? assetsLoad.data : EMPTY_ASSETS

  const request = REQUESTS[index]!
  const [tiles, setTiles] = useState<readonly string[]>(request.given)
  const [picked, setPicked] = useState<number | null>(null)
  const [show, setShow] = useState<Show | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [statusText, setStatusText] = useState(request.ask)

  const clips = useClips()
  const promptText = mode === 'requests' ? request.ask : FREE_STAGE_PROMPT
  useSayOnShow(promptText, { muted })

  const playSound = useSounds(theatreSoundUrls, muted)
  const playSoundRef = useRef(playSound)
  playSoundRef.current = playSound
  const showRef = useRef<Show | null>(show)
  showRef.current = show
  const playingRef = useRef(playing)
  playingRef.current = playing

  useEffect(() => () => stopSpeaking(), [])

  const stopLoop = () => {
    showRef.current?.head.pause()
    setPlaying(false)
  }

  const previewPerformance = useMemo(() => direct(parseScript(tiles), assets, weather, tense), [tiles, assets, weather, tense])
  const activePerf = show?.performance ?? previewPerformance
  // Curtain stays closed while building the sentence and opens when Go is pressed.
  const pose = activePerf.story.sample(show ? time : 0)

  const resetShow = (nextTiles: readonly string[], nextPicked: number | null = null) => {
    stopLoop()
    setTiles(nextTiles)
    setPicked(nextPicked)
    setShow(null)
    setTime(0)
  }

  const openRequest = (nextIndex: number) => {
    const next = REQUESTS[nextIndex]!
    setIndex(nextIndex)
    setWeather(next.weather ?? 'sunny')
    setStatusText(next.ask)
    resetShow(next.given, null)
  }

  const switchMode = (nextMode: 'requests' | 'free') => {
    setMode(nextMode)
    if (nextMode === 'free') {
      setStatusText(FREE_STAGE_PROMPT)
      resetShow([], null)
    } else {
      openRequest(index)
    }
  }

  const addTile = (id: string) => {
    const word = wordById(id)
    if (word && word.kind !== 'punctuation' && !muted) {
      clips.say(displayWord(word, tense))
    }
    const at = picked === null ? tiles.length : picked + 1
    resetShow([...tiles.slice(0, at), id, ...tiles.slice(at)], picked === null ? null : at)
  }

  const removeTile = (at: number) => resetShow(tiles.toSpliced(at, 1), null)
  const shiftTile = (at: number, by: 1 | -1) => {
    const next = [...tiles]
    next.splice(at + by, 0, ...next.splice(at, 1))
    resetShow(next, at + by)
  }

  const runShow = () => {
    stopLoop()
    const script = parseScript(tiles)
    const trial = direct(script, assets, weather, tense, 'free')
    const matched = mode === 'requests' && request.match(script, trial.outcomes)
    const verdict: Verdict = mode === 'requests' && !trial.endless ? (matched ? 'right' : 'wrong') : 'free'
    const performance = direct(script, assets, weather, tense, verdict)
    const head = createPlayhead(performance.story.duration)
    head.play()
    const nextShow = { performance, head }
    showRef.current = nextShow
    setShow(nextShow)
    setTime(0)
    setPlaying(true)
    setPicked(null)
    const sentenceText = formatSentence(tiles, tense)
    if (!muted) clips.say(sentenceText)

    const summary = performance.notes.join(' ')
    setStatusText(verdict === 'right' ? `${summary} You did it!` : verdict === 'wrong' ? 'Boo! Not quite — try again!' : summary)
    if (matched) setDone(before => new Set(before).add(request.id))
  }

  const onStageFrame = (dt: number) => {
    const current = showRef.current
    if (!current || !playingRef.current) return
    const before = current.head.time
    const ended = current.head.tick(Math.min(0.05, Math.max(0, dt)))
    for (const cue of current.performance.story.cuesIn(before, current.head.time)) {
      playSoundRef.current(cue as TheatreSoundName)
    }
    if (ended && current.performance.endless) {
      current.head.seek(Math.min(0.65, current.performance.story.duration))
      current.head.play()
      setTime(current.head.time)
      return
    }
    setTime(current.head.time)
    if (ended) setPlaying(false)
  }

  const seekTo = (to: number) => {
    stopLoop()
    show!.head.seek(to)
    setTime(show!.head.time)
  }

  const sentence = formatSentence(tiles, tense)
  const deckSet = mode === 'requests' ? new Set(request.deck) : null

  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr] gap-3 bg-background p-4">
      <header className="flex flex-wrap items-center gap-2">
        <HoldToConfirmButton label="Games" holdingLabel="Hold…" holdMs={1000} onConfirm={onExit} size="sm" />
        <h1 className="type-heading">The Silly Theatre</h1>
        <ToggleGroup
          label="Stage mode"
          value={mode}
          onChange={val => switchMode(val as 'requests' | 'free')}
          options={[
            { value: 'requests', label: 'Requests' },
            { value: 'free', label: 'Free stage' },
          ]}
        />
        <Button
          size="sm"
          variant="outline"
          aria-label="Weather"
          aria-pressed={weather === 'rainy'}
          onClick={() => {
            stopLoop()
            setShow(null)
            setTime(0)
            setWeather(w => (w === 'sunny' ? 'rainy' : 'sunny'))
          }}
        >
          {weather === 'rainy' ? <CloudRain aria-hidden /> : <Sun aria-hidden />}
          <span className="max-sm:sr-only">{weather === 'rainy' ? 'Rainy' : 'Sunny'}</span>
        </Button>
        <NativeSelect aria-label="Backdrop" value={backdrop} onChange={e => setBackdrop(e.target.value as BackdropName)} className="w-28">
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
        <Button
          size="sm"
          variant="ghost"
          aria-label="Sound"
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
      </header>

      <main className="grid gap-3">
        <DataView
          state={assetsLoad}
          isEmpty={loaded => loaded.world.length === 0}
          empty={<EmptyState title="No concepts available" />}
          skeleton={
            <div role="status" aria-label="Loading stage" className="grid gap-3">
              <Skeleton className="mx-auto h-72 w-full max-w-3xl" />
              <Skeleton className="h-24 w-full" />
            </div>
          }
        >
          {() => (
            <div className="grid gap-3">
              {mode === 'requests' && (
                <nav aria-label="Audience requests" className="flex flex-wrap items-center gap-2">
                  <div>
                    <h2 className="type-title">
                      {index + 1}. {request.title}
                      {request.isCheck ? ' (check)' : ''}
                    </h2>
                    <p className="type-body-sm text-muted-foreground">{request.skill}</p>
                  </div>
                  <SayAgain text={request.ask} />
                  <p className="type-caption ms-auto text-muted-foreground">
                    {done.size} of {REQUESTS.length} played
                  </p>
                  <Button size="sm" variant="outline" disabled={index === 0} onClick={() => openRequest(index - 1)}>
                    <ChevronLeft aria-hidden />
                    Back
                  </Button>
                  <Button size="sm" variant="outline" disabled={index === REQUESTS.length - 1} onClick={() => openRequest(index + 1)}>
                    Next
                    <ChevronRight aria-hidden />
                  </Button>
                </nav>
              )}

              <p role="status" className="type-body">
                {playing ? pose.caption : statusText}
              </p>

              <div className="mx-auto w-full max-w-3xl">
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

              <section aria-label="Your sentence" className="grid gap-3 rounded-surface border border-border bg-card p-3">
                <div className="flex flex-wrap items-center gap-3">
                  <ol aria-label="Words in order" className="flex min-h-12 flex-1 flex-wrap items-center gap-2">
                    {tiles.map((id, i) => {
                      const word = wordById(id)!
                      return (
                        <li key={`${i}-${id}`}>
                          <button
                            type="button"
                            aria-label={`Word ${i + 1}, ${displayWord(word, tense)}`}
                            aria-pressed={picked === i}
                            onClick={() => setPicked(picked === i ? null : i)}
                            className="flex cursor-pointer items-center gap-1.5 rounded-control border-2 border-border bg-background px-3 py-1.5 type-label aria-pressed:border-primary"
                          >
                            {word.concept && (
                              <img
                                src={etchPictureUrl(word.concept, 48, defaultLook)}
                                alt=""
                                width={20}
                                height={20}
                                className="size-5 shrink-0 object-contain"
                              />
                            )}
                            {displayWord(word, tense)}
                          </button>
                        </li>
                      )
                    })}
                    {tiles.length === 0 && <li className="type-body-sm text-muted-foreground">Tap words below to build a sentence.</li>}
                  </ol>
                  {playing && activePerf.endless ? (
                    <Button size="lg" variant="outline" onClick={stopLoop}>
                      <Square aria-hidden />
                      Stop
                    </Button>
                  ) : (
                    <Button size="lg" disabled={tiles.length === 0} onClick={runShow}>
                      <Play aria-hidden />
                      {show ? 'Go again' : 'Go'}
                    </Button>
                  )}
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
                    <Button size="sm" variant="outline" disabled={tiles.length === 0} onClick={() => resetShow([], null)}>
                      Clear
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <ToggleGroup
                    label="Tense"
                    value={tense}
                    onChange={val => {
                      stopLoop()
                      setShow(null)
                      setTime(0)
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

                {deckSet ? (
                  <div role="group" aria-label="Add a word" className="flex flex-wrap gap-2">
                    {request.deck.map(id => {
                      const word = wordById(id)!
                      return (
                        <Button key={id} variant="outline" disabled={tiles.length >= 12} onClick={() => addTile(id)}>
                          {word.concept && (
                            <img
                              src={etchPictureUrl(word.concept, 48, defaultLook)}
                              alt=""
                              width={20}
                              height={20}
                              className="size-5 shrink-0 object-contain"
                            />
                          )}
                          {displayWord(word, tense)}
                        </Button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="grid gap-2">
                    {TRAY_GROUPS.map(group => (
                      <div key={group.id} role="group" aria-label={group.title} className="flex flex-wrap items-center gap-1.5">
                        <span className="w-20 shrink-0 type-caption text-muted-foreground">{group.title}</span>
                        {group.words.map(word => (
                          <Button key={word.id} size="sm" variant="outline" disabled={tiles.length >= 12} onClick={() => addTile(word.id)}>
                            {word.concept && (
                              <img
                                src={etchPictureUrl(word.concept, 48, defaultLook)}
                                alt=""
                                width={18}
                                height={18}
                                className="size-4.5 shrink-0 object-contain"
                              />
                            )}
                            {displayWord(word, tense)}
                          </Button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </DataView>
      </main>
    </div>
  )
}
