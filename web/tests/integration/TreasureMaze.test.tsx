import { fireEvent, render } from '@testing-library/react'
import { installFakeSpeech } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { PACE, STRIDE } from '../../src/games/treasure-maze/TreasureMazeView'
import { MiniMap } from '../../src/games/treasure-maze/MiniMap'
import {
  ahead,
  goesOn,
  headingOf,
  hop,
  type Heading,
  LEVELS,
  type Level,
  locked,
  same,
  type Spot,
  type Turn,
} from '../../src/games/treasure-maze/rules'
import { CHAPTERS } from '../../src/games/treasure-maze/chapters'
import { SAY, LESSON } from '../../src/games/treasure-maze/words'
import type { RunOut } from '../../src/api'
import { mock, startRunFails, startRunWaits } from '../../src/mocks/handlers'
import { timeFor } from '../../src/tutorial'
import { picture } from '../utils/room'
import { server } from '../utils/server'
import { act, openApp, screen, waitFor, within } from '../utils/render'

// The lens needs a graphics card, so it is stood in for: what is checked is what the maze asks of it.
const lens = vi.hoisted(() => ({ focus: vi.fn<(metres: number | null) => void>() }))
vi.mock('../../src/engine/lens', () => ({ openLens: () => lens }))

let app: import('@ignifx/core').App | null = null
let clock: ReturnType<typeof import('@ignifx/core').createManualClock> | null = null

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
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
  localStorage.clear()
  speech = installFakeSpeech()
})
afterEach(() => {
  speech.uninstall()
  vi.restoreAllMocks()
  app = null
})

vi.setConfig({ testTimeout: 90_000 })
const SLOW = { timeout: 20_000 }

/** Lets this many seconds pass in the scene. */
const pass = (seconds: number) => {
  for (let i = 0; i < Math.ceil(seconds / 0.05); i += 1)
    act(() => {
      clock!.advance(50)
      app!.step(0.05)
    })
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const said = () => screen.getByRole('status').textContent

/** Past the first chapter's splash screen, to its first maze, with every chapter opened. */
async function open({ taught = true } = {}) {
  if (taught) localStorage.setItem('taught:treasure-maze:guest', 'yes')
  localStorage.setItem('chapters:treasure-maze:guest', JSON.stringify({ done: [], opened: CHAPTERS.map(({ id }) => id) }))
  openApp('/games/treasure-maze')
  fireEvent.click(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW))
  await screen.findByRole('heading', { name: /In you go/ }, SLOW)
  await waitFor(() => expect(app).not.toBeNull(), SLOW)
  await act(async () => {})
  pass(0.2)
}

/** By way of the map, to the maze that is this far down the list. */
async function goTo(number: number) {
  const level = LEVELS[number - 1]!
  const chapter = CHAPTERS.find(({ id }) => id === level.chapter)!
  const inChapter = LEVELS.filter(one => one.chapter === chapter.id).indexOf(level) + 1
  const before = app
  press('Chapters')
  const levels = within(screen.getByRole('group', { name: `Levels of ${chapter.title}` }))
  fireEvent.click(levels.getByRole('button', { name: `Level ${inChapter}, ${level.name}` }))
  await screen.findByRole('heading', { name: `${inChapter}. ${level.name}` }, SLOW)
  await waitFor(() => expect(app).not.toBe(before), SLOW)
  await act(async () => {})
  pass(0.2)
}

const WAYS: Record<Heading, string> = { north: 'Up', south: 'Down', west: 'Left', east: 'Right' }
const TURNS: Record<Turn, string> = { ahead: 'Ahead', back: 'Turn back', left: 'Left', right: 'Right' }

