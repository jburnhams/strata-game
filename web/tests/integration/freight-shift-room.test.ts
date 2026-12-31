// The depot with Etch serving no model at all, as before anybody has approved them: plain shapes stand in for every piece.
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { openRoom, type Room } from '../../src/engine'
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
  vi.unstubAllGlobals()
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

/** The depot's walls, floor and loading bay, and what each was dressed in. */
async function built(pictures: 'served' | 'missing') {
  fakePen()
  missing()
  let asked = 0
  server.use(
    http.get(/\.jpg/, () => {
      asked += 1
      return new HttpResponse('a picture', { status: pictures === 'served' ? 200 : 404 })
    }),
  )
  vi.stubGlobal('createImageBitmap', () => Promise.resolve({ width: 1, height: 1, close: () => undefined }))
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext = () => ({
        drawImage: () => undefined,
        getImageData: () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }),
      })
    },
  )
  opened = await openPhysicsApp()
  const real = openRoom(opened.app, () => undefined, ROOM)
  const dressed = vi.fn()
  /** Whether each surface is shown, in the order they were made: six for each depot. */
  const shown: boolean[] = []
  const room: Room = {
    ...real,
    surface: mesh => {
      const surface = real.surface(mesh)
      const n = shown.push(true) - 1
      return { ...surface, dress: dressed, visible: on => void (shown[n] = on) }
    },
  }
  const depot = openDepot(room)
  await opened.app.start()
  return { depot, dressed, shown, asked: () => asked }
}

describe('the warehouse', () => {
  it('dresses the warehouse and its yard in pictures read once, and shows one van’s at a time', async () => {
    const { depot, dressed, shown, asked } = await built('served')
    depot.welcome(LEVELS[0]!)
    await vi.waitFor(() => expect(dressed).toHaveBeenCalledTimes(6))
    expect(dressed.mock.calls[0]![1]).toMatchObject({ colour: { width: 1 }, relief: { width: 1 } })
    depot.welcome(LEVELS.find(level => level.columns !== LEVELS[0]!.columns)!)
    expect(shown).toEqual([...Array(6).fill(false), ...Array(6).fill(true)])
    await vi.waitFor(() => expect(dressed).toHaveBeenCalledTimes(12))
    expect(new Set(dressed.mock.calls.map(call => call[1])).size).toBe(6)
    expect(asked()).toBe(10)
    depot.welcome(LEVELS[0]!)
    expect(shown).toEqual([...Array(6).fill(true), ...Array(6).fill(false)])
  })

  it('stays the plain colours when a picture cannot be had', async () => {
    const { depot, dressed, asked } = await built('missing')
    depot.welcome(LEVELS[0]!)
    await vi.waitFor(() => expect(asked()).toBe(10))
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(dressed).not.toHaveBeenCalled()
  })
})

