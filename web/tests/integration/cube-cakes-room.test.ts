// The cake shop with Etch serving no model at all, as before anybody has approved them: plain shapes stand in for every piece.
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { furnish, shell } from '../../src/bakery'
import { openRoom } from '../../src/engine'
import { LEVELS } from '../../src/games/cube-cakes/chapters'
import { answer, cubes, fresh } from '../../src/games/cube-cakes/rules'
import { openCakeShop, ROOM, type Shop } from '../../src/games/cube-cakes/shop'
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

describe('the cake shop with no models', () => {
  it('has a plain shape for every piece, and serves a cake wide and upright', async () => {
    fakePen()
    const asked = missing()
    opened = await openPhysicsApp()
    let shop: Shop | null = null
    const room = openRoom(opened.app, dt => shop?.step(dt), ROOM)
    // What each model is asked to do, by its address.
    const moves: string[] = []
    const customers: string[] = []
    shop = openCakeShop({
      ...room,
      model: (url, options) => {
        const made = room.model(url, options)
        return {
          ...made,
          pose: (clip, t) => (
            url.includes('hedgehog') && customers.push(clip),
            moves.push(`${decodeURIComponent(url).split('variant=')[1]} ${clip}`),
            made.pose(clip, t)
          ),
        }
      },
    })
    const atOnce = standing()
    await opened.app.start()
    // Every piece asks Etch once, one after another, and draws its shapes when the answer is no: wait until they stop coming.
    let drawn = 0
    await vi.waitFor(
      async () => {
        const last = drawn
        for (let n = 0; n < 40; n += 1) {
          opened!.step(0.05)
          await new Promise(done => setTimeout(done, 100))
        }
        drawn = standing()
        expect(drawn).toBe(last)
      },
      { timeout: 50_000, interval: 10 },
    )
    expect(asked()).toBeGreaterThan(10)
    // Twelve mice stand in with several shapes each, so far more is drawn than was there before Etch answered.
    expect(drawn).toBeGreaterThan(atOnce + 36)
    opened.step(0.5)

    // More mice than one family holds, so there are two families in the queue.
    const order = LEVELS.toSorted((a, b) => b.mice - a.mice)[0]!
    for (const [width, height] of [
      [1280, 720],
      [390, 844],
    ] as const) {
      picture(opened.app, width, height)
      const set = answer(order, fresh(order))
      shop.welcome(order, set)
      opened.step(0.5)
      shop.cheer(0.5) // nobody has cake yet, so nobody hops
      // They walk in, then say what they came to say, and are there to go home again.
      shop.welcome(
        LEVELS.find(one => one.id === 'long-1')!,
        set,
      )
      shop.welcome(order, set) // somebody new, so they walk in
      customers.length = 0
      opened.step(0.05)
      shop.act('customer', 'talk')
      opened.step(0.05)
      for (let n = 0; n < 40; n += 1) opened.step(0.05)
      if (!order.box_wide) {
        expect(customers).toContain('walk')
        expect(customers.at(-1)).toBe('talk')
        shop.hush()
        opened.step(0.05)
        expect(customers.at(-1)).toBe('idle')
      }
      shop.leave(0.5)
      shop.welcome(order, set)
      // A box stands round where the cake has to be, and one that will not go in bumps on it.
      for (const id of ['turn_round-1', 'in_this_box-1']) {
        const boxed = LEVELS.find(one => one.id === id)!
        shop.welcome(boxed, fresh(boxed))
        shop.bake(answer(boxed, fresh(boxed)), boxed.mice)
        shop.jam(answer(boxed, fresh(boxed)), 0.5)
        shop.feed(answer(boxed, fresh(boxed)), boxed.mice, 0.5)
      }
      shop.welcome(order, set)
      shop.bake(set, 0)
      shop.bake(set, cubes(order, set))
      // Every mouse gets its cube, part way and over its head.
      shop.give(set, order.mice, 0.5)
      opened.step(0.5)
      shop.give(set, order.mice, 1)
      moves.length = 0
      shop.pull()
      shop.pull('wide', 1)
      shop.pull('deep', -1)
      opened.step(0.1)
      expect(moves).toEqual(expect.arrayContaining(['handle pull', 'lever-wide up', 'lever-deep down']))
      shop.feed(set, 0, 0.5)
      shop.cheer(0.5)
      for (const who of ['batch', 'goat'] as const) shop.act(who, 'pleased')
      shop.act('batch', 'talk')
      shop.hush()
      shop.hush()
      shop.look('party')
      opened.step(0.5)
      const names = shop.spots().map(([name]) => name)
      expect(names).toEqual(expect.arrayContaining(['wide-up', 'deep-down', 'handle', 'batch', 'ticket']))
    }
  })

  it('furnishes a bakery built full size, sides and all', async () => {
    fakePen()
    missing()
    opened = await openPhysicsApp()
    const room = openRoom(opened.app, () => undefined, ROOM)
    shell(room, { at: [0, 0, 0] })
    furnish(room, { at: [0, 0, 0] })
    // The shelves' own boards are there at once: only what stands in for a model comes later.
    const atOnce = standing()
    await opened.app.start()
    // As above, the models are only asked for as the app is stepped.
    await vi.waitFor(
      () => {
        opened!.step(0.05)
        expect(standing()).toBeGreaterThan(atOnce)
      },
      { timeout: 20_000, interval: 100 },
    )
  })
})