/** The arrows to press, in order, to reach the treasure without stepping in the mud. */
function solution(level: Level): string[] {
  const behind = level.camera === 'behind'
  type State = { at: Spot; facing: Heading; presses: string[]; key: boolean }
  const queue: State[] = [{ at: level.start, facing: level.facing, presses: [], key: false }]
  const seen = new Set<string>()
  for (const state of queue) {
    for (const turn of ['ahead', 'right', 'back', 'left'] as const) {
      const way = headingOf(state.facing, turn)
      const ground = state.key ? level : locked(level)
      // From behind, only Ahead walks: the other arrows turn where the hero stands.
      const turns = behind && turn !== 'ahead'
      const walk = turns ? null : behind ? ahead(ground, state.at, way) : hop(ground, state.at, way)
      if (walk && (walk.end === 'wall' || walk.end === 'trapped')) continue
      const hasKey = state.key || (walk?.cells.some(cell => level.key && same(cell, level.key)) ?? false)
      const at = walk ? walk.cells[walk.cells.length - 1]! : state.at
      const facing = walk ? walk.facing : way
      const presses = [...state.presses, behind ? TURNS[turn] : WAYS[way]]
      if (walk?.end === 'found') return presses
      const key = `${at.x},${at.y},${facing},${hasKey}`
      if (!seen.has(key)) {
        seen.add(key)
        queue.push({ at, facing, presses, key: hasKey })
      }
    }
  }
  throw new Error(`no way through ${level.id}`)
}

function solve(level: Level) {
  for (const name of solution(level)) {
    press(name)
    pass(level.camera === 'behind' ? STRIDE * 1.2 : PACE * level.grid.length * 3)
  }
}

const numberOf = (test: (level: Level) => boolean) => LEVELS.findIndex(test) + 1

