import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderWithStrata } from 'strata-react/testing'
import { WorldExplorerView } from '../../src/games/world-explorer/WorldExplorerView'
import { worldInteriorError, worldTownError } from '../../src/mocks/handlers'
import worldFixtures from '../../src/mocks/worldFixtures.json'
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
  it('explores Bird’s Eye, Street View, season/detail controls, house_42 drawer & 6 forks, house_43 empty, cottage_1 unknown, and potion_shop', async () => {
    const user = userEvent.setup()
    renderWithStrata(<WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />)

    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    const places = screen.getByRole('complementary', { name: 'Places' })
    expect(within(places).getByRole('button', { name: /42 Market Row/ })).toBeInTheDocument()
    expect(within(places).getByRole('button', { name: /Meadow Cottage/ })).toBeInTheDocument()
    expect(within(places).getByText('Etch: townhouse')).toBeInTheDocument()

    // Select a building with a variant in Bird's Eye mode.
    await user.click(within(places).getByRole('button', { name: /43 Market Row/ }))
    expect(within(places).getByText('Etch: house (town)')).toBeInTheDocument()
    await user.click(within(places).getByRole('button', { name: /42 Market Row/ }))

    // Switch district filter (Bird's Eye focus + All districts), season, and town detail tier.
    await user.selectOptions(screen.getByRole('combobox', { name: 'District' }), 'east_quarter')
    expect(within(places).getByRole('button', { name: /Market Theatre/ })).toBeInTheDocument()
    expect(within(places).queryByRole('button', { name: /42 Market Row/ })).not.toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'District' }), 'all')
    expect(within(places).getByRole('button', { name: /42 Market Row/ })).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Season' }), 'winter')
    expect(within(places).getByText(/UK · Winter/)).toBeInTheDocument()
    await user.selectOptions(screen.getByRole('combobox', { name: 'Town detail' }), '4')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Town detail' })).toHaveValue('4'))

    // It makes no sound, so there is nothing to switch off.
    expect(screen.queryByRole('button', { name: 'Sound' })).not.toBeInTheDocument()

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
    // The ways to walk are over the picture, and stay with the panel put away.
    await user.click(screen.getByRole('button', { name: 'Hide places' }))
    expect(screen.getByRole('button', { name: /^Enter 42 Market Row/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Forward' }))
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(screen.getByRole('button', { name: 'Turn Left' }))
    await user.click(screen.getByRole('button', { name: 'Turn Right' }))
    await user.click(screen.getByRole('button', { name: 'Show places' }))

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
    const drawerSlider = within(inspector).getByRole('slider', { name: 'How far the Oak Cutlery Cabinet drawer is open' })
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

    // Select Potion Shop and check game link + optional Taxonomy concept note (hit + network error).
    server.use(
      http.get('*/api/taxonomy/v1/find', ({ request }) => {
        const name = new URL(request.url).searchParams.get('name')
        if (name === 'shop') return HttpResponse.json({ description: 'A place to trade wares.' })
        if (name === 'station') return HttpResponse.error()
        return HttpResponse.json({ detail: 'Not found' }, { status: 404 })
      }),
    )
    await user.click(screen.getByRole('button', { name: /Bramble's Potion Shop/ }))
    expect(screen.getByRole('link', { name: 'Play Potion Shop' })).toHaveAttribute('href', '/games/potion-shop')
    expect(await screen.findByText('Taxonomy: A place to trade wares.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Market Theatre/ }))
    expect(screen.getByRole('link', { name: 'Play The Silly Theatre' })).toHaveAttribute('href', '/games/silly-theatre')
    await user.click(screen.getByRole('button', { name: /Freight Depot/ }))
    expect(screen.getByRole('link', { name: 'Play Freight Shift' })).toHaveAttribute('href', '/games/freight-shift')
    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: /Hedge Bandstand/ }))
    expect(screen.getByRole('link', { name: 'Play The Treasure Maze' })).toHaveAttribute('href', '/games/treasure-maze')
    await user.click(screen.getByRole('button', { name: /Corner Bakery/ }))
    expect(screen.getByRole('link', { name: 'Play Cube Cakes' })).toHaveAttribute('href', '/games/cube-cakes')
    await user.click(screen.getByRole('button', { name: /Post Office/ }))
    expect(screen.getByRole('link', { name: 'Play Post Island' })).toHaveAttribute('href', '/games/post-island')
    await user.click(screen.getByRole('button', { name: /Bramble's Potion Shop/ }))

    // Step inside then back outside.
    await user.click(screen.getByRole('button', { name: 'Open & Enter' }))
    expect(await screen.findByText("Bramble's Potion Shop · Shop Floor")).toBeInTheDocument()
    const shopInspector = screen.getByLabelText('Interior inspector')
    expect(within(shopInspector).getByText('(ontop urn:strata:instance:potion-9011 shop_floor)')).toBeInTheDocument()
    expect(within(shopInspector).getByText('(ontop urn:strata:instance:cactus-9005 shop_floor)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hide places' }))
    await user.click(screen.getByRole('button', { name: 'Step In' }))
    await user.click(screen.getByRole('button', { name: 'Step Back' }))
    await user.click(screen.getByRole('button', { name: 'Show places' }))
    await user.click(screen.getByRole('button', { name: 'Step Outside' }))
    expect(screen.getAllByText('Street View').length).toBeGreaterThan(0)

    // Toggle back to Bird's Eye via header ToggleGroup, then Street View via ToggleGroup, then Enter button.
    await user.click(screen.getByRole('radio', { name: "Bird's Eye" }))
    expect(screen.getAllByText("Bird's Eye").length).toBeGreaterThan(0)
    await user.click(screen.getByRole('radio', { name: 'Street View' }))
    await user.click(screen.getByRole('button', { name: /Enter Bramble's Potion Shop/ }))
    expect(await screen.findByText("Bramble's Potion Shop · Shop Floor")).toBeInTheDocument()
  }, 15000)

  it('shows town load error, detail switch error, and interior load error cleanly', async () => {
    server.use(worldTownError)
    const first = renderWithStrata(<WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    first.unmount()

    server.resetHandlers()
    const switchErr = renderWithStrata(<WorldExplorerView webgpuAvailable={false} onExit={() => undefined} />)
    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    server.use(http.get('*/api/world/town', () => HttpResponse.json({ detail: 'Detail failed' }, { status: 503 })))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Town detail' }), '2')
    expect(await screen.findByRole('alert')).toHaveTextContent('503')
    // Another thing that goes wrong is said as well.
    server.use(worldInteriorError)
    await userEvent.click(screen.getByRole('button', { name: 'Open & Enter' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/503.*buildings\/house_42\/interior/))
    switchErr.unmount()

    server.resetHandlers()
    server.use(worldInteriorError)
    renderWithStrata(<WorldExplorerView initialMode="interior" initialPack="house_42" webgpuAvailable={false} onExit={() => undefined} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('503 Service Unavailable from /api/world/buildings/house_42/interior')
  })

  it('launches via router with live headless stage, drag, zoom-to-street, detail rebuild, keyboard walk, and click pick', async () => {
    stubWebGpu()
    openApp('/games/world?mode=birdseye&pack=market-town')
    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    await waitFor(() => expect(lastApp).not.toBeNull())
    const stageHost = screen.getByLabelText('Market Town 3D world explorer').parentElement!

    // Switch detail tier while live stage is mounted -> rebuilds exterior cleanly without unmounting canvas.
    const sameApp = lastApp
    const lamps = () => lastApp!.world.findAllByName('lamp').filter(lamp => !lamp.isDestroyed).length
    const lampsBefore = lamps()
    expect(lampsBefore).toBe(worldFixtures.towns['3'].town.fixtures.filter(p => p.fixture_type === 'lamp').length)
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Town detail' }), '1')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Town detail' })).toHaveValue('1'))
    await waitFor(() => expect(lamps()).toBeLessThan(lampsBefore)) // the simple town has fewer
    expect(lastApp).toBe(sameApp)

    // Drag to orbit & wheel zoom into Street View (covering pointer capture + pointer leave).
    const captureSpy = vi.fn()
    Object.defineProperty(stageHost, 'setPointerCapture', { value: captureSpy, configurable: true })
    fireEvent.pointerMove(stageHost, { clientX: 50, clientY: 50 }) // move without down (no-op)
    fireEvent.pointerDown(stageHost, { clientX: 100, clientY: 100, pointerId: 1 })
    expect(captureSpy).toHaveBeenCalledWith(1)
    fireEvent.pointerMove(stageHost, { clientX: 140, clientY: 110 })
    fireEvent.pointerUp(stageHost, { clientX: 140, clientY: 110 })
    fireEvent.pointerLeave(stageHost)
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

    // Time & season change while scene is mounted update sky dome and lamp glow.
    fireEvent.change(screen.getByRole('slider', { name: 'Time of day' }), { target: { value: '120' } })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Season' }), 'summer')

    fireEvent.wheel(stageHost, { deltaY: 100 })
    fireEvent.wheel(stageHost, { deltaY: -1500 })
    expect((await screen.findAllByText('Street View')).length).toBeGreaterThan(0)

    // Wheel zoom in street mode is a no-op; district filter in street mode keeps street camera; selecting 45 East Terrace (x=49) shifts floating origin.
    fireEvent.wheel(stageHost, { deltaY: -200 })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'District' }), 'east_quarter')
    await userEvent.click(screen.getByRole('button', { name: /45 East Terrace/ }))
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'District' }), 'all')
    await lastApp!.start()
    lastClock!.advance(16)
    lastApp!.step(0.05)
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

    // Pressing W in interior mode while interior payload failed to load is safely ignored.
    server.use(worldInteriorError)
    const errInt = openApp('/games/world?mode=interior&pack=house_42')
    await waitFor(() => expect(lastApp).not.toBeNull())
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await lastApp!.start()
    fireEvent.keyDown(window, { key: 'w' })
    lastApp!.step(0.05)
    fireEvent.keyUp(window, { key: 'w' })
    errInt.unmount()
    lastApp = null
    server.resetHandlers()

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

    // Clicking a fixture pick target stays indoors; clicking exit door returns to Street View.
    const { Camera } = await import('@ignifx/core')
    const surfaceSpy = vi.spyOn(lastApp!.renderer, 'surface', 'get').mockReturnValue({ width: 800, height: 600 } as never)
    const cam = lastApp!.world.findByName('camera')!.getComponent(Camera)!
    const raySpy = vi.spyOn(cam, 'screenToRay').mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 0, y: 0.45, z: -2.0 })
      Object.assign(out!.direction, { x: 0, y: 0, z: -1 })
      return out!
    })
    fireEvent.pointerDown(stageHost, { clientX: 200, clientY: 200 })
    fireEvent.pointerUp(stageHost, { clientX: 200, clientY: 200 })
    expect(screen.getByText('42 Market Row · Hallway')).toBeInTheDocument()

    raySpy.mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 0, y: 1.1, z: 0 })
      Object.assign(out!.direction, { x: 0, y: 0, z: 1 })
      return out!
    })
    fireEvent.pointerDown(stageHost, { clientX: 200, clientY: 200 })
    fireEvent.pointerUp(stageHost, { clientX: 200, clientY: 200 })
    expect((await screen.findAllByText('Street View')).length).toBeGreaterThan(0)
    // Re-enter while the live stage is already mounted so enterBuilding disposes exterior and rebuilds interior scene.
    await userEvent.click(screen.getByRole('button', { name: 'Open & Enter' }))
    expect(await screen.findByText('42 Market Row · Hallway')).toBeInTheDocument()
    // Switching detail tier while indoors skips rebuilding the exterior until stepping back outside.
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Town detail' }), '5')
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Town detail' })).toHaveValue('5'))
    // Step outside then check blur & visibilitychange clear held keys.
    await userEvent.click(screen.getByRole('button', { name: 'Step Outside' }))
    await userEvent.click(screen.getByRole('radio', { name: "Bird's Eye" }))
    fireEvent.keyDown(window, { key: 'w' })
    fireEvent.blur(window)
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { value: false, configurable: true })
    lastApp!.step(0.05)
    // Pressing W while in Bird's Eye is ignored by handleFrame.
    fireEvent.keyDown(window, { key: 'w' })
    lastApp!.step(0.05)
    fireEvent.keyUp(window, { key: 'w' })
    raySpy.mockRestore()
    surfaceSpy.mockRestore()
  }, 15000)

  it('validates initialPack, preserves playerId in links, guards null drag, keeps selection on error, and drops superseded fetches', async () => {
    // Unknown initialPack in interior mode falls back cleanly to Bird's Eye.
    const invalid = renderWithStrata(
      <WorldExplorerView initialMode="interior" initialPack="market-town" webgpuAvailable={false} onExit={() => undefined} />,
    )
    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    expect(screen.getAllByText("Bird's Eye").length).toBeGreaterThan(0)
    invalid.unmount()

    // Active playerId is preserved in both game links (absent for guests).
    const withPlayer = openApp('/games/world?player=7')
    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Clock Tower/ }))
    expect(screen.getByRole('link', { name: 'Play Turn the Day' })).toHaveAttribute('href', '/games/turn-the-day?player=7')
    await userEvent.click(screen.getByRole('button', { name: /Bramble's Potion Shop/ }))
    expect(screen.getByRole('link', { name: 'Play Potion Shop' })).toHaveAttribute('href', '/games/potion-shop?player=7')
    withPlayer.unmount()

    // Drag while interior state is null does not crash; superseded responses/errors are ignored.
    let resolveStale!: (res: Response) => void
    let resolveStaleErr!: (res: Response) => void
    let call = 0
    server.use(
      http.get('/api/world/buildings/:buildingId/interior', ({ params }) => {
        call += 1
        const id = String(params.buildingId)
        if (call === 1) {
          return new Promise<Response>(resolve => {
            resolveStale = resolve
          })
        }
        if (call === 2) {
          return new Promise<Response>(resolve => {
            resolveStaleErr = resolve
          })
        }
        if (id === 'house_43') return HttpResponse.json({ detail: 'Simulated failure' }, { status: 503 })
        return HttpResponse.json((worldFixtures.interiors as Record<string, object>)[id]!)
      }),
    )
    const raced = renderWithStrata(
      <WorldExplorerView initialMode="interior" initialPack="house_42" webgpuAvailable={false} onExit={() => undefined} />,
    )
    expect(await screen.findByText('Market Town')).toBeInTheDocument()
    const host = screen.getByLabelText('Market Town 3D world explorer').parentElement!
    fireEvent.pointerDown(host, { clientX: 50, clientY: 50 })
    fireEvent.pointerMove(host, { clientX: 70, clientY: 60 })
    fireEvent.pointerUp(host, { clientX: 70, clientY: 60 })

    // Supersede the pending house_42 load by starting bakery load, then leaving to Bird's Eye.
    await userEvent.click(screen.getByRole('button', { name: /Corner Bakery/ }))
    await userEvent.click(screen.getByRole('button', { name: /Clock Tower/ }))
    resolveStale(HttpResponse.json(worldFixtures.interiors.house_42))
    resolveStaleErr(HttpResponse.json({ detail: 'stale error' }, { status: 503 }))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(screen.getAllByText("Bird's Eye").length).toBeGreaterThan(0)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    // Enter house_42 successfully, then fail switching to house_43 -> selection stays on 42 Market Row.
    await userEvent.click(screen.getByRole('button', { name: /42 Market Row/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Open & Enter' }))
    expect(await screen.findByText('42 Market Row · Hallway')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /43 Market Row/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('503')
    expect(screen.getByRole('heading', { level: 3, name: '42 Market Row' })).toBeInTheDocument()

    // MSW mock supports tier names, chunk slicing, rejects unknown complexity (400), and distinguishes exterior-only (400) from unknown building (404).
    server.resetHandlers()
    const simpleRes = await fetch('/api/world/town?complexity=simple')
    expect(simpleRes.status).toBe(200)
    expect((await simpleRes.json()).town.fixtures).toHaveLength(8)
    const chunkRes = await fetch('/api/world/town?chunks=1,-1')
    expect(chunkRes.status).toBe(200)
    expect((await chunkRes.json()).town.buildings.map((b: { id: string }) => b.id)).toContain('theatre')
    expect((await fetch('/api/world/town?chunks=bad')).status).toBe(400)
    const chunkEpRes = await fetch('/api/world/chunks/1/-1?seed=37')
    expect(chunkEpRes.status).toBe(200)
    const chunkBody = await chunkEpRes.json()
    expect([chunkBody.seed, chunkBody.town.seed]).toEqual([37, 37])
    expect(chunkBody.town.buildings.map((b: { id: string }) => b.id)).toContain('theatre')
    for (const d of chunkBody.districts as {
      center_x: number
      center_z: number
      chunk_coords: [number, number][]
      building_ids: string[]
    }[]) {
      expect(d.chunk_coords).toEqual([[1, -1]])
      const members = (chunkBody.town.buildings as { id: string; x: number; z: number }[]).filter(b => d.building_ids.includes(b.id))
      expect(d.center_x).toBe(Math.round((members.reduce((a, b) => a + b.x, 0) / members.length) * 100) / 100)
      expect(d.center_z).toBe(Math.round((members.reduce((a, b) => a + b.z, 0) / members.length) * 100) / 100)
    }
    expect((await fetch('/api/world/chunks/1/-1?seed=-1')).status).toBe(422)
    expect((await fetch('/api/world/chunks/x/0')).status).toBe(422)
    expect((await fetch('/api/world/chunks/0/0?complexity=99')).status).toBe(400)
    expect((await fetch('/api/taxonomy/v1/find?name=duck')).status).toBe(200)
    expect((await fetch('/api/taxonomy/v1/find?name=no_such_thing')).status).toBe(404)
    const seeded = await (await fetch('/api/world/town?seed=27')).json()
    expect([seeded.seed, seeded.town.seed]).toEqual([27, 27])
    for (const seed of ['-1', '2147483648', 'x', '', '1e2']) expect((await fetch(`/api/world/town?seed=${seed}`)).status).toBe(422)
    const badRes = await fetch('/api/world/town?complexity=99')
    expect(badRes.status).toBe(400)
    const extRes = await fetch('/api/world/buildings/clock_tower/interior')
    expect(extRes.status).toBe(400)
    expect(await extRes.json()).toEqual({ detail: 'Clock Tower has no enterable interior yet.' })
    const missingRes = await fetch('/api/world/buildings/ghost/interior')
    expect(missingRes.status).toBe(404)
    raced.unmount()
  }, 15000)
})
