import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderWithStrata } from 'strata-react/testing'
import { Playground3DView } from '../../src/games/playground-3d/Playground3DView'
import { clearWorldCatalogCache } from '../../src/games/world'
import { taxonomyConceptsError } from '../../src/mocks/handlers'
import { TAXONOMY_CONCEPT_FIXTURES } from '../../src/mocks/taxonomyFixtures'
import { openApp } from '../utils/render'
import { server } from '../utils/server'

function loadHavokWasm(): ArrayBuffer {
  const req = createRequire(import.meta.url)
  const bytes = readFileSync(req.resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm'))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

let lastApp: import('@ignifx/core').App | null = null
let lastClock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null

vi.mock('@ignifx/physics', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/physics')>()
  return {
    ...actual,
    physics: (opts?: Record<string, unknown>) => actual.physics({ wasmBinary: loadHavokWasm(), ...opts }),
  }
})

vi.mock('@ignifx/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/core')>()
  return {
    ...actual,
    createApp: async (opts: import('@ignifx/core').CreateAppOptions) => {
      lastClock = actual.createManualClock()
      lastApp = await actual.createApp({
        ...opts,
        canvas: undefined,
        headless: true,
        clock: lastClock,
        logLevel: 'error',
      })
      return lastApp
    },
  }
})

afterEach(() => {
  lastApp = null
  lastClock = null
  clearWorldCatalogCache()
  vi.unstubAllGlobals()
})

