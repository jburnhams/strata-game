import { createApp, createManualClock, MODEL_ASSET_TYPE, type ModelAsset } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import type { WorldDistrictSlice, WorldInteriorPayload } from '../../src/api'
import {
  canonicalAxisToEngine,
  canonicalHingeLimitsToEngine,
  canonicalToEnginePos,
  canonicalToZUpPos,
  canonicalYawToEngineDeg,
  engineToCanonicalPos,
  intersectRayAabb,
  intersectRayGround,
  isPointInsideVolume,
  openWorldScene,
  zUpToCanonicalPos,
} from '../../src/engine'
import {
  BIRDS_EYE_MAX_DIST,
  BIRDS_EYE_MIN_DIST,
  birdsEyeCameraPose,
  buildingFootprintHalfExtents,
  cameraPoseToEngine,
  currentRoomOf,
  enterBuildingState,
  evaluateContainerState,
  findPath,
  findWorldPath,
  focusOnBuilding,
  formatMinutes,
  initialBirdsEye,
  interiorCameraPose,
  lookStreet,
  nearestNetworkNode,
  nearbyEnterableDoor,
  orbitBirdsEye,
  panBirdsEye,
  resolveEtchDetail,
  setFurnitureOpenness,
  stepInteriorWalk,
  stepStreetWalk,
  streetCameraPose,
  streetStartState,
  zoomBirdsEye,
} from '../../src/games/world-explorer/navigation'
import { buildBuildingInterior, buildTownExterior } from '../../src/games/world-explorer/scene-builder'
import worldFixtures from '../../src/mocks/worldFixtures.json'
import { SKY_PRESETS } from '../../src/town'

const slice = worldFixtures.town as unknown as WorldDistrictSlice
const ornateSlice = worldFixtures.towns['4'] as unknown as WorldDistrictSlice
const house42 = worldFixtures.interiors.house_42 as unknown as WorldInteriorPayload
const house43 = worldFixtures.interiors.house_43 as unknown as WorldInteriorPayload
const cottage1 = worldFixtures.interiors.cottage_1 as unknown as WorldInteriorPayload
const potionShop = worldFixtures.interiors.potion_shop as unknown as WorldInteriorPayload
const bakery = worldFixtures.interiors.bakery as unknown as WorldInteriorPayload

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
})

describe('world-stage pure helpers', () => {
  it('resolves Etch GLB detail levels strictly for models that support LODs', () => {
    expect(resolveEtchDetail({ model_scale: 1, supports_lod: false }, 1, true)).toBe('')
    expect(resolveEtchDetail({ model_scale: 1, supports_lod: false }, 5, false)).toBe('')
    expect(resolveEtchDetail({ model_scale: 1, supports_lod: true }, 3, true)).toBe('low')
    expect(resolveEtchDetail({ model_scale: 1, supports_lod: true }, 1, false)).toBe('low')
    expect(resolveEtchDetail({ model_scale: 1, supports_lod: true }, 4, false)).toBe('full')
    expect(resolveEtchDetail({ model_scale: 1, supports_lod: true }, 3, false)).toBe('')
  })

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

    // First pass: every Etch GLB load fails so every building/prop/furniture/item stand-in branch runs (including bollards).
    const loadSpy = vi.spyOn(app.assets, 'loadAsync').mockRejectedValue(new Error('offline'))
    const ext = buildTownExterior(scene, ornateSlice)
    // Calling stepSky before applySky is a safe no-op; wait for rejected GLB callbacks so lampBulbs populates before applySky.
    ext.stepSky()
    await new Promise(resolve => setTimeout(resolve, 10))
    const night = ext.applySky(60, SKY_PRESETS.winter)
    expect(night.lampGlow).toBe(1)
    const noon = ext.applySky(720, SKY_PRESETS.summer)
    expect(noon.lampGlow).toBe(0)
    ext.stepSky()
    expect(loadSpy).toHaveBeenCalled()
    expect(scene.cameraEye()[1]).toBeCloseTo(20)
    ext.dispose()

    // Second pass: real GLB asset loads succeed via stubbed fetch for exterior models.
    loadSpy.mockRestore()
    const realHandle = await app.assets.loadAsync<ModelAsset>('http://game/mock.glb', { type: MODEL_ASSET_TYPE })
    Object.defineProperty(realHandle, 'value', { value: { lite: {} } })
    const loadOkSpy = vi.spyOn(app.assets, 'loadAsync').mockResolvedValue(realHandle)
    const extOk = buildTownExterior(scene, slice)
    extOk.applySky(780, SKY_PRESETS.spring)
    await new Promise(resolve => setTimeout(resolve, 10))
    extOk.dispose()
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

    // Interior build covers GLB fallback paths (furniture + items) and articulated drawers.
    loadOkSpy.mockRejectedValue(new Error('offline'))
    const h42Ctrl = buildBuildingInterior(scene, house42, { cabinet_4201: 0.4 })
    h42Ctrl.setOpenness('cabinet_4201', 1)
    h42Ctrl.setOpenness('missing', 0.5)
    await new Promise(resolve => setTimeout(resolve, 10))
    buildBuildingInterior(scene, house43, {})
    buildBuildingInterior(scene, potionShop, {})
    await new Promise(resolve => setTimeout(resolve, 10))
    buildBuildingInterior(scene, bakery, {}, 4)
    await new Promise(resolve => setTimeout(resolve, 10))
    buildBuildingInterior(scene, cottage1, {})

    scene.dispose()
    app.dispose()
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
    expect([panned.focusX, panned.focusZ]).toEqual([28, -28])
    const zOut = zoomBirdsEye({ ...start, distance: 60 }, 500)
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
    const blockedEdge = stepStreetWalk({ x: 30.9, z: 6.5, yawDeg: 90, pitchDeg: 0 }, { forward: 1, right: 0 }, 0.5, slice)
    expect(blockedEdge.x).toBe(30.9)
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

    const closed = setFurnitureOpenness(state, 'cabinet_4201', -1)
    expect(closed.openness.cabinet_4201).toBe(0)
    expect(formatMinutes(0)).toBe('00:00')
    expect(formatMinutes(660)).toBe('11:00')
    expect(formatMinutes(-15)).toBe('23:45')

    const cab42 = house42.furniture.find(f => f.id === 'cabinet_4201')!
    const evOpen = evaluateContainerState(house42, cab42, 0.4)
    expect(evOpen.status).toBe('populated')
    expect(evOpen.travelM).toBeCloseTo(0.14)
    expect(evOpen.isOpen).toBe(true)
    expect(evOpen.itemsInside).toHaveLength(6)
    expect(evOpen.bddlPredicates[0]).toBe('(open urn:strata:instance:drawer-4201)')
    expect(evOpen.bddlPredicates).toContain('(inside urn:strata:instance:fork-7841 urn:strata:instance:drawer-4201)')

    const evClosed = evaluateContainerState(house42, cab42, 0)
    expect(evClosed.bddlPredicates[0]).toBe('(not (open urn:strata:instance:drawer-4201))')

    const cab43 = house43.furniture.find(f => f.id === 'cabinet_4301')!
    const evEmpty = evaluateContainerState(house43, cab43, 0.4)
    expect(evEmpty.status).toBe('empty')
    expect(evEmpty.travelM).toBeCloseTo(0.112)
    expect(evEmpty.itemsInside).toEqual([])

    const evUnknown = evaluateContainerState({ ...house43, contents_known: false }, cab43, 0.4)
    expect(evUnknown.status).toBe('unknown')
    expect(evUnknown.bddlPredicates).toEqual([])
  })
})
