import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderWithStrata } from 'strata-react/testing'
import { BoingBoxView } from '../../src/games/boing-box/BoingBoxView'
import { clearWorldCatalogCache } from '../../src/games/world'
import { mock, saveScoreFails, settingsError } from '../../src/mocks/handlers'
import { openApp } from '../utils/render'
import { server } from '../utils/server'

let lastApp: import('@ignifx/core').App | null = null
let lastClock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null
let lastPiece: import('@ignifx/core').Entity | null = null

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
      lastApp.world.onEntityCreated.connect(e => {
        if (e.name.startsWith('piece-')) lastPiece = e
      })
      return lastApp
    },
  }
})

afterEach(() => {
  lastApp = null
  lastClock = null
  lastPiece = null
  clearWorldCatalogCache()
  vi.unstubAllGlobals()
})

describe('PlayScreen and BoingBoxView', () => {
  it('shows missing game notice for unknown slug', async () => {
    openApp('/games/unknown')
    expect(await screen.findByText('No such game')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to games' })).toHaveAttribute('href', '/')
  })

  it('renders BoingBoxView with WebGPU fallback and grown-up controls', async () => {
    const user = userEvent.setup()
    renderWithStrata(<BoingBoxView initialMode="toString" initialPack="constructor" webgpuAvailable={false} onExit={() => undefined} />)
    expect(screen.getByText('This browser cannot run WebGPU games')).toBeInTheDocument()
    fireEvent.pointerMove(screen.getByRole('region', { name: 'BoingBox' }).parentElement!, { clientX: 120, clientY: 50 })
    fireEvent.pointerDown(screen.getByRole('region', { name: 'BoingBox' }).parentElement!, { clientX: 120, clientY: 50 })
    await user.click(screen.getByRole('button', { name: 'Mute sound' }))
    expect(screen.getByRole('button', { name: 'Turn sound on' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Grown-ups' }))
    expect(screen.getByRole('region', { name: 'Grown-up controls' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Toybox' }))
    await user.click(screen.getByRole('radio', { name: 'Fruit' }))
    expect(screen.getByText('Toybox · Fruit')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pick Cherry' }))
    await user.click(screen.getByRole('button', { name: 'Bounce box' }))
    await user.click(screen.getByRole('button', { name: 'Start over' }))
  })

  it('loads BoingBox through PlayScreen, plays via pointer events, and posts finished scores', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
    const user = userEvent.setup()
    const beforeScores = mock.scores.length
    openApp('/games/boing-box?player=1&mode=classic&pack=animals')
    const region = await screen.findByRole('region', { name: 'BoingBox' })
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'))

    const stage = region.parentElement!
    fireEvent.pointerMove(stage, { clientX: 200, clientY: 50 })
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 50 })
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Bounce box' }))

    // Tapping an existing piece triggers wiggle instead of dropping a new piece.
    expect(lastPiece).not.toBeNull()
    const pickSpy = vi
      .spyOn(lastApp!.twoD, 'pickAt')
      .mockReturnValueOnce({ entity: lastPiece! } as ReturnType<NonNullable<typeof lastApp>['twoD']['pickAt']>)
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 50 })
    expect(pickSpy).toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Bounce box' }))
    await user.click(screen.getByRole('button', { name: 'Start over' }))

    // Trigger Classic overflow -> game over overlay -> POST /api/scores -> Play again.
    expect(lastApp).not.toBeNull()
    expect(lastClock).not.toBeNull()
    const { Vec2 } = await import('@ignifx/core')
    const { OVERFLOW_Y } = await import('../../src/games/boing-box/simulation')
    lastApp!.physics2d.gravity = { x: 0, y: 0 }
    lastPiece = null
    fireEvent.pointerDown(stage, { clientX: 200, clientY: 50 })
    expect(lastPiece).not.toBeNull()
    lastPiece!.transform.position2D = new Vec2(0, OVERFLOW_Y + 0.6)
    for (let i = 0; i < 280; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }

    expect(await screen.findByText('Nice playing!')).toBeInTheDocument()
    await waitFor(() => expect(mock.scores.length).toBe(beforeScores + 1))
    const playAgain = screen.getByRole('button', { name: 'Play again' })
    const rawBtn = document.createElement('button')
    stage.appendChild(rawBtn)
    fireEvent.pointerDown(rawBtn)
    rawBtn.remove()
    await user.click(playAgain)
    await waitFor(() => expect(screen.queryByText('Nice playing!')).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Games' }), { detail: 0 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument()
    expect(await screen.findByText('Playing as Fox.')).toBeInTheDocument()
  })

  it('retains a failed score submission for retry and allows dismissal', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
    server.use(saveScoreFails)
    const user = userEvent.setup()
    const beforeScores = mock.scores.length
    const { router } = openApp('/games/boing-box?player=2&mode=classic&pack=animals')
    const region = await screen.findByRole('region', { name: 'BoingBox' })
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'))

    const { Vec2 } = await import('@ignifx/core')
    const { OVERFLOW_Y } = await import('../../src/games/boing-box/simulation')
    lastApp!.physics2d.gravity = { x: 0, y: 0 }
    lastPiece = null
    fireEvent.pointerDown(region.parentElement!, { clientX: 200, clientY: 50 })
    lastPiece!.transform.position2D = new Vec2(0, OVERFLOW_Y + 0.6)
    for (let i = 0; i < 280; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }

    expect(await screen.findByRole('alert')).toHaveTextContent('Score not saved.')
    expect(mock.scores.length).toBe(beforeScores)

    // Retry succeeds once the server recovers.
    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(mock.scores.length).toBe(beforeScores + 1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Dismissing a failed save hides the alert; exiting preserves ?player=2.
    server.use(saveScoreFails)
    await user.click(screen.getByRole('button', { name: 'Play again' }))
    lastPiece = null
    fireEvent.pointerDown(region.parentElement!, { clientX: 200, clientY: 50 })
    lastPiece!.transform.position2D = new Vec2(0, OVERFLOW_Y + 0.6)
    for (let i = 0; i < 280; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Games' }), { detail: 0 })
    await waitFor(() => expect(router.state.location.search).toBe('?player=2'))
  })

  it('skips posting scores for guest play without a player profile', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
    const beforeScores = mock.scores.length
    openApp('/games/boing-box?mode=classic&pack=animals')
    const region = await screen.findByRole('region', { name: 'BoingBox' })
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'))
    const { Vec2 } = await import('@ignifx/core')
    const { OVERFLOW_Y } = await import('../../src/games/boing-box/simulation')
    lastApp!.physics2d.gravity = { x: 0, y: 0 }
    lastPiece = null
    fireEvent.pointerDown(region.parentElement!, { clientX: 200, clientY: 50 })
    lastPiece!.transform.position2D = new Vec2(0, OVERFLOW_Y + 0.6)
    for (let i = 0; i < 280; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    expect(await screen.findByText('Nice playing!')).toBeInTheDocument()
    expect(mock.scores.length).toBe(beforeScores)
  })

  it('falls back cleanly when settings fail to load and treats invalid player query as guest', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }))
    Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
    server.use(settingsError)
    openApp('/games/boing-box?player=abc')
    const region = await screen.findByRole('region', { name: 'BoingBox' })
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'))
    fireEvent.click(screen.getByRole('button', { name: 'Games' }), { detail: 0 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument()
  })

  it('ignores late world catalog responses after unmount', async () => {
    let resolveFetch!: (res: { ok: boolean; json: () => Promise<unknown> }) => void
    const pending = new Promise<{ ok: boolean; json: () => Promise<unknown> }>(resolve => {
      resolveFetch = resolve
    })
    clearWorldCatalogCache()
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending))
    const { unmount } = renderWithStrata(<BoingBoxView webgpuAvailable={false} onExit={() => undefined} />)
    unmount()
    resolveFetch({ ok: true, json: () => Promise.resolve({ concepts: [] }) })
    await Promise.resolve()
    await Promise.resolve()
  })
})