describe('what happens to a piece', () => {
  it('falls when it is let go of, breaks and is mended, and is whole again whenever it is moved', async () => {
    fakePen()
    missing()
    opened = await openPhysicsApp()
    let depot: Depot | null = null
    const real = openRoom(opened.app, dt => depot?.step(dt), ROOM)
    /** The last pose struck by each cargo model, by its address, and how high each tag hangs. */
    const posed = new Map<string, string>()
    const tags: number[] = []
    const room: Room = {
      ...real,
      model: (url, options) => {
        const block = real.model(url, options)
        const asked = new URL(url, 'http://etch')
        // A base is apart from what stands on it, and is told so here by its name.
        const under = asked.pathname.includes('fitted%20base') ? 'base:' : ''
        const variant = under + (asked.searchParams.get('variant') ?? (under ? 'one' : 'crate'))
        return {
          ...block,
          pose: (clip, t) => {
            posed.set(variant, `${clip} ${t.toFixed(2)}`)
            block.pose(clip, t)
          },
          place: (x, y, z) => {
            if (variant.startsWith('tag')) tags.push(y)
            block.place(x, y, z)
          },
        }
      },
    }
    depot = openDepot(room)
    await opened.app.start()
    const job = LEVELS.find(level => level.id === 'stops-1')!
    const [drum, mask] = job.pieces.map(piece => piece.id) as [string, string]
    const packed = solve(job)!
    const pass = (seconds: number) => {
      for (let n = 0; n < seconds * 20; n += 1) opened!.step(0.05)
    }
    depot.welcome(job)
    depot.show({ packed, held: null, marked: [] })
    const landed = vi.fn()
    depot.happen(drum, 'dropped', landed)
    pass(0.1)
    expect(landed).not.toHaveBeenCalled()
    expect(tags.at(-1)).toBeGreaterThan(1.4) // its tag comes down with it
    pass(0.4)
    expect(landed).toHaveBeenCalledOnce()
    pass(1.5)
    expect(landed).toHaveBeenCalledOnce()
    expect(posed.get('trunk-drum')).toBe('dropped 1.00')
    expect(posed.get('base:one')).toBe('dropped 1.00') // the base falls with it
    expect(tags.at(-1)).toBe(1.05)

    depot.happen(drum, 'broken')
    depot.happen(mask, 'bumped')
    pass(0.5)
    depot.mend() // which leaves alone what will come right by itself
    pass(0.2)
    expect(posed.get('trunk-drum')).toMatch(/^broken 0\.0[1-9]/)
    pass(1)
    expect(posed.get('trunk-drum')).toBe('broken 0.00')
    expect(posed.get('trunk-mask')).toBe('bumped 0.00')

    depot.happen(drum, 'broken')
    pass(3)
    expect(posed.get('trunk-drum')).toBe('broken 1.00') // it stays broken until it is mended
    depot.show({ packed, held: { id: drum, pose: null, turn: 0 }, marked: [] })
    expect(posed.get('trunk-drum')).toBe('broken 0.00')
    depot.happen(drum, 'broken')
    pass(0.5)
    depot.leave(drum, packed[drum]!, 0.5)
    expect(posed.get('trunk-drum')).toBe('broken 0.00')
    depot.happen(drum, 'broken')
    pass(0.5)
    depot.welcome(LEVELS[0]!)
    expect(posed.get('trunk-drum')).toBe('broken 0.00')
  })
})

describe('the depot with no models', () => {
  it('has a plain shape for every piece, and drives a load off, wide and upright', async () => {
    fakePen()
    const asked = missing()
    opened = await openPhysicsApp()
    let depot: Depot | null = null
    const room = openRoom(opened.app, dt => depot?.step(dt), ROOM)
    depot = openDepot(room)
    expect(depot.spots()).toEqual([])
    expect(room.sight(0.5, 0.5)).toBeNull() // before there is a picture to point at
    await opened.app.start()
    const job = LEVELS.find(level => level.stops.length === 3 && level.columns === 4) ?? LEVELS.at(-1)!
    depot.welcome(job)
    // What is built at once is not a stand-in: those come when Etch has said no.
    const atOnce = standing()
    // Every piece asks Etch once and draws plain shapes when the answer is no: step until far more stands than at first.
    await vi.waitFor(
      () => {
        opened!.step(0.05)
        expect(asked()).toBeGreaterThan(10)
        expect(standing()).toBeGreaterThan(atOnce + 36)
      },
      { timeout: 50_000, interval: 20 },
    )
    // The rest of the noes come in, until nothing more has been stood for a while.
    let [before, still] = [0, 0]
    await vi.waitFor(
      () => {
        opened!.step(0.05)
        const now = standing()
        ;[before, still] = [now, now === before ? still + 1 : 0]
        expect(still).toBeGreaterThan(10)
      },
      { timeout: 30_000, interval: 250 },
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
      // Let go of where it cannot be: every weight of thing comes off and ends where it started.
      for (const heft of ['light', 'medium', 'heavy'] as const)
        for (const t of [0, 0.1, 0.4, 0.8, 1])
          depot.fling(first!.id, { x: 0, z: 0, turn: 0 }, depot.homes()[first!.id]!, heft, heft === 'light' ? 'cab' : 'piece', t)
      // It drives off with what is in it, and leaves the rest.
      depot.drive({ [first!.id]: packed[first!.id]! }, 0.5)
      // Marlow goes over to what was left, and comes back.
      for (const t of [0.5, 1, 0]) depot.stride(depot.homes()[first!.id]!, t)
      depot.show({ packed, held: { id: first!.id, pose: { x: 0, z: 0, turn: 0 }, turn: 0 }, marked: [] })
      depot.marlow('point')
      opened.step(0.5)
      expect(depot.spots().map(([name]) => name)).toEqual(expect.arrayContaining(['square-0-0', `piece-${first!.id}`, 'marlow']))
    }
  })
})
