import type { Entity } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { type Act, openRoom } from '../../src/engine'
import type { SoundName } from '../../src/games/potion-shop/assets'
import { arrive, boil, chilled, finish, foomp, leave, reaction } from '../../src/games/potion-shop/effects'
import { type Jug, newJug, type Order, type Thing, THINGS } from '../../src/games/potion-shop/rules'
import { CUSTOMER_AT, openShop, ROOM, type Shop } from '../../src/games/potion-shop/shop'
import made from '../../src/mocks/potion-shop-runs.json'
import { http, HttpResponse } from 'msw'
import { server } from '../utils/server'
import { fakePen, openPhysicsApp, picture } from '../utils/room'

// Every effect is worked out by real physics in the real shop, only with nobody watching.
vi.setConfig({ testTimeout: 60_000 })

const level = (n: number) => made.runs[n - 1]!.puzzles[0]!.puzzle as unknown as Order

let app: Awaited<ReturnType<typeof openPhysicsApp>>
let shop: Shop
let time = 0
let acts: Act[] = []
const heard: SoundName[] = []
const play = (name: SoundName) => void heard.push(name)

async function open(order = level(9), jars: readonly Thing[] = ['echo', 'cloud', 'thunder', 'wobble']) {
  app = await openPhysicsApp()
  const room = openRoom(
    app.app,
    dt => {
      const now = acts[0]
      if (now) {
        time += dt
        now.step?.(Math.min(1, time / now.seconds), dt)
        if (time >= now.seconds) {
          acts.shift()
          time = 0
          now.end?.()
          acts[0]?.start?.()
        }
      }
      shop.step(dt)
    },
    ROOM,
  )
  shop = openShop(room, play)
  await app.app.start()
  app.step(0.1) // the shop is there before anybody comes in
  shop.welcome(order, jars, newJug(order))
  heard.length = 0
}
/** Watches some acts, telling `each` frame, and answers how long they took. */
function watch(next: readonly Act[], each: () => void = () => undefined) {
  acts = [...next]
  time = 0
  acts[0]!.start?.()
  let seconds = 0
  for (; acts.length > 0 && seconds < 30; seconds += 1 / 60) {
    app.step(1 / 60)
    each()
  }
  expect(acts).toEqual([])
  return seconds
}
const everything = (entity: Entity): number => entity.children.reduce((sum, child) => sum + everything(child), 1)
/** What there is in the shop, but for puffs, which are kept to use again. */
const things = () => {
  let count = 0
  for (const name of ['group', 'lamp', 'model']) count += app.app.world.findAllByName(name).length
  return count
}
const at = () => {
  const { x, y, z } = shop.customer().root.entity.transform.position
  return { x, y, z }
}
const high = () => at().y

afterEach(() => {
  app.app.dispose()
  vi.restoreAllMocks()
  acts = []
})

describe('with no models to be had', () => {
  it('has nothing plain standing between the viewer and the shop', async () => {
    server.use(http.get('*/api/etch/*', () => new HttpResponse(null, { status: 404 })))
    await open()
    const boxes = () =>
      app.app.world.findAllByName('box').map(({ transform: { position, lossyScale } }) => ({ z: position.z, wide: lossyScale.x }))
    await vi.waitFor(() => {
      app.step(0.1) // it asks again a few times, in the engine's own time
      expect(boxes().filter(({ wide }) => Math.abs(wide) > 7)).toHaveLength(2) // the back wall and the floor
    })
    for (const { z, wide } of boxes()) if (Math.abs(wide) > 2) expect(z).toBeGreaterThan(-0.1)
    const eyes = app.app.world.findAllByName('ball').filter(({ transform }) => Math.abs(transform.localPosition.y - 1.28) < 0.01)
    expect(eyes).toHaveLength(2)
    for (const { transform, parent } of eyes) expect(transform.position.z).toBeLessThan(parent!.transform.position.z) // looking out
  })
})

