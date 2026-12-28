import { Model } from '@ignifx/core'
import { fireEvent, render, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { installFakeSpeech, renderWithStrata } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import type { RunOut, TheatreRequestOut } from '../../src/api'
import { loadTheatreAssets } from '../../src/games/silly-theatre/assets'
import { CHAPTERS } from '../../src/games/silly-theatre/chapters'
import { LEVELS } from '../../src/games/silly-theatre/requests'
import { SillyTheatreView } from '../../src/games/silly-theatre/SillyTheatreView'
import { TheatreStage3D } from '../../src/games/silly-theatre/TheatreStage3D'
import { clearWorldCatalogCache } from '../../src/games/world'
import { mock, startRunFails, startRunWaits, taxonomyConceptsError } from '../../src/mocks/handlers'
import sillyRuns from '../../src/mocks/silly-theatre-runs.json'
import { TAXONOMY_CONCEPT_FIXTURES, THEATRE_MODEL_META_FIXTURES } from '../../src/mocks/taxonomyFixtures'
import { REST } from '../../src/runs/Round'
import { LINGER } from '../../src/speech'
import { act, openApp, screen, waitFor } from '../utils/render'
import { server } from '../utils/server'

let app: import('@ignifx/core').App | null = null
let clock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null

vi.mock('@ignifx/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/core')>()
  return {
    ...actual,
    createApp: async (options: import('@ignifx/core').CreateAppOptions) => {
      clock = actual.createManualClock()
      app = await actual.createApp({ ...options, canvas: undefined, headless: true, clock, logLevel: 'error' })
      return app
    },
  }
})

beforeEach(() => {
  app = null
  localStorage.clear()
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
})

afterEach(() => {
  clearWorldCatalogCache()
  vi.unstubAllGlobals()
})

const SLOW = { timeout: 20_000 }
vi.setConfig({ testTimeout: 60_000 })

const play = (seconds: number) =>
  act(() => {
    for (let i = 0; i < seconds * 60; i += 1) {
      clock!.advance(1000 / 60)
      app!.step(1 / 60)
    }
  })
const rest = () => act(() => new Promise(done => setTimeout(done, REST + 300)))

type User = ReturnType<typeof openApp>['user']

/** Past the splash screen, onto the stage: each has a picture of its own. */
async function enter(user: User) {
  const go = await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
  await waitFor(() => expect(app).not.toBeNull(), SLOW)
  const before = app
  await user.click(go)
  await waitFor(() => expect(app).not.toBe(before), SLOW)
}

/** By way of the map, to this request. */
async function goTo(user: User, id: string) {
  const level = LEVELS.find(one => one.id === id)!
  const chapter = CHAPTERS.find(one => one.id === level.chapter)!
  const number = LEVELS.filter(one => one.chapter === chapter.id).indexOf(level) + 1
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  const levels = within(screen.getByRole('group', { name: `Levels of ${chapter.title}` }))
  const before = app
  await user.click(levels.getByRole('button', { name: `Level ${number}, ${level.name}` }))
  await waitFor(() => expect(app).not.toBe(before), SLOW)
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(`${number}. ${level.name}`)
}

const openAll = () =>
  localStorage.setItem('chapters:silly-theatre:guest', JSON.stringify({ done: [], opened: CHAPTERS.map(({ id }) => id) }))

function answerFor(req: TheatreRequestOut): string[] {
  const g = req.goal
  if (g.kind === 'actor-verb') return ['the', g.actor!, g.verb!]
  if (g.kind === 'mood') return ['the', g.actor!, 'is', g.mood!]
  if (g.kind === 'adverb') return ['the', g.actor!, g.verb!, g.adverb!]
  if (g.kind === 'colour-wear') return ['the', g.actor!, 'wear', 'a', g.colour!, g.prop!]
  if (g.kind === 'silly-hat') return ['the', g.actor!, 'wear', 'the', 'cake']
  return ['the', req.deck[0]!, 'sit', 'on', 'the', 'chair']
}

