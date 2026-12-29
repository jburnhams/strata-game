import { fireEvent } from '@testing-library/react'
import { installFakeSpeech } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/cube-cakes/CubeCakesView' // loaded ahead, so no test waits for the lazy import
import type { RunOut } from '../../src/api'
import { CHAPTERS, LEVELS } from '../../src/games/cube-cakes/chapters'
import { ADD, helpFor } from '../../src/games/cube-cakes/help'
import { LESSON } from '../../src/games/cube-cakes/lesson'
import { answer, fresh, type Order } from '../../src/games/cube-cakes/rules'
import { asks, WRONG } from '../../src/games/cube-cakes/words'
import made from '../../src/mocks/cube-cakes-runs.json'
import { mock, reportGoFails, startRunFails } from '../../src/mocks/handlers'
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
const press = (name: string, times = 1) => {
  for (let i = 0; i < times; i += 1) fireEvent.click(button(name))
}
const key = (name: string) => fireEvent.keyDown(document.body, { key: name })
const status = () => screen.getByRole('status').textContent
const PAST = 20 // longer than any cake takes, in seconds

async function open() {
  const opened = openApp('/games/cube-cakes')
  const region = await screen.findByRole('region', { name: 'Cube Cakes' }, SLOW)
  await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
  await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
  return opened
}
/** Sets the levers to what is right, from where they start, and pulls the handle. */
function serve(order: Order) {
  const [from, to] = [fresh(order), answer(order, fresh(order))]
  if (to.wide > from.wide) press('longer rows', to.wide - from.wide)
  if (to.deep > from.deep) press('one more row', to.deep - from.deep)
  press('Pull the handle')
  play(PAST)
}
const chapter = (at: number) => LEVELS.filter(level => level.chapter === CHAPTERS[at]!.id && !level.bonus)