describe('The Treasure Maze', () => {
  it('walks with the arrows and the keys to the treasure, and counts it', async () => {
    await open()
    expect(said()).toBe(SAY.walk)
    const level = LEVELS[0]!
    const blocked = (['north', 'east', 'south', 'west'] as const).find(way => hop(level, level.start, way).end === 'wall')!
    press(WAYS[blocked])
    expect(said()).toBe(SAY.walk) // a hedge says nothing
    fireEvent.keyDown(document.body, { key: 'x' }) // not an arrow
    solve(level)
    expect(said()).toBe(SAY.found)
    expect(screen.getByText('1 of 3 found')).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'ArrowUp' }) // nothing moves once it is found
    expect(said()).toBe(SAY.found)
  })

  it('walks to where the maze is pressed, and turns the sound off', async () => {
    await open()
    const grid = screen.getByRole('button', { name: 'Walk to where you press' })
    vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 100 } as DOMRect)
    const busy = () => screen.getByRole('button', { name: 'Up' }).hasAttribute('disabled')
    fireEvent.click(grid, { clientX: 50, clientY: 50 }) // no picture yet, so the press lands nowhere
    expect(busy()).toBe(false)
    picture(app!, 1, 1) // as many pixels as an engine with no picture counts
    pass(1)
    for (let x = 5; x < 100 && !busy(); x += 10)
      for (let y = 5; y < 100 && !busy(); y += 10) fireEvent.click(grid, { clientX: x, clientY: y })
    expect(busy()).toBe(true)
    fireEvent.click(grid, { clientX: 50, clientY: 50 }) // and nothing more while walking
    pass(PACE * 30)
    // Pressed all over: some places are along an open way and some, such as the hero's own, are not.
    for (let x = 5; x < 100; x += 15)
      for (let y = 5; y < 100; y += 15) {
        fireEvent.click(grid, { clientX: x, clientY: y })
        pass(PACE * 12)
      }
    press('Sound')
    expect(screen.getByRole('button', { name: 'Sound' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('teaches the first maze with Pip: an arrow is pressed to go on', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await open({ taught: false })
      expect(said()).toBe(LESSON.maze)
      await act(() => vi.advanceTimersByTimeAsync(timeFor(said()!)))
      act(() => speech.finish())
      await waitFor(() => expect(said()).toBe(LESSON.arrow), SLOW)
      press(solution(LEVELS[0]!)[0]!)
      pass(PACE * 40)
      await waitFor(() => expect(said()).toBe(LESSON.go), SLOW)
      await act(() => vi.advanceTimersByTimeAsync(timeFor(said()!)))
      act(() => speech.finish())
      await waitFor(() => expect(localStorage.getItem('taught:treasure-maze:guest')).toBe('yes'), SLOW)
    } finally {
      vi.useRealTimers()
    }
  })

  it('draws the mud on the little map', () => {
    const level = LEVELS.find(one => one.traps.length > 0)!
    const { container } = render(<MiniMap level={level} hero={level.start} />)
    expect(container.querySelectorAll('circle')).toHaveLength(level.traps.length + 1)
  })

  it('draws the gate and its key on the little map until it is open', () => {
    const level = LEVELS.find(one => one.gate)!
    const { rerender } = render(<MiniMap level={level} hero={level.start} />)
    expect(screen.getByTestId('map-gate')).toBeInTheDocument()
    expect(screen.getByTestId('map-key')).toBeInTheDocument()
    rerender(<MiniMap level={level} hero={level.start} unlocked />)
    expect(screen.queryByTestId('map-gate')).not.toBeInTheDocument()
    expect(screen.queryByTestId('map-key')).not.toBeInTheDocument()
  })

  it('plays a run it is given, such as one from Flashtap, and reports what is found', async () => {
    localStorage.setItem('taught:treasure-maze:guest', 'yes')
    const level = LEVELS[0]!
    mock.runs.set(7, {
      id: 7,
      game: 'treasure-maze',
      profile_id: null,
      level: 1,
      levels: 18,
      chapter: 0,
      name: level.name,
      next_level: 2,
      puzzles: [{ puzzle: { ...level, id: 'made-1-1', traps: [...level.traps] }, tries: 0, done: false, helped: false }],
    } as unknown as RunOut)
    openApp('/games/treasure-maze?run=7&from=flashtap')
    fireEvent.click(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW))
    await screen.findByRole('heading', { name: /In you go/ }, SLOW)
    await waitFor(() => expect(app).not.toBeNull(), SLOW)
    pass(0.2)
    solve(level)
    await waitFor(() => expect(mock.runs.get(7)!.puzzles[0]!.done).toBe(true), SLOW)
  })

  it('shows the new thing of a chapter on its splash screen, and offers surprise mazes from the map', async () => {
    openApp('/games/treasure-maze')
    await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
    await waitFor(() => expect(app).not.toBeNull(), SLOW)
    pass(20) // the hero walks the maze and starts again
    press('Chapters')
    expect(screen.getByRole('button', { name: 'Chapter 2, Just the arrows' })).toBeDisabled()
    press('Surprise levels of Find the treasure')
    await waitFor(() => expect([...mock.runs.values()].some(made => made.game_slug === 'treasure-maze')).toBe(true), SLOW)
    expect(await screen.findByRole('heading', { name: /In you go/ }, SLOW)).toBeInTheDocument()
  })

  it('says when surprise mazes are on their way, and when they do not come', async () => {
    openApp('/games/treasure-maze')
    await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
    press('Chapters')
    server.use(startRunFails)
    press('Surprise levels of Find the treasure')
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('did not arrive')
    server.use(startRunWaits)
    press('Surprise levels of Find the treasure')
    expect(await screen.findByText('Growing some surprises…', {}, SLOW)).toBeInTheDocument()
  })

  it('sends you back from the mud', async () => {
    await open()
    const number = numberOf(level => level.traps.length > 0 && findMud(level) !== null)
    await goTo(number)
    for (const name of findMud(LEVELS[number - 1]!)!) {
      press(name)
      pass(PACE * 40)
    }
    expect(said()).toBe(SAY.mud)
  })

  it('comes down behind the hero: look, go, turn, and look again from above', async () => {
    await open()
    const number = numberOf(level => level.camera === 'behind' && level.study === null)
    await goTo(number)
    expect(said()).toBe(SAY.look)
    // The map is there before setting off, and stays while looking from above.
    expect(screen.getByRole('img', { name: 'Map' })).toBeInTheDocument()
    fireEvent.keyDown(document.body, { key: 'ArrowUp' }) // not before going
    expect(lens.focus).toHaveBeenLastCalledWith(null)
    press('Go')
    pass(2)
    expect(lens.focus.mock.lastCall?.[0]).toBeGreaterThan(0)
    press('Look from above')
    expect(screen.getByRole('img', { name: 'Map' })).toBeInTheDocument()
    pass(2)
    expect(lens.focus).toHaveBeenLastCalledWith(null)
    // A narrower window moves the overhead view much further off, and the blur stays out of it while the camera gets there.
    lens.focus.mockClear()
    const narrow = vi.spyOn(app!.renderer, 'surface', 'get').mockReturnValue({ width: 300, height: 600 } as never)
    pass(1)
    expect(lens.focus.mock.calls.length).toBeGreaterThan(0)
    expect(lens.focus.mock.calls.every(([metres]) => metres === null)).toBe(true)
    narrow.mockRestore()
    press('Come down')
    solve(LEVELS[number - 1]!)
    expect(said()).toBe(SAY.found)
  })

  it('moves the hero on the map while walking, not only on arriving', async () => {
    await open()
    const number = numberOf(level => level.camera === 'behind' && level.study === null && level.overview)
    const level = LEVELS[number - 1]!
    await goTo(number)
    press('Go')
    const spot = () => {
      expect(screen.getByRole('img', { name: 'Map' })).toBeVisible()
      const dot = screen.getByTestId('map-hero')
      return [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))] as const
    }
    const [x, y] = spot()
    for (const name of firstWalk(level)) press(name)
    pass(STRIDE / 2)
    const [midX, midY] = spot()
    const moved = Math.abs(midX - x) + Math.abs(midY - y)
    expect(moved).toBeGreaterThan(0)
    expect(moved).toBeLessThan(1)
  })

  it('turns a quarter a press from behind, without walking, and a held key turns once', async () => {
    await open()
    const number = numberOf(level => level.camera === 'behind' && level.study === null && level.overview)
    await goTo(number)
    press('Go')
    const where = () => screen.getByTestId('map-hero').getAttribute('cx') + ',' + screen.getByTestId('map-hero').getAttribute('cy')
    const before = where()
    press('Right')
    fireEvent.keyDown(document.body, { key: 'ArrowRight' })
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true })
    pass(PACE * 4)
    expect(where()).toBe(before)
  })

  it('walks one square for a press, and on to the next turning while Ahead is held', async () => {
    await open()
    const number = numberOf(level => level.camera === 'behind' && level.study === null && run(level) > 2)
    const level = LEVELS[number - 1]!
    await goTo(number)
    press('Go')
    for (const name of firstWalk(level).slice(0, -1)) press(name)
    const spot = () => {
      const dot = screen.getByTestId('map-hero')
      return [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))] as const
    }
    const walked = (from: readonly [number, number]) => Math.abs(spot()[0] - from[0]) + Math.abs(spot()[1] - from[1])
    const start = spot()
    press('Ahead')
    pass(STRIDE * 4)
    expect(walked(start)).toBeCloseTo(1)
    press('Turn back')
    press('Turn back')
    const second = spot()
    fireEvent.keyDown(document.body, { key: 'ArrowUp' })
    pass(STRIDE * (run(level) + 2))
    expect(walked(second)).toBeCloseTo(run(level) - 1)
    fireEvent.keyUp(document.body, { key: 'ArrowLeft' }) // another key coming up lets nothing go
    fireEvent.keyUp(document.body, { key: 'ArrowUp' })
    fireEvent.blur(window) // a key let go while looking elsewhere is let go too
  })

  it('keeps the gate shut until the key is fetched', async () => {
    await open()
    const number = numberOf(level => level.gate != null && level.traps.length === 0)
    const level = LEVELS[number - 1]!
    await goTo(number)
    for (const name of toTheGate(level)) {
      press(name)
      pass(PACE * 40)
    }
    expect(said()).toBe(SAY.locked)
    await goTo(number)
    solve(level)
    expect(said()).toBe(SAY.found)
  })

  it('can be looked through the hero’s own eyes', async () => {
    await open()
    const number = numberOf(level => level.camera === 'behind' && level.study === null)
    await goTo(number)
    press('Go')
    press('Hero’s eyes')
    expect(screen.getByRole('button', { name: 'Hero’s eyes' })).toHaveAttribute('aria-pressed', 'true')
    pass(1)
    solve(LEVELS[number - 1]!)
    expect(said()).toBe(SAY.found)
  })

  it('counts down the look, and only allows so many more', async () => {
    await open()
    const number = numberOf(level => level.study !== null && !level.overview)
    const level = LEVELS[number - 1]!
    vi.useFakeTimers({ shouldAdvanceTime: true }) // before the maze is drawn, so its countdown is on this clock
    try {
      await goTo(number)
      for (let second = 0; second <= level.study!; second += 1) await act(() => vi.advanceTimersByTimeAsync(1000))
    } finally {
      vi.useRealTimers()
    }
    expect(said()).toBe(SAY.walk)
    expect(screen.queryByRole('img', { name: 'Map' })).not.toBeInTheDocument()
    for (let look = level.zooms!; look > 0; look -= 1) {
      press(`Look from above (${look})`)
      press('Come down')
    }
    expect(screen.getByRole('button', { name: 'Look from above (0)' })).toBeDisabled()
    const arrows = within(screen.getByRole('group', { name: 'Arrows' }))
    fireEvent.click(arrows.getByRole('button', { name: TURNS.ahead }))
    pass(PACE * 40)
  })
})