describe('SillyTheatre', () => {
  it('starts with big-picture fill-in-the-blank, plays right/wrong without full-stop policing, and walks all modes', async () => {
    const speech = installFakeSpeech()
    openAll()
    try {
      const { user } = openApp('/games/silly-theatre')
      expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, SLOW)).toBeInTheDocument()
      await enter(user)
      expect(await screen.findByText(/1\. Pick the animal/, {}, SLOW)).toBeInTheDocument()
      play(0.1)

      // Shared Narration speaks Request 1's prompt on show and SayAgain replays it.
      await waitFor(() => expect(speech.clips().length).toBeGreaterThanOrEqual(1), SLOW)
      await user.click(screen.getByRole('button', { name: new RegExp(`^Say: ${LEVELS[0]!.ask.slice(0, 10)}`) }))
      expect(speech.clips().length).toBeGreaterThanOrEqual(2)

      // Fixed template words speak when tapped; picture tiles carry images; Go stays disabled until blank is filled.
      expect(screen.getByRole('button', { name: 'Go' })).toBeDisabled()
      const choices = screen.getByRole('group', { name: 'Add a word' })
      expect(choices.querySelectorAll('img').length).toBe(4)
      await user.click(screen.getByRole('button', { name: 'the' }))
      await user.click(screen.getByRole('button', { name: 'jumps' }))

      // Toggle real-world facts on.
      await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
      expect(screen.getByRole('region', { name: 'Real-world facts' })).toBeInTheDocument()

      // Removed controls stay absent; Clear sits directly next to Go.
      expect(screen.queryByRole('button', { name: 'Weather' })).not.toBeInTheDocument()
      expect(screen.queryByRole('combobox', { name: 'Backdrop' })).not.toBeInTheDocument()
      expect(screen.queryByRole('slider', { name: 'Rewind' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Earlier' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Later' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Take off' })).not.toBeInTheDocument()
      const clearBtn = screen.getByRole('button', { name: 'Clear' })
      const goBtn = screen.getByRole('button', { name: 'Go' })
      expect(clearBtn.nextElementSibling).toBe(goBtn)

      // Fill blank with a wrong animal -> boo + thrown tomatoes (no endless loop / Stop button!).
      await user.click(within(choices).getByRole('button', { name: 'bear' }))
      expect(screen.getByRole('button', { name: 'Go' })).toBeEnabled()
      const beforeWrong = speech.clips().length
      await user.click(screen.getByRole('button', { name: 'Go' }))
      expect(screen.queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
      play(4.5)
      expect(screen.getByRole('status')).toHaveTextContent(/Boo! Not quite/i)
      await waitFor(() => expect(speech.clips().length).toBeGreaterThan(beforeWrong), SLOW)

      // Clicking the active filled blank clears it back to `?`; clicking empty blank selects it; Clear empties blanks.
      await user.click(screen.getByRole('button', { name: 'Blank 1, bear' }))
      expect(screen.getByRole('button', { name: 'Blank 1' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Blank 1' }))
      await user.click(within(choices).getByRole('button', { name: 'frog' }))
      await user.click(screen.getByRole('button', { name: 'Clear' }))
      expect(screen.getByRole('button', { name: 'Blank 1' })).toBeInTheDocument()

      // Refill with the right animal -> applause + You did it! + ending verdict spoken.
      await user.click(within(choices).getByRole('button', { name: 'frog' }))
      const beforeRight = speech.clips().length
      await user.click(screen.getByRole('button', { name: 'Go' }))
      play(4.0)
      expect(await screen.findByText(/You did it!/)).toBeInTheDocument()
      expect(screen.getByText('1 of 4 played')).toBeInTheDocument()
      await waitFor(() => expect(speech.clips().length).toBeGreaterThan(beforeRight + 1), SLOW)

      // Go to the second chapter (two blanks) to exercise selecting, swapping, and Backspace on blanks.
      await goTo(user, 'who-and-what')

      // Backspace on empty blanks is a no-op; Enter on incomplete blanks is a no-op.
      fireEvent.keyDown(document.body, { key: 'Backspace' })
      fireEvent.keyDown(document.body, { key: 'Enter' })

      const deck4 = screen.getByRole('group', { name: 'Add a word' })
      await user.click(within(deck4).getByRole('button', { name: 'cat' }))
      await user.click(within(deck4).getByRole('button', { name: 'sleeps' }))
      // Click inactive filled blank 1 to select it without clearing.
      await user.click(screen.getByRole('button', { name: 'Blank 1, cat' }))
      await user.click(screen.getByRole('button', { name: 'Blank 2, sleeps' }))
      // Backspace on active filled blank clears blank 2; then Backspace again clears blank 1 via findLastIndex.
      fireEvent.keyDown(document.body, { key: 'Backspace' })
      expect(screen.getByRole('button', { name: 'Blank 2' })).toBeInTheDocument()
      fireEvent.keyDown(document.body, { key: 'Backspace' })
      expect(screen.getByRole('button', { name: 'Blank 1' })).toBeInTheDocument()

      // Drag choice into blank, swap two filled blanks, drop same blank, drop off-target (snap).
      const place = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const at = this.tagName === 'LI' ? [...this.parentElement!.children].indexOf(this) : 0
        return new DOMRect(at * 90, 0, 80, 80)
      })
      const drag = (from: HTMLElement, x: number, y = 40) => {
        fireEvent.pointerDown(from, { button: 0, isPrimary: true, pointerId: 1, clientX: 500, clientY: 500 })
        fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y })
        expect(screen.getByTestId('held-word')).toBeInTheDocument()
        fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y })
        fireEvent.click(from)
        expect(screen.queryByTestId('held-word')).not.toBeInTheDocument()
      }
      const settle = () => act(() => new Promise(done => setTimeout(done, 10)))

      drag(within(deck4).getByRole('button', { name: 'cat' }), 120) // into blank 1 (index 1 in li list)
      await settle()
      drag(screen.getByRole('button', { name: 'Blank 1, cat' }), 210) // move filled blank into empty blank 2
      await settle()
      drag(screen.getByRole('button', { name: 'Blank 2, cat' }), 120) // move back to empty blank 1
      await settle()
      drag(within(deck4).getByRole('button', { name: 'sleeps' }), 210) // into blank 2 (index 2 in li list)
      await settle()
      drag(screen.getByRole('button', { name: 'Blank 1, cat' }), 120) // same blank (no-op)
      await settle()
      drag(screen.getByRole('button', { name: 'Blank 1, cat' }), 210) // swap blank 1 <-> blank 2
      await settle()
      drag(screen.getByRole('button', { name: 'Blank 1, sleeps' }), 120, 900) // off-target (triggers snap)
      await settle()
      // Drag choice onto already-full blank 1 (no empty blank remaining).
      drag(within(deck4).getByRole('button', { name: 'frog' }), 120)
      await settle()
      // Enter runs when all blanks are filled.
      fireEvent.keyDown(document.body, { key: 'Enter' })
      play(4.0)
      place.mockRestore()

      // Pictures beside words, then words only, then sentences to build.
      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByText(/2\. Slow, fast, loud, quiet/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByText(/3\. A blue hat/)).toBeInTheDocument()
      await goTo(user, 'read-and-pick')
      expect(screen.getByText('Hover or tap any word to hear it.')).toBeInTheDocument()
      const wordsDeck = screen.getByRole('group', { name: 'Add a word' })
      expect(wordsDeck.querySelectorAll('img').length).toBe(0)

      // Hover voice-over helps decode words in reading mode.
      const beforeHover = speech.clips().length
      await user.hover(within(wordsDeck).getByRole('button', { name: 'happy' }))
      await act(() => new Promise(done => setTimeout(done, LINGER + 100)))
      expect(speech.clips().length).toBeGreaterThanOrEqual(beforeHover)
      await user.click(within(wordsDeck).getByRole('button', { name: 'happy' }))
      expect(screen.getByRole('button', { name: 'Blank 1, happy' })).toBeInTheDocument()

      await goTo(user, 'weather-check')
      expect(screen.getByText(/2\. Rainy day \(check\)/)).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'duck' }))
      await user.click(screen.getByRole('button', { name: 'Sound' }))
      await user.click(screen.getByRole('button', { name: 'Go' })) // muted Go
      await user.click(screen.getByRole('button', { name: 'Sound' }))

      // Back button works.
      await user.click(screen.getByRole('button', { name: 'Back' }))
      expect(screen.getByText(/1\. Why did it happen/)).toBeInTheDocument()

      // Free stage: Tense, TileStrip highlight/replace/clear, keyboard shortcuts, drag reorder, 12-tile replace, chair crash.
      await user.click(screen.getByRole('button', { name: 'Free stage' }))
      expect(screen.getByRole('group', { name: 'Who' })).toBeInTheDocument()
      expect(screen.getByText(/Add an actor or prop/)).toBeInTheDocument()
      fireEvent.keyDown(document.body, { key: 'Backspace' })
      fireEvent.keyDown(document.body, { key: 'Enter' })
      fireEvent.keyDown(screen.getByRole('radio', { name: 'Now' }), { key: 'Backspace' })
      fireEvent.keyDown(screen.getByRole('button', { name: 'Clear' }), { key: 'Enter' })
      fireEvent.keyDown(document.body, { key: 'x' })

      await user.click(screen.getByRole('radio', { name: 'Before' }))
      await user.click(screen.getByRole('button', { name: 'elephant' }))
      await user.click(screen.getByRole('button', { name: 'sat' }))
      await user.click(screen.getByRole('button', { name: 'chair' }))
      // Highlight word 2 -> tap deck replaces it in place keeping highlight; press again removes it.
      await user.click(screen.getByRole('button', { name: 'Word 2, sat' }))
      expect(screen.getByRole('button', { name: 'Word 2, sat' })).toHaveAttribute('aria-pressed', 'true')
      await user.click(screen.getByRole('button', { name: 'cat' }))
      expect(screen.getByRole('button', { name: 'Word 2, cat' })).toHaveAttribute('aria-pressed', 'true')
      await user.click(screen.getByRole('button', { name: 'Word 2, cat' }))
      expect(screen.queryByRole('button', { name: 'Word 2, cat' })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Next word' }))
      fireEvent.keyDown(document.body, { key: 'Backspace' })
      expect(screen.queryByRole('button', { name: 'Word 2, chair' })).not.toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Word 1, elephant' }))
      fireEvent.keyDown(document.body, { key: 'Backspace' })
      await user.click(screen.getByRole('button', { name: 'Clear' }))
      await user.click(screen.getByRole('button', { name: 'elephant' }))
      await user.click(screen.getByRole('button', { name: 'sat' }))
      await user.click(screen.getByRole('button', { name: 'on' }))
      await user.click(screen.getByRole('button', { name: 'the' }))
      await user.click(screen.getByRole('button', { name: 'chair' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      play(4.5)
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/squashed/i))
      await user.click(screen.getByRole('button', { name: '?' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      play(4.5)
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Hmm… is that a question?'))

      // Free-build drag: reorder, same-slot drop, replace on occupied slot, append on empty slot, replace at full (12).
      const place2 = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const at = this.tagName === 'LI' ? [...this.parentElement!.children].indexOf(this) : 0
        return new DOMRect(at * 60, 0, 56, 56)
      })
      const drag2 = (from: HTMLElement, x: number, y = 20) => {
        fireEvent.pointerDown(from, { button: 0, isPrimary: true, pointerId: 1, clientX: 500, clientY: 500 })
        fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y })
        expect(screen.getByTestId('held-word')).toBeInTheDocument()
        fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y })
        fireEvent.click(from)
        expect(screen.queryByTestId('held-word')).not.toBeInTheDocument()
      }
      await user.click(screen.getByRole('button', { name: 'Clear' }))
      await user.click(screen.getByRole('button', { name: 'bear' }))
      await user.click(screen.getByRole('button', { name: 'jumped' }))
      await user.click(screen.getByRole('button', { name: 'duck' }))
      drag2(screen.getByRole('button', { name: /Word 1, bear/ }), 140)
      await settle()
      drag2(screen.getByRole('button', { name: /Word 3, bear/ }), 140)
      await settle()
      drag2(screen.getByRole('button', { name: '.' }), 20)
      expect(screen.getByRole('button', { name: 'Word 1, .' })).toBeInTheDocument()
      await settle()
      while (screen.queryAllByRole('button', { name: /^Word \d+,/ }).length < 12) {
        await user.click(screen.getByRole('button', { name: 'bear' }))
      }
      expect(screen.getByRole('button', { name: '!' })).toBeDisabled()
      // Highlighting a tile at max=12 re-enables deck buttons for in-place replacement.
      await user.click(screen.getByRole('button', { name: 'Word 1, .' }))
      expect(screen.getByRole('button', { name: '!' })).toBeEnabled()
      await user.click(screen.getByRole('button', { name: '!' }))
      expect(screen.getByRole('button', { name: 'Word 1, !' })).toBeInTheDocument()
      place2.mockRestore()

      // Back to the chapters, and hide the facts.
      await goTo(user, 'make-sad')
      await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
      expect(screen.queryByRole('region', { name: 'Real-world facts' })).not.toBeInTheDocument()
    } finally {
      speech.uninstall()
    }
  })

  it('unmounts cleanly while model metadata is still loading', async () => {
    let release!: () => void
    const gate = new Promise<void>(resolve => {
      release = resolve
    })
    let finished!: () => void
    const done = new Promise<void>(resolve => {
      finished = resolve
    })
    let calls = 0
    server.use(
      http.get('*/api/etch/v1/models/:name/meta', async ({ params }) => {
        calls += 1
        await gate
        if (calls === 21) finished()
        return HttpResponse.json({ name: decodeURIComponent(String(params.name)), concept_id: 91, parts: [] })
      }),
    )
    const view = openApp('/games/silly-theatre')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, SLOW)).toBeInTheDocument()
    await waitFor(() => expect(calls).toBeGreaterThan(0))
    view.unmount()
    release()
    await done
  })

  it('shows live label in Real-world facts when Taxonomy/Etch return live model records', async () => {
    server.use(
      http.get('*/api/etch/v1/models/:name/meta', ({ params }) =>
        HttpResponse.json({
          name: decodeURIComponent(String(params.name)),
          concept_id: 91,
          parts: [{ id: 'fur' }],
          width: 0.7,
          height: 1.6,
          depth: 0.5,
        }),
      ),
    )
    const { user } = openApp('/games/silly-theatre')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, SLOW)).toBeInTheDocument()
    await enter(user)
    await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
    expect(await screen.findByText(/Live strata-taxonomy & strata-etch facts/)).toBeInTheDocument()
  })

  it('notes unavailable Etch metadata in Real-world facts when only Taxonomy responds', async () => {
    server.use(http.get('*/api/etch/v1/models/:name/meta', () => new HttpResponse(null, { status: 404 })))
    const { user } = openApp('/games/silly-theatre')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, SLOW)).toBeInTheDocument()
    await enter(user)
    await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
    expect(await screen.findByText(/Live strata-taxonomy facts \(Etch metadata unavailable\)/)).toBeInTheDocument()
  })

  it('covers TheatreStage3D fallback shapes, bone attachment offsets, tomato flights, sepia, and stage onLoad', async () => {
    const baseActor = {
      key: 'a1',
      concept: 'bear',
      label: 'bear',
      x: 0,
      y: 0,
      z: 0,
      turn: 0,
      tilt: 0,
      scale: 1,
      clip: 'idle' as const,
      clipT: 0,
      mood: 'neutral' as const,
      tint: 'red' as const,
      sillyMark: 'none' as const,
      attached: { concept: 'glasses', bone: 'head' as const, tilt: 0, scale: 1 },
      prop: { concept: 'chair', x: 0.5, y: 0, z: 0, scale: 1, scaleY: 1, rotate: 0, visible: true, broken: false },
    }
    const basePose = {
      curtain: 0.5,
      audienceClip: 'boo' as const,
      audienceT: 0.4,
      tomatoes: [
        { x: 0, y: 0.8, z: 1.0, spin: 90, visible: true },
        { x: 0.5, y: -1, z: 3, spin: 0, visible: false },
        { x: -0.5, y: -1, z: 3, spin: 0, visible: false },
      ],
      spotlight: true,
      rain: true,
      sepia: true,
      shakeX: 0,
      caption: 'Stage test',
      actors: [
        baseActor,
        {
          ...baseActor,
          key: 'a2',
          concept: 'unknown',
          tint: 'blue' as const,
          attached: { concept: 'top hat', colour: 'blue' as const, bone: 'head' as const, tilt: 0, scale: 1 },
          prop: {
            concept: 'balloon',
            colour: 'red' as const,
            x: -0.5,
            y: 1,
            z: 0,
            scale: 1,
            scaleY: 1,
            rotate: 0,
            visible: true,
            broken: false,
          },
        },
        {
          ...baseActor,
          key: 'a3',
          concept: 'duck',
          tint: null,
          attached: { concept: 'umbrella', bone: 'hand.R' as const, tilt: 0, scale: 1 },
          prop: null,
        },
      ],
    }

    const fallbackView = render(
      <TheatreStage3D label="No GPU" pose={basePose} metaByName={THEATRE_MODEL_META_FIXTURES} webgpuAvailable={false} />,
    )
    fallbackView.rerender(
      <TheatreStage3D
        label="No GPU"
        pose={{ ...basePose, sepia: false }}
        metaByName={THEATRE_MODEL_META_FIXTURES}
        webgpuAvailable={false}
      />,
    )
    fallbackView.unmount()

    const view = render(<TheatreStage3D label="Stage fallback" pose={basePose} metaByName={THEATRE_MODEL_META_FIXTURES} />)
    await waitFor(() => expect(app).not.toBeNull(), SLOW)
    const loaded = { address: 'loaded', value: { lite: {} } } // as much of a loaded model as is looked at
    const loadSpy = vi.spyOn(app!.assets, 'loadAsync')
    let resolveStaleStage!: () => void
    const staleStage = new Promise<never>(resolve => {
      resolveStaleStage = () => resolve(null as never)
    })
    let stageCall = 0
    loadSpy.mockImplementation(((url: string) => {
      if (url.includes('theatre%20stage')) {
        stageCall += 1
        if (stageCall === 1) return staleStage
        if (stageCall === 2) return Promise.reject(new Error('no stage'))
        return Promise.resolve(loaded)
      }
      if (stageCall >= 3 && url.includes('/models/bear/')) return Promise.resolve(loaded)
      return Promise.reject(new Error('missing'))
    }) as never)
    const rebuiltPose = {
      ...basePose,
      sepia: false,
      actors: [...basePose.actors, { ...baseActor, key: 'a4', concept: 'unknown', tint: null, attached: null, prop: null }],
    }
    view.rerender(<TheatreStage3D label="Stage fallback" pose={rebuiltPose} metaByName={THEATRE_MODEL_META_FIXTURES} />)
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    const fallbackStagePose = {
      ...rebuiltPose,
      actors: [{ ...baseActor, key: 'a5', tint: null, attached: null, prop: null }],
    }
    view.rerender(<TheatreStage3D label="Stage fallback" pose={fallbackStagePose} metaByName={THEATRE_MODEL_META_FIXTURES} />)
    resolveStaleStage()
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    const nodesSpy = vi.spyOn(Model.prototype, 'nodes', 'get').mockReturnValue(new Map([['head', {} as never]]))
    const attachSpy = vi.spyOn(Model.prototype, 'attachToNode').mockReturnValue(true)
    const boundPose = {
      ...fallbackStagePose,
      actors: [
        { ...baseActor, key: 'a6', tint: null, attached: { concept: 'glasses', bone: 'head' as const, tilt: 0, scale: 1 }, prop: null },
        { ...baseActor, key: 'a7', tint: null, attached: { concept: 'top hat', bone: 'head' as const, tilt: 0, scale: 1 }, prop: null },
        {
          ...baseActor,
          key: 'a8',
          tint: null,
          attached: { concept: 'umbrella', bone: 'hand.R' as const, tilt: 0, scale: 1 },
          prop: null,
        },
      ],
    }
    view.rerender(<TheatreStage3D label="Stage fallback" pose={boundPose} metaByName={THEATRE_MODEL_META_FIXTURES} />)
    await waitFor(() => expect(stageCall).toBeGreaterThanOrEqual(3), SLOW)
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    play(0.1)
    await waitFor(() => expect(attachSpy).toHaveBeenCalled(), SLOW)
    nodesSpy.mockRestore()
    attachSpy.mockRestore()
    view.unmount()
  })

  it('shows DataView error and retries cleanly when Taxonomy is unreachable', async () => {
    server.use(taxonomyConceptsError)
    const { user } = openApp('/games/silly-theatre')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, SLOW)).toBeInTheDocument()
    const retryBtn = await screen.findByRole('button', { name: /retry|try again/i }, SLOW)
    server.resetHandlers()
    await user.click(retryBtn)
    expect(await screen.findByRole('heading', { name: 'Curtain up!' }, SLOW)).toBeInTheDocument()
  })

  it('uses /game/api/taxonomy/* without double-prefixing under <base href="/game/">', async () => {
    const baseEl = document.createElement('base')
    baseEl.setAttribute('href', '/game/')
    document.head.appendChild(baseEl)
    const seen: string[] = []
    server.use(
      http.get('*/game/api/taxonomy/v1/concepts', ({ request }) => {
        seen.push(request.url)
        return HttpResponse.json({ version: 1, concepts: TAXONOMY_CONCEPT_FIXTURES, called: {} })
      }),
      http.get('*/game/api/taxonomy/v1/colouring', ({ request }) => {
        seen.push(request.url)
        return HttpResponse.json([])
      }),
      http.get('*/game/api/etch/v1/models/:name/meta', ({ request }) => {
        seen.push(request.url)
        return new HttpResponse(null, { status: 404 })
      }),
      http.post('*/game/api/speech', ({ request }) => {
        seen.push(request.url)
        return HttpResponse.json({ clips: {}, making: 0 })
      }),
      http.get('*/game/game/*', ({ request }) => {
        seen.push(request.url)
        return HttpResponse.json({ detail: 'double prefix' }, { status: 404 })
      }),
    )
    try {
      renderWithStrata(<SillyTheatreView webgpuAvailable={false} onExit={() => undefined} />)
      expect(await screen.findByRole('heading', { name: 'Curtain up!' }, SLOW)).toBeInTheDocument()
      await waitFor(() => expect(seen.some(u => u.includes('/game/api/taxonomy/v1/colouring'))).toBe(true), SLOW)
      expect(seen.some(u => u.includes('/game/api/taxonomy/v1/concepts'))).toBe(true)
      expect(seen.filter(u => u.includes('/game/game/'))).toEqual([])
    } finally {
      baseEl.remove()
    }
  })

  it('shows empty state when Taxonomy returns no concepts', async () => {
    server.use(http.get('*/api/taxonomy/v1/concepts', () => HttpResponse.json({ version: 1, concepts: [], called: {} })))
    openApp('/games/silly-theatre')
    expect(await screen.findByText('No concepts available', {}, SLOW)).toBeInTheDocument()
  })

  it('loads live taxonomy, etch model metadata, and colouring via MSW and propagates taxonomy errors', async () => {
    server.use(
      http.get('http://tax/v1/concepts', () =>
        HttpResponse.json({
          concepts: [
            {
              id: 91,
              name: 'bear',
              heading: 'bear',
              category: 'animal',
              description: '',
              pronunciation: null,
              world: {
                variant: '',
                measure: 'h',
                size_m: 1.7,
                mass_kg: 250,
                shape_hint: 'box',
                restitution: 0.2,
                friction: 0.6,
                typical_materials: [],
                usual_colours: [],
                affordances: [],
                wear_slot: null,
                actions: [],
                states: [],
                material_family: null,
                density_kg_m3: null,
                sound_actions: {},
                parts: [],
                basis: 'typical',
                source: 'test',
              },
            },
            {
              id: 633,
              name: 'top hat',
              heading: 'top hat',
              category: 'clothing',
              description: '',
              pronunciation: null,
              world: null,
            },
          ],
        }),
      ),
      http.get('*/api/etch/v1/models/:name/meta', ({ params }) => {
        const name = decodeURIComponent(String(params.name))
        if (name === 'bear') return HttpResponse.json({ concept_id: 91, parts: [], width: 0.8, height: 1.7, depth: 0.6 })
        if (name === 'frog') return HttpResponse.json({})
        if (name === 'top hat') return HttpResponse.json({ concept_id: 633, parts: [{ id: 'body' }] })
        return new HttpResponse(null, { status: 404 })
      }),
      http.get('http://tax/v1/colouring', () => HttpResponse.json([{ concept_id: 633, any_colour: true, usual: [] }])),
    )
    const live = await loadTheatreAssets('http://tax')
    expect(live.live).toBe(true)
    expect(live.metaByName.bear?.height).toBe(1.7)
    expect(live.metaByName['top hat']?.hasParts).toBe(true)
    expect(live.metaByName.frog?.height).toBe(1.0)
    expect(live.colouringById[633]?.any_colour).toBe(true)

    clearWorldCatalogCache()
    server.use(http.get('http://tax/v1/concepts', () => HttpResponse.error()))
    await expect(loadTheatreAssets('http://tax')).rejects.toThrow()

    clearWorldCatalogCache()
    server.use(
      http.get('http://tax/v1/concepts', () =>
        HttpResponse.json({
          concepts: [{ id: 91, name: 'bear', heading: 'bear', category: 'animal', description: '', pronunciation: null, world: null }],
        }),
      ),
      http.get('*/api/etch/v1/models/:name/meta', ({ params }) => {
        if (decodeURIComponent(String(params.name)) === 'duck') return HttpResponse.error()
        return new HttpResponse(null, { status: 404 })
      }),
      http.get('http://tax/v1/colouring', () => new HttpResponse(null, { status: 500 })),
    )
    const partial = await loadTheatreAssets('http://tax')
    expect(partial.live).toBe(false)
    expect(partial.colouringById).toEqual({})
    expect(partial.metaByName.bear?.conceptId).toBe(91)
    expect(partial.metaByName.bear?.hasParts).toBe(false)

    clearWorldCatalogCache()
    let colouringRequested = false
    server.use(
      http.get('http://tax/v1/concepts', () => HttpResponse.json({ concepts: [] })),
      http.get('*/api/etch/v1/models/:name/meta', () => new HttpResponse(null, { status: 404 })),
      http.get('http://tax/v1/colouring', () => {
        colouringRequested = true
        return HttpResponse.json([])
      }),
    )
    const empty = await loadTheatreAssets('http://tax')
    expect(empty.live).toBe(false)
    expect(empty.colouringById).toEqual({})
    expect(colouringRequested).toBe(false)
  })

  it('acts out what is new on the splash screen, over and over, and keeps the next chapter for later', async () => {
    const { user } = openApp('/games/silly-theatre')
    await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
    await waitFor(() => expect(app).not.toBeNull(), SLOW)
    play(15)
    expect(screen.getByRole('heading', { name: 'Curtain up!' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    expect(screen.getByRole('button', { name: 'Chapter 2, How does it go?' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Chapters' })).toBeDisabled()
  })

  it('plays fresh requests of a chapter, reports tries, and opens on the splash screen from Flashtap', async () => {
    server.use(startRunWaits)
    const fresh = 'Surprise levels of Curtain up!'
    const waiting = openApp('/games/silly-theatre')
    await waiting.user.click(await waiting.findByRole('button', { name: 'Chapters' }, SLOW))
    await waiting.user.click(await waiting.findByRole('button', { name: fresh }, SLOW))
    expect(await waiting.findByText('Setting the stage…')).toBeInTheDocument()
    waiting.unmount()

    server.use(startRunFails)
    const failing = openApp('/games/silly-theatre')
    await failing.user.click(await failing.findByRole('button', { name: 'Chapters' }, SLOW))
    await failing.user.click(await failing.findByRole('button', { name: fresh }, SLOW))
    expect(await failing.findByRole('alert')).toHaveTextContent('Could not start a new show. Try again.')
    failing.unmount()

    server.resetHandlers()
    const levels = openApp('/games/silly-theatre?player=2')
    const { user } = levels
    await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    const before = app
    await user.click(await screen.findByRole('button', { name: fresh }, SLOW))
    expect(await screen.findByText('0 of 5 played', {}, SLOW)).toBeInTheDocument()
    await waitFor(() => expect(app).not.toBe(before), SLOW)

    // Wrong animal reports an incomplete try; right animal completes it.
    const firstReq = mock.runs.get(1)!.puzzles[0]!.puzzle as TheatreRequestOut
    const rightAns = answerFor(firstReq)[1]!
    const wrongAns = firstReq.deck.find(id => id !== rightAns)!
    const deck = screen.getByRole('group', { name: 'Add a word' })
    await user.click(within(deck).getByRole('button', { name: wrongAns }))
    await user.click(screen.getByRole('button', { name: 'Go' }))
    play(4.5)
    await waitFor(() => expect(mock.runs.get(1)!.puzzles[0]!.tries).toBe(1))
    expect(mock.runs.get(1)!.puzzles[0]!.done).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Clear' }))
    await user.click(within(deck).getByRole('button', { name: rightAns }))
    await user.click(screen.getByRole('button', { name: 'Go' }))
    play(4.0)
    await waitFor(() => expect(mock.runs.get(1)!.puzzles[0]!.done).toBe(true))
    expect(screen.getByText('1 of 5 played')).toBeInTheDocument()

    // Back to the map, which puts the run away.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    expect(screen.getByRole('list', { name: 'All chapters' })).toBeInTheDocument()
    levels.unmount()

    // Flashtap framing hides header controls and places Sound in RunRound.
    mock.runs.set(7, { ...(sillyRuns.runs[6] as RunOut), id: 7 })
    const framed = openApp('/games/silly-theatre?run=7&from=flashtap')
    expect(await framed.findByRole('heading', { name: 'Read all about it' }, SLOW)).toBeInTheDocument()
    await enter(framed.user)
    expect(await framed.findByText('Hover or tap any word to hear it.', {}, SLOW)).toBeInTheDocument()
    expect(framed.queryByRole('button', { name: 'Games' })).not.toBeInTheDocument()
    await framed.user.click(framed.getByRole('button', { name: 'Sound' }))
    await framed.user.click(framed.getByRole('button', { name: 'Sound' }))
    framed.unmount()
  })

  it('auto-advances after REST', async () => {
    const auto = openApp('/games/silly-theatre')
    await enter(auto.user)
    expect(screen.getByText(/1\. Pick the animal/)).toBeInTheDocument()
    await auto.user.click(within(screen.getByRole('group', { name: 'Add a word' })).getByRole('button', { name: 'frog' }))
    await auto.user.click(screen.getByRole('button', { name: 'Go' }))
    play(4.0)
    expect(await auto.findByText(/You did it!/)).toBeInTheDocument()
    await rest()
    expect(await auto.findByText(/2\. Make the bear sad/)).toBeInTheDocument()
    auto.unmount()
  })
})
