import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderWithStrata } from 'strata-react/testing'
import { Playground2DView } from '../../src/games/playground-2d/Playground2DView'
import { http, HttpResponse } from 'msw'
import { clearWorldCatalogCache } from '../../src/games/world'
import { openApp } from '../utils/render'
import { server } from '../utils/server'

let lastApp: import('@ignifx/core').App | null = null
let lastClock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null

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

describe('Playground2DView', () => {
  it('renders WebGPU fallback, inspector toggle, search, category filter, and controls', async () => {
    const user = userEvent.setup()
    renderWithStrata(<Playground2DView initialMode="real" initialPack="animals" webgpuAvailable={false} onExit={() => undefined} />)
    expect(screen.getByText('This browser cannot run WebGPU games')).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'World inspector' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hide inspector' }))
    expect(screen.queryByRole('complementary', { name: 'World inspector' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Inspector' }))

    await user.click(screen.getByRole('button', { name: 'Mute sound' }))
    expect(screen.getByRole('button', { name: 'Turn sound on' })).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Search concepts' }), 'apple')
    expect(screen.getByRole('button', { name: 'apple' })).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Search concepts' }))
    await user.click(within(screen.getByRole('radiogroup', { name: 'Category' })).getByRole('radio', { name: 'Animals' }))
    await user.click(screen.getByRole('button', { name: 'cow' }))
    await user.click(screen.getByRole('radio', { name: 'Toybox' }))
    await user.click(screen.getByRole('radio', { name: 'Moon' }))
    await user.click(screen.getByRole('radio', { name: 'Empty' }))
    await user.click(screen.getByRole('button', { name: 'Add box' }))
    await user.click(screen.getByRole('button', { name: 'Add ramp' }))
    await user.click(screen.getByRole('button', { name: 'Add seesaw' }))
    await user.click(screen.getByRole('button', { name: 'Bounce all' }))
    await user.click(screen.getByRole('button', { name: 'Reset' }))
    await user.click(screen.getByRole('button', { name: 'Clear' }))
  })

  it('runs interactively through PlayScreen with pointer events and live inspector facts', async () => {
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
            {
              id: 901,
              name: 'apple',
              heading: 'apple',
              category: 'food',
              description: 'A plain apple.',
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
                affordances: ['edible'],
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
    openApp('/games/playground-2d?mode=moon&pack=desk')
    const region = await screen.findByRole('region', { name: 'Physics Playground 2D' })
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'))

    const stage = region.parentElement!
    const rawBtn = document.createElement('button')
    stage.appendChild(rawBtn)
    fireEvent.pointerDown(rawBtn)
    rawBtn.remove()

    // Also cover zero-size rect fallback (scaleX = scaleY = 1) before stepping.
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValueOnce({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      toJSON: () => ({}),
    })
    fireEvent.pointerDown(stage, { clientX: 0, clientY: 0 })
    fireEvent.pointerUp(stage)

    fireEvent.pointerDown(stage, { clientX: 200, clientY: 120 })
    fireEvent.pointerMove(stage, { clientX: 240, clientY: 100 })
    fireEvent.pointerUp(stage)
    fireEvent.pointerCancel(stage)

    for (let i = 0; i < 120; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }

    const inspector = screen.getByRole('complementary', { name: 'World inspector' })
    await waitFor(() => expect(inspector).toHaveTextContent('apple'))
    await waitFor(() => expect(inspector.querySelectorAll('li').length).toBeGreaterThan(0))

    // Pick the desk's ball inside the box to exercise `selectedRelations.length > 0`.
    const deskBall = lastApp!.world.findByName('item-4')!
    vi.spyOn(lastApp!.twoD, 'pickAt').mockReturnValueOnce({ entity: deskBall } as ReturnType<NonNullable<typeof lastApp>['twoD']['pickAt']>)
    // Also cover zero-size rect fallback (scaleX = scaleY = 1) before stepping.
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValueOnce({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      toJSON: () => ({}),
    })
    fireEvent.pointerDown(stage, { clientX: 0, clientY: 0 })
    fireEvent.pointerUp(stage)

    fireEvent.pointerDown(stage, { clientX: 200, clientY: 120 })
    fireEvent.pointerUp(stage)
    await waitFor(() => expect(inspector).toHaveTextContent('The ball is inside the box.'))

    // Spawn a duck alone in mid-air (0 contacts) so fallback `relations` list renders, then select a concept with materials.
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'duck' }))
    await waitFor(() => expect(inspector).toHaveTextContent('duck'))
    expect(inspector).toHaveTextContent('The ball is inside the box.')
    await user.click(screen.getByRole('button', { name: 'table' }))
    await waitFor(() => expect(inspector).toHaveTextContent('wood'))

    const { SpriteRenderer } = await import('@ignifx/2d')
    const backdrop = lastApp!.world.findByName('backdrop')!.getComponent(SpriteRenderer)!
    const lightColor = { ...backdrop.color }
    document.documentElement.classList.add('dark')
    await waitFor(() => expect(backdrop.color.r).toBeLessThan(lightColor.r))
    document.documentElement.classList.remove('dark')
    await waitFor(() => expect(backdrop.color).toEqual(lightColor))

    fireEvent.click(screen.getByRole('button', { name: 'Games' }), { detail: 0 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument()
  })

  it('handles zero gravity, default pack, fallback inspector fields, and unmount during catalog load', async () => {
    let resolveFetch!: (res: { ok: boolean; json: () => Promise<unknown> }) => void
    const pending = new Promise<{ ok: boolean; json: () => Promise<unknown> }>(resolve => {
      resolveFetch = resolve
    })
    clearWorldCatalogCache()
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending))
    const { unmount } = renderWithStrata(
      <Playground2DView initialMode="zero" initialPack="free" webgpuAvailable={false} onExit={() => undefined} />,
    )
    expect(screen.getByText(/Float gravity/)).toBeInTheDocument()
    unmount()
    resolveFetch({ ok: true, json: () => Promise.resolve({ concepts: [] }) })
    await Promise.resolve()
    await Promise.resolve()
  })
})
