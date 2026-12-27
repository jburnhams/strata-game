import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderWithStrata } from 'strata-react/testing'
import { WorldExplorerView } from '../../src/games/world-explorer/WorldExplorerView'
import { worldInteriorError, worldTownError } from '../../src/mocks/handlers'
import { openApp } from '../utils/render'
import { server } from '../utils/server'

let lastApp: import('@ignifx/core').App | null = null
let lastClock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null
let createAppGate: Promise<void> | null = null

vi.mock('@ignifx/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/core')>()
  return {
    ...actual,
    createApp: async (opts: import('@ignifx/core').CreateAppOptions) => {
      if (createAppGate) await createAppGate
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

function stubWebGpu() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
}

afterEach(() => {
  lastApp = null
  lastClock = null
  createAppGate = null
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'gpu')
})

describe('WorldExplorerView', () => {
  it('explores Bird’s Eye, Street View, house_42 drawer & 6 forks, house_43 empty, cottage_1 unknown, and potion_shop', async () => {
    const user = userEvent.setup()
    renderWithStrata(<WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />)

    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    const places = screen.getByRole('complementary', { name: 'Places' })
    expect(within(places).getByRole('button', { name: /42 Market Row/ })).toBeInTheDocument()
    expect(within(places).getByRole('button', { name: /Meadow Cottage/ })).toBeInTheDocument()

    // Select a building in Bird's Eye mode.
    await user.click(within(places).getByRole('button', { name: /42 Market Row/ }))

    // Toggle places sidebar off and back on.
    await user.click(screen.getByRole('button', { name: 'Hide places' }))
    expect(screen.queryByRole('complementary', { name: 'Places' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show places' }))
    expect(screen.getByRole('complementary', { name: 'Places' })).toBeInTheDocument()

    // Change time of day.
    const timeSlider = screen.getByRole('slider', { name: 'Time of day' })
    fireEvent.change(timeSlider, { target: { value: '1260' } })
    expect(screen.getByText('21:00')).toBeInTheDocument()

    // Switch to Street View, select another building in Street View, and return to 42 Market Row.
    await user.click(screen.getByRole('button', { name: 'Drop to Street' }))
    expect(screen.getAllByText('Street View').length).toBeGreaterThan(0)
    await user.click(screen.getByRole('button', { name: /Clock Tower/ }))
    fireEvent.keyDown(window, { key: 'e' }) // not near enterable door: no-op
    fireEvent.keyUp(window, { key: 'e' })
    await user.click(screen.getByRole('button', { name: /42 Market Row/ }))
    await user.click(screen.getByRole('button', { name: 'Forward' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Turn Left' }))
    await user.click(screen.getByRole('button', { name: 'Turn Right' }))

    // Enter 42 Market Row via keyboard E while near its door.
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.keyUp(window, { key: 'e' })
    expect(await screen.findByText('42 Market Row · Hallway')).toBeInTheDocument()
    const inspector = screen.getByLabelText('Interior inspector')
    expect(within(inspector).getByText('6 items')).toBeInTheDocument()
    expect(within(inspector).getByText('(inside urn:strata:instance:fork-7841 urn:strata:instance:drawer-4201)')).toBeInTheDocument()
    expect(within(inspector).getByText('(ontop urn:strata:instance:mug-7850 urn:strata:instance:table-4201)')).toBeInTheDocument()

    // Toggle drawer closed, open via button, then adjust via slider.
    await user.click(within(inspector).getByRole('button', { name: 'Close drawer' }))
    expect(within(inspector).getByText('(not (open urn:strata:instance:drawer-4201))')).toBeInTheDocument()
    await user.click(within(inspector).getByRole('button', { name: 'Open drawer' }))
    expect(within(inspector).getByText('(open urn:strata:instance:drawer-4201)')).toBeInTheDocument()
    const drawerSlider = within(inspector).getByRole('slider', { name: 'Oak Cutlery Cabinet drawer openness' })
    fireEvent.change(drawerSlider, { target: { value: '80' } })
    expect(within(inspector).getByText('(open urn:strata:instance:drawer-4201)')).toBeInTheDocument()

    // Switch directly to house_43 (known empty drawer) and cottage_1 (contents unknown).
    await user.click(screen.getByRole('button', { name: /43 Market Row/ }))
    expect(await screen.findByText('43 Market Row · Hallway')).toBeInTheDocument()
    expect(screen.getByText('empty')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Meadow Cottage/ }))
    expect(await screen.findByText('Meadow Cottage · Hallway')).toBeInTheDocument()
    expect(screen.getByText('Contents unknown')).toBeInTheDocument()

    // Clicking an exterior-only place returns to Bird's Eye and links Clock Tower to Turn the Day.
    await user.click(screen.getByRole('button', { name: /Clock Tower/ }))
    expect((await screen.findAllByText("Bird's Eye")).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Play Turn the Day' })).toHaveAttribute('href', '/games/turn-the-day')

    // Select Potion Shop and check game link.
    await user.click(screen.getByRole('button', { name: /Bramble's Potion Shop/ }))
    expect(screen.getByRole('link', { name: 'Play Potion Shop' })).toHaveAttribute('href', '/games/potion-shop')

    // Step inside then back outside.
    await user.click(screen.getByRole('button', { name: 'Open & Enter' }))
    expect(await screen.findByText("Bramble's Potion Shop · Shop Floor")).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Step In' }))
    await user.click(screen.getByRole('button', { name: 'Step Back' }))
    await user.click(screen.getByRole('button', { name: 'Step Outside' }))
    expect(screen.getAllByText('Street View').length).toBeGreaterThan(0)

    // Toggle back to Bird's Eye via header ToggleGroup, then Street View via ToggleGroup, then Enter button.
    await user.click(screen.getByRole('radio', { name: "Bird's Eye" }))
    expect(screen.getAllByText("Bird's Eye").length).toBeGreaterThan(0)
    await user.click(screen.getByRole('radio', { name: 'Street View' }))
    await user.click(screen.getByRole('button', { name: /Enter Bramble's Potion Shop/ }))
    expect(await screen.findByText("Bramble's Potion Shop · Shop Floor")).toBeInTheDocument()
  }, 15000)

  it('shows town load error and interior load error cleanly', async () => {
    server.use(worldTownError)
    const first = renderWithStrata(<WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    first.unmount()

    server.resetHandlers()
    server.use(worldInteriorError)
    renderWithStrata(<WorldExplorerView initialMode="interior" initialPack="house_42" webgpuAvailable={false} onExit={() => undefined} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('503 Service Unavailable from /api/world/buildings/house_42/interior')
  })

  it('launches via router with live headless stage, drag, zoom-to-street, keyboard walk, and click pick', async () => {
    stubWebGpu()
    openApp('/games/world?mode=birdseye&pack=market-town')
    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    await waitFor(() => expect(lastApp).not.toBeNull())
    const stageHost = screen.getByLabelText('Market Town 3D world explorer').parentElement!

    // Drag to orbit & wheel zoom into Street View.
    fireEvent.pointerMove(stageHost, { clientX: 50, clientY: 50 }) // move without down (no-op)
    fireEvent.pointerDown(stageHost, { clientX: 100, clientY: 100 })
    fireEvent.pointerMove(stageHost, { clientX: 140, clientY: 110 })
    fireEvent.pointerUp(stageHost, { clientX: 140, clientY: 110 })
    fireEvent.pointerCancel(stageHost)

    // Click picks building, ground, and null cleanly in Bird's Eye.
    const { Camera } = await import('@ignifx/core')
    const surfaceSpy = vi.spyOn(lastApp!.renderer, 'surface', 'get').mockReturnValue({ width: 800, height: 600 } as never)
    const cam = lastApp!.world.findByName('camera')!.getComponent(Camera)!
    const raySpy = vi.spyOn(cam, 'screenToRay')
    // Aim straight at house_42 (-16, 0, -12 -> engine +16, 3.6, -12)
    raySpy.mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 16, y: 20, z: -12 })
      Object.assign(out!.direction, { x: 0, y: -1, z: 0 })
      return out!
    })
    fireEvent.pointerDown(stageHost, { clientX: 200, clientY: 200 })
    fireEvent.pointerUp(stageHost, { clientX: 200, clientY: 200 })
    // Miss everything (well outside town, looking up) -> hit is null
    raySpy.mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 30, y: 2, z: 30 })
      Object.assign(out!.direction, { x: 0, y: 1, z: 0 })
      return out!
    })
    fireEvent.pointerDown(stageHost, { clientX: 200, clientY: 200 })
    fireEvent.pointerUp(stageHost, { clientX: 200, clientY: 200 })
    // Ground hit -> ignored by handlePick
    raySpy.mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 30, y: 5, z: 30 })
      Object.assign(out!.direction, { x: 0, y: -1, z: 0 })
      return out!
    })
    fireEvent.pointerDown(stageHost, { clientX: 200, clientY: 200 })
    fireEvent.pointerUp(stageHost, { clientX: 200, clientY: 200 })

    // Time change while scene is mounted updates lamp glow too.
    fireEvent.change(screen.getByRole('slider', { name: 'Time of day' }), { target: { value: '120' } })

    fireEvent.wheel(stageHost, { deltaY: 100 })
    fireEvent.wheel(stageHost, { deltaY: -1500 })
    expect((await screen.findAllByText('Street View')).length).toBeGreaterThan(0)

    // Wheel zoom in street mode is a no-op; drag looks around; picking a building in street mode selects it.
    fireEvent.wheel(stageHost, { deltaY: -200 })
    fireEvent.pointerDown(stageHost, { clientX: 100, clientY: 100 })
    fireEvent.pointerMove(stageHost, { clientX: 115, clientY: 95 })
    fireEvent.pointerUp(stageHost, { clientX: 115, clientY: 95 })
    raySpy.mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 16, y: 20, z: -12 })
      Object.assign(out!.direction, { x: 0, y: -1, z: 0 })
      return out!
    })
    fireEvent.pointerDown(stageHost, { clientX: 200, clientY: 200 })
    fireEvent.pointerUp(stageHost, { clientX: 200, clientY: 200 })

    // Keyboard walk step on frame (all movement keys + idle frame).
    await lastApp!.start()
    lastClock!.advance(16)
    lastApp!.step(0.1) // no keys pressed
    for (const key of ['w', 's', 'a', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      fireEvent.keyDown(window, { key })
      lastApp!.step(0.05)
      fireEvent.keyUp(window, { key })
    }
    raySpy.mockRestore()
    surfaceSpy.mockRestore()
  }, 15000)

  it('opens directly into house_42 interior and street mode via router query', async () => {
    stubWebGpu()
    const first = openApp('/games/world?mode=street&pack=market-town')
    expect((await screen.findAllByText('Street View')).length).toBeGreaterThan(0)
    await waitFor(() => expect(lastApp).not.toBeNull())
    first.unmount()
    lastApp = null

    let releaseCreateApp!: () => void
    createAppGate = new Promise<void>(resolve => {
      releaseCreateApp = resolve
    })
    openApp('/games/world?mode=interior&pack=house_42')
    expect(await screen.findByText('42 Market Row · Hallway')).toBeInTheDocument()
    releaseCreateApp()
    createAppGate = null
    await waitFor(() => expect(lastApp).not.toBeNull())
    const stageHost = screen.getByLabelText('Market Town 3D world explorer').parentElement!
    fireEvent.pointerDown(stageHost, { clientX: 100, clientY: 100 })
    fireEvent.pointerMove(stageHost, { clientX: 120, clientY: 95 })
    fireEvent.pointerUp(stageHost, { clientX: 120, clientY: 95 })
    fireEvent.keyDown(window, { key: 'w' })
    await lastApp!.start()
    lastApp!.step(0.1)
    fireEvent.keyUp(window, { key: 'w' })

    // Clicking the exit door pick target returns to Street View.
    const { Camera } = await import('@ignifx/core')
    const surfaceSpy = vi.spyOn(lastApp!.renderer, 'surface', 'get').mockReturnValue({ width: 800, height: 600 } as never)
    const cam = lastApp!.world.findByName('camera')!.getComponent(Camera)!
    const raySpy = vi.spyOn(cam, 'screenToRay').mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 0, y: 1.1, z: 0 })
      Object.assign(out!.direction, { x: 0, y: 0, z: 1 })
      return out!
    })
    fireEvent.pointerDown(stageHost, { clientX: 200, clientY: 200 })
    fireEvent.pointerUp(stageHost, { clientX: 200, clientY: 200 })
    expect((await screen.findAllByText('Street View')).length).toBeGreaterThan(0)
    // Re-enter while the live stage is already mounted so enterBuilding rebuilds the interior scene immediately.
    await userEvent.click(screen.getByRole('button', { name: 'Open & Enter' }))
    expect(await screen.findByText('42 Market Row · Hallway')).toBeInTheDocument()
    // Pressing W while in Bird's Eye is ignored by handleFrame.
    await userEvent.click(screen.getByRole('button', { name: 'Step Outside' }))
    await userEvent.click(screen.getByRole('radio', { name: "Bird's Eye" }))
    fireEvent.keyDown(window, { key: 'w' })
    lastApp!.step(0.05)
    fireEvent.keyUp(window, { key: 'w' })
    raySpy.mockRestore()
    surfaceSpy.mockRestore()
  }, 15000)
})