/** The presses that set the hero walking from the start: turns until there is a way ahead, then Ahead. */
function firstWalk(level: Level): string[] {
  let facing = level.facing
  const turns: string[] = []
  while (ahead(locked(level), level.start, facing).end === 'wall') {
    facing = headingOf(facing, 'right')
    turns.push(TURNS.right)
  }
  return [...turns, TURNS.ahead]
}

/** How many squares a held Ahead covers from the start, the first way the hero can walk. */
function run(level: Level): number {
  const ground = locked(level)
  let facing = level.facing
  while (ahead(ground, level.start, facing).end === 'wall') facing = headingOf(facing, 'right')
  let at = level.start
  let squares = 0
  do {
    at = ahead(ground, at, facing).cells[0]!
    squares += 1
  } while (goesOn(ground, at, facing))
  return squares
}

/** Arrow presses, without the key, up to and into the shut gate. */
function toTheGate(level: Level): string[] {
  const shut = locked(level)
  const queue: { at: Spot; presses: string[] }[] = [{ at: level.start, presses: [] }]
  const seen = new Set<string>()
  for (const state of queue) {
    for (const way of ['north', 'east', 'south', 'west'] as const) {
      if (hop(shut, state.at, way).end === 'wall') {
        if (hop(level, state.at, way).end !== 'wall') return [...state.presses, WAYS[way]]
        continue
      }
      const walk = hop(shut, state.at, way)
      const at = walk.cells[walk.cells.length - 1]!
      if (walk.end !== 'stopped' || seen.has(`${at.x},${at.y}`) || walk.cells.some(cell => same(cell, level.key!))) continue
      seen.add(`${at.x},${at.y}`)
      queue.push({ at, presses: [...state.presses, WAYS[way]] })
    }
  }
  throw new Error(`no way to the gate of ${level.id}`)
}

/** Presses that end in the mud, when one or two will do it. */
function findMud(level: Level): string[] | null {
  if (level.camera !== 'whole') return null
  const ways = ['north', 'east', 'south', 'west'] as const
  let states: { at: Spot; presses: string[] }[] = [{ at: level.start, presses: [] }]
  for (let depth = 0; depth < 12; depth += 1) {
    const next: typeof states = []
    for (const state of states) {
      for (const way of ways) {
        const walk = hop(level, state.at, way)
        if (walk.end === 'trapped') return [...state.presses, WAYS[way]]
        if (walk.end !== 'stopped') continue
        const at = walk.cells[walk.cells.length - 1]!
        if (!same(at, level.start)) next.push({ at, presses: [...state.presses, WAYS[way]] })
      }
    }
    states = next.slice(0, 200)
  }
  return null
}
