import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderWithStrata } from 'strata-react/testing'
import { BoingBoxView, goalMessage } from '../../src/games/boing-box/BoingBoxView'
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
    fireEvent.contextMenu(screen.getByRole('region', { name: 'BoingBox' }).parentElement!, { clientX: 120, clientY: 50 })
    fireEvent.keyDown(window, { key: 'a' })
    expect(
      goalMessage(
        {
          mode: 'little',
          pack: 'animals',
          score: 10,
          bestScore: 10,
          highestTier: 1,
          currentTier: 0,
          nextTier: 0,
          aimX: 0,
          pieceCount: 1,
          merges: 1,
          rescues: 0,
          overflowProgress: 0,
          gameOver: false,
          lastEvent: { kind: 'merge', id: 1, fromName: 'Bee', toName: 'Mouse', toId: 'mouse', points: 10 },
        },
        'Animals',
      ),
    ).toBe('Bee + Bee → Mouse! +10')
    expect(
      goalMessage(
        {
          mode: 'little',
          pack: 'animals',
          score: 20,
          bestScore: 20,
          highestTier: 1,
          currentTier: 0,
          nextTier: 0,
          aimX: 0,
          pieceCount: 1,
          merges: 2,
          rescues: 0,
          overflowProgress: 0,
          gameOver: false,
          lastEvent: { kind: 'top-merge', id: 2, name: 'Whale', toId: 'whale', points: 20 },
        },
        'Animals',
      ),
    ).toBe('Big Whale pair! +20')
    expect(
      goalMessage(
        {
          mode: 'little',
          pack: 'animals',
          score: 20,
          bestScore: 20,
          highestTier: 1,
          currentTier: 0,
          nextTier: 0,
          aimX: 0,
          pieceCount: 1,
          merges: 2,
          rescues: 1,
          overflowProgress: 0,
          gameOver: false,
          lastEvent: { kind: 'rescue', id: 3 },
        },
        'Animals',
      ),
    ).toBe('Bubble rescue cleared space!')
    await user.click(screen.getByRole('button', { name: 'Mute sound' }))
    expect(screen.getByRole('button', { name: 'Turn sound on' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Grown-ups' }))
    expect(screen.getByRole('region', { name: 'Grown-up controls' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Toybox' }))
    await user.click(screen.getByRole('radio', { name: 'Fruit' }))
    expect(screen.getByText('Toybox · Fruit')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close grown-up controls' }))
    expect(screen.queryByRole('region', { name: 'Grown-up controls' })).not.toBeInTheDocument()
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
    fireEvent.pointerDown(stage, { button: 0, clientX: 200, clientY: 50 })
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Bounce box' }))

    // Primary click always drops; right-click (contextmenu) wiggles the picked piece.
    expect(lastPiece).not.toBeNull()
    const pickSpy = vi
      .spyOn(lastApp!.twoD, 'pickAt')
      .mockReturnValueOnce({ entity: lastPiece! } as ReturnType<NonNullable<typeof lastApp>['twoD']['pickAt']>)
      .mockReturnValueOnce(null)
    const dummyCanvas = document.createElement('canvas')
    dummyCanvas.width = 400
    dummyCanvas.height = 200
    stage.appendChild(dummyCanvas)
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValueOnce({
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      top: 0,
      right: 200,
      bottom: 100,
      left: 0,
      toJSON: () => ({}),
    })
    fireEvent.contextMenu(stage, { clientX: 100, clientY: 50 })
    dummyCanvas.remove()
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
    fireEvent.contextMenu(stage, { clientX: 5, clientY: 5 })
    expect(pickSpy).toHaveBeenCalled()

    // Keyboard aim & drop work when focus is outside form controls; dark-mode class updates live.
    const { SpriteRenderer } = await import('@ignifx/2d')
    const aimPreview = lastApp!.world.findByName('Aim Preview')!
    const aimStart = aimPreview.transform.position2D.x
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(aimPreview.transform.position2D.x).toBeCloseTo(aimStart + 0.35)
    fireEvent.keyDown(window, { key: 'd' })
    expect(aimPreview.transform.position2D.x).toBeCloseTo(aimStart + 0.7)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(aimPreview.transform.position2D.x).toBeCloseTo(aimStart + 0.35)
    fireEvent.keyDown(window, { key: 'a' })
    expect(aimPreview.transform.position2D.x).toBeCloseTo(aimStart)
    for (let i = 0; i < 20; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    lastPiece = null
    fireEvent.keyDown(window, { key: ' ' })
    expect(lastPiece).not.toBeNull()
    for (let i = 0; i < 20; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    lastPiece = null
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(lastPiece).not.toBeNull()
    for (let i = 0; i < 20; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    lastPiece = null
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(lastPiece).not.toBeNull()
    for (let i = 0; i < 20; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    lastPiece = null
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(lastPiece).toBeNull()
    const aimBeforeBtn = aimPreview.transform.position2D.x
    fireEvent.keyDown(screen.getByRole('button', { name: 'Bounce box' }), { key: 'd', bubbles: true })
    expect(aimPreview.transform.position2D.x).toBe(aimBeforeBtn)

    const backdrop = lastApp!.world.findByName('Backdrop')!.getComponent(SpriteRenderer)!
    const lightBackdrop = { ...backdrop.color }
    document.documentElement.classList.add('dark')
    await waitFor(() => expect(backdrop.color.r).toBeLessThan(lightBackdrop.r))
    document.documentElement.classList.remove('dark')
    await waitFor(() => expect(backdrop.color).toEqual(lightBackdrop))

    await user.click(screen.getByRole('button', { name: 'Bounce box' }))
    await user.click(screen.getByRole('button', { name: 'Start over' }))

    // Trigger Classic overflow -> rescue/merge status cues -> game over overlay -> POST /api/scores -> Play again.
    expect(lastApp).not.toBeNull()
    expect(lastClock).not.toBeNull()
    const { Vec2 } = await import('@ignifx/core')
    const { OVERFLOW_Y } = await import('../../src/games/boing-box/simulation')
    lastApp!.physics2d.gravity = { x: 0, y: 0 }
    lastPiece = null
    fireEvent.pointerDown(stage, { button: 0, clientX: 200, clientY: 50 })
    expect(lastPiece).not.toBeNull()
    // Drop a second matching piece at the same spot to merge into tier 1 (covers unlocked evolution pill).
    for (let i = 0; i < 20; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    fireEvent.pointerDown(stage, { button: 0, clientX: 200, clientY: 50 })
    for (let i = 0; i < 25; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    lastPiece!.transform.position2D = new Vec2(0, OVERFLOW_Y + 0.6)
    for (let i = 0; i < 120; i += 1) {
      lastClock!.advance(1000 / 60)
      lastApp!.step(1 / 60)
    }
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Getting high!'))
    for (let i = 0; i < 160; i += 1) {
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
    fireEvent.pointerDown(region.parentElement!, { button: 0, clientX: 200, clientY: 50 })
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
    fireEvent.pointerDown(region.parentElement!, { button: 0, clientX: 200, clientY: 50 })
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
    fireEvent.pointerDown(region.parentElement!, { button: 0, clientX: 200, clientY: 50 })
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
