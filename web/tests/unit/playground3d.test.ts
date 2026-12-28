import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createApp, createManualClock, Model, MODEL_ASSET_TYPE, type ModelAsset } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { createPhysics3DExtensions, openPhysicsScene3D } from '../../src/engine'
import { computeBodySpec3D, computeSpatialRelations3D, createPlayground3D, type PositionedItem3D } from '../../src/games/playground-3d'
import type { WorldConcept } from '../../src/games/world'
import { TAXONOMY_CONCEPT_FIXTURES } from '../../src/mocks/taxonomyFixtures'

function loadHavokWasm(): ArrayBuffer {
  const req = createRequire(import.meta.url)
  const bytes = readFileSync(req.resolve('@babylonjs/havok/lib/esm/HavokPhysics.wasm'))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}

function stepFrames(app: Awaited<ReturnType<typeof createApp>>, clock: ReturnType<typeof createManualClock>, count: number) {
  for (let i = 0; i < count; i += 1) {
    clock.advance(1000 / 60)
    app.step(1 / 60)
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('playground-3d pure mode helpers', () => {
  it('computes 3D body specs across categories, fallback fields, static objects, and scale modes', () => {
    const apple = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'apple')!
    const table = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'table')!
    const pencil = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'pencil')!
    const car = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'car')!

    const appleToy = computeBodySpec3D(apple, 'toybox')
    expect(appleToy.shape).toBe('sphere')
    expect(appleToy.colour).toBe('#d14b4b')
    expect(appleToy.isStatic).toBe(false)

    const tableReal = computeBodySpec3D(table, 'real')
    expect(tableReal.shape).toBe('box')
    expect(tableReal.isStatic).toBe(true)
    expect(tableReal.mass).toBe(0)

    const pencilReal = computeBodySpec3D(pencil, 'real')
    const pencilToy = computeBodySpec3D(pencil, 'toybox')
    expect(pencilReal.size.x).toBeCloseTo(0.18, 2)
    expect(pencilToy.size.x).toBeCloseTo(0.22, 2)
    expect(pencilToy.colour).toBe('#e0b33e')

    expect(computeBodySpec3D(car, 'real').size.x).toBe(1.4)

    const bare: WorldConcept = {
      id: 999,
      name: 'mystery',
      heading: 'mystery',
      plural: '',
      kind: 'illustration',
      kind_of: [],
      meaning: '',
      merged: {},
      names: [{ text: 'mystery', tags: '', source: 'added' }],
      subject_group: '',
      variants: '',
      world_variants: {},
      category: 'unknown-cat',
      description: '',
      pronunciation: null,
      world: null,
    }
    const bareSpec = computeBodySpec3D(bare, 'toybox')
    expect(bareSpec.colour).toBe('#7a7d85')
    expect(bareSpec.mass).toBeGreaterThan(0)
    expect(bareSpec.friction).toBe(0.72)

    const roundBare: WorldConcept = {
      ...bare,
      world: {
        variant: '',
        measure: 'd',
        size_m: 0.2,
        mass_kg: null,
        shape_hint: 'sphere',
        restitution: null,
        friction: null,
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
    }
    expect(computeBodySpec3D(roundBare, 'real').restitution).toBe(0.68)
    expect(computeBodySpec3D(roundBare, 'real').friction).toBe(0.4)
  })

  it('computes 3D spatial relations (inside, on_floor, on_top, touching) in both pair orders', () => {
    const table = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'table')!
    const apple = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'apple')!
    const pencil = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'pencil')!
    const tSpec = computeBodySpec3D(table, 'toybox')
    const aSpec = computeBodySpec3D(apple, 'toybox')
    const pSpec = computeBodySpec3D(pencil, 'toybox')

    const items: PositionedItem3D[] = [
      { id: 't1', concept: table, spec: tSpec, position: { x: 0, y: tSpec.size.y / 2, z: 0 } },
      { id: 'a1', concept: apple, spec: aSpec, position: { x: 0, y: tSpec.size.y + aSpec.size.y / 2, z: 0 } },
      { id: 'p1', concept: pencil, spec: pSpec, position: { x: -1, y: 0.3, z: 0.3 } },
      { id: 'a2', concept: apple, spec: aSpec, position: { x: 1, y: aSpec.size.y / 2, z: 0 } },
      { id: 'a3', concept: apple, spec: aSpec, position: { x: 1 + aSpec.size.x + 0.02, y: aSpec.size.y / 2, z: 0 } },
    ]
    const rels = computeSpatialRelations3D(
      items,
      [{ id: 'd1', name: 'drawer', center: { x: -1, y: 0.32, z: 0.3 }, innerSize: { x: 0.5, y: 0.14, z: 0.36 } }],
      0,
    )
    expect(rels.some(r => r.kind === 'inside' && r.sentence === 'The pencil is inside the drawer.')).toBe(true)
    expect(rels.some(r => r.kind === 'on_top' && r.sentence === 'The apple is on top of the table.')).toBe(true)
    expect(rels.some(r => r.kind === 'on_floor' && r.subjectId === 'a2')).toBe(true)
    expect(rels.some(r => r.kind === 'touching' && r.subjectId === 'a2' && r.objectId === 'a3')).toBe(true)

    // Reversed pair order (dynamic apple before static table).
    const reversed = computeSpatialRelations3D([items[1]!, items[0]!], [], 0)
    expect(reversed.some(r => r.kind === 'on_top' && r.sentence === 'The apple is on top of the table.')).toBe(true)

    // Real-scale diagonal sphere pair: broad-phase AABB gap <= 0.08 on X/Z, true Euclidean gap ~0.143 > 0.08.
    const appleReal = computeBodySpec3D(apple, 'real')
    const diagApples = computeSpatialRelations3D(
      [
        { id: 'ra1', concept: apple, spec: appleReal, position: { x: 0, y: 0.07, z: 0 } },
        { id: 'ra2', concept: apple, spec: appleReal, position: { x: 0.2, y: 0.07, z: 0.2 } },
      ],
      [],
      0,
    )
    expect(diagApples.some(r => r.kind === 'touching')).toBe(false)

    // Non-sphere contact checks both pair orders (box-sphere and sphere-box).
    const pencilReal = computeBodySpec3D(pencil, 'real')
    const pencilItem: PositionedItem3D = { id: 'p-c', concept: pencil, spec: pencilReal, position: { x: 0, y: 0.07, z: 0 } }
    const appleItem: PositionedItem3D = {
      id: 'a-c',
      concept: apple,
      spec: appleReal,
      position: { x: pencilReal.size.x / 2 + appleReal.size.x / 2 + 0.02, y: 0.07, z: 0 },
    }
    expect(computeSpatialRelations3D([pencilItem, appleItem], [], 0).some(r => r.kind === 'touching')).toBe(true)
    expect(computeSpatialRelations3D([appleItem, pencilItem], [], 0).some(r => r.kind === 'touching')).toBe(true)
  })
})