describe('Cube Cakes', () => {
  it('has Pip show the first cake, wrong on purpose, then bakes a chapter and goes on to the next', async () => {
    const { user } = await open()
    picture(app!, 390, 844) // a phone upright
    play(30) // the splash bakes over and over
    key('Enter') // too soon to pull anything
    await user.click(button('Let’s go!'))
    play(2)
    expect(screen.getByText(LESSON.hello)).toBeInTheDocument()
    press('longer rows') // not yet: the handle comes first
    press('Pull the handle')
    play(PAST)
    for (let i = 0; i < 6; i += 1) play(3) // Pip reads on
    press('Pull the handle') // one mouse's worth is not enough yet
    press('longer rows', 2)
    press('Pull the handle')
    play(PAST)
    picture(app!, 1280, 720)
    for (const order of chapter(0).slice(1)) serve(order)
    expect(screen.getByRole('heading', { name: CHAPTERS[1]!.title })).toBeInTheDocument()
  })

  it('keeps the mice after a miss, has Batch help, and plays a run by keys', async () => {
    localStorage.setItem('taught:cube-cakes:guest', 'yes')
    const run = made.runs[6] as unknown as RunOut // "one more row"
    const puzzles = run.puzzles.map(one => ({ ...one, puzzle: chapter(3)[one.position % 4] as unknown as typeof one.puzzle }))
    mock.runs.set(9, { ...run, id: 9, puzzles })
    openApp('/games/cube-cakes?run=9')
    const region = await screen.findByRole('region', { name: 'Cube Cakes' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    play(3)
    const order = chapter(3)[0]!
    expect(status()).toBe(asks(order))
    // A lever that Batch stands behind is over him, or pressing it would ask him for help.
    expect(button('Ask Batch for help').compareDocumentPosition(button('one more row'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    key(' ')
    press('Hear the order again')
    key('Enter') // nothing added
    play(PAST)
    expect(status()).toBe(WRONG.short)
    press('Pull the handle')
    play(PAST)
    // Batch speaks up by himself after the second miss.
    await waitFor(() => expect(status()).toBe(helpFor(order, fresh(order), 1).say), SLOW)
    press('Ask Batch for help')
    press('Ask Batch for help')
    press('Ask Batch for help')
    play(2)
    press('Pull the handle') // he has set it
    play(PAST)
    expect(status()).toBe(asks(chapter(3)[1]!))
    await waitFor(() => expect(mock.runs.get(9)!.puzzles[0]).toMatchObject({ done: true, helped: true }), SLOW)
    key('ArrowUp')
    key('ArrowUp')
    key('ArrowUp')
    key('ArrowDown')
    key('ArrowRight')
    key('ArrowLeft')
    key('h')
    key('q')
    press('one row less')
    for (let i = 0; i < 6; i += 1) key('ArrowUp') // more cake than mice, and the goat has it
    key('Enter')
    press('Skip')
    play(PAST)
    expect(status()).toBe(WRONG.over)
  })

  it('turns the tin round for a cake that will not go in its box, and finds the rows of a narrow one', async () => {
    localStorage.setItem('taught:cube-cakes:guest', 'yes')
    const run = made.runs[8] as unknown as RunOut // "turn it round"
    const [turned, narrow] = ['turn_round-3', 'in_this_box-1'].map(id => LEVELS.find(one => one.id === id)!) as [Order, Order]
    const puzzles = run.puzzles.map(one => ({
      ...one,
      puzzle: (one.position % 2 ? narrow : turned) as unknown as typeof one.puzzle,
    }))
    mock.runs.set(9, { ...run, id: 9, puzzles })
    openApp('/games/cube-cakes?run=9')
    const region = await screen.findByRole('region', { name: 'Cube Cakes' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    play(3)
    expect(status()).toBe(asks(turned))
    expect(asks(turned)).toContain('box')
    // The box is 2 wide and 4 deep: the same cake the other way round will not go in.
    press('longer rows', turned.box_deep! - 1)
    press('one more row', turned.box_wide! - 1)
    press('Pull the handle')
    play(PAST)
    expect(status()).toBe(WRONG['wont fit'])
    press('turn the tin round')
    key('t')
    key('t')
    press('turn the tin round') // and once more, to where it fits
    key('t')
    press('Pull the handle')
    press('Skip')
    play(PAST)
    expect(status()).toBe(asks(narrow))
    // The box settles the width, so there is no lever for it and no turning.
    expect(screen.queryByRole('button', { name: 'turn the tin round' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'longer rows' })).toBeNull()
    key('t')
    press('Ask Batch for help')
    press('Ask Batch for help')
    expect(status()).toBe(helpFor(narrow, fresh(narrow), 2).say)
    expect(status()).toBe(ADD)
  })

  it('has surprise orders, the whole screen, the sound off and Pip again when asked', async () => {
    let whole: Element | null = null
    const enter = vi.fn(() => {
      whole = document.documentElement
      document.dispatchEvent(new Event('fullscreenchange'))
      return Promise.resolve()
    })
    Object.defineProperty(document.documentElement, 'requestFullscreen', { value: enter, configurable: true })
    Object.defineProperty(document, 'fullscreenElement', { get: () => whole, configurable: true })
    Object.defineProperty(document, 'exitFullscreen', {
      value: () => {
        whole = null
        document.dispatchEvent(new Event('fullscreenchange'))
        return Promise.resolve()
      },
      configurable: true,
    })
    localStorage.setItem('taught:cube-cakes:guest', 'yes')
    const { user } = await open()
    await user.click(button('Full screen'))
    await waitFor(() => expect(button('Full screen')).toHaveAttribute('aria-pressed', 'true'))
    await user.click(button('Full screen'))
    await user.click(button('Sound'))
    await user.click(button('Sound'))
    await user.click(button('Chapters'))
    play(2)
    fireEvent.pointerDown(screen.getByRole('list', { name: 'All chapters' })) // pokes nothing behind it
    const surprise = `Surprise levels of ${CHAPTERS[0]!.title}`
    server.use(startRunFails)
    await user.click(button(surprise))
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('The surprises did not arrive.')
    server.resetHandlers()
    await user.click(button('Chapters').closest('div')!) // nothing
    await user.click(button('Level 1, ' + LEVELS[0]!.name))
    play(2)
    await user.click(button('Show me'))
    expect(screen.getByText(LESSON.hello)).toBeInTheDocument()
    button('Pull the handle').focus()
    fireEvent.keyDown(button('Pull the handle'), { key: 'Enter' }) // the button's own press, not the page's
    fireEvent.keyDown(button('Pull the handle'), { key: ' ' })
    key('h') // Pip is showing how, so Batch waits
    press('Ask Batch for help')
    await user.click(button('Skip'))
    press('Pull the handle')
    key('ArrowRight') // too late, the cake is coming
    key(' ')
    press('Ask Batch for help')
    play(PAST)
    delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen
  })

  it('says so when the orders do not come, or one is not saved', async () => {
    localStorage.setItem('taught:cube-cakes:guest', 'yes')
    const { user } = openApp('/games/cube-cakes?run=9&from=flashtap')
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('The orders did not come.')
    const run = made.runs[0] as unknown as RunOut
    mock.runs.set(9, { ...run, id: 9 })
    server.use(reportGoFails)
    await user.click(button('Try again'))
    const region = await screen.findByRole('region', { name: 'Cube Cakes' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    for (const name of ['Games', 'Chapters']) expect(screen.queryByRole('button', { name })).toBeNull()
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) await user.click(go)
    play(3)
    serve(run.puzzles[0]!.puzzle as unknown as Order)
    await screen.findByText('That order was not saved.', {}, SLOW)
    server.resetHandlers()
    press('Save it again')
    await waitFor(() => expect(mock.runs.get(9)!.puzzles[0]).toMatchObject({ done: true }), SLOW)
  })

  it('puts the levers and the handle away after the last order for Flashtap', async () => {
    localStorage.setItem('taught:cube-cakes:guest', 'yes')
    const run = made.runs[0] as unknown as RunOut
    const puzzles = run.puzzles.map(one => ({ ...one, done: one.position < run.puzzles.length - 1 }))
    mock.runs.set(9, { ...run, id: 9, puzzles })
    const { user } = openApp('/games/cube-cakes?run=9&from=flashtap')
    const region = await screen.findByRole('region', { name: 'Cube Cakes' }, SLOW)
    await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
    const go = screen.queryByRole('button', { name: 'Let’s go!' })
    if (go) await user.click(go)
    play(3)
    serve(puzzles.at(-1)!.puzzle as unknown as Order)
    for (const name of ['Pull the handle', 'Skip']) expect(screen.queryByRole('button', { name })).toBeNull()
  })
})