describe('Playground3DView', () => {
  it('renders WebGPU fallback, inspector toggle, drawer controls, search, category filter, and presets', async () => {
    const user = userEvent.setup()
    renderWithStrata(<Playground3DView initialMode="real" initialPack="animals" webgpuAvailable={false} onExit={() => undefined} />)
    expect(screen.getByText('This browser cannot run WebGPU games')).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'World inspector' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hide inspector' }))
    expect(screen.queryByRole('complementary', { name: 'World inspector' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Inspector' }))

    await user.click(screen.getByRole('button', { name: 'Sound' }))
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'false')

    await screen.findByRole('button', { name: 'apple' })
    await user.type(screen.getByRole('textbox', { name: 'Search concepts' }), 'zzzzz')
    expect(screen.getByText('No matching things')).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Search concepts' }))
    await user.type(screen.getByRole('textbox', { name: 'Search concepts' }), 'apple')
    expect(screen.getByRole('button', { name: 'apple' })).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Search concepts' }))
    await user.click(within(screen.getByRole('radiogroup', { name: 'Category' })).getByRole('radio', { name: 'Animals' }))
    await user.click(screen.getByRole('button', { name: 'cow' }))
    await user.click(screen.getByRole('radio', { name: 'Toybox' }))
    await user.click(screen.getByRole('radio', { name: 'Moon' }))
    await user.click(screen.getByRole('radio', { name: 'Side' }))
    await user.click(screen.getByRole('radio', { name: 'Top' }))
    await user.click(screen.getByRole('radio', { name: 'Drawer & desk' }))

    const drawerBtn = screen.getByRole('button', { name: 'Close drawer' })
    await user.click(drawerBtn)
    expect(screen.getByRole('button', { name: 'Open drawer' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open drawer' }))

    const slider = screen.getByRole('slider', { name: 'Drawer position' })
    fireEvent.change(slider, { target: { value: '0.4' } })

    await user.click(screen.getByRole('radio', { name: 'Desk & box' }))
    await user.click(screen.getByRole('radio', { name: 'Empty' }))
    await user.click(screen.getByRole('button', { name: 'Add box' }))
    await user.click(screen.getByRole('button', { name: 'Bounce all' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await user.click(screen.getByRole('button', { name: 'Clear' }))
  }, 15000)

  it('runs interactively through PlayScreen with headless Havok 3D, orbit drag, and live inspector facts', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
    server.use(
      http.get('/api/taxonomy/v1/concepts', () =>
        HttpResponse.json({
          concepts: [
            ...TAXONOMY_CONCEPT_FIXTURES.filter(c => c.name === 'duck' || c.name === 'table' || c.name === 'ball'),
            {
              id: 903,
              name: 'cloud',
              heading: 'cloud',
              plural: '',
              kind: 'illustration',
              kind_of: [],
              meaning: '',
              merged: {},
              names: [{ text: 'cloud', tags: '', source: 'added' }],
              subject_group: '',
              variants: '',
              world_variants: {},
              category: 'nature',
              description: 'A fluffy cloud.',
              pronunciation: null,
              world: null,
            },
            {
              id: 902,
              name: 'apple',
              heading: 'apple',
              plural: '',
              kind: 'illustration',
              kind_of: [],
              meaning: '',
              merged: {},
              names: [{ text: 'apple', tags: '', source: 'added' }],
              subject_group: '',
              variants: '',
              world_variants: {},
              category: 'food',
              description: 'A crisp apple.',
              pronunciation: '/ˈæpəl/',
              world: {
                variant: '',
                measure: 'd',
                size_m: 0.08,
                mass_kg: 0.18,
                shape_hint: 'sphere',
                restitution: 0.35,
                friction: 0.4,
                typical_materials: [],
                usual_colours: [],
                affordances: ['edible'],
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
          ],
        }),
      ),
    )

    openApp('/games/playground-3d?mode=moon&pack=drawer')
    const region = await screen.findByRole('region', { name: 'Physics Playground 3D' })
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'))

    const stage = region.parentElement!
    const rawBtn = document.createElement('button')
    stage.appendChild(rawBtn)
    fireEvent.pointerDown(rawBtn)
    rawBtn.remove()

    fireEvent.pointerMove(stage, { clientX: 120, clientY: 120 }) // ignored when not dragging
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 120 })
    fireEvent.pointerMove(stage, { clientX: 240, clientY: 100 })
    fireEvent.pointerUp(stage)
    fireEvent.pointerCancel(stage)

    for (let i = 0; i < 60; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }

    const inspector = screen.getByRole('complementary', { name: 'World inspector' })
    await waitFor(() => expect(inspector).toHaveTextContent('ball'))
    await waitFor(() => expect(inspector.querySelectorAll('li').length).toBeGreaterThan(0))

    // Exercise bare concept (no materials/sound), null-world concept, mid-air duck (fallback relations list), then table (with materials).
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'apple' }))
    await waitFor(() => expect(inspector).toHaveTextContent('Unknown'))
    await waitFor(() => expect(inspector).toHaveTextContent('None'))
    await user.click(screen.getByRole('button', { name: 'cloud' }))
    await waitFor(() => expect(inspector).toHaveTextContent('cloud'))
    await waitFor(() => expect(inspector).toHaveTextContent('None'))
    await user.click(screen.getByRole('button', { name: 'duck' }))
    await waitFor(() => expect(inspector).toHaveTextContent('duck'))
    await user.click(screen.getByRole('button', { name: 'table' }))
    await waitFor(() => expect(inspector).toHaveTextContent('wood'))
    await user.click(screen.getByRole('button', { name: 'Close drawer' }))
    for (let i = 0; i < 60; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }

    fireEvent.click(screen.getByRole('button', { name: 'Games' }), { detail: 0 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument()
  })

  it('handles zero gravity, desk pack, and unmount during catalog load', async () => {
    let releaseCatalog!: () => void
    const catalogGate = new Promise<void>(resolve => {
      releaseCatalog = resolve
    })
    clearWorldCatalogCache()
    server.use(
      http.get('/api/taxonomy/v1/concepts', async () => {
        await catalogGate
        return HttpResponse.json({ concepts: [] })
      }),
    )
    const { unmount } = renderWithStrata(
      <Playground3DView
        initialMode="zero"
        initialPack="free"
        wasmBinary={loadHavokWasm()}
        webgpuAvailable={false}
        onExit={() => undefined}
      />,
    )
    expect(screen.getByText(/Float gravity/)).toBeInTheDocument()
    expect(screen.getByRole('status', { name: 'Loading concepts' })).toBeInTheDocument()
    unmount()
    const desk = renderWithStrata(
      <Playground3DView
        initialMode="toybox"
        initialPack="desk"
        wasmBinary={loadHavokWasm()}
        webgpuAvailable={false}
        onExit={() => undefined}
      />,
    )
    desk.unmount()
    releaseCatalog()
    await Promise.resolve()
    await Promise.resolve()
  })

  it('uses /game/api/taxonomy/v1/concepts without double-prefixing under <base href="/game/">', async () => {
    const baseEl = document.createElement('base')
    baseEl.setAttribute('href', '/game/')
    document.head.appendChild(baseEl)
    const seen: string[] = []
    clearWorldCatalogCache()
    server.use(
      http.get('*/game/api/taxonomy/v1/concepts', ({ request }) => {
        seen.push(request.url)
        return HttpResponse.json({ version: 1, concepts: TAXONOMY_CONCEPT_FIXTURES, called: {} })
      }),
      http.get('*/game/game/*', ({ request }) => {
        seen.push(request.url)
        return HttpResponse.json({ detail: 'double prefix' }, { status: 404 })
      }),
    )
    try {
      renderWithStrata(<Playground3DView wasmBinary={loadHavokWasm()} webgpuAvailable={false} onExit={() => undefined} />)
      expect(await screen.findByRole('button', { name: 'apple' })).toBeInTheDocument()
      expect(seen.some(u => u.includes('/game/api/taxonomy/v1/concepts'))).toBe(true)
      expect(seen.filter(u => u.includes('/game/game/'))).toEqual([])
    } finally {
      baseEl.remove()
    }
  })

  it('shows DataView error and retries cleanly when Taxonomy is unreachable', async () => {
    const user = userEvent.setup()
    clearWorldCatalogCache()
    server.use(taxonomyConceptsError)
    renderWithStrata(<Playground3DView webgpuAvailable={false} onExit={() => undefined} />)
    const retryBtn = await screen.findByRole('button', { name: /retry|try again/i })
    server.resetHandlers()
    await user.click(retryBtn)
    expect(await screen.findByRole('button', { name: 'apple' })).toBeInTheDocument()
  })
})