describe('every potion', () => {
  it.each(THINGS.flatMap(thing => ([0.1, 0.5, 1, 1.5, 3] as const).map(strength => [thing, strength] as const)))(
    '%s at %d times over leaves the shop and the customer as they were',
    async (thing, strength) => {
      await open()
      app.step(0.2)
      const before = [things(), everything(shop.customer().root.entity)]
      const camera = shop.room.camera.transform
      const seconds = watch(reaction(shop, [{ thing, strength }], play))
      expect(seconds).toBeGreaterThan(0.6)
      expect(seconds).toBeLessThan(9)
      expect([things(), everything(shop.customer().root.entity)]).toEqual(before)
      expect(at()).toEqual({ x: expect.closeTo(CUSTOMER_AT[0]), y: expect.closeTo(0), z: expect.closeTo(CUSTOMER_AT[2]) })
      expect(shop.customer().root.entity.transform.localScale.y).toBeCloseTo(1, 1)
      app.step(2)
      expect(app.app.physics.gravity.y).toBeCloseTo(-9.81)
      expect(camera.localRotation.z).toBeCloseTo(0, 2)
      expect(heard.length).toBeGreaterThan(0)
      // Whatever was shaken loose is still in the shop.
      for (const { where } of shop.loose) {
        const [x, y, z] = where()
        expect([Math.abs(x) < 3.8, y > -0.3 && y < 3.6, Math.abs(z) < 2.6]).toEqual([true, true, true])
      }
    },
  )
})

describe('too much', () => {
  const strewn = () => shop.loose.filter(({ where }) => where()[1] < 0.8).length

  it('cloud turns gravity off: everything goes up to the ceiling, and comes down', async () => {
    await open()
    app.step(0.5)
    const start = strewn()
    let [top, most] = [0, 0]
    watch(reaction(shop, [{ thing: 'cloud', strength: 2 }], play), () => {
      top = Math.max(top, high())
      most = Math.max(most, shop.loose.filter(({ where }) => where()[1] > 2.4).length)
    })
    expect(top).toBeGreaterThan(1.4)
    expect(most).toBeGreaterThan(12)
    app.step(2)
    expect(strewn()).toBeGreaterThan(start + 5)
    expect(heard).toEqual(expect.arrayContaining(['gravityOff', 'oh', 'crash', 'thud', 'clink']))
    for (const one of shop.loose) one.tidy()
    app.step(1)
    expect(strewn()).toBe(start)
  })

  it.each(['giggles', 'wobble', 'thunder', 'feathers'] as const)('%s brings things down off the shelves', async thing => {
    await open()
    app.step(0.5)
    const start = strewn()
    watch(reaction(shop, [{ thing, strength: 3 }], play))
    app.step(2)
    expect(strewn()).toBeGreaterThan(start)
  })

  it('echo makes a crowd, and mops it up', async () => {
    await open()
    let most = 0
    const before = app.app.world.findAllByName('model').length
    watch(reaction(shop, [{ thing: 'echo', strength: 3 }], play), () => {
      most = Math.max(most, app.app.world.findAllByName('model').length - before)
    })
    expect(most).toBe(9)
    expect(app.app.world.findAllByName('model')).toHaveLength(before)
  })
})

