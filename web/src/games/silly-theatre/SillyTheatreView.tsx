import { Play, RotateCcw, Sparkles } from 'lucide-react'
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
import { GamePage } from '../../screens/GamePage'
import { FLOATING, useMedia } from '../../screens/immersive'
import { Narration, SayButtons } from '../../speech'
import { STATIC } from '../../publish'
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
          className={compact ? 'size-8 shrink-0 object-contain' : 'size-10 shrink-0 object-contain min-[900px]:size-16'}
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
  const picture = (chapter: number) => <ChapterShow key={chapter} at={chapter} assets={assets} webgpuAvailable={webgpuAvailable} />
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
    />
  )

  return (
    <SayButtons muted={muted}>
      {/* The page is the stage colour and every control floats at the edge. */}
      <GamePage
        title="The Silly Theatre"
        onExit={onExit}
        muted={muted}
        onMuted={mute => {
          if (mute) stopSpeaking()
          setMuted(mute)
        }}
        onChapters={toMap}
        chaptersOff={!freeStage && run.id === null && book?.page.on === 'map'}
        controls={
          !flashtap && (
            <Button size="sm" variant="ghost" aria-pressed={freeStage} onClick={toFreeStage}>
              <Sparkles aria-hidden />
              <span className="sr-only">Free stage</span>
            </Button>
          )
        }
        waiting={run.starting && 'Setting the stage…'}
        failed={run.failed && 'Could not start a new show. Try again.'}
        className="bg-[#241a2e]"
      >
        <div className="grid h-full min-h-0 *:grid *:min-h-0">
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
                  />
                )
              ) : (
                <RunRound<TheatreRequestOut>
                  id={run.id}
                  doneWord="played"
                  draw={(request, number, onTry, made) =>
                    opened ? (
                      draw(request, number, onTry)
                    ) : (
                      <ChapterSplash chapter={CHAPTERS[made.chapter!]!} at={made.chapter!} muted={muted} onGo={() => setOpened(true)}>
                        {picture(made.chapter!)}
                      </ChapterSplash>
                    )
                  }
                  onEnd={toMap}
                  busy={run.starting}
                />
              )
            }
          </DataView>
        </div>
      </GamePage>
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
}

