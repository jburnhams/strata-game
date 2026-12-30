import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { openRoom } from '../../src/engine'
import { openPhysicsApp } from '../utils/room'

// The lens needs a graphics card, so it is stood in for: what is checked is what a room asks of it.
const lens = vi.hoisted(() => ({ focus: vi.fn() }))
vi.mock('../../src/engine/lens', () => ({ openLens: () => lens }))

let app: Awaited<ReturnType<typeof openPhysicsApp>>
afterEach(() => app.app.dispose())

describe('a room with a lens', () => {
  it('is sharp as far off as the camera looks, on the way to another view too', async () => {
    app = await openPhysicsApp()
    const room = openRoom(app.app, () => undefined, { view: { from: [0, 0, -4], at: [0, 0, 0], fov: 40 }, lens: true })
    await app.app.start()
    app.step(0.1)
    expect(lens.focus).toHaveBeenLastCalledWith(4)
    room.look({ from: [0, 0, -8], at: [0, 0, 0], fov: 40 }, 1)
    // A quarter of the way in time is well under a quarter of the way there, as the camera eases off.
    app.step(0.25)
    expect(lens.focus.mock.lastCall?.[0]).toBeCloseTo(4.625, 2)
    app.step(1)
    expect(lens.focus).toHaveBeenLastCalledWith(8)
  })
})