describe('the rest of a serving', () => {
  it('has the customer come in, get what is in the jug, like it, and go', async () => {
    await open()
    watch(arrive(shop, play).slice(0, 1), () => expect(at().x).toBeLessThanOrEqual(CUSTOMER_AT[0] + 0.001))
    watch(arrive(shop, play))
    expect(at().x).toBeCloseTo(CUSTOMER_AT[0])
    let puffs = 0
    watch(foomp(shop, ['echo', 'cloud'], play), () => (puffs = Math.max(puffs, app.app.world.findAllByName('ball').length)))
    expect(puffs).toBeGreaterThan(50)
    watch(finish(shop, play))
    watch(leave(shop))
    expect(at().x).toBeCloseTo(CUSTOMER_AT[0] - 2.8)
    expect(heard).toEqual(['door', 'door', 'lever', 'foomp', 'bell'])
  })

  it('has a lever that is pulled towards the player, and goes back', async () => {
    await open()
    // More than nothing leans away from the player, and less leans towards them.
    const leans = () => app.app.world.findAllByName('group').map(group => group.transform.localRotation.x)
    const rest = leans()
    shop.lever(1)
    const arm = leans().findIndex((lean, n) => lean !== rest[n])
    expect(rest[arm]).toBeGreaterThan(0)
    expect(leans()[arm]).toBeLessThan(0)
    shop.lever(0)
    expect(leans()).toEqual(rest)
  })

  it('has the customer walk the way they face, in and out', async () => {
    await open()
    // They look at the viewer, which is towards -z, when nothing has turned them.
    const facing = () => {
      const { y, w } = shop.customer().middle.entity.transform.localRotation
      return -2 * y * w
    }
    for (const [walk, way] of [
      [() => arrive(shop, play).slice(0, 1), 1],
      [() => leave(shop), -1],
    ] as const) {
      watch(walk().slice(0, 1))
      let before = at().x
      let moved = 0
      watch(walk().slice(-1), () => {
        const step = at().x - before
        before = at().x
        if (Math.abs(step) > 0.5 || step === 0) return // put where they start from
        moved += 1
        expect(Math.sign(step)).toBe(way)
        expect(facing() * way).toBeGreaterThan(0.9)
      })
      expect(moved).toBeGreaterThan(20)
    }
  })

  it('sends them up on steam when it is too hot, and slows everything down when it is too cold', async () => {
    await open()
    let top = 0
    watch(boil(shop, play), () => (top = Math.max(top, high())))
    expect(top).toBeGreaterThan(1.4)
    expect(heard).toEqual(['steam', 'thud'])
    const paces = new Set<number>()
    watch(chilled(shop, reaction(shop, [{ thing: 'cloud', strength: 0.5 }], play), play), () => paces.add(app.app.time.timeScale))
    expect([...paces]).toEqual([1, 0.45])
    expect(app.app.time.timeScale).toBe(1)
  })
})

