import { Model } from '@ignifx/core'
import { fireEvent, render } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { installFakeSpeech, renderWithStrata } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { loadTheatreAssets } from '../../src/games/silly-theatre/assets'
import { SillyTheatreView } from '../../src/games/silly-theatre/SillyTheatreView'
import { clearWorldCatalogCache } from '../../src/games/world'
import { taxonomyConceptsError } from '../../src/mocks/handlers'
import { TAXONOMY_CONCEPT_FIXTURES, THEATRE_MODEL_META_FIXTURES } from '../../src/mocks/taxonomyFixtures'
import { REQUESTS } from '../../src/games/silly-theatre/requests'
import { TheatreStage3D } from '../../src/games/silly-theatre/TheatreStage3D'
import { openApp, act, screen, waitFor } from '../utils/render'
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

describe('SillyTheatre', () => {
  it('opens in 3D with closed curtain, narrates via shared Narration, loops without full stop, boos wrong answers, and plays Free Stage', async () => {
    const speech = installFakeSpeech()
    try {
      const { user } = openApp('/games/silly-theatre')
      expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, SLOW)).toBeInTheDocument()
      expect(await screen.findByText(/1\. Finish the sentence/, {}, SLOW)).toBeInTheDocument()
      await waitFor(() => expect(app).not.toBeNull(), SLOW)
      play(0.1)

      // Shared Narration speaks Request 1's prompt on show and SayAgain replays it.
      await waitFor(() => expect(speech.clips().length).toBeGreaterThanOrEqual(1), SLOW)
      await user.click(screen.getByRole('button', { name: new RegExp(`^Say: ${REQUESTS[0]!.ask.slice(0, 12)}`) }))
      expect(speech.clips().length).toBeGreaterThanOrEqual(2)

      // Toggle real-world facts on.
      await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
      expect(screen.getByRole('region', { name: 'Real-world facts' })).toBeInTheDocument()

      // Act 1 starts without a full stop: Go loops endlessly until Stop is pressed.
      await user.click(screen.getByRole('button', { name: 'Go' }))
      const stopBtn = await screen.findByRole('button', { name: 'Stop' })
      play(4.0)
      await user.click(stopBtn)
      expect(screen.getByRole('button', { name: 'Go again' })).toBeInTheDocument()

      // Add a full stop, replay, see applause + You did it!, and rewind.
      await user.click(screen.getByRole('button', { name: '.' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      play(4.0)
      expect(await screen.findByText(/You did it!/)).toBeInTheDocument()
      expect(screen.getByText('1 of 10 played')).toBeInTheDocument()

      const slider = screen.getByRole('slider', { name: 'Rewind' })
      expect(slider).toBeEnabled()
      fireEvent.change(slider, { target: { value: '1' } })

      // Pick, unpick, insert while picked, move, remove, and clear words.
      await user.click(screen.getByRole('button', { name: /Word 2, bear/ }))
      await user.click(screen.getByRole('button', { name: /Word 2, bear/ }))
      await user.click(screen.getByRole('button', { name: /Word 2, bear/ }))
      await user.click(screen.getByRole('button', { name: '!' }))
      await user.click(screen.getByRole('button', { name: 'Earlier' }))
      await user.click(screen.getByRole('button', { name: 'Later' }))
      await user.click(screen.getByRole('button', { name: 'Take off' }))
      await user.click(screen.getByRole('button', { name: 'Clear' }))

      // Move to Request 2 and submit a wrong finished sentence to trigger boo + thrown tomatoes.
      await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByText(/2\. Make the bear sad/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'happy' }))
      await user.click(screen.getByRole('button', { name: '.' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      play(4.5)
      expect(screen.getByRole('status')).toHaveTextContent(/Boo! Not quite/i)

      // Navigate Back, then all the way to Request 10 (check).
      await user.click(screen.getByRole('button', { name: 'Back' }))
      expect(await screen.findByText(/1\. Finish the sentence/, {}, SLOW)).toBeInTheDocument()
      for (let i = 0; i < 9; i += 1) await user.click(screen.getByRole('button', { name: 'Next' }))
      expect(screen.getByText(/\(check\)/)).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Weather' }))
      await user.click(screen.getByRole('button', { name: 'Weather' }))
      await user.selectOptions(screen.getByRole('combobox', { name: 'Backdrop' }), 'forest')
      await user.click(screen.getByRole('radio', { name: 'Before' }))
      await user.click(screen.getByRole('button', { name: 'duck' }))
      await user.click(screen.getByRole('button', { name: 'Sound' }))
      await user.click(screen.getByRole('button', { name: 'Go' })) // muted Go with non-empty tiles
      await user.click(screen.getByRole('button', { name: 'Sound' }))

      // Free stage: build a sentence with chair crash and play.
      await user.click(screen.getByRole('radio', { name: 'Free stage' }))
      expect(screen.getByRole('group', { name: 'Who' })).toBeInTheDocument()
      expect(screen.getByText(/Add an actor or prop/)).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: '.' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      await user.click(screen.getByRole('button', { name: 'Clear' }))
      await user.click(screen.getByRole('button', { name: 'elephant' }))
      await user.click(screen.getByRole('button', { name: 'sat' }))
      await user.click(screen.getByRole('button', { name: 'chair' }))
      await user.click(screen.getByRole('button', { name: '.' }))
      await user.click(screen.getByRole('button', { name: 'Go' }))
      play(4.5)
      await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/squashed/i))

      // Switch back to Requests mode and hide facts.
      await user.click(screen.getByRole('radio', { name: 'Requests' }))
      expect(screen.getByText(/10\. Final check: rainy day/)).toBeInTheDocument()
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
    await user.click(screen.getByRole('button', { name: 'Real-world facts' }))
    expect(await screen.findByText(/Live strata-taxonomy & strata-etch facts/)).toBeInTheDocument()
  })

  it('notes unavailable Etch metadata in Real-world facts when only Taxonomy responds', async () => {
    server.use(http.get('*/api/etch/v1/models/:name/meta', () => new HttpResponse(null, { status: 404 })))
    const { user } = openApp('/games/silly-theatre')
    expect(await screen.findByRole('heading', { level: 1, name: 'The Silly Theatre' }, SLOW)).toBeInTheDocument()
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
      <TheatreStage3D label="No GPU" pose={basePose} metaByName={THEATRE_MODEL_META_FIXTURES} backdrop="stage" webgpuAvailable={false} />,
    )
    fallbackView.rerender(
      <TheatreStage3D
        label="No GPU"
        pose={{ ...basePose, sepia: false }}
        metaByName={THEATRE_MODEL_META_FIXTURES}
        backdrop="park"
        webgpuAvailable={false}
      />,
    )
    fallbackView.unmount()

    const view = render(<TheatreStage3D label="Stage fallback" pose={basePose} metaByName={THEATRE_MODEL_META_FIXTURES} backdrop="stage" />)
    await waitFor(() => expect(app).not.toBeNull(), SLOW)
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
        return Promise.resolve(null as never)
      }
      if (stageCall >= 3 && url.includes('/models/bear/')) return Promise.resolve(null as never)
      return Promise.reject(new Error('missing'))
    }) as never)
    // Call 1: deferred stage promise, superseded by Call 2 (rejects -> buildFallbackStage).
    const rebuiltPose = {
      ...basePose,
      sepia: false,
      actors: [...basePose.actors, { ...baseActor, key: 'a4', concept: 'unknown', tint: null, attached: null, prop: null }],
    }
    view.rerender(<TheatreStage3D label="Stage fallback" pose={rebuiltPose} metaByName={THEATRE_MODEL_META_FIXTURES} backdrop="park" />)
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    const fallbackStagePose = {
      ...rebuiltPose,
      actors: [{ ...baseActor, key: 'a5', tint: null, attached: null, prop: null }],
    }
    view.rerender(
      <TheatreStage3D label="Stage fallback" pose={fallbackStagePose} metaByName={THEATRE_MODEL_META_FIXTURES} backdrop="stage" />,
    )
    resolveStaleStage()
    // Let Call 1 (stale onLoad) and Call 2 (rejected -> buildFallbackStage) settle before Call 3 clears the scene.
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })
    // Call 3: resolves cleanly and hides fallback curtain panels via onLoad, plus covers bound bone attachments.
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
    view.rerender(<TheatreStage3D label="Stage fallback" pose={boundPose} metaByName={THEATRE_MODEL_META_FIXTURES} backdrop="stage" />)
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
    expect(await screen.findByText(/1\. Finish the sentence/, {}, SLOW)).toBeInTheDocument()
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
      expect(await screen.findByText(/1\. Finish the sentence/, {}, SLOW)).toBeInTheDocument()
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
})
