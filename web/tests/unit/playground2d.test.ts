import { twoD } from '@ignifx/2d'
import { audio } from '@ignifx/audio'
import { createApp, createManualClock } from '@ignifx/core'
import { input } from '@ignifx/input'
import { Rigidbody2D, physics2d } from '@ignifx/physics-2d'
import { describe, expect, it, vi } from 'vite-plus/test'
import { createEtchFetch, etchAssets } from 'strata-react/game'
import { CAMERA_Y, createPlayground2D, FLOOR_Y } from '../../src/games/playground-2d/simulation'
import { wrapShapesFetch } from '../../src/games/shapes-atlas'
import { BUILTIN_WORLD_CONCEPTS, computeBodySpec } from '../../src/games/world'

async function makeHeadlessApp(withEtch = false) {
  const clock = createManualClock()
  const extensions = [twoD({ pixelsPerUnit: 128 }), physics2d(), audio(), input()]
  if (withEtch) extensions.push(etchAssets({ baseUrl: '/api/etch' }))
  const app = await createApp({
    headless: true,
    clock,
    logLevel: 'error',
    fetch: wrapShapesFetch(withEtch ? createEtchFetch({ baseUrl: '/api/etch' }) : () => Promise.reject(new Error('unused'))),
    settings: { physics2d: { gravity: { x: 0, y: -9.81 } } },
    extensions,
  })
  return { app, clock }
}

function stepFrames(app: Awaited<ReturnType<typeof makeHeadlessApp>>['app'], clock: ReturnType<typeof createManualClock>, count: number) {
  for (let i = 0; i < count; i += 1) {
    clock.advance(1000 / 60)
    app.step(1 / 60)
  }
}