function TheatreAct({ request, number, assets, defaultLook, muted, playSound, onTry, webgpuAvailable }: TheatreActProps) {
  const phone = useMedia(PHONE)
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
      ? phone
        ? 'h-auto min-h-13 min-w-14 flex-col px-2 py-1'
        : 'h-auto min-h-18 min-w-18 flex-col px-3 py-2 min-[900px]:min-w-24'
      : phone
        ? 'min-h-10 px-2.5'
        : 'min-h-12 px-4'

  const actions = (
    <div className="col-start-2 row-start-3 flex shrink-0 items-center justify-end gap-1.5 self-center landscape:w-full landscape:self-end">
      <Button
        variant="outline"
        aria-label="Clear"
        disabled={isBlank ? fills.every(f => f === null) : tiles.length === 0}
        className="size-12 shrink-0 px-0"
        onClick={clearAll}
      >
        <RotateCcw aria-hidden />
      </Button>
      <Button
        size="lg"
        variant="default"
        data-say=""
        aria-label={show ? 'Go again' : 'Go'}
        disabled={!canGo}
        className={`${phone ? 'min-w-14 px-3 [&>svg]:size-6!' : 'flex-1 px-2 text-base!'} h-12 landscape:flex-1`}
        onClick={runShow}
      >
        <Play aria-hidden />
        {!phone && (show ? 'Again' : 'Go')}
      </Button>
    </div>
  )

  const tenseControls = request === null && (
    <div
      className={`${FLOATING} z-10 col-start-1 col-end-3 row-start-2 flex flex-wrap items-center gap-2 self-end justify-self-center p-1 landscape:col-end-2 landscape:row-start-3 landscape:justify-self-start`}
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
      className={`col-start-1 row-start-3 flex flex-wrap items-center justify-center gap-1.5 self-end landscape:col-start-2 landscape:content-end landscape:justify-center landscape:overflow-y-auto ${crowded ? 'landscape:row-start-1 landscape:row-end-3 landscape:pt-14' : 'landscape:row-start-2'}`}
    >
      <div role="group" aria-label="Add a word" className="flex flex-wrap items-center justify-center gap-1.5">
        {request.deck.map(id => {
          const word = wordById(id)!
          return (
            <TileStripChoice key={id} value={id}>
              {({ disabled, onClick }) => (
                <Button variant="outline" data-say={sayWord(word, tense)} disabled={disabled} className={deckButtonClass} onClick={onClick}>
                  <WordTileContent word={word} tense={tense} hints={hints} defaultLook={defaultLook} compact={phone} />
                </Button>
              )}
            </TileStripChoice>
          )
        })}
      </div>
    </div>
  ) : (
    <div
      className={`col-start-1 row-start-3 grid max-h-40 gap-1.5 overflow-y-auto ${FLOATING} p-1.5 landscape:col-start-2 landscape:max-h-full landscape:content-start ${crowded ? 'landscape:row-start-1 landscape:row-end-3 landscape:mt-14' : 'landscape:row-start-2'}`}
    >
      {TRAY_GROUPS.map(group => (
        <div key={group.id} role="group" aria-label={group.title} className="flex flex-wrap items-center gap-1">
          <span className="w-full type-caption text-muted-foreground">{group.title}</span>
          {group.words.map(word => (
            <TileStripChoice key={word.id} value={word.id}>
              {({ disabled, onClick }) => (
                <Button size="sm" variant="outline" data-say={sayWord(word, tense)} disabled={disabled} onClick={onClick}>
                  <WordTileContent word={word} tense={tense} hints="mixed" defaultLook={defaultLook} compact={phone} />
                </Button>
              )}
            </TileStripChoice>
          ))}
        </div>
      ))}
    </div>
  )

  const renderGhost = (id: string) => <span className={GHOST_TILE}>{displayWord(wordById(id)!, tense)}</span>

  const trackClass = `${FLOATING} col-start-1 col-end-3 row-start-1 flex min-h-13 flex-wrap items-center justify-center gap-1 p-1 portrait:mt-14 ${crowded ? 'landscape:col-end-2 landscape:mt-14' : 'landscape:ms-66 landscape:me-32'}`

  return (
    <main
      className={`grid h-full min-h-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-2 ${request ? 'landscape:grid-cols-[minmax(0,1fr)_10.5rem] landscape:min-[900px]:grid-cols-[minmax(0,1fr)_13rem]' : 'landscape:grid-cols-[minmax(0,1fr)_minmax(11rem,16rem)]'}`}
    >
      <div
        className={`${FLOATING} z-10 col-start-1 col-end-3 row-start-2 max-w-xl self-start justify-self-center px-3 py-1 landscape:col-end-2 ${untouched || playing || finished ? '' : 'sr-only'}`}
      >
        {request && (
          <h2 className="sr-only">
            {number}. {request.title}
            {request.is_check ? ' (check)' : ''}
          </h2>
        )}
        <div className="flex flex-wrap items-center gap-1">
          <p role="status" className="type-body-sm">
            {playing ? pose.caption : statusText}
          </p>
          {(request || finished) && <SayAgain text={finished ? statusText : promptText} />}
        </div>
      </div>

      <div className="relative col-start-1 col-end-3 row-start-2 min-h-0 landscape:col-end-2 landscape:row-end-4">
        <TheatreStage3D
          label={sentence ? `Stage showing: ${sentence}` : 'Empty theatre stage'}
          pose={pose}
          metaByName={activePerf.metaByName}
          onFrame={onStageFrame}
          webgpuAvailable={webgpuAvailable}
        />
      </div>

      <section aria-label="Your sentence" className="contents">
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
            <div className="contents">
              <TileStripTrack<string, string>
                label="Words in order"
                className={trackClass}
                itemLabel={(id, k) => `Blank ${k + 1}, ${displayWord(wordById(id)!, tense)}`}
                itemSay={id => sayWord(wordById(id)!, tense)}
                itemClassName={() =>
                  hints === 'pictures'
                    ? phone
                      ? 'min-h-13 min-w-14 flex-col px-2 py-1'
                      : 'min-h-18 min-w-18 flex-col px-3 py-2 min-[900px]:min-w-24'
                    : ''
                }
                renderItem={id => (
                  <WordTileContent word={wordById(id)!} tense={tense} hints={hints} defaultLook={defaultLook} compact={phone} />
                )}
                blankLabel={k => `Blank ${k + 1}`}
                blankClassName={
                  hints === 'pictures'
                    ? phone
                      ? 'min-h-13 min-w-14'
                      : 'min-h-18 min-w-18 min-[900px]:min-h-24 min-[900px]:min-w-24'
                    : phone
                      ? 'min-h-10 min-w-12'
                      : 'min-h-12 min-w-16'
                }
                fixedSay={tok => sayWord(wordById(tok)!, tense)}
                fixedClassName="bg-muted/60"
                renderFixed={tok => (
                  <WordTileContent word={wordById(tok)!} tense={tense} hints={hints} defaultLook={defaultLook} compact={phone} />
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
            <div className="contents">
              <TileStripTrack<string>
                label="Words in order"
                className={trackClass}
                itemLabel={(id, i) => `Word ${i + 1}, ${displayWord(wordById(id)!, tense)}`}
                itemSay={id => sayWord(wordById(id)!, tense)}
                renderItem={id => (
                  <WordTileContent word={wordById(id)!} tense={tense} hints={hints} defaultLook={defaultLook} compact={phone} />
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