describe('the shop', () => {
  it('stands plain shapes in for models that are not there', async () => {
    server.use(http.get('*/api/etch/v1/models/*', () => new HttpResponse(null, { status: 404 })))
    const count = () => app.app.world.findAllByName('ball').length + app.app.world.findAllByName('post').length
    await open(level(25))
    const before = count()
    shop.spill(0)
    await vi.waitFor(() => {
      app.step(0.1) // it asks again a few times, and waits in the engine's own time
      expect(count()).toBeGreaterThan(before + 20)
    }, 20_000)
    shop.mopUp()
    watch(reaction(shop, [{ thing: 'cloud', strength: 2 }], play)) // and they fall about just the same
    expect(heard).toContain('crash')
  })

  it('draws the jug, the marks and the order, and the hints on them', async () => {
    const pen = fakePen()
    const order: Order = { ...level(34), jug: { top: 400, mark: 20, number: 100, step: 10, unit: 'ml' } }
    await open(order)
    expect(pen.wrote).toEqual(expect.arrayContaining(['100', '200', '300', '400', 'ml', `${order.warmth} °C`]))
    expect(pen.wrote).not.toContain('120') // a mark with no number
    for (const { thing, asked } of order.parts) expect(pen.wrote).toContain(`${asked}, ${thing}`)

    const lit = () => {
      const count = [pen.lines.filter(line => line === '#ffb01f').length, pen.lines.filter(line => line === '#ff5436').length]
      pen.clear()
      return count
    }
    lit()
    shop.hint('jug', { spaces: [100, 200] })
    expect(lit()).toEqual([5, 0])
    shop.hint('jug', { glow: [300], line: 280 })
    expect(lit()).toEqual([1, 1])
    shop.hint('stove', { glow: [order.stove!.number], line: order.warmth! })
    expect(lit()).toEqual([1, 1])

    // A shallow jug with lines and no numbers, and a helper line that follows the potion; and then the shop shut.
    const helped = () => app.app.world.findAllByName('box').length
    shop.welcome(level(1), ['echo'], newJug(level(1)))
    app.step(0.5) // the last order's things are gone
    const empty = helped()
    shop.show({ layers: [{ thing: 'echo', amount: 4 }], warmth: 10 })
    app.step(0.5)
    expect(helped()).toBe(empty + 2) // the potion and its top: the helper line is there from the start, unseen
    shop.hint('jug', { glow: [4] })
    expect(lit()).toEqual([1, 0])
    lit()
    shop.welcome(level(6), ['echo'], newJug(level(6))) // no lines at all
    expect(lit()).toEqual([0, 0])
    shop.welcome({ ...level(9), parts: [] }, ['echo'], { layers: [], warmth: 10 })
    expect(pen.wrote).toContain('Anything you like!')
  })

  it('fills and empties the jug, with a stream from the jar that is tipped', async () => {
    await open({ ...level(34) })
    const jug: Jug = { layers: [{ thing: 'echo', amount: 100 }], warmth: 80 }
    const boxes = () => app.app.world.findAllByName('box').length
    const none = boxes()
    const posts = app.app.world.findAllByName('post').length
    shop.tip('echo')
    shop.show(jug)
    app.step(1)
    expect(app.app.world.findAllByName('post').length).toBe(posts + 1)
    const one = boxes()
    expect(one).toBeGreaterThan(none)
    shop.show({ ...jug, layers: [...jug.layers, { thing: 'cloud', amount: 60 }] })
    app.step(0.5)
    expect(boxes()).toBe(one + 1)
    shop.show({ ...jug, layers: [{ thing: 'cloud', amount: 60 }] })
    shop.tip(null)
    app.step(1)
    expect(boxes()).toBe(one)
    expect(app.app.world.findAllByName('post').length).toBe(posts)
    shop.show({ layers: [], warmth: 10 })
    app.step(0.5)
    expect(boxes()).toBe(none)
  })

  it('has Bramble, the dragon, the penguin, the ladle and the sign move', async () => {
    await open(level(34))
    shop.bramble.talk(true)
    shop.breathe('dragon')
    shop.breathe('penguin')
    shop.dip()
    shop.sign(true)
    app.step(0.2)
    expect(app.app.world.findAllByName('ball').length).toBeGreaterThan(14)
    shop.sign(false)
    shop.bramble.talk(false)
    app.step(1)
    shop.welcome(level(9), ['echo'], newJug(level(9))) // the next customer does not mind how warm it is
    shop.breathe('dragon')
    shop.hint('stove', {})
    app.step(0.1)
    expect(shop.spots().map(([name]) => name)).toEqual(['echo', 'lever', 'ladle', 'dragon', 'penguin', 'help', 'bramble', 'sign', 'face'])
  })

  it('has a question mark beside Bramble while there is something to help with', async () => {
    await open(level(9))
    const mark = () =>
      app.app.world
        .findAllByName('group')
        .filter(({ transform }) => transform.localPosition.z === 0.78 && transform.localPosition.x > 2.5)[0]!
    const spot = (name: string) => shop.spots().find(([one]) => one === name)!
    app.step(0.1)
    expect(mark().active).toBe(false)
    shop.sign(true)
    app.step(0.1)
    expect(mark().active).toBe(true)
    expect(spot('help')[1][0]).toBeCloseTo(mark().transform.localPosition.x)
    shop.welcome({ ...level(9), parts: [] }, ['echo'], newJug(level(9))) // a shop that is shut
    app.step(0.1)
    expect(mark().active).toBe(false)
  })

  it('draws plain feathers where there is no model of one', async () => {
    server.use(http.get('*/api/etch/*', () => new HttpResponse(null, { status: 404 })))
    await open(level(9), ['feathers'])
    await vi.waitFor(() => {
      app.step(0.1)
      const flat = app.app.world.findAllByName('ball').filter(({ transform }) => Math.abs(transform.localScale.z) < 0.03)
      expect(flat).toHaveLength(3)
    })
  })

  it('moves everything about for a picture that is taller than it is wide', async () => {
    await open(level(25))
    const spot = (name: string) => shop.spots().find(([one]) => one === name)![1]
    const wide = [spot('echo'), spot('lever'), spot('dragon')]
    shop.look('pour')
    const far = shop.room.camera.transform.position.z
    picture(app.app, 390, 844)
    app.step(0.1)
    expect(shop.room.camera.transform.position.z).toBeLessThan(far)
    expect([spot('echo'), spot('lever'), spot('dragon')]).not.toEqual(wide)
    expect(spot('echo')[1]).toBeLessThan(1) // on the ledge under the jug
  })
})