describe('Playground2D headless Rapier simulation', () => {
  it('loads presets, spawns concepts and props, switches scale and gravity, and evaluates spatial relations', async () => {
    const { app, clock } = await makeHeadlessApp(true)
    const snapshots: number[] = []
    const game = createPlayground2D(app, {
      catalog: BUILTIN_WORLD_CONCEPTS,
      preset: 'desk',
      onChange: snap => snapshots.push(snap.itemCount),
    })
    await game.ready
    await app.start()
    stepFrames(app, clock, 120)

    const initial = game.getSnapshot()
    expect(initial.itemCount).toBe(4)
    expect(initial.propCount).toBe(1)
    expect(snapshots.length).toBeGreaterThan(0)
    // Ball drops inside the hollow box container.
    expect(initial.relations.some(r => r.kind === 'inside' && r.subject === 'ball' && r.object === 'box')).toBe(true)

    // Switch to animals preset and compare toybox vs real scale while preserving first item's selection.
    game.loadPreset('animals')
    expect(game.getSnapshot().itemCount).toBe(4)
    const mouseId = game.pointerDown(0, 0, 800, 600, null)
    expect(mouseId).toBeNull()
    const itemsNow = game.getSnapshot()
    expect(itemsNow.selected!.concept.name).toBe('elephant')
    const cat = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'cat')!
    const catId = game.spawnConcept(cat, { x: -4.2, y: 1.5 })!
    const tail = game.spawnConcept(cat, { x: 4.2, y: 1.5 })!
    expect(tail).not.toBe(catId)
    game.selectItem(catId)
    game.setScaleMode('toybox') // no-op when unchanged
    game.setScaleMode('real')
    expect(game.scaleMode).toBe('real')
    expect(game.selectedId).not.toBeNull()
    expect(game.getSnapshot().selected!.x).toBeCloseTo(-4.2, 1)
    // Changing scale with no selection keeps selection empty.
    game.selectItem(null)
    game.setScaleMode('toybox')
    expect(game.selectedId).toBeNull()
    game.setScaleMode('real')

    // Switch gravity presets.
    game.setGravity('moon')
    expect(game.gravity).toBe('moon')
    game.setGravity('zero')
    expect(game.gravity).toBe('zero')

    // Spawn props and step seesaw fulcrum constraint, including dark theme live recolor.
    const rampId = game.spawnProp('ramp')!
    const seesawId = game.spawnProp('seesaw')!
    const { SpriteRenderer } = await import('@ignifx/2d')
    const backdropSprite = app.world.findByName('backdrop')!.getComponent(SpriteRenderer)!
    const rampSprite = app.world.findByName(`${rampId}-ramp-vis`)!.getComponent(SpriteRenderer)!
    const lightBackdrop = { ...backdropSprite.color }
    const lightRamp = { ...rampSprite.color }
    app.world.findByName(`${seesawId}-plank-vis`)!.destroy()
    game.setDarkTheme(true)
    expect(backdropSprite.color).not.toEqual(lightBackdrop)
    expect(backdropSprite.color.r).toBeLessThan(lightBackdrop.r)
    expect(rampSprite.color).not.toEqual(lightRamp)
    stepFrames(app, clock, 20)
    expect(game.getSnapshot().propCount).toBe(2)

    // Bounce all dynamic bodies and select items.
    const apple = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'apple')!
    const table = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'table')!
    const id = game.spawnConcept(apple, { x: 0, y: 0 })!
    const tableId = game.spawnConcept(table, { x: -3.5, y: FLOOR_Y + 0.75 })!
    game.selectItem(id)
    expect(game.selectedId).toBe(id)
    game.selectItem('missing')
    expect(game.selectedId).toBeNull()
    game.bounceAll()
    stepFrames(app, clock, 10)

    // Pointer spawn on empty space and pick/drag/release on an existing item.
    expect(game.pointerToWorld(400, 300, 800, 600)).toEqual({ x: 0, y: CAMERA_Y })
    const worldPt = game.pointerToWorld(100, 100, 800, 600)
    expect(Math.abs(worldPt.x)).toBeGreaterThan(0)
    const spawnedViaPointer = game.pointerDown(100, 100, 800, 600, apple)
    expect(spawnedViaPointer).not.toBeNull()
    expect(game.pointerDown(100, 100, 800, 600, null)).toBeNull()

    const entity = app.world.findByName(id)!
    const otherEntity = app.world.findByName(spawnedViaPointer!)!
    const pickSpy = vi.spyOn(app.twoD, 'pickAt').mockReturnValueOnce({ entity } as ReturnType<typeof app.twoD.pickAt>)
    expect(game.pointerDown(200, 200, 800, 600, apple)).toBe(id)
    expect(pickSpy).toHaveBeenCalled()
    game.pointerMove(240, 160, 800, 600)
    // Starting a second drag releases the first body (restores gravityScale = 1).
    vi.spyOn(app.twoD, 'pickAt').mockReturnValueOnce({ entity: otherEntity } as ReturnType<typeof app.twoD.pickAt>)
    expect(game.pointerDown(240, 160, 800, 600, apple)).toBe(spawnedViaPointer)
    expect(entity.getComponent(Rigidbody2D)!.gravityScale).toBe(1)
    game.pointerMove(260, 150, 800, 600)
    game.pointerUp()
    game.pointerUp() // no-op when not dragging

    // Picking a static concept selects it without dragging.
    const tableEntity = app.world.findByName(tableId)!
    vi.spyOn(app.twoD, 'pickAt').mockReturnValueOnce({ entity: tableEntity } as ReturnType<typeof app.twoD.pickAt>)
    expect(game.pointerDown(200, 200, 800, 600, apple)).toBe(tableId)
    game.pointerMove(220, 180, 800, 600)

    // Destroyed dragged entity clears drag safely on move and on release.
    vi.spyOn(app.twoD, 'pickAt').mockReturnValueOnce({ entity } as ReturnType<typeof app.twoD.pickAt>)
    game.pointerDown(200, 200, 800, 600, apple)
    entity.destroy()
    game.pointerUp()
    vi.spyOn(app.twoD, 'pickAt').mockReturnValueOnce({ entity } as ReturnType<typeof app.twoD.pickAt>)
    game.pointerDown(200, 200, 800, 600, apple)
    game.pointerMove(220, 180, 800, 600)

    // Evaluate on_top and touching relations deterministically, filtered by entity ID (not concept name).
    game.clear()
    const tableSpec = computeBodySpec(table, 'real')
    const appleSpec = computeBodySpec(apple, 'real')
    const baseTable = game.spawnConcept(table, { x: 0, y: FLOOR_Y + tableSpec.height / 2 })!
    const topY = FLOOR_Y + tableSpec.height + 0.15 + appleSpec.height / 2
    const topApple = game.spawnConcept(apple, { x: 0, y: topY })!
    const sideApple = game.spawnConcept(apple, { x: appleSpec.width + 0.02, y: topY })!
    const floorApple = game.spawnConcept(apple, { x: -3.5, y: FLOOR_Y + appleSpec.height / 2 })!
    expect(baseTable).toBeTruthy()
    expect(topApple).toBeTruthy()
    expect(sideApple).toBeTruthy()
    const rels = game.describeRelations()
    expect(rels.some(r => r.kind === 'on_top')).toBe(true)
    expect(rels.some(r => r.kind === 'touching')).toBe(true)
    game.selectItem(floorApple)
    expect(game.getSnapshot().selectedRelations.every(r => r.subjectId === floorApple || r.objectId === floorApple)).toBe(true)
    expect(game.getSnapshot().selectedRelations.some(r => r.kind === 'on_top')).toBe(false)

    game.clear()
    // Reversed pair order (dynamic apple above static table) and on_floor relation.
    game.spawnConcept(apple, { x: 0, y: topY })
    game.spawnConcept(table, { x: 0, y: FLOOR_Y + tableSpec.height / 2 })
    game.spawnConcept(apple, { x: -3.5, y: FLOOR_Y + appleSpec.height / 2 })
    game.setCatalog(BUILTIN_WORLD_CONCEPTS)
    game.spawnConcept(apple) // default coordinates
    const rels2 = game.describeRelations()
    expect(rels2.some(r => r.kind === 'on_top')).toBe(true)
    expect(rels2.some(r => r.kind === 'on_floor')).toBe(true)

    // Fill past MAX_ITEMS cap safely.
    game.clear()
    for (let i = 0; i < 41; i += 1) {
      const res = game.spawnConcept(apple, { x: (i % 5) - 2, y: 1.5 }, { playSound: false })
      if (i === 40) expect(res).toBeNull()
    }

    // Empty preset + dispose guards.
    game.loadPreset('free')
    expect(game.getSnapshot().itemCount).toBe(0)
    game.dispose()
    game.dispose()
    game.setDarkTheme(false)
    expect(game.spawnConcept(apple)).toBeNull()
    expect(game.spawnProp('box')).toBeNull()
    expect(game.pointerDown(10, 10, 800, 600, apple)).toBeNull()
    game.setScaleMode('toybox')
    game.setGravity('earth')
    game.bounceAll()
    game.loadPreset('desk')
    game.clear()
    game.tick(1)
  })

  it('works cleanly without Etch, handles destroyed entities, empty catalog, and explicit prop positions', async () => {
    const { app, clock } = await makeHeadlessApp(false)
    const game = createPlayground2D(app, {
      catalog: [],
      scaleMode: 'real',
      gravity: 'moon',
    })
    await app.start()
    stepFrames(app, clock, 5)
    expect(game.getSnapshot().itemCount).toBe(0)

    const apple = BUILTIN_WORLD_CONCEPTS.find(c => c.name === 'apple')!
    const keptId = game.spawnConcept(apple, { x: 0, y: 1.0 })!
    const droppedId = game.spawnConcept(apple, { x: 1.2, y: 1.0 })!
    game.spawnProp('box')
    game.spawnProp('ramp', { x: -2.6, y: FLOOR_Y + 0.8 })
    game.spawnProp('seesaw', { x: 0.4, y: FLOOR_Y + 0.8 })
    expect(game.getSnapshot().propCount).toBe(4)

    // Destroy selected item and a seesaw plank before bounce/snapshot/tick/clear/dispose.
    const dropped = app.world.findByName(droppedId)!
    dropped.destroy()
    const plank = app.world.findAllByName('prop-6-plank')[0]
    plank?.destroy()
    game.bounceAll()
    expect(game.getSnapshot().selected).toBeNull()
    expect(game.getSnapshot().itemCount).toBe(2)

    // Also destroy a prop entity explicitly before clear().
    const kept = app.world.findByName(keptId)!
    kept.destroy()
    stepFrames(app, clock, 5)
    game.pointerDown(10, 10, 800, 600, null)
    game.pointerMove(10, 10, 800, 600)
    game.clear()
    game.dispose()
  })
})
