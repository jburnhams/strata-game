import { addTask, addTaskAtStart, type Task } from '@babylonjs/lite'
import type { App } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { upkeep } from '../../src/engine/upkeep'
import { openPhysicsApp } from '../utils/room'

let app: App
afterEach(() => app.dispose())

/** Something painted over the picture, as the engine's paint is: it cannot be set up again once it has been thrown away. */
function paint() {
  let there = true
  const task = {
    name: 'paint',
    _passes: [],
    executionEnabled: true,
    record: vi.fn(() => {
      if (!there) throw new Error('It has been thrown away.')
    }),
    execute: () => 0,
    dispose: () => {
      there = false
    },
  }
  return task
}
/** What the engine does when the window changes size. */
const resize = () => (app.lite.scene as unknown as { _resize: () => void })._resize()

describe('upkeep', () => {
  it('lets the window change size after what is painted over the picture was made anew', async () => {
    app = (await openPhysicsApp()).app
    const [old, now] = [paint(), paint()]
    const { record } = old
    addTask(app.lite.scene, old as unknown as Task)
    const tidy = upkeep(app)
    tidy()
    resize()
    old.executionEnabled = false
    old.dispose()
    addTask(app.lite.scene, now as unknown as Task)
    tidy()
    record.mockClear()
    now.record.mockClear()
    resize()
    expect(record).not.toHaveBeenCalled()
    expect(now.record).toHaveBeenCalledTimes(1)
    const held = (app.lite.scene as unknown as { _frameGraph: { _tasks: unknown[] } })._frameGraph._tasks
    expect(held).toContain(now)
    expect(held).not.toContain(old) // or they would pile up, one more at each change of size
  })

  it('copes when the window changes size before the next picture, or the paint never saw one', async () => {
    app = (await openPhysicsApp()).app
    const tidy = upkeep(app)
    const [seen, unseen] = [paint(), paint()]
    addTask(app.lite.scene, seen as unknown as Task)
    tidy()
    // Neither is there for a picture to see: one put at the front, as the engine does with some, and one at the end.
    const appended = paint()
    addTaskAtStart(app.lite.scene, unseen as unknown as Task)
    addTask(app.lite.scene, appended as unknown as Task)
    for (const old of [seen, unseen, appended]) {
      old.executionEnabled = false
      old.dispose()
    }
    expect(resize).not.toThrow()
  })

  it('has the lamps take turns to draw their shadows, except when a map is new', async () => {
    app = (await openPhysicsApp()).app
    const lamp = () => {
      const draw = vi.fn((_engine: unknown, _state: object) => 5)
      return { draw, shadowGenerator: { _renderShadowMap: draw as (engine: unknown, state: object) => number } }
    }
    const lamps = [lamp(), lamp()]
    app.lite.scene.lights.push(...(lamps as unknown as typeof app.lite.scene.lights))
    const tidy = upkeep(app)
    const state = { _recordedVersion: 1 }
    const drawn = () => {
      tidy()
      return lamps.map(({ shadowGenerator }) => shadowGenerator._renderShadowMap(null, state))
    }
    expect(drawn()).toEqual([5, 5])
    const [one, other] = [drawn(), drawn()]
    expect([one, other]).toContainEqual([5, 0])
    expect([one, other]).toContainEqual([0, 5])
    state._recordedVersion = 2
    expect(drawn()).toEqual([5, 5])
  })

  it('leaves alone an engine whose parts are not where they were', () => {
    expect(upkeep({ lite: { scene: {} } } as unknown as App)).not.toThrow()
    app = { dispose: () => undefined } as unknown as App
  })
})
