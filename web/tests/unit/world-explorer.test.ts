import { createApp, createManualClock, MODEL_ASSET_TYPE, type ModelAsset } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { etchInstanceUrl, etchModelUrl, type WorldDistrictSlice, type WorldInteriorPayload } from '../../src/api'
import {
  canonicalAxisToEngine,
  canonicalHingeLimitsToEngine,
  canonicalToEnginePos,
  canonicalToZUpPos,
  canonicalYawToEngineDeg,
  chooseDetailLevel,
  createFloatingOrigin,
  createLodController,
  engineToCanonicalPos,
  intersectRayAabb,
  intersectRayGround,
  isPointInsideVolume,
  openWorldScene,
  zUpToCanonicalPos,
} from '../../src/engine'
import {
  activeChunkKeysForCamera,
  BIRDS_EYE_MAX_DIST,
  BIRDS_EYE_MIN_DIST,
  birdsEyeCameraPose,
  buildingFootprintHalfExtents,
  cameraPoseToEngine,
  chunkKey,
  currentRoomOf,
  enterBuildingState,
  evaluateContainerState,
  findPath,
  findWorldPath,
  focusOnBuilding,
  focusOnDistrict,
  formatMinutes,
  initialBirdsEye,
  interiorCameraPose,
  lookStreet,
  nearestNetworkNode,
  nearbyEnterableDoor,
  orbitBirdsEye,
  panBirdsEye,
  setFixtureOpenness,
  stepInteriorWalk,
  stepStreetWalk,
  streetCameraPose,
  streetStartState,
  zoomBirdsEye,
} from '../../src/games/world-explorer/navigation'
import { buildBuildingInterior, buildTownExterior, etchGlbBudget } from '../../src/games/world-explorer/scene-builder'
import worldFixtures from '../../src/mocks/worldFixtures.json'
import { SKY_PRESETS } from '../../src/town'

const simpleSlice = worldFixtures.towns['1'] as unknown as WorldDistrictSlice
const slice = worldFixtures.town as unknown as WorldDistrictSlice
const ornateSlice = worldFixtures.towns['4'] as unknown as WorldDistrictSlice
const house42 = worldFixtures.interiors.house_42 as unknown as WorldInteriorPayload
const house43 = worldFixtures.interiors.house_43 as unknown as WorldInteriorPayload
const cottage1 = worldFixtures.interiors.cottage_1 as unknown as WorldInteriorPayload
const potionShop = worldFixtures.interiors.potion_shop as unknown as WorldInteriorPayload
const bakery = worldFixtures.interiors.bakery as unknown as WorldInteriorPayload
const theatre = worldFixtures.interiors.theatre as unknown as WorldInteriorPayload

