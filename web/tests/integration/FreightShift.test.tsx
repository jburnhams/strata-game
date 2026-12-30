import { fireEvent } from '@testing-library/react'
import { installFakeSpeech } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/freight-shift/FreightShiftView' // loaded ahead, so no test waits for the lazy import
import type { RunOut } from '../../src/api'
import { CHAPTERS, LEVELS } from '../../src/games/freight-shift/chapters'
import { blocked, type Job, type Packed, solve, squares } from '../../src/games/freight-shift/rules'
import { LESSON, lesson, planFor } from '../../src/games/freight-shift/lesson'
import { asks, CALLED, PLACES, waiting } from '../../src/games/freight-shift/words'
import { clearWorldCatalogCache } from '../../src/games/world'
import made from '../../src/mocks/freight-shift-runs.json'
import { mock, reportGoFails, startRunFails, taxonomyConceptsError } from '../../src/mocks/handlers'
import { server } from '../utils/server'
import { fakeAudio } from '../utils/audio'
import { act, openApp, screen, waitFor } from '../utils/render'
import { havokBytes, picture } from '../utils/room'

let app: import('@ignifx/core').App | null = null
let clock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null

vi.mock('@ignifx/physics', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/physics')>()
  return { ...actual, physics: () => actual.physics({ wasmBinary: havokBytes() }) }
})
vi.mock('@ignifx/core', async importOriginal => {
  const actual = await importOriginal<typeof import('@ignifx/core')>()
  return {
    ...actual,
    createApp: async (options: import('@ignifx/core').CreateAppOptions) => {
      clock = actual.createManualClock()
      app = await actual.createApp({ ...options, canvas: undefined, headless: true, clock, logLevel: 'error' })
      return app
    },
  }
})

let speech: ReturnType<typeof installFakeSpeech>
beforeEach(() => {
  localStorage.clear()
  for (const player of ['guest', 1, 2, 3]) localStorage.setItem(`taught:freight-shift:${player}`, 'yes') // Pip has tests of its own
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
  speech = installFakeSpeech()
  fakeAudio()
})
afterEach(() => {
  speech.uninstall()
  vi.restoreAllMocks()
})
const SLOW = { timeout: 20_000 }
vi.setConfig({ testTimeout: 90_000 })

/** Lets time pass, with React catching up ten times a second. */
const play = (seconds: number) => {
  for (let tenth = 0; tenth < seconds * 10; tenth += 1)
    act(() => {
      for (let i = 0; i < 6; i += 1) {
        clock!.advance(1000 / 60)
        app!.step(1 / 60)
      }
    })
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp, times = 1) => {
  for (let i = 0; i < times; i += 1) fireEvent.click(button(name))
}
const key = (name: string) => fireEvent.keyDown(document.body, { key: name })
const turns = (times: number) => {
  for (let i = 0; i < times; i += 1) key('r')
}
const status = () => screen.getByRole('status').textContent
const PAST = 20 // longer than any van takes, in seconds

async function open() {
  const opened = openApp('/games/freight-shift')
  const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
  await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
  await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
  return opened
}
const tag = (job: Job, stop: number) => (stop ? ` for the ${PLACES[job.stops[stop - 1]!]}` : '')
const square = (x: number, z: number) => new RegExp(`^Square ${x + 1} from the cab, ${z + 1} across`)
/** Puts every piece where a packing has it, from the apron. */
function load(job: Job, packed: Packed) {
  for (const piece of job.pieces) {
    const pose = packed[piece.id]!
    press(`Pick up the ${CALLED[piece.cargo]}${tag(job, piece.stop)}`)
    turns((pose.turn - piece.turn + 4) % 4)
    press(square(pose.x, pose.z))
  }
}
const dispatch = () => {
  press('Dispatch')
  play(PAST)
}
const chapter = (at: number) => LEVELS.filter(level => level.chapter === CHAPTERS[at]!.id && !level.bonus)

