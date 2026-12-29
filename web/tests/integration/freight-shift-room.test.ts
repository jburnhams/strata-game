// The depot with Etch serving no model at all, as before anybody has approved them: plain shapes stand in for every piece.
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { openRoom } from '../../src/engine'
import { LEVELS } from '../../src/games/freight-shift/chapters'
import { openDepot, ROOM, type Depot } from '../../src/games/freight-shift/depot'
import { solve } from '../../src/games/freight-shift/rules'
import { server } from '../utils/server'
import { fakePen, openPhysicsApp, picture } from '../utils/room'

vi.setConfig({ testTimeout: 60_000 })

let opened: Awaited<ReturnType<typeof openPhysicsApp>> | null = null
afterEach(() => {
  opened?.app.dispose()
  opened = null
  vi.restoreAllMocks()
})

const missing = () => {
  let asked = 0
  server.use(
    http.get('*/api/etch/*', () => {
      asked += 1
      return new HttpResponse(null, { status: 404 })
    }),
  )
  return () => asked
}
const standing = () => ['box', 'ball', 'post', 'cone'].reduce((sum, name) => sum + opened!.app.world.findAllByName(name).length, 0)

describe('the depot with no models', () => {
  it('has a plain shape for every piece, and drives a load off, wide and upright', async () => {
    fakePen()
    const asked = missing()
    opened = await openPhysicsApp()
    let depot: Depot | null = null
    const room = openRoom(opened.app, dt => depot?.step(dt), ROOM)
    depot = openDepot(room)
    expect(depot.spots()).toEqual([])
    const atOnce = standing()
    await opened.app.start()
    const job = LEVELS.find(level => level.stops.length === 3 && level.columns === 4) ?? LEVELS.at(-1)!
    depot.welcome(job)
    // Every piece asks Etch once and draws plain shapes when the answer is no: step until far more stands than at first.
    await vi.waitFor(
      () => {
        opened!.step(0.05)
        expect(asked()).toBeGreaterThan(10)
        expect(standing()).toBeGreaterThan(atOnce + 36)
      },
      { timeout: 50_000, interval: 20 },
    )
    // Jobs played again are drawn with what was made for them the first time.
    depot.welcome(LEVELS[0]!)
    depot.welcome(job)
    const kept = opened.app.world.findAllByName('box').length
    depot.welcome(LEVELS[0]!)
    depot.welcome(job)
    expect(opened.app.world.findAllByName('box').length).toBe(kept)
    const packed = solve(job)!
    const [first] = job.pieces
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
    ] as const) {
      picture(opened.app, width, height)
      depot.welcome(job)
      depot.show({ packed: {}, held: { id: first!.id, pose: null, turn: 1 }, marked: [] })
      depot.show({ packed: {}, held: { id: first!.id, pose: { x: 9, z: 0, turn: 0 }, turn: 0 }, marked: [[0, 0]] })
      depot.show({ packed, held: null, marked: [] })
      depot.leave(first!.id, packed[first!.id]!, 0.5)
      depot.leave(first!.id, packed[first!.id]!, 1, 1)
      depot.gone(first!.id)
      depot.shutter(1)
      depot.marlow('point')
      opened.step(0.5)
      expect(depot.spots().map(([name]) => name)).toEqual(expect.arrayContaining(['square-0-0', `piece-${first!.id}`, 'marlow']))
    }
  })
})