const stubNodeDom = () => {
  vi.stubGlobal('document', {
    baseURI: 'http://game/',
    querySelector: () => null,
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('frames', () => {
  it('converts positions, yaw, axes, and hinge limits between canonical, Z-up, and ignifx LH Y-up', () => {
    expect(canonicalToEnginePos([2, 3, 4])).toEqual([-2, 3, 4])
    expect(engineToCanonicalPos([-2, 3, 4])).toEqual([2, 3, 4])
    expect(zUpToCanonicalPos([1, 2, 3])).toEqual([1, 3, -2])
    expect(canonicalToZUpPos([1, 3, -2])).toEqual([1, 2, 3])
    expect(canonicalYawToEngineDeg(90)).toBe(-90)
    expect(canonicalAxisToEngine([1, 0, 1])).toEqual([-1, 0, 1])
    expect(canonicalHingeLimitsToEngine(0, 90)).toEqual([-90, -0])
  })

  it('checks exact containment inside a local usable volume', () => {
    const vol = { center: [0, 0.24, 0] as const, size: [0.76, 0.16, 0.46] as const }
    expect(isPointInsideVolume([0, 0.22, 0], vol)).toBe(true)
    expect(isPointInsideVolume([0.38, 0.32, 0.23], vol)).toBe(true)
    expect(isPointInsideVolume([0.4, 0.22, 0], vol)).toBe(false)
    expect(isPointInsideVolume([0, 0.1, 0], vol)).toBe(false)
    expect(isPointInsideVolume([0, 0.22, 0.3], vol)).toBe(false)
  })

  it('recenters floating origin only past threshold and converts world <-> local cleanly', () => {
    const fo = createFloatingOrigin(48)
    expect(fo.origin()).toEqual([0, 0, 0])
    expect(fo.recenter([10, 0, 10])).toEqual({ shifted: false, origin: [0, 0, 0], delta: [0, 0, 0] })
    const shift = fo.recenter([52, 0, 18])
    expect(shift).toEqual({ shifted: true, origin: [48, 0, 16], delta: [48, 0, 16] })
    expect(fo.toLocal([50, 1, 20])).toEqual([2, 1, 4])
    expect(fo.toWorld([2, 1, 4])).toEqual([50, 1, 20])
  })
})

describe('distance LOD controller', () => {
  it('chooses detail levels with hysteresis and bounds', () => {
    expect(chooseDetailLevel(10, null)).toBe('full')
    expect(chooseDetailLevel(20, null)).toBe('medium')
    expect(chooseDetailLevel(40, null)).toBe('low')
    expect(chooseDetailLevel(60, null)).toBe('tiny')
    expect(chooseDetailLevel(100, null)).toBe('speck')

    // Hysteresis holds inside deadband, then steps coarser/finer cleanly.
    expect(chooseDetailLevel(18, 'full')).toBe('full')
    expect(chooseDetailLevel(19, 'full')).toBe('medium')
    expect(chooseDetailLevel(14, 'medium')).toBe('medium')
    expect(chooseDetailLevel(13, 'medium')).toBe('full')
    expect(chooseDetailLevel(100, 'full')).toBe('speck')
    expect(chooseDetailLevel(5, 'speck')).toBe('full')

    // Respects finest/coarsest bounds and custom thresholds.
    expect(chooseDetailLevel(2, null, { finest: 'medium', coarsest: 'low' })).toBe('medium')
    expect(chooseDetailLevel(100, 'speck', { finest: 'medium', coarsest: 'low', bands: { full: 10, medium: 20, hysteresis: 1 } })).toBe(
      'low',
    )
    expect(chooseDetailLevel(2, 'full', { finest: 'medium' })).toBe('medium')
  })

  it('loads coarse levels afar, upgrades up close, falls back on failure, caches, and ignores late callbacks after dispose', () => {
    const groups: { place: ReturnType<typeof vi.fn>; turn: ReturnType<typeof vi.fn>; visible: ReturnType<typeof vi.fn> }[] = []
    const calls: { url: string; onLoad: () => void; instead: () => void; visible: ReturnType<typeof vi.fn> }[] = []
    const makeBlock = () => ({ place: vi.fn(), turn: vi.fn(), visible: vi.fn() })
    const fakeScene = {
      group: () => {
        const g = makeBlock()
        groups.push(g)
        return g
      },
      model: (url: string, opts: { onLoad?: () => void; instead: () => void }) => {
        const b = makeBlock()
        calls.push({ url, onLoad: opts.onLoad!, instead: opts.instead, visible: b.visible })
        return b
      },
    } as never

    const ctrl = createLodController(fakeScene)
    const onLoadSpy = vi.fn()
    const standInSpy = vi.fn()
    ctrl.add({
      at: [0, 0, 0],
      turn: 90,
      supportsLod: true,
      urlFor: level => `/m?detail=${level}`,
      onLoad: onLoadSpy,
      instead: standInSpy,
    })
    ctrl.add({
      at: [0, 0, 0],
      supportsLod: false,
      urlFor: level => `/b?detail=${level}`,
      instead: vi.fn(),
    })

    // Far away: plain model asks for `tiny` (60m), non-LOD always asks for `full`.
    ctrl.update([0, 0, 60])
    expect(calls.map(c => c.url)).toEqual(['/m?detail=tiny', '/b?detail=full'])
    // Repeated update while loading does not re-fetch.
    ctrl.update([0, 0, 60])
    expect(calls).toHaveLength(2)

    // `tiny` fails (e.g. HTTP 422) -> falls back to `low`; `low` loads and displays.
    calls[0]!.instead()
    expect(calls[2]!.url).toBe('/m?detail=low')
    calls[2]!.onLoad()
    expect(onLoadSpy).toHaveBeenCalledTimes(1)
    expect(standInSpy).not.toHaveBeenCalled()
    expect(calls[2]!.visible).toHaveBeenLastCalledWith(true)

    // Non-LOD resolves without onLoad callback.
    calls[1]!.onLoad()
    expect(calls[1]!.visible).toHaveBeenLastCalledWith(true)

    // Move closer to `full`, but trigger a late load after switching target back to `low`.
    ctrl.update([0, 0, 5])
    expect(calls[3]!.url).toBe('/m?detail=full')
    ctrl.update([0, 0, 40]) // back to `low` (already ready -> stays shown)
    calls[3]!.onLoad() // late `full` arrives while target is `low` -> stays cached & hidden
    expect(calls[3]!.visible).toHaveBeenLastCalledWith(false)

    // Move back up close: switches instantly from cache without re-fetching.
    const countBefore = calls.length
    ctrl.update([0, 0, 5])
    expect(calls).toHaveLength(countBefore)
    expect(calls[2]!.visible).toHaveBeenLastCalledWith(false)
    expect(calls[3]!.visible).toHaveBeenLastCalledWith(true)

    // Separate entry where low/medium/full all fail -> draws stand-in once, then a higher `speck` succeeds and hides it.
    const failStandIn = vi.fn()
    const ctrl2 = createLodController(fakeScene)
    ctrl2.add({
      at: [0, 0, 0],
      supportsLod: true,
      urlFor: level => `/f?detail=${level}`,
      instead: failStandIn,
    })
    ctrl2.update([0, 0, 40]) // low
    calls.at(-1)!.instead() // -> medium
    calls.at(-1)!.instead() // -> full
    calls.at(-1)!.instead() // all <= low failed -> standIn created
    expect(failStandIn).toHaveBeenCalledTimes(1)
    ctrl2.update([0, 0, 40]) // still all failed -> does not recreate standIn
    expect(failStandIn).toHaveBeenCalledTimes(1)
    ctrl2.update([0, 0, 100]) // speck unrequested -> succeeds & hides standIn
    expect(calls.at(-1)!.url).toBe('/f?detail=speck')
    calls.at(-1)!.onLoad()
    expect(groups.at(-1)!.visible).toHaveBeenCalledWith(false)

    // Disposing ignores subsequent update, onLoad, and instead callbacks.
    ctrl2.update([0, 0, 60]) // tiny loading
    const pendingTiny = calls.at(-1)!
    const told = () => [...calls, ...groups].map(({ visible }) => visible.mock.calls.length)
    const before = told()
    ctrl2.dispose()
    ctrl2.update([0, 0, 5])
    pendingTiny.onLoad()
    pendingTiny.instead()
    expect(told()).toEqual(before) // nothing is shown, hidden or asked for
    expect(failStandIn).toHaveBeenCalledTimes(1)

    // Synchronous onLoad fired inside scene.model() resolves safely once state is assigned.
    const syncBlock = { visible: vi.fn(), place: vi.fn(), turn: vi.fn(), pose: vi.fn(), scale: vi.fn(), entity: {} }
    const syncScene = {
      group: () => ({ visible: vi.fn(), place: vi.fn(), turn: vi.fn(), pose: vi.fn(), scale: vi.fn(), entity: {} }),
      model: (_url: string, opts: { onLoad?: () => void }) => {
        opts.onLoad?.()
        return syncBlock
      },
    } as never
    const syncLoaded = vi.fn()
    const syncCtrl = createLodController(syncScene)
    syncCtrl.add({
      at: [0, 0, 0],
      supportsLod: false,
      urlFor: level => `/s?detail=${level}`,
      onLoad: syncLoaded,
      instead: vi.fn(),
    })
    syncCtrl.update([0, 0, 5])
    expect(syncLoaded).toHaveBeenCalledWith('full', syncBlock)
    expect(syncBlock.visible).toHaveBeenLastCalledWith(true)
  })
})

describe('world-stage pure helpers', () => {
  it('intersects rays with AABBs and the ground plane', () => {
    expect(intersectRayAabb([0, 1, 5], [0, 0, -1], [0, 1, 0], [2, 2, 2])).toBeCloseTo(4)
    expect(intersectRayAabb([5, 1, 5], [0, 0, -1], [0, 1, 0], [2, 2, 2])).toBeNull()
    expect(intersectRayAabb([0, 1, 5], [0, 0, 1], [0, 1, 0], [2, 2, 2])).toBeNull()
    // Parallel ray inside vs outside slab
    expect(intersectRayAabb([0, 1, 0], [0, 0, 0], [0, 1, 0], [2, 2, 2])).toBe(0)
    expect(intersectRayAabb([5, 1, 0], [0, 0, 0], [0, 1, 0], [2, 2, 2])).toBeNull()

    expect(intersectRayGround([0, 4, 0], [0, -1, 0], 0)).toEqual([0, 0, 0])
    expect(intersectRayGround([0, 4, 0], [0, 1, 0], 0)).toBeNull()
    expect(intersectRayGround([0, 4, 0], [1, 0, 0], 0)).toBeNull()
  })
})

describe('openWorldScene and scene-builder', () => {
  it('supports glides, shared astronomical sky, Etch GLBs with fallbacks, picking, exteriors, and interiors', async () => {
    stubNodeDom()
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(new Uint8Array([0x67, 0x6c, 0x54, 0x46]), { status: 200 })))
    const clock = createManualClock()
    const app = await createApp({ headless: true, clock, logLevel: 'error' })
    const onFrame = vi.fn()
    const scene = openWorldScene(app, onFrame, {
      initialFrom: [0, 20, 30],
      initialAt: [0, 0, 0],
    })

    // First pass: every Etch GLB load fails so every building/fixture/item stand-in branch runs (including bushes & bollards).
    vi.stubGlobal('location', { search: '?quality=low' })
    const loadSpy = vi.spyOn(app.assets, 'loadAsync').mockRejectedValue(new Error('offline'))
    // Capture skyDome.block.place calls to verify recentering rebases the sky eye.
    const skyPlaces: [number, number, number][] = []
    const origSkyDome = scene.skyDome.bind(scene)
    const skyDomeSpy = vi.spyOn(scene, 'skyDome').mockImplementation((radius, size, draw) => {
      const dome = origSkyDome(radius, size, draw)
      const origPlace = dome.block.place.bind(dome.block)
      vi.spyOn(dome.block, 'place').mockImplementation((x, y, z) => {
        skyPlaces.push([x, y, z])
        origPlace(x, y, z)
      })
      return dome
    })
    const ext = buildTownExterior(scene, ornateSlice)
    skyDomeSpy.mockRestore()
    // Calling stepFrame before applySky is a safe no-op; wait for rejected GLB callbacks so lampBulbs populates before applySky.
    const registered: string[] = []
    const origRegister = scene.registerPickTarget.bind(scene)
    const regSpy = vi.spyOn(scene, 'registerPickTarget').mockImplementation(target => {
      registered.push(target.id)
      origRegister(target)
    })
    ext.stepFrame()
    await new Promise(resolve => setTimeout(resolve, 20))
    const night = ext.applySky(60, SKY_PRESETS.winter)
    expect(night.lampGlow).toBe(1)
    const noon = ext.applySky(720, SKY_PRESETS.summer)
    expect(noon.lampGlow).toBe(0)
    // Canonical [-54, 1.65, 38] => engine [54, 1.65, 38] (chunk -2,1): hides chunk 1,0 (freight_depot) without shifting origin.
    scene.setCamera([54, 1.65, 38], [58, 1.65, 38], 58, 0)
    registered.length = 0
    ext.syncView('street')
    expect(ext.originOffset()).toEqual([0, 0, 0])
    expect(registered.length).toBeGreaterThan(0)
    expect(registered.length).toBeLessThan(ornateSlice.town.buildings.length)
    expect(registered).not.toContain('freight_depot')
    // stepFrame('street') shifts origin to [48, 0, 32] and passes the rebased eye [6, 1.65, 6] to skyRig.
    registered.length = 0
    const shifted = ext.stepFrame('street')
    expect(shifted.shifted).toBe(true)
    expect(ext.originOffset()).toEqual([48, 0, 32])
    expect(registered).not.toContain('freight_depot')
    expect(skyPlaces.at(-1)).toEqual([6, 1.65, 6])
    expect(loadSpy).toHaveBeenCalled()
    expect(scene.cameraEye()[1]).toBeCloseTo(1.65)
    registered.length = 0
    ext.stepFrame('birdseye')
    expect(registered).toHaveLength(ornateSlice.town.buildings.length)
    expect(registered).toContain('freight_depot')
    regSpy.mockRestore()
    ext.dispose()

    // Second pass: real GLB asset loads succeed via stubbed fetch for exterior models (including clock_tower hand turns).
    vi.stubGlobal('location', { search: '' })
    loadSpy.mockRestore()
    const realHandle = await app.assets.loadAsync<ModelAsset>('http://game/mock.glb', { type: MODEL_ASSET_TYPE })
    Object.defineProperty(realHandle, 'value', { value: { lite: {} } })
    const loadOkSpy = vi.spyOn(app.assets, 'loadAsync').mockResolvedValue(realHandle)
    const extOk = buildTownExterior(scene, slice)
    extOk.applySky(780, SKY_PRESETS.spring)
    await new Promise(resolve => setTimeout(resolve, 20))
    // Buildings always request `detail=full`; far fixtures request coarse levels and upgrade up close.
    const requestedUrls = () => loadOkSpy.mock.calls.map(([arg]) => (typeof arg === 'string' ? arg : ''))
    expect(
      requestedUrls().some(
        url => url.includes('clock%20tower') && url.includes('detail=full') && url.includes('normalize=true&max_texture=512'),
      ),
    ).toBe(true)
    expect(requestedUrls().some(url => url.includes('townhouse') && url.includes('material.walls=brick+material'))).toBe(true)
    expect(
      requestedUrls().some(
        url => url.includes('deciduous%20tree') && /detail=(low|tiny|speck)/.test(url) && url.includes('normalize=true&max_texture=256'),
      ),
    ).toBe(true)
    // Move camera close to square: upgrades trees/benches toward `full`.
    scene.setCamera([0, 1.65, 2], [0, 1.65, -2], 58, 0)
    extOk.stepFrame('street')
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(requestedUrls().some(url => url.includes('bench') && url.includes('detail=full'))).toBe(true)
    extOk.dispose()

    // Simple tier caps exterior GLB textures to 128px; Ornate keeps full-detail buildings un-capped while capping coarse LODs.
    const beforeSimple = loadOkSpy.mock.calls.length
    const extSimple = buildTownExterior(scene, simpleSlice)
    await new Promise(resolve => setTimeout(resolve, 10))
    const simpleUrls = requestedUrls().slice(beforeSimple)
    expect(simpleUrls.some(url => url.includes('clock%20tower') && url.includes('normalize=true&max_texture=128'))).toBe(true)
    extSimple.dispose()

    scene.setCamera([0, 28, 42], [0, 2, 0], 46, 0)
    const beforeOrnate = loadOkSpy.mock.calls.length
    const extOrnate = buildTownExterior(scene, ornateSlice)
    await new Promise(resolve => setTimeout(resolve, 10))
    const ornateUrls = requestedUrls().slice(beforeOrnate)
    expect(
      ornateUrls.some(
        url => url.includes('clock%20tower') && url.includes('detail=full') && !url.includes('max_texture') && !url.includes('normalize'),
      ),
    ).toBe(true)
    expect(
      ornateUrls.some(
        url =>
          url.includes('deciduous%20tree') && /detail=(medium|low|tiny|speck)/.test(url) && url.includes('normalize=true&max_texture=512'),
      ),
    ).toBe(true)
    extOrnate.dispose()
    scene.clear()

    // Smooth camera glide + snap.
    scene.setCamera([10, 12, 18], [0, 1, 0], 50, 0.5)
    await app.start()
    app.step(0.25)
    app.step(0.5)
    expect(onFrame).toHaveBeenCalled()
    scene.setCamera([0, 20, 30], [0, 0, 0], undefined, 0)

    // Picking: no surface -> null, missing ray -> null, target hit vs closer target vs ground hit.
    const surface = vi.spyOn(app.renderer, 'surface', 'get')
    surface.mockReturnValue(undefined as never)
    expect(scene.pickAt(0.5, 0.5)).toBeNull()

    surface.mockReturnValue({ width: 800, height: 600 } as unknown as HTMLCanvasElement)
    const { Camera } = await import('@ignifx/core')
    const cam = scene.camera.getComponent(Camera)!
    const raySpy = vi.spyOn(cam, 'screenToRay')
    raySpy.mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 0, y: 20, z: 30 })
      Object.assign(out!.direction, { x: 0, y: -20, z: -30 })
      return out!
    })
    scene.clearPickTargets()
    scene.registerPickTarget({ id: 'miss', kind: 'building', center: [99, 99, 99], size: [1, 1, 1] })
    scene.registerPickTarget({ id: 'near', kind: 'building', center: [0, 2, 3], size: [4, 4, 4] })
    scene.registerPickTarget({ id: 'far', kind: 'building', center: [0, 0, 0], size: [4, 4, 4] })
    const hitTarget = scene.pickAt(0.5, 0.5)
    expect(hitTarget).toMatchObject({ kind: 'target', target: { id: 'near' } })

    scene.clearPickTargets()
    const hitGround = scene.pickAt(0.5, 0.6)
    expect(hitGround).toMatchObject({ kind: 'ground' })

    // No ground hit when looking up.
    raySpy.mockImplementation((_x, _y, out) => {
      Object.assign(out!.origin, { x: 0, y: 2, z: 0 })
      Object.assign(out!.direction, { x: 0, y: 1, z: -1 })
      return out!
    })
    expect(scene.pickAt(0.5, 0.5)).toBeNull()
    raySpy.mockRestore()

    // Interior build covers GLB fallback paths (fixtures + items) and articulated drawers.
    loadOkSpy.mockRejectedValue(new Error('offline'))
    const h42Ctrl = buildBuildingInterior(scene, house42, { cabinet_4201: 0.4 })
    h42Ctrl.setOpenness('cabinet_4201', 1)
    h42Ctrl.setOpenness('missing', 0.5)
    await new Promise(resolve => setTimeout(resolve, 10))
    buildBuildingInterior(scene, house43, {})
    const addSpy = vi.spyOn(scene, 'add')
    buildBuildingInterior(scene, potionShop, {})
    await new Promise(resolve => setTimeout(resolve, 10))
    expect(requestedUrls().some(url => url.includes('potion%20shop') && url.includes('variant=counter'))).toBe(true)
    expect(requestedUrls().some(url => url.includes('potion%20shop') && url.includes('colour='))).toBe(true)
    expect(addSpy.mock.calls.every(([, opts]) => opts.colour !== '')).toBe(true)
    expect(addSpy.mock.calls.some(([, opts]) => opts.colour === '#5f9a61')).toBe(true)
    expect(potionShop.items.find(i => i.instance_id.includes('cactus'))!.asset_hint.colour).toBe('')
    addSpy.mockRestore()
    const beforeBakery = loadOkSpy.mock.calls.length
    buildBuildingInterior(scene, bakery, {})
    await new Promise(resolve => setTimeout(resolve, 10))
    const bakeryUrls = requestedUrls().slice(beforeBakery)
    expect(bakeryUrls.some(url => url.includes('bread') && url.includes('detail=full') && !url.includes('max_texture'))).toBe(true)
    const beforeSimpleBakery = loadOkSpy.mock.calls.length
    buildBuildingInterior(scene, bakery, {}, 1)
    buildBuildingInterior(
      scene,
      { ...bakery, fixtures: bakery.fixtures.map(f => (f.kind === 'shelf' ? { ...f, asset: null, tiers: [] } : f)) },
      {},
    )
    await new Promise(resolve => setTimeout(resolve, 10))
    const simpleBakeryUrls = requestedUrls().slice(beforeSimpleBakery)
    expect(
      simpleBakeryUrls.some(url => url.includes('bread') && url.includes('detail=full') && url.includes('normalize=true&max_texture=256')),
    ).toBe(true)
    buildBuildingInterior(scene, cottage1, {})

    // The depot is the game's warehouse, with the floor raised to where a visitor walks, and dust that drifts.
    const beforeDepot = loadOkSpy.mock.calls.length
    const depot = { ...bakery, game_slug: 'freight-shift', fixtures: [], items: [] }
    // Its walls and floors are lifted to the town's level, where a visitor walks.
    const lifted: number[] = []
    const laySurface = scene.surface
    vi.spyOn(scene, 'surface').mockImplementation(mesh => {
      const made = laySurface(mesh)
      return {
        ...made,
        place: (x: number, y: number, z: number) => {
          lifted.push(y)
          made.place(x, y, z)
        },
      }
    })
    const depotCtrl = buildBuildingInterior(scene, depot, {})
    expect(lifted).toEqual(Array(lifted.length).fill(0.6))
    expect(lifted.length).toBeGreaterThan(5)
    depotCtrl.step!(0.1)
    await new Promise(resolve => setTimeout(resolve, 10))
    expect(
      requestedUrls()
        .slice(beforeDepot)
        .some(url => url.includes('works-crane')),
    ).toBe(true)
    buildBuildingInterior(scene, theatre, {})

    scene.dispose()
    app.dispose()
  })

  it('computes Etch GLB texture budgets and encodes normalize/max_texture query parameters', () => {
    expect(etchGlbBudget(1, 'full', false, 'exterior')).toEqual({ normalize: true, maxTexture: 128 })
    expect(etchGlbBudget(1, 'full', false, 'interior')).toEqual({ normalize: true, maxTexture: 256 })
    expect(etchGlbBudget(1, 'medium', true)).toEqual({ normalize: true, maxTexture: 128 })
    expect(etchGlbBudget(2, 'full', true, 'exterior')).toEqual({ normalize: true, maxTexture: 256 })
    expect(etchGlbBudget(2, 'medium', true, 'exterior')).toEqual({ normalize: true, maxTexture: 128 })
    expect(etchGlbBudget(2, 'full', true, 'interior')).toEqual({ normalize: true, maxTexture: 256 })
    expect(etchGlbBudget(2, 'full', false, 'exterior')).toEqual({ normalize: true, maxTexture: 512 })
    expect(etchGlbBudget(2, 'medium', false, 'exterior')).toEqual({ normalize: true, maxTexture: 256 })
    expect(etchGlbBudget(3, 'full', true, 'exterior')).toEqual({ normalize: true, maxTexture: 256 })
    expect(etchGlbBudget(3, 'medium', true, 'exterior')).toEqual({ normalize: true, maxTexture: 128 })
    expect(etchGlbBudget(3, 'full', true, 'interior')).toEqual({ normalize: true, maxTexture: 512 })
    expect(etchGlbBudget(4, 'full', true, 'exterior')).toEqual({ normalize: true, maxTexture: 512 })
    expect(etchGlbBudget(5, 'low', true, 'exterior')).toEqual({ normalize: true, maxTexture: 256 })
    expect(etchGlbBudget(3, 'full', false, 'interior')).toEqual({})
    expect(etchGlbBudget(4, 'full', false, 'exterior')).toEqual({})
    expect(etchGlbBudget(4, 'medium', false, 'exterior')).toEqual({ normalize: true, maxTexture: 512 })
    expect(etchGlbBudget(3, 'full', false, 'exterior')).toEqual({ normalize: true, maxTexture: 512 })
    expect(etchGlbBudget(3, 'medium', false, 'exterior')).toEqual({ normalize: true, maxTexture: 256 })

    expect(etchModelUrl('clock tower', '', 'full', '', '', {}, {}, { normalize: true, maxTexture: 256 })).toContain(
      'detail=full&normalize=true&max_texture=256',
    )
    expect(etchModelUrl('clock tower', '', 'full')).not.toContain('max_texture')
    expect(etchInstanceUrl(7, undefined, 'medium', { normalize: true, maxTexture: 512 })).toContain(
      'detail=medium&normalize=true&max_texture=512',
    )
    expect(etchInstanceUrl(7)).not.toContain('normalize')
  })

  it('handles reduced motion and explicit sky colour cleanly', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const scene = openWorldScene(app, () => undefined, {
      initialFrom: [0, 10, 10],
      initialAt: [0, 0, 0],
      fov: 60,
      sky: '#223344',
    })
    scene.setCamera([4, 5, 6], [0, 0, 0], 45, 2)
    expect(scene.cameraEye()).toEqual([4, 5, 6])
    scene.dispose()
    app.dispose()
  })
})