/** A run whose first job is tight: a piano and a bench, with one square to spare. */
const TIGHT = (() => {
  const run = made.runs[0] as unknown as RunOut
  const [first, ...rest] = run.puzzles
  const piano: Job['pieces'][number] = {
    id: 'p0',
    cargo: 'piano',
    cells: [
      [0, 1],
      [0, 0],
      [1, 1],
    ],
    turn: 1,
    stop: 0,
  }
  const bench: Job['pieces'][number] = {
    id: 'p1',
    cargo: 'bench',
    cells: [
      [0, 0],
      [1, 0],
    ],
    turn: 0,
    stop: 0,
  }
  const puzzle = { ...(first!.puzzle as unknown as Job), columns: 3, rows: 2, pieces: [piano, bench] }
  return { ...run, puzzles: [{ ...first!, puzzle }, ...rest] } as unknown as RunOut
})()
/** A packing that all goes in but cannot all come out in order. */
function wrong(job: Job): Packed | undefined {
  return made.packed.find(one => one.job.id === job.id && one.blocked)?.poses as Packed | undefined
}

describe('Freight Shift', () => {
  it('is handled on the picture: a press takes a piece, the pointer carries it, a press puts it down and two turn it', async () => {
    mock.runs.set(9, { ...TIGHT, id: 9 })
    openApp('/games/freight-shift?run=9')
    const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) fireEvent.click(go)
    picture(app!, 1280, 720)
    play(3)
    const job = TIGHT.puzzles[0]!.puzzle as unknown as Job
    const sheet = screen.getByTestId('picture')
    vi.spyOn(sheet, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1280, 720))
    const names = job.pieces.map(piece => `Pick up the ${CALLED[piece.cargo]}`)
    const at = (name: string | RegExp) => {
      const { left, top, width, height } = button(name).style
      return {
        clientX: ((Number.parseFloat(left) + Number.parseFloat(width) / 2) / 100) * 1280,
        clientY: ((Number.parseFloat(top) + Number.parseFloat(height) / 2) / 100) * 720,
      }
    }
    const touch = (where: { clientX: number; clientY: number }, detail = 1) => {
      fireEvent.click(sheet, { ...where, detail })
      play(0.6)
    }
    const held = () => names.filter(name => document.querySelector(`[aria-label="${name}"]`)!.getAttribute('aria-pressed') === 'true')
    const sky = { clientX: 5, clientY: 5 }

    const gone = vi.spyOn(app!.renderer, 'surface', 'get').mockReturnValue(null as never)
    fireEvent.click(sheet, { ...sky, detail: 1 }) // no picture to point at
    gone.mockRestore()
    picture(app!, 1280, 720)
    fireEvent.pointerMove(sheet, at(names[0]!)) // nothing in the hand to follow
    fireEvent.click(sheet, { ...sky, detail: 2 }) // a run of presses with nothing before it
    touch(sky)
    touch(at(names[0]!))
    expect(held()).toEqual([names[0]])
    const apronAt = at(names[0]!)
    // Over the van it shows where it would land, and put down there it goes in.
    const van = at('Square 2 from the cab, 1 across')
    fireEvent.pointerMove(sheet, van)
    fireEvent.pointerMove(sheet, sky)
    fireEvent.keyDown(document.body, { key: 'r' })
    fireEvent.keyDown(document.body, { key: 'r' })
    fireEvent.keyDown(document.body, { key: 'r' })
    fireEvent.keyDown(document.body, { key: 'r' })
    touch(van)
    expect(held()).toEqual([])
    // A second press straight after turns it, still in the hand; a third does nothing and a fourth turns again.
    touch(van, 2)
    expect(held()).toEqual([names[0]])
    touch(van, 3)
    touch(van, 4)
    expect(held()).toEqual([names[0]])
    fireEvent.keyDown(document.body, { key: 'Escape' })
    // On the apron it finds room, and can be taken up again from there.
    touch(van)
    touch({ clientX: apronAt.clientX + 200, clientY: apronAt.clientY })
    expect(held()).toEqual([])
    touch(at(names[0]!))
    expect(held()).toEqual([names[0]])
    touch(at(names[0]!), 2)
    expect(held()).toEqual([names[0]])
    touch(apronAt)
    touch(at(names[1]!))
    fireEvent.pointerMove(sheet, apronAt)
    touch(apronAt)
    expect(held()).toEqual([])
    // Two presses on nothing turn nothing, and one that is in the van can be set down on the apron again.
    touch(sky)
    touch(sky, 2)
    expect(held()).toEqual([])
    const own = (name: string) => document.querySelector<HTMLElement>(`[aria-label="${name}"]`)!
    /** Puts a piece where a packing has it, however the presses above left it turned: one of the four fits. */
    const stow = (n: number) => {
      const pose = solve(job)![job.pieces[n]!.id]!
      // A wrong one falls off and goes back, turned as it was before.
      for (let more = 0; more < 4 && !own(names[n]!).hidden; more += 1) {
        press(names[n]!)
        turns(more)
        press(square(pose.x, pose.z))
        if (!own(names[n]!).hidden) play(PAST)
      }
      expect(own(names[n]!).hidden).toBe(true)
    }
    stow(0)
    const pose = solve(job)![job.pieces[0]!.id]!
    press(square(pose.x, pose.z))
    expect(held()).toEqual([names[0]])
    touch({ clientX: apronAt.clientX + 200, clientY: apronAt.clientY })
    expect(held()).toEqual([])
    expect(own(names[0]!).hidden).toBe(false)
    // Let go of over the cab, it comes off it and goes back to the apron.
    const [one, two] = [at(square(0, 0)), at(square(1, 0))]
    touch({ clientX: apronAt.clientX + 200, clientY: apronAt.clientY }) // whatever is in the hand is put by
    touch(at(names[0]!))
    const cab = { clientX: 2 * one.clientX - two.clientX, clientY: one.clientY }
    fireEvent.pointerMove(sheet, cab)
    touch(cab)
    expect(status()).toContain('Not on the cab')
    play(PAST)
    expect(held()).toEqual([])
    // Two quick presses where it will not go turn it, though the first had already let go.
    touch(at(names[0]!))
    const bad = at(square(0, 0))
    const cab2 = { clientX: 2 * bad.clientX - at(square(1, 0)).clientX, clientY: bad.clientY }
    fireEvent.click(sheet, { ...cab2, detail: 1 })
    fireEvent.click(sheet, { ...cab2, detail: 2 })
    play(0.6)
    expect(held()).toEqual([names[0]])
    press(names[0]!) // and its button turns it again, for keys
    expect(held()).toEqual([names[0]])
    key('Escape')
    // While the van is being tried, the picture does nothing.
    stow(0)
    // On top of what is there, pointed at, it lands, comes off and goes back.
    touch(at(names[1]!))
    touch(at(square(pose.x, pose.z)))
    expect(status()).toContain('It will not go there.')
    play(PAST)
    stow(1)
    press('Dispatch')
    fireEvent.click(sheet, { ...apronAt, detail: 1 })
  })

  it('packs a chapter of vans and goes on to the next', async () => {
    const { user } = await open()
    picture(app!, 390, 844) // a phone upright
    play(2)
    await user.click(button('Let’s go!'))
    play(2)
    picture(app!, 1280, 720)
    for (const job of chapter(0)) {
      load(job, solve(job)!)
      dispatch()
    }
    expect(screen.getByRole('heading', { name: CHAPTERS[1]!.title })).toBeInTheDocument()
  })

  it('says what is left, will not overlap, undoes, unpacks and helps', async () => {
    const run = made.runs[0] as unknown as RunOut
    mock.runs.set(9, { ...run, id: 9 })
    openApp('/games/freight-shift?run=9')
    const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) fireEvent.click(go)
    play(3)
    const job = run.puzzles[0]!.puzzle as unknown as Job
    const [first, second] = job.pieces
    press('Dispatch') // with everything left behind, which Marlow has words about
    expect(status()).toContain(waiting(first!.cargo))
    press('Skip')
    const right = solve(job)!
    const name = `Pick up the ${CALLED[first!.cargo]}`
    press(name)
    key('r')
    key('Escape')
    press(name)
    key('a')
    press(name)
    turns((right[first!.id]!.turn - first!.turn + 4) % 4)
    press(square(right[first!.id]!.x, right[first!.id]!.z))
    // The second on top of the first will not go.
    press(`Pick up the ${CALLED[second!.cargo]}`)
    press(square(right[first!.id]!.x, right[first!.id]!.z))
    expect(status()).toContain('It will not go there.') // it lands on the other, comes off and goes back
    play(PAST)
    // Picked up out of the van, and put back on the apron.
    press(square(right[first!.id]!.x, right[first!.id]!.z))
    key('r') // what was taken out of the van turns in the hand
    key('a')
    press('Ask Marlow for help')
    press('Ask Marlow for help')
    key('h')
    key('h')
    key('ArrowRight')
    key('ArrowDown')
    key('ArrowLeft')
    key('q')
    dispatch()
    await waitFor(() => expect(mock.runs.get(9)!.puzzles[0]).toMatchObject({ done: true, helped: true }), SLOW)
  })

  // What the bump looks like hangs on how heavy the two are, and the game goes on without knowing.
  it.each([true, false])('stops at a piece in the way, and keeps the load to be mended (weights known: %s)', async known => {
    clearWorldCatalogCache()
    if (!known) server.use(taxonomyConceptsError)
    const run = made.runs[14] as unknown as RunOut
    const at = run.puzzles.findIndex(one => wrong(one.puzzle as unknown as Job))
    const puzzles = run.puzzles.map(one => ({ ...one, done: one.position < at }))
    mock.runs.set(9, { ...run, id: 9, puzzles })
    openApp('/games/freight-shift?run=9')
    const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) fireEvent.click(go)
    play(3)
    const job = puzzles[at]!.puzzle as unknown as Job
    const bad = wrong(job)!
    load(job, bad)
    press('Dispatch')
    press('Skip')
    play(PAST)
    expect(status()).toContain('cannot get out')
    expect(blocked(job, bad)).not.toBeNull()
  })

  it('lets the pieces out stop by stop when the order is right', async () => {
    const run = made.runs[15] as unknown as RunOut
    mock.runs.set(9, { ...run, id: 9 })
    openApp('/games/freight-shift?run=9')
    const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) fireEvent.click(go)
    play(3)
    for (const one of run.puzzles.slice(0, 3)) {
      const job = one.puzzle as unknown as Job
      load(job, solve(job)!)
      dispatch()
    }
    await waitFor(() => expect(mock.runs.get(9)!.puzzles[2]).toMatchObject({ done: true, helped: false }), SLOW)
  })

  it('takes nothing while the van is being tried, and Marlow clears the way for a piece', async () => {
    const run = TIGHT
    mock.runs.set(9, { ...run, id: 9 })
    openApp('/games/freight-shift?run=9')
    const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) fireEvent.click(go)
    play(3)
    const job = run.puzzles[0]!.puzzle as unknown as Job
    const right = solve(job)!
    const [first, second] = job.pieces
    key('r') // nothing held
    press(square(0, 0)) // nothing there
    // The second piece stands where Marlow would have the first.
    const wanted = squares(first!, right[first!.id]!).map(String)
    // A place on the floor for the second that leaves no way of loading the rest round it, however the two are shaped.
    const poses = Array.from({ length: job.columns * job.rows * 4 }, (_, n) => ({
      x: Math.floor(n / 4) % job.columns,
      z: Math.floor(n / 4 / job.columns),
      turn: n % 4,
    }))
    const inTheWay = poses.find(pose => {
      const on = squares(second!, pose)
      const inside = on.every(([x, z]) => x >= 0 && x < job.columns && z >= 0 && z < job.rows)
      return inside && on.map(String).some(at => wanted.includes(at)) && !solve(job, { [second!.id]: pose })
    })!
    expect(inTheWay).toBeDefined()
    press(`Pick up the ${CALLED[second!.cargo]}`)
    turns((inTheWay.turn - second!.turn + 4) % 4)
    press(square(inTheWay.x, inTheWay.z))
    press('Ask Marlow for help')
    press('Ask Marlow for help')
    // Back to the apron with what is in the van, so that it can be loaded from the start.
    for (const piece of job.pieces) {
      const own = document.querySelector<HTMLElement>(`[aria-label^="Pick up the ${CALLED[piece.cargo]}"]`)!
      if (!own.hidden) continue
      for (let z = 0; z < job.rows; z += 1)
        for (let x = 0; x < job.columns; x += 1) {
          if (button(square(x, z)).getAttribute('aria-label')!.endsWith(CALLED[piece.cargo]!)) {
            press(square(x, z))
            key('a')
          }
        }
    }
    load(job, right)
    press('Dispatch')
    // While it is being tried, a tap picks nothing up and Marlow moves nothing.
    const names = () => screen.getAllByRole('button', { name: /^Square/ }).map(one => one.getAttribute('aria-label'))
    const before = names()
    press(square(0, 0))
    press('Ask Marlow for help')
    expect(names()).toEqual(before)
    play(PAST)
  })

  it('stays put after the last van for Flashtap', async () => {
    const run = made.runs[0] as unknown as RunOut
    const puzzles = run.puzzles.map(one => ({ ...one, done: one.position < run.puzzles.length - 1 }))
    mock.runs.set(9, { ...run, id: 9, puzzles })
    openApp('/games/freight-shift?run=9&from=flashtap')
    const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) fireEvent.click(go)
    play(3)
    const job = puzzles.at(-1)!.puzzle as unknown as Job
    load(job, solve(job)!)
    dispatch()
    press('Dispatch')
  })

  it('has surprise jobs, and says so when they do not come or one is not saved', async () => {
    const { user } = await open()
    await user.click(button('Sound'))
    await user.click(button('Sound'))
    await user.click(button('Chapters'))
    play(2)
    fireEvent.pointerDown(screen.getByRole('list', { name: 'All chapters' }))
    const surprise = `Surprise levels of ${CHAPTERS[0]!.title}`
    server.use(startRunFails)
    await user.click(button(surprise))
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('The surprises did not arrive.')
    server.resetHandlers()
    server.use(reportGoFails)
    await user.click(button(surprise))
    await waitFor(() => expect(mock.runs.size).toBeGreaterThan(0), SLOW)
    await screen.findByRole('button', { name: 'Dispatch' }, SLOW)
    play(3)
    const made9 = [...mock.runs.values()].at(-1)!
    const job = made9.puzzles[0]!.puzzle as unknown as Job
    await screen.findByRole('button', { name: `Pick up the ${CALLED[job.pieces[0]!.cargo]}${tag(job, job.pieces[0]!.stop)}` }, SLOW)
    play(3) // the depot takes the new job in after its pieces are first listed
    load(job, solve(job)!)
    dispatch()
    await screen.findByText('That job was not saved.', {}, SLOW)
    server.resetHandlers()
    press('Save it again')
  })

  it('says so when the jobs do not come', async () => {
    const { user } = openApp('/games/freight-shift?run=9&from=flashtap')
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('The jobs did not come.')
    mock.runs.set(9, { ...(made.runs[0] as unknown as RunOut), id: 9 })
    await user.click(button('Try again'))
    await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
  })
})

