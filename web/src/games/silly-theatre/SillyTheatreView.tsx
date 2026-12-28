import { LayoutGrid, Maximize, Minimize, Play, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import {
  Button,
  DataView,
  EmptyState,
  SayAgain,
  Skeleton,
  stopSpeaking,
  TileStrip,
  TileStripChoice,
  TileStripTrack,
  type TileTemplatePart,
  ToggleGroup,
  useClips,
  useLoad,
  useSayOnShow,
} from 'strata-react'
import { etchPictureUrl, type TheatreRequestOut } from '../../api'
import { Book, ChapterSplash, useBook } from '../../chapters'
import { createPlayhead, type Playhead, useSounds } from '../../engine'
import { RunRound, useFromFlashtap, useRun } from '../../runs'
import { FLOATING, useImmersive, useMedia } from '../../screens/immersive'
import { Narration, SayButtons } from '../../speech'
import { STATIC } from '../../publish'
import { HoldButton } from '../../screens/HoldButton'
import type { GameComponentProps } from '../registry'
import { loadTheatreAssets, type TheatreAssets, type TheatreSoundName, theatreSoundUrls, PUBLISHED_LOOK } from './assets'
import { ChapterShow } from './ChapterShow'
import { CHAPTERS } from './chapters'
import { direct, type Performance, type Verdict } from './director'
import { parseScript } from './parser'
import { BLANK, LEVELS, matchRequest } from './requests'
import { TheatreStage3D } from './TheatreStage3D'
import { displayWord, formatSentence, TRAY_GROUPS, type VerbTense, wordById, type WordDef, wordPicture } from './vocab'
import { FREE_STAGE_PROMPT, PHRASE_LINES, PROMPT_LINES, sayWord, splitTheatreSpeech } from './words'

type TileHints = TheatreRequestOut['hints']

const EMPTY_ASSETS: TheatreAssets = {
  world: [],
  metaByName: {},
  colouringById: {},
  live: false,
}

const GHOST_TILE =
  'inline-flex rotate-3 items-center gap-1.5 rounded-control border-2 border-primary bg-background px-3 py-1.5 type-label shadow-lg'

/** A screen as small as a phone's, either way up. */
const PHONE = '(max-width: 639px), (max-height: 500px)'

/** Whether the focused control handles this key itself so keyboard shortcuts never hijack buttons, inputs, or toggles. */
const keepsKey = (target: EventTarget | null, key: string) =>
  target instanceof HTMLElement && target.closest(key === 'Enter' ? 'button, a' : 'input, select, [role=radiogroup]') !== null

type Show = {
  readonly performance: Performance
  readonly head: Playhead
  readonly verdict: Verdict
  readonly resultText: string
}

function WordTileContent({
  word,
  tense,
  hints,
  defaultLook,
  compact = false,
}: {
  readonly word: WordDef
  readonly tense: VerbTense
  readonly hints: TileHints
  readonly defaultLook: string
  readonly compact?: boolean
}) {
  const pic = hints === 'words' ? undefined : wordPicture(word)
  const label = displayWord(word, tense)
  if (hints === 'pictures' && pic) {
    return (
      <span className={compact ? 'flex flex-col items-center gap-0.5' : 'flex flex-col items-center gap-1'}>
        <img
          src={etchPictureUrl(pic, 64, defaultLook)}
          alt=""
          width={compact ? 32 : 40}
          height={compact ? 32 : 40}
          className={compact ? 'size-8 shrink-0 object-contain' : 'size-10 shrink-0 object-contain'}
        />
        <span className={compact ? 'type-caption font-semibold leading-tight' : 'type-label font-semibold'}>{label}</span>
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

/** The requests made by hand, in chapters, fresh ones from the server (`silly_theatre.py`), or a stage to build anything on. */
function TheatrePlay({ onExit, playerId, storage, defaultLook: chosen = PUBLISHED_LOOK, webgpuAvailable }: GameComponentProps) {
  const defaultLook = STATIC ? PUBLISHED_LOOK : chosen // one look of each picture is published
  const run = useRun('silly-theatre', playerId)
  const flashtap = useFromFlashtap()
  const book = useBook({ slug: 'silly-theatre', chapters: CHAPTERS, levels: LEVELS, playerId, storage })
  // Flashtap's run opens with its chapter's splash screen. Fresh requests from the map do not: that has been seen.
  const [opened, setOpened] = useState(!flashtap)
  const [freeStage, setFreeStage] = useState(false)
  const [muted, setMuted] = useState(false)
  // Flashtap's page decides how much of the screen a game has.
  const { full, toggle } = useImmersive(!flashtap)

  const assetsLoad = useLoad({
    queryKey: ['theatre-assets', defaultLook],
    queryFn: ({ signal }) => loadTheatreAssets(undefined, signal),
  })
  const assets = assetsLoad.status === 'ready' ? assetsLoad.data : EMPTY_ASSETS
  const playSound = useSounds(theatreSoundUrls, muted)

  useEffect(() => () => stopSpeaking(), [])

  const toMap = () => {
    run.close()
    setFreeStage(false)
    book?.goTo({ on: 'map' })
  }
  const toFreeStage = () => {
    run.close()
    setFreeStage(true)
  }
  const picture = (chapter: number) => (
    <ChapterShow key={chapter} at={chapter} assets={assets} webgpuAvailable={webgpuAvailable} wide={full} />
  )
  const draw = (request: TheatreRequestOut, number: number, onTry: (done: boolean) => void) => (
    <TheatreAct
      request={request}
      number={number}
      assets={assets}
      defaultLook={defaultLook}
      muted={muted}
      playSound={playSound}
      onTry={onTry}
      webgpuAvailable={webgpuAvailable}
      wide={full}
    />
  )

  const soundButton = (
    <Button
      size="sm"
      variant="ghost"
      className={flashtap || full ? '' : 'ms-auto'}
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
      {/* Full screen, the page is the stage colour and every control floats at the edge. */}
      <div
        data-full={full || undefined}
        className={
          full
            ? 'fixed inset-0 grid grid-rows-[minmax(0,1fr)] overflow-y-auto bg-[#241a2e] p-2'
            : `grid min-h-screen gap-2 bg-background p-2 sm:gap-3 sm:p-4 ${flashtap ? 'grid-rows-1' : 'grid-rows-[auto_1fr]'}`
        }
      >
        <header
          className={
            flashtap
              ? 'sr-only'
              : full
                ? `${FLOATING} absolute start-2 top-2 z-10 flex items-center gap-1 p-1`
                : 'flex flex-wrap items-center gap-2'
          }
        >
          {!flashtap && (
            <>
              {/* On the public site a tap goes home; at home a hold stops a child leaving by accident. */}
              {STATIC ? (
                <Button size="sm" variant="outline" onClick={onExit}>
                  Games
                </Button>
              ) : (
                <HoldButton onHold={onExit}>Games</HoldButton>
              )}
              <h1 className={full ? 'sr-only' : 'type-heading'}>The Silly Theatre</h1>
              <Button
                size="sm"
                variant={full ? 'ghost' : 'outline'}
                disabled={!freeStage && run.id === null && book?.page.on === 'map'}
                onClick={toMap}
              >
                <LayoutGrid aria-hidden />
                <span className={full ? 'sr-only' : ''}>Chapters</span>
              </Button>
              <Button size="sm" variant={full ? 'ghost' : 'outline'} aria-pressed={freeStage} onClick={toFreeStage}>
                <Sparkles aria-hidden />
                <span className={full ? 'sr-only' : ''}>Free stage</span>
              </Button>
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
              {soundButton}
              <Button size="sm" variant="ghost" aria-label="Full screen" data-say="" aria-pressed={full} onClick={toggle}>
                {full ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
              </Button>
            </>
          )}
        </header>

        <div className={full ? 'grid h-full min-h-0 *:grid *:min-h-0' : 'grid gap-3 *:grid'}>
          <DataView
            state={assetsLoad}
            isEmpty={loaded => loaded.world.length === 0}
            empty={<EmptyState title="No concepts available" />}
            skeleton={
              <div role="status" aria-label="Loading stage" className="grid gap-3">
                <Skeleton className="h-72 w-full" />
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
                  muted={muted}
                  playSound={playSound}
                  webgpuAvailable={webgpuAvailable}
                  wide={full}
                />
              ) : run.id === null ? (
                book && (
                  <Book
                    book={book}
                    doneWord="played"
                    draw={draw}
                    picture={picture}
                    // Fresh requests are made by the server, which the static edition does without.
                    onFresh={STATIC ? undefined : run.startChapter}
                    busy={run.starting}
                    muted={muted}
                    wide={full}
                  />
                )
              ) : (
                <RunRound<TheatreRequestOut>
                  id={run.id}
                  doneWord="played"
                  floating={full}
                  draw={(request, number, onTry, made) =>
                    opened ? (
                      draw(request, number, onTry)
                    ) : (
                      <ChapterSplash
                        chapter={CHAPTERS[made.chapter!]!}
                        at={made.chapter!}
                        muted={muted}
                        wide={full}
                        onGo={() => setOpened(true)}
                      >
                        {picture(made.chapter!)}
                      </ChapterSplash>
                    )
                  }
                  onEnd={toMap}
                  busy={run.starting}
                >
                  {flashtap && soundButton}
                </RunRound>
              )
            }
          </DataView>
        </div>
      </div>
    </SayButtons>
  )
}

type TheatreActProps = {
  readonly request: TheatreRequestOut | null
  readonly number: number
  readonly assets: TheatreAssets
  readonly defaultLook: string
  readonly muted: boolean
  readonly playSound: (name: TheatreSoundName) => void
  readonly onTry?: (done: boolean) => void
  readonly webgpuAvailable?: boolean
  readonly wide: boolean
}

function TheatreAct({ request, number, assets, defaultLook, muted, playSound, onTry, webgpuAvailable, wide }: TheatreActProps) {
  const phone = useMedia(PHONE)
  const compact = wide && phone
  const hints: TileHints = request?.hints ?? 'mixed'
  const weather = request?.weather ?? 'sunny'
  const blankPositions = useMemo(() => (request ? request.given.flatMap((tok, idx) => (tok === BLANK ? [idx] : [])) : []), [request])
  const isBlank = blankPositions.length > 0
  const template = useMemo<TileTemplatePart<string>[]>(() => {
    if (!request || !isBlank) return []
    let k = 0
    return request.given.map((tok, i) =>
      tok === BLANK ? { kind: 'blank', key: `blank-${k}`, index: k++ } : { kind: 'fixed', key: `fixed-${i}`, value: tok },
    )
  }, [request, isBlank])

  const [tense, setTense] = useState<VerbTense>('present')
  const [fills, setFills] = useState<readonly (string | null)[]>(() => blankPositions.map(() => null))
  const [activeBlank, setActiveBlank] = useState<number | null>(0)
  const [tiles, setTiles] = useState<readonly string[]>(() => (isBlank ? [] : (request?.given ?? [])))
  const [picked, setPicked] = useState<number | null>(null)
  const [show, setShow] = useState<Show | null>(null)
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [finished, setFinished] = useState(false)
  const [untouched, setUntouched] = useState(true)
  const [statusText, setStatusText] = useState(() => request?.ask ?? FREE_STAGE_PROMPT)

  const clips = useClips()
  const promptText = request?.ask ?? FREE_STAGE_PROMPT
  useSayOnShow(finished ? statusText : untouched ? promptText : null, { muted })

  const playSoundRef = useRef(playSound)
  playSoundRef.current = playSound
  const showRef = useRef<Show | null>(show)
  showRef.current = show
  const playingRef = useRef(playing)
  playingRef.current = playing

  const stopLoop = () => {
    showRef.current?.head.pause()
    setPlaying(false)
  }

  const clearShow = () => {
    stopLoop()
    setShow(null)
    setTime(0)
    setFinished(false)
    setUntouched(false)
  }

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

  const resetTiles = (nextTiles: readonly string[], nextPicked: number | null = null) => {
    clearShow()
    setTiles(nextTiles)
    setPicked(nextPicked)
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

  const runShow = () => {
    stopLoop()
    const script = parseScript(effectiveTiles)
    const trial = direct(script, assets, weather, tense, 'free')
    const matched = request !== null && matchRequest(request, script, trial.outcomes)
    const verdict: Verdict = request !== null ? (matched ? 'right' : 'wrong') : 'free'
    const performance = direct(script, assets, weather, tense, verdict)
    const head = createPlayhead(performance.story.duration)
    head.play()
    const summary = performance.notes.join(' ')
    const resultText =
      verdict === 'right'
        ? `${summary} You did it!`
        : verdict === 'wrong'
          ? 'Boo! Not quite — try again!'
          : script.ending === '?'
            ? 'Hmm… is that a question?'
            : summary
    const nextShow: Show = { performance, head, verdict, resultText }
    showRef.current = nextShow
    setShow(nextShow)
    setTime(0)
    setPlaying(true)
    setFinished(false)
    setUntouched(false)
    setPicked(null)
    setActiveBlank(null)
    if (!muted) clips.say(formatSentence(effectiveTiles, tense))
    setStatusText(resultText)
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
      setFinished(true)
      setStatusText(current.resultText)
      onTry?.(current.verdict === 'right')
    }
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (keepsKey(event.target, event.key)) return
    if (event.key === 'Backspace') {
      if (isBlank) {
        const at = activeBlank !== null && fills[activeBlank] !== null ? activeBlank : fills.findLastIndex(f => f !== null)
        if (at < 0) return
        clearBlank(at)
      } else {
        if (tiles.length === 0) return
        resetTiles(tiles.toSpliced(picked ?? tiles.length - 1, 1), null)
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
  const slotCount = isBlank ? template.length : tiles.length + 1
  const crowded = phone && slotCount > 4
  const deckButtonClass =
    hints === 'pictures'
      ? compact
        ? 'h-auto min-h-13 min-w-14 flex-col px-2 py-1'
        : 'h-auto min-h-18 min-w-18 flex-col px-3 py-2'
      : compact
        ? 'min-h-10 px-2.5'
        : 'min-h-12 px-4'

  const actions = (
    <div
      className={
        wide
          ? 'col-start-2 row-start-3 flex shrink-0 items-center justify-end gap-1.5 self-center landscape:w-full landscape:self-end'
          : 'flex shrink-0 items-center gap-2'
      }
    >
      <Button
        variant="outline"
        aria-label={phone || wide ? 'Clear' : undefined}
        disabled={isBlank ? fills.every(f => f === null) : tiles.length === 0}
        className={phone || wide ? 'size-12 shrink-0 px-0' : 'h-12 px-4 sm:h-(--control-h-lg)'}
        onClick={clearAll}
      >
        <RotateCcw aria-hidden />
        {!phone && !wide && 'Clear'}
      </Button>
      <Button
        size="lg"
        variant="default"
        data-say=""
        aria-label={phone ? (show ? 'Go again' : 'Go') : undefined}
        disabled={!canGo}
        className={
          wide
            ? `${phone ? 'min-w-14 px-3 [&>svg]:size-6!' : 'flex-1 px-2 text-base!'} h-12 landscape:flex-1`
            : phone
              ? 'h-12 min-w-20 flex-1 px-4 [&>svg]:size-6!'
              : ''
        }
        onClick={runShow}
      >
        <Play aria-hidden />
        {!phone && (show ? (wide ? 'Again' : 'Go again') : 'Go')}
      </Button>
    </div>
  )

  const tenseControls = request === null && (
    <div
      className={
        wide
          ? `${FLOATING} z-10 col-start-1 col-end-3 row-start-2 flex flex-wrap items-center gap-2 self-end justify-self-center p-1 landscape:col-end-2 landscape:row-start-3 landscape:justify-self-start`
          : 'flex flex-wrap items-center gap-3'
      }
    >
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
    </div>
  )

  const deck = request ? (
    <div
      className={
        wide
          ? `col-start-1 row-start-3 flex flex-wrap items-center justify-center gap-1.5 self-end landscape:col-start-2 landscape:content-end landscape:justify-center landscape:overflow-y-auto ${crowded ? 'landscape:row-start-1 landscape:row-end-3 landscape:pt-13' : 'landscape:row-start-2'}`
          : 'grid gap-2'
      }
    >
      {hints === 'words' && !wide && !phone && <p className="type-caption text-muted-foreground">Hover or tap any word to hear it.</p>}
      <div
        role="group"
        aria-label="Add a word"
        className={wide ? 'flex flex-wrap items-center justify-center gap-1.5' : 'flex flex-wrap gap-2'}
      >
        {request.deck.map(id => {
          const word = wordById(id)!
          return (
            <TileStripChoice key={id} value={id}>
              {({ disabled, onClick }) => (
                <Button variant="outline" data-say={sayWord(word, tense)} disabled={disabled} className={deckButtonClass} onClick={onClick}>
                  <WordTileContent word={word} tense={tense} hints={hints} defaultLook={defaultLook} compact={compact} />
                </Button>
              )}
            </TileStripChoice>
          )
        })}
      </div>
    </div>
  ) : (
    <div
      className={
        wide
          ? `col-start-1 row-start-3 grid max-h-40 gap-1.5 overflow-y-auto ${FLOATING} p-1.5 landscape:col-start-2 landscape:max-h-full landscape:content-start ${crowded ? 'landscape:row-start-1 landscape:row-end-3 landscape:mt-13' : 'landscape:row-start-2'}`
          : 'grid gap-2'
      }
    >
      {TRAY_GROUPS.map(group => (
        <div key={group.id} role="group" aria-label={group.title} className="flex flex-wrap items-center gap-1">
          <span className={wide ? 'w-full type-caption text-muted-foreground' : 'w-20 shrink-0 type-caption text-muted-foreground'}>
            {group.title}
          </span>
          {group.words.map(word => (
            <TileStripChoice key={word.id} value={word.id}>
              {({ disabled, onClick }) => (
                <Button size="sm" variant="outline" data-say={sayWord(word, tense)} disabled={disabled} onClick={onClick}>
                  <WordTileContent word={word} tense={tense} hints="mixed" defaultLook={defaultLook} compact={compact} />
                </Button>
              )}
            </TileStripChoice>
          ))}
        </div>
      ))}
    </div>
  )

  const renderGhost = (id: string) => <span className={GHOST_TILE}>{displayWord(wordById(id)!, tense)}</span>

  const trackClass = wide
    ? `${FLOATING} col-start-1 col-end-3 row-start-1 flex min-h-13 flex-wrap items-center justify-center gap-1 p-1 portrait:mt-13 ${crowded ? 'landscape:col-end-2 landscape:mt-13' : 'landscape:ms-66 landscape:me-32'}`
    : 'flex-1'

  return (
    <main
      className={
        wide
          ? `grid h-full min-h-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-2 ${request ? 'landscape:grid-cols-[minmax(0,1fr)_10.5rem]' : 'landscape:grid-cols-[minmax(0,1fr)_minmax(11rem,16rem)]'}`
          : 'grid h-full grid-rows-[auto_minmax(14rem,1fr)_auto] gap-1.5 sm:gap-2'
      }
    >
      <div
        className={
          wide
            ? `${FLOATING} z-10 col-start-1 col-end-3 row-start-2 max-w-xl self-start justify-self-center px-3 py-1 landscape:col-end-2 ${untouched || playing || finished ? '' : 'sr-only'}`
            : 'grid gap-0.5'
        }
      >
        {request && (
          <h2 className={wide ? 'sr-only' : 'type-title'}>
            {number}. {request.title}
            {request.is_check ? ' (check)' : ''}
          </h2>
        )}
        <div className="flex flex-wrap items-center gap-1">
          <p role="status" className={wide ? 'type-body-sm' : 'type-body'}>
            {playing ? pose.caption : statusText}
          </p>
          {(request || finished) && <SayAgain text={finished ? statusText : promptText} />}
        </div>
      </div>

      <div
        className={
          wide
            ? 'relative col-start-1 col-end-3 row-start-2 min-h-0 landscape:col-end-2 landscape:row-end-4'
            : 'relative min-h-56 w-full sm:min-h-72'
        }
      >
        <TheatreStage3D
          label={sentence ? `Stage showing: ${sentence}` : 'Empty theatre stage'}
          pose={pose}
          metaByName={activePerf.metaByName}
          onFrame={onStageFrame}
          webgpuAvailable={webgpuAvailable}
          wide={wide}
        />
      </div>

      <section
        aria-label="Your sentence"
        className={wide ? 'contents' : 'grid gap-1.5 rounded-surface border border-border bg-card p-2.5 sm:gap-2 sm:p-3'}
      >
        {isBlank ? (
          <TileStrip
            slots={fills}
            template={template}
            picked={activeBlank}
            onPick={setActiveBlank}
            ghostTestId="held-word"
            renderGhost={renderGhost}
            onChange={(nextSlots, nextPicked) => {
              clearShow()
              setFills(nextSlots)
              setActiveBlank(nextPicked)
            }}
          >
            <div className={wide ? 'contents' : 'flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3'}>
              <TileStripTrack<string, string>
                label="Words in order"
                className={trackClass}
                itemLabel={(id, k) => `Blank ${k + 1}, ${displayWord(wordById(id)!, tense)}`}
                itemSay={id => sayWord(wordById(id)!, tense)}
                itemClassName={() =>
                  hints === 'pictures' ? (compact ? 'min-h-13 min-w-14 flex-col px-2 py-1' : 'min-h-18 min-w-18 flex-col px-3 py-2') : ''
                }
                renderItem={id => (
                  <WordTileContent word={wordById(id)!} tense={tense} hints={hints} defaultLook={defaultLook} compact={compact} />
                )}
                blankLabel={k => `Blank ${k + 1}`}
                blankClassName={
                  hints === 'pictures'
                    ? compact
                      ? 'min-h-13 min-w-14'
                      : 'min-h-18 min-w-18'
                    : compact
                      ? 'min-h-10 min-w-12'
                      : 'min-h-12 min-w-16'
                }
                fixedSay={tok => sayWord(wordById(tok)!, tense)}
                fixedClassName="bg-muted/60"
                renderFixed={tok => (
                  <WordTileContent word={wordById(tok)!} tense={tense} hints={hints} defaultLook={defaultLook} compact={compact} />
                )}
              />
              {actions}
            </div>
            {tenseControls}
            {deck}
          </TileStrip>
        ) : (
          <TileStrip
            items={tiles}
            max={12}
            picked={picked}
            onPick={setPicked}
            ghostTestId="held-word"
            renderGhost={renderGhost}
            onChange={(nextTiles, nextPicked) => resetTiles(nextTiles, nextPicked)}
          >
            <div className={wide ? 'contents' : 'flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3'}>
              <TileStripTrack<string>
                label="Words in order"
                className={trackClass}
                itemLabel={(id, i) => `Word ${i + 1}, ${displayWord(wordById(id)!, tense)}`}
                itemSay={id => sayWord(wordById(id)!, tense)}
                renderItem={id => (
                  <WordTileContent word={wordById(id)!} tense={tense} hints={hints} defaultLook={defaultLook} compact={compact} />
                )}
                nextLabel="Next word"
                emptySay=""
                emptyClassName="h-9 min-w-10 px-2 type-caption"
                renderNext={empty => (empty ? 'Tap or drop words' : '+')}
              />
              {actions}
            </div>
            {tenseControls}
            {deck}
          </TileStrip>
        )}
      </section>
    </main>
  )
}