describe('navigation pure logic', () => {
  it('handles bird’s-eye orbit, pan, zoom threshold, focus, and pose', () => {
    const start = initialBirdsEye()
    expect(birdsEyeCameraPose(start).fov).toBe(46)
    const orbited = orbitBirdsEye(start, 40, -1000)
    expect(orbited.pitchDeg).toBe(16)
    const panned = panBirdsEye(start, 100, -100)
    expect([panned.focusX, panned.focusZ]).toEqual([52, -36])
    const zOut = zoomBirdsEye({ ...start, distance: 80 }, 500)
    expect(zOut.state.distance).toBe(BIRDS_EYE_MAX_DIST)
    expect(zOut.shouldEnterStreet).toBe(false)
    const zZero = zoomBirdsEye({ ...start, distance: 9 }, 0)
    expect(zZero.shouldEnterStreet).toBe(false)
    const zIn = zoomBirdsEye({ ...start, distance: 12 }, -200)
    expect(zIn.state.distance).toBe(BIRDS_EYE_MIN_DIST)
    expect(zIn.shouldEnterStreet).toBe(true)

    const h42 = slice.town.buildings.find(b => b.id === 'house_42')!
    const focused = focusOnBuilding(start, h42)
    expect([focused.focusX, focused.focusZ, focused.distance]).toEqual([h42.x, h42.z, 20])
    expect(cameraPoseToEngine(birdsEyeCameraPose(focused)).at[0]).toBe(16)
    expect(buildingFootprintHalfExtents(h42)[0]).toBeCloseTo(3.2)

    const eastDistrict = slice.districts.find(d => d.id === 'east_quarter')!
    const focusedDist = focusOnDistrict(start, eastDistrict)
    expect([focusedDist.focusX, focusedDist.focusZ, focusedDist.distance]).toEqual([eastDistrict.center_x, eastDistrict.center_z, 44])
    expect(chunkKey(1, -1)).toBe('1,-1')
    const active = activeChunkKeysForCamera(34, -12, 1, 32)
    expect(active.has('1,-1')).toBe(true)
    expect(active.has('-2,2')).toBe(false)
  })

  it('finds A* paths via shared town.findPath across the bridge and nearest nodes', () => {
    const path = findWorldPath(slice, 'n_h42', 'n_cottage')
    expect(path[0]).toBe('n_h42')
    expect(path.at(-1)).toBe('n_cottage')
    expect(path).toContain('n_bridge_n')
    expect(path).toContain('n_bridge_s')

    expect(findPath(slice.town.network, 'n_h42', 'n_h42')).toEqual(['n_h42'])
    expect(findPath(slice.town.network, 'missing', 'n_h42')).toEqual([])
    expect(nearestNetworkNode([], 0, 0)).toBeNull()
    expect(nearestNetworkNode(slice.town.network.nodes, -16, -5.6)?.id).toBe('n_h42')
  })

  it('steps street walk with building collision, water blocking, bridge crossing, and doorway proximity', () => {
    expect(streetStartState({ ...slice, town: { ...slice.town, network: { ...slice.town.network, nodes: [] } } })).toEqual({
      x: 0,
      z: 6.5,
      yawDeg: 180,
      pitchDeg: 0,
    })
    const start = streetStartState(slice, 'n_sq_south')
    const looked = lookStreet(start, 20, -400)
    expect(looked.yawDeg).toBeLessThan(start.yawDeg)
    expect(looked.pitchDeg).toBe(32)
    expect(streetCameraPose(looked).fov).toBe(58)

    // Facing North (yaw = 180°): strafing right moves East (+X), turning right decreases yaw.
    const strafedRight = stepStreetWalk({ x: 0, z: 6.5, yawDeg: 180, pitchDeg: 0 }, { forward: 0, right: 1 }, 0.2, slice)
    expect(strafedRight.x).toBeGreaterThan(0)
    const turnedRight = stepStreetWalk({ x: 0, z: 6.5, yawDeg: 180, pitchDeg: 0 }, { forward: 0, right: 0, turn: 1 }, 0.2, slice)
    expect(turnedRight.yawDeg).toBeLessThan(180)

    // Grass ground is split around the river so opaque grass never covers the water at (10, 18.5).
    expect(slice.town.grid.patches.map(p => p.name)).toEqual(expect.arrayContaining(['ground_north', 'ground_south']))
    const river = slice.town.grid.patches.find(p => p.name === 'river')!
    for (const p of slice.town.grid.patches.filter(t => t.surface === 'grass')) {
      const coversRiver = Math.abs(10 - p.x) <= p.width_m * 0.5 && Math.abs(18.5 - p.z) <= p.depth_m * 0.5 && p.y > river.y
      expect(coversRiver).toBe(false)
    }

    // Walk onto the bridge (allowed across river) vs straight into water (blocked).
    const onBridge = stepStreetWalk({ x: 0, z: 16, yawDeg: 0, pitchDeg: 0 }, { forward: 1, right: 0 }, 0.6, slice)
    expect(onBridge.z).toBeGreaterThan(16)
    const blockedWater = stepStreetWalk({ x: 10, z: 16, yawDeg: 0, pitchDeg: 0 }, { forward: 1, right: 0 }, 0.5, slice)
    expect(blockedWater.z).toBeLessThan(16.5)

    // World edge and building collision.
    const blockedEdge = stepStreetWalk({ x: 54.9, z: 6.5, yawDeg: 90, pitchDeg: 0 }, { forward: 1, right: 0 }, 0.5, slice)
    expect(blockedEdge.x).toBe(54.9)
    const blockedBldg = stepStreetWalk({ x: -16, z: -7.4, yawDeg: 180, pitchDeg: 0 }, { forward: 1, right: 0 }, 0.5, slice)
    expect(blockedBldg.z).toBeGreaterThan(-7.76)

    expect(nearbyEnterableDoor({ x: -16, z: -6.0, yawDeg: 0, pitchDeg: 0 }, slice)?.id).toBe('house_42')
    expect(nearbyEnterableDoor({ x: 0, z: 1.0, yawDeg: 0, pitchDeg: 0 }, slice)).toBeNull()
  })

  it('steps interior walk, toggles drawer openness, formats time, and evaluates BDDL containers', () => {
    const state = enterBuildingState(house42)
    expect(state.yawDeg).toBe(180)
    expect(interiorCameraPose(state).fov).toBe(60)
    expect(currentRoomOf(state, house42).id).toBe('hallway')
    const moved = stepInteriorWalk(state, { forward: 1, right: 0, turn: 0.5 }, 0.5, house42)
    expect(moved.z).toBeLessThan(state.z)
    // Blocked by exterior wall & partition wall, but walks cleanly under doorway lintel into kitchen.
    const wallBlocked = stepInteriorWalk({ ...state, x: 0, z: 3.3, yawDeg: 0 }, { forward: 1, right: 0 }, 0.5, house42)
    expect(wallBlocked.z).toBeLessThan(3.45)
    const partBlocked = stepInteriorWalk({ ...state, x: -2, z: 0.4, yawDeg: 180 }, { forward: 1, right: 0 }, 0.5, house42)
    expect(partBlocked.z).toBeGreaterThan(0.3)
    let walked = { ...state, x: 0, z: 2.3, yawDeg: 180 }
    for (let i = 0; i < 40; i++) walked = stepInteriorWalk(walked, { forward: 1, right: 0 }, 0.05, house42)
    expect(currentRoomOf(walked, house42).id).toBe('kitchen')
    expect(currentRoomOf({ ...state, x: 99, z: 99 }, house42).id).toBe('hallway')
    expect(enterBuildingState({ ...house42, spawn_yaw_deg: 90 }).yawDeg).toBe(90)

    const closed = setFixtureOpenness(state, 'cabinet_4201', -1)
    expect(closed.openness.cabinet_4201).toBe(0)
    expect(formatMinutes(0)).toBe('00:00')
    expect(formatMinutes(660)).toBe('11:00')
    expect(formatMinutes(-15)).toBe('23:45')

    const cab42 = house42.fixtures.find(f => f.id === 'cabinet_4201')!
    const evOpen = evaluateContainerState(house42, cab42, 0.4)
    expect(evOpen.status).toBe('populated')
    expect(evOpen.travelM).toBeCloseTo(0.14)
    expect(evOpen.isOpen).toBe(true)
    expect(evOpen.itemsInside).toHaveLength(6)
    expect(evOpen.bddlPredicates[0]).toBe('(open urn:strata:instance:drawer-4201)')
    expect(evOpen.bddlPredicates).toContain('(inside urn:strata:instance:fork-7841 urn:strata:instance:drawer-4201)')

    const evClosed = evaluateContainerState(house42, cab42, 0)
    expect(evClosed.bddlPredicates[0]).toBe('(not (open urn:strata:instance:drawer-4201))')

    const cab43 = house43.fixtures.find(f => f.id === 'cabinet_4301')!
    const evEmpty = evaluateContainerState(house43, cab43, 0.4)
    expect(evEmpty.status).toBe('empty')
    expect(evEmpty.travelM).toBeCloseTo(0.112)
    expect(evEmpty.itemsInside).toEqual([])

    const evUnknown = evaluateContainerState({ ...house43, contents_known: false }, cab43, 0.4)
    expect(evUnknown.status).toBe('unknown')
    expect(evUnknown.bddlPredicates).toEqual([])
  })
})