describe('Pip’s first van', () => {
  const start = async () => {
    localStorage.removeItem('taught:freight-shift:guest')
    const run = TIGHT
    mock.runs.set(9, { ...run, id: 9 })
    vi.useFakeTimers({ shouldAdvanceTime: true })
    openApp('/games/freight-shift?run=9')
    const region = await screen.findByRole('region', { name: 'Freight Shift' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) fireEvent.click(go)
    press('Sound') // a recording never ends here, and Pip waits for it
    play(3)
    return run.puzzles[0]!.puzzle as unknown as Job
  }

  afterEach(() => vi.useRealTimers())

  it('has the player do each thing, lets nothing else work, and is not shown again', async () => {
    const job = await start()
    const plan = planFor(job)!
    for (const step of lesson(job, plan, { packed: {}, held: null, marked: [] }, asks(job))) {
      await waitFor(() => expect(screen.getByText(step.say)).toBeVisible(), SLOW)
      if (step.say === LESSON.go) break
      press('Dispatch') // nothing but what is asked for does anything
      key('h')
      key('r')
      key('Escape')
      press(square(0, 0)) // a square that was not asked for, or with nothing held
      key('a')
      if (!step.todo) {
        act(() => {
          vi.advanceTimersByTime(10_000) // long enough to read it
        })
        continue
      }
      play(1)
      if (step.at.startsWith('turn')) {
        const piece = job.pieces.find(one => screen.queryByRole('button', { name: `Pick up the ${CALLED[one.cargo]}`, pressed: true }))!
        turns((plan[piece.id]!.turn - piece.turn + 4) % 4)
      } else if (step.at.startsWith('square')) {
        const [, x, z] = step.at.split('-').map(Number)
        press(square(x!, z!))
      } else press(`Pick up the ${CALLED[job.pieces.find(one => step.at === `piece-${one.id}`)!.cargo]}`)
      play(1)
    }
    press('Dispatch')
    play(PAST)
    expect(localStorage.getItem('taught:freight-shift:guest')).toBe('yes')
    expect(screen.queryByTestId('pip')).toBeNull()
    // Pip chose every move, so the pass counts as helped.
    await waitFor(() => expect(mock.runs.get(9)!.puzzles[0]).toMatchObject({ done: true, helped: true }))
  })

  it('lets the pointer do only what Pip asks, on the square Pip means', async () => {
    const job = await start()
    const plan = planFor(job)!
    picture(app!, 1280, 720)
    play(1)
    const sheet = screen.getByTestId('picture')
    vi.spyOn(sheet, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1280, 720))
    const touch = (clientX: number, clientY: number, detail = 1) => {
      fireEvent.click(sheet, { clientX, clientY, detail })
      play(0.6)
    }
    const apron = () => touch(640, 650)
    const name = `Pick up the ${CALLED[job.pieces[0]!.cargo]}`
    for (const step of lesson(job, plan, { packed: {}, held: null, marked: [] }, asks(job))) {
      await waitFor(() => expect(screen.getByText(step.say)).toBeVisible(), SLOW)
      if (step.todo) break
      apron() // nothing is asked for yet
      act(() => {
        vi.advanceTimersByTime(10_000)
      })
    }
    press(name)
    apron() // the apron does not take it back
    touch(640, 650, 2) // no turn until it is asked for
    touch(640, 280) // and no square but the one asked for
    expect(button(name)).toHaveAttribute('aria-pressed', 'true')
  })

  it('has the second piece turned where the job allows it, even in a first van with squares to spare', () => {
    const job = LEVELS[0]!
    expect(planFor(job)![job.pieces[1]!.id]!.turn % 2).not.toBe(job.pieces[1]!.turn % 2) // a half turn would look the same
  })

  it('asks for no turn where none is needed, and teaches nothing where the load cannot go in', () => {
    const job = LEVELS[0]!
    const empty = { packed: {}, held: null, marked: [] }
    const facing = { ...planFor(job)! }
    for (const piece of job.pieces) facing[piece.id] = { ...facing[piece.id]!, turn: piece.turn }
    expect(lesson(job, facing, empty, '').map(step => step.say)).not.toContain(LESSON.turn)
    expect(planFor({ ...job, columns: 1, rows: 1 })).toBeNull()
  })

  it('has turning done once the piece in the hand faces the right way, or is down', () => {
    const job = LEVELS[0]!
    const plan = planFor(job)!
    const piece = job.pieces[1]!
    const turned = (van: Partial<Parameters<typeof lesson>[2]>) =>
      lesson(job, plan, { packed: {}, held: null, marked: [], ...van }, '').find(step => step.say === LESSON.turn)!.over
    expect(turned({})).toBeFalsy()
    expect(turned({ held: { id: piece.id, pose: null, turn: piece.turn } })).toBe(false)
    expect(turned({ held: { id: piece.id, pose: null, turn: plan[piece.id]!.turn } })).toBe(true)
    expect(turned({ packed: plan })).toBe(true)
  })

  it('can be skipped, and only jobs of two things with no stops are taught', async () => {
    await start()
    expect(screen.getByTestId('pip')).toBeInTheDocument()
    press('Skip')
    expect(screen.queryByTestId('pip')).toBeNull()
    expect(localStorage.getItem('taught:freight-shift:guest')).toBe('yes')
    expect(LEVELS.filter(level => planFor(level)).every(level => level.pieces.length === 2 && !level.stops.length)).toBe(true)
  })
})