describe('Playground3D headless Havok simulation', () => {
  it('opens the kinematic drawer with a pencil inside, carries it on close, and exercises all controls', async () => {
    vi.stubGlobal('document', { baseURI: 'http://game/app/', querySelector: () => null })
    const clock = createManualClock()
    const app = await createApp({
      headless: true,
      clock,
      logLevel: 'error',
      extensions: createPhysics3DExtensions({ etchBaseUrl: '/api/etch', wasmBinary: loadHavokWasm() }),
      settings: { physics: { gravity: { x: 0, y: -9.81, z: 0 } } },
    })

    const asked: { url: string; options: unknown; done: (model: ModelAsset) => void; fail: (err: Error) => void }[] = []
    vi.spyOn(app.assets, 'loadAsync').mockImplementation(
      ((url: string, options?: unknown) => new Promise<ModelAsset>((done, fail) => asked.push({ url, options, done, fail }))) as never,
    )

    const scene = openPhysicsScene3D(app)
    const snapshots: number[] = []
    const game = createPlayground3D(scene, {
      catalog: TAXONOMY_CONCEPT_FIXTURES,
      preset: 'drawer',
      cameraPreset: 'side',
      onChange: snap => snapshots.push(snap.itemCount),
    })

    await app.start()
    stepFrames(app, clock, 45)
    // Allow throttled tick emit to fire.
    game.tick(0.05)
    game.tick(0.25)

    const pencilEntity = app.world.findByName('item3d-1')!
    const drawerEntity = app.world.findByName('drawer')!
    expect(drawerEntity.transform.position.z).toBeCloseTo(0.3, 3)
    expect(pencilEntity.transform.position.z).toBeGreaterThan(0.2)
    expect(game.describeRelations().some(r => r.kind === 'inside' && r.subject === 'pencil' && r.object === 'drawer')).toBe(true)
    expect(game.getDrawerProgress()).toBeCloseTo(1, 3)
    expect(snapshots.length).toBeGreaterThan(0)

    // Toggle drawer closed (1 -> 0) and confirm Havok PrestepMode.velocity carries the pencil along -Z inside it.
    game.toggleDrawer()
    stepFrames(app, clock, 75)
    expect(game.getDrawerProgress()).toBe(0)
    expect(drawerEntity.transform.position.z).toBeCloseTo(0, 3)
    expect(pencilEntity.transform.position.z).toBeLessThan(0.16)
    expect(pencilEntity.transform.position.z).toBeGreaterThan(-0.18)
    expect(pencilEntity.transform.position.y).toBeGreaterThan(0.25)
    expect(game.describeRelations().some(r => r.kind === 'inside' && r.subject === 'pencil' && r.object === 'drawer')).toBe(true)

    // Toggle drawer open again (0 -> 1) and test direct slider progress.
    game.toggleDrawer()
    game.setDrawerProgress(0.5)
    stepFrames(app, clock, 10)

    // Exercise async model upgrade success & failure branches (and post-destroy guard).
    expect(asked.length).toBeGreaterThan(0)
    for (const { options } of asked) {
      expect(options).toEqual({ type: MODEL_ASSET_TYPE })
    }
    asked[0]!.done(null as never)
    asked[1]!.fail(new Error('missing model'))
    await Promise.resolve()
    await Promise.resolve()
    const modelHolder = app.world.findByName('item3d-1-model')
    expect(modelHolder).toBeTruthy()
    expect(modelHolder!.getComponent(Model)).toBeTruthy()

    // Presets, selection preservation across scale switch, gravity, camera, orbit, boxes, bounce.
    game.loadPreset('desk')
    expect(game.getSnapshot().hasDrawer).toBe(false)
    expect(game.getDrawerProgress()).toBe(0)
    game.toggleDrawer() // no-op without drawer
    game.setDrawerProgress(0.4) // no-op without drawer

    // Static props spawned without explicit coordinates rest flush on the floor and keep their support height across scale switches.
    const table = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'table')!
    game.setScaleMode('real')
    const spawnedTableId = game.spawnConcept(table)!
    game.selectItem(spawnedTableId)
    const spawnedTable = game.getSnapshot().selected!
    expect(spawnedTable.position.y).toBeCloseTo(scene.floorY + spawnedTable.spec.size.y / 2, 4)
    game.setScaleMode('toybox')
    const resizedTable = game.getSnapshot().selected!
    expect(resizedTable.position.y - resizedTable.spec.size.y / 2).toBeCloseTo(scene.floorY, 4)

    game.loadPreset('animals')
    const cat = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'cat')!
    const apple = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'apple')!
    const catId = game.spawnConcept(cat, { x: -0.9, y: 0.6, z: 0.2 })!
    game.selectItem(catId)
    expect(game.selectedId).toBe(catId)
    game.setScaleMode('toybox') // no-op
    game.setScaleMode('real')
    expect(game.scaleMode).toBe('real')
    expect(game.selectedId).not.toBeNull()
    expect(game.getSnapshot().selected!.concept.name).toBe('cat')
    game.selectItem(null)
    game.setScaleMode('toybox')
    expect(game.selectedId).toBeNull()
    game.selectItem('missing')
    expect(game.selectedId).toBeNull()

    game.setGravity('moon')
    expect(game.gravity).toBe('moon')
    game.setGravity('zero')
    expect(game.gravity).toBe('zero')
    game.setCameraPreset('side')
    game.setCameraPreset('top')
    game.orbitBy(0.2, 0.1)
    game.orbitBy(0, -10) // clamped pitch
    game.spawnBox()
    game.spawnConcept(apple) // default coordinates
    game.bounceAll()
    stepFrames(app, clock, 10)
    game.setCatalog(TAXONOMY_CONCEPT_FIXTURES)

    // Selected relations filter + destroyed selected entity handling.
    const ballId = game.spawnConcept(
      TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'ball')!,
      { x: 0.72, y: 0.12, z: 0.1 },
    )!
    game.selectItem(ballId)
    const snapWithBall = game.getSnapshot()
    expect(snapWithBall.selectedRelations.every(r => r.subjectId === ballId || r.objectId === ballId)).toBe(true)
    app.world.findByName(ballId)!.destroy()
    game.bounceAll() // skips destroyed dynamic entity safely
    expect(game.getSnapshot().selected).toBeNull()

    // Cap at MAX_ITEMS (32).
    game.clear()
    for (let i = 0; i < 33; i += 1) {
      const id = game.spawnConcept(apple, { x: (i % 4) * 0.3 - 0.5, y: 0.8, z: 0 }, { playSound: false })
      if (i === 32) expect(id).toBeNull()
    }

    // Empty preset + pending model load after dispose + dispose guards.
    game.loadPreset('free')
    game.spawnConcept(apple)
    const pendingIdx = asked.length - 1
    game.dispose()
    game.dispose()
    asked[pendingIdx]!.done(null as never)
    await Promise.resolve()
    expect(game.spawnConcept(apple)).toBeNull()
    expect(game.spawnBox()).toBeNull()
    game.setScaleMode('real')
    game.setGravity('earth')
    game.setCameraPreset('front')
    game.orbitBy(0.1, 0.1)
    game.setDrawerProgress(1)
    game.toggleDrawer()
    game.bounceAll()
    game.loadPreset('drawer')
    game.clear()
    game.tick(1)
    scene.dispose()
    scene.dispose()
    app.dispose()
  })

  it('runs cleanly without Etch extensions and respects missing catalog entries', async () => {
    const clock = createManualClock()
    const app = await createApp({
      headless: true,
      clock,
      logLevel: 'error',
      extensions: createPhysics3DExtensions({ wasmBinary: loadHavokWasm() }),
      settings: { physics: { gravity: { x: 0, y: -9.81, z: 0 } } },
    })
    const scene = openPhysicsScene3D(app, { onFrame: () => undefined })
    const game = createPlayground3D(scene, { catalog: [] })
    const drawer = scene.spawnDrawer({
      id: 'snap-drawer',
      origin: { x: 0, y: 0.3, z: 0 },
      travelZ: 0.2,
      outerSize: { x: 0.4, y: 0.12, z: 0.3 },
      wallThickness: 0.02,
      colour: '#8b6343',
      initialProgress: 0,
    })
    drawer.snapTo(1)
    expect(drawer.getProgress()).toBe(1)
    const bareBody = scene.spawnBody({
      id: 'bare-static',
      shape: 'box',
      size: { x: 0.2, y: 0.2, z: 0.2 },
      position: { x: -1.2, y: 0.1, z: 0 },
      mass: 0,
      isStatic: true,
      friction: 0.5,
      restitution: 0.1,
      colour: '#010101',
    })
    bareBody.addImpulse({ x: 0, y: 1, z: 0 }) // static body ignores impulse
    scene.playSound('apple', 'pop', 'pop', 0.5) // no Etch registered: safe no-op
    await app.start()
    stepFrames(app, clock, 5)
    app.world.findByName('snap-drawer')!.destroy()
    app.world.findByName('bare-static')!.destroy()
    stepFrames(app, clock, 2) // drawer driver skips destroyed entity safely
    game.loadPreset('desk')
    stepFrames(app, clock, 2)
    scene.spawnBody({
      id: 'leftover-for-clear',
      shape: 'box',
      size: { x: 0.2, y: 0.2, z: 0.2 },
      position: { x: -1.4, y: 0.2, z: 0 },
      mass: 0,
      isStatic: true,
      friction: 0.5,
      restitution: 0.1,
      colour: '#010101',
    })
    game.dispose()
    scene.dispose()
    stepFrames(app, clock, 2) // frame driver no-ops after scene.dispose()
    app.dispose()
  })

  it('says once that its step has thrown, however many pictures follow', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const clock = createManualClock()
    const app = await createApp({
      headless: true,
      clock,
      logLevel: 'error',
      extensions: createPhysics3DExtensions({ wasmBinary: loadHavokWasm() }),
    })
    const scene = openPhysicsScene3D(app, {
      onFrame: () => {
        throw new Error('the playground step')
      },
    })
    await app.start()
    stepFrames(app, clock, 30)
    expect(said).toHaveBeenCalledOnce()
    said.mockRestore()
    scene.dispose()
    app.dispose()
  })

  it('arms catalog waiting from free preset and cancels pending reload on clear or free preset', async () => {
    vi.stubGlobal('document', { baseURI: 'http://game/app/', querySelector: () => null })
    const clock = createManualClock()
    const app = await createApp({
      headless: true,
      clock,
      logLevel: 'error',
      extensions: createPhysics3DExtensions({ wasmBinary: loadHavokWasm() }),
      settings: { physics: { gravity: { x: 0, y: -9.81, z: 0 } } },
    })
    vi.spyOn(app.assets, 'loadAsync').mockImplementation((() => new Promise(() => undefined)) as never)
    const scene = openPhysicsScene3D(app)
    const counts: number[] = []
    const game = createPlayground3D(scene, {
      catalog: [],
      preset: 'free',
      onChange: snap => counts.push(snap.itemCount),
    })

    // Selecting a non-free preset while catalog is empty arms waiting; setCatalog populates it.
    game.loadPreset('animals')
    expect(counts.at(-1)).toBe(0)
    game.setCatalog(TAXONOMY_CONCEPT_FIXTURES)
    expect(counts.at(-1)).toBeGreaterThan(0)

    // Starting on drawer with empty catalog then clearing cancels pending reload.
    const scene2 = openPhysicsScene3D(app)
    let clearedCount = -1
    const clearedGame = createPlayground3D(scene2, {
      catalog: [],
      preset: 'drawer',
      onChange: snap => {
        clearedCount = snap.itemCount
      },
    })
    clearedGame.clear()
    clearedGame.setCatalog(TAXONOMY_CONCEPT_FIXTURES)
    expect(clearedCount).toBe(0)

    // Starting on drawer with empty catalog then choosing free cancels pending reload and preserves added items.
    const scene3 = openPhysicsScene3D(app)
    let freeCount = -1
    const freeGame = createPlayground3D(scene3, {
      catalog: [],
      preset: 'drawer',
      onChange: snap => {
        freeCount = snap.itemCount
      },
    })
    freeGame.loadPreset('free')
    const apple = TAXONOMY_CONCEPT_FIXTURES.find(c => c.name === 'apple')!
    freeGame.spawnConcept(apple)
    expect(freeCount).toBe(1)
    freeGame.setCatalog(TAXONOMY_CONCEPT_FIXTURES)
    expect(freeCount).toBe(1)

    game.dispose()
    clearedGame.dispose()
    freeGame.dispose()
    scene.dispose()
    scene2.dispose()
    scene3.dispose()
    app.dispose()
  })
})
