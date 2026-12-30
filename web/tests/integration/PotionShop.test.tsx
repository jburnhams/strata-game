import { fireEvent } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { stopSpeaking } from 'strata-react'
import { installFakeSpeech } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/potion-shop/PotionShopView' // loaded ahead, so no test waits for the lazy import
import type { RunOut } from '../../src/api'
import { CHAPTERS, LEVELS } from '../../src/games/potion-shop/chapters'
import type { Order } from '../../src/games/potion-shop/rules'
import { LESSON } from '../../src/games/potion-shop/lesson'
import { asks, CALLED, HAPPY, MIX, SERVED } from '../../src/games/potion-shop/words'
import { factsFor } from '../../src/games/potion-shop/help'
import { LINGER } from '../../src/speech'
import { mock, reportGoFails, reportGoFailsAt, startRunFails, startRunWaits } from '../../src/mocks/handlers'
import made from '../../src/mocks/potion-shop-runs.json'
import { fakeAudio } from '../utils/audio'
import { act, openApp, screen, waitFor } from '../utils/render'
import { havokBytes, picture } from '../utils/room'
import { server } from '../utils/server'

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
  for (const player of ['guest', 1, 2, 3]) localStorage.setItem(`taught:potion-shop:${player}`, 'yes') // Pip has tests of its own
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
  speech = installFakeSpeech()
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockReturnValue() // there is no real finger to follow
})
afterEach(() => {
  vi.useRealTimers()
  speech.uninstall()
  vi.restoreAllMocks()
})
// A whole engine starts for each test, which takes seconds on a busy machine.
const SLOW = { timeout: 20_000 }
vi.setConfig({ testTimeout: 60_000 })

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
const shut = (name: string) => screen.queryByRole('button', { name })
const press = (name: string | RegExp, times = 1) => {
  for (let i = 0; i < times; i += 1) fireEvent.click(button(name))
}
const key = (name: string) => fireEvent.keyDown(document.body, { key: name })
const status = () => screen.getByRole('status').textContent
const PAST = 15 // longer than any potion lasts, in seconds

/** Opens the game on a run whose orders are these, and waits for the first customer to have asked. */
async function open(orders: readonly Partial<Order>[], { level = 9, done = 0, query = '', user = {} } = {}) {
  const run = made.runs[level - 1] as unknown as RunOut
  const puzzles = run.puzzles.map((one, at) => ({
    ...one,
    tries: Number(at < done),
    done: at < done,
    puzzle: { ...run.puzzles[0]!.puzzle, id: one.puzzle.id, start: 0, ...orders[at % orders.length] } as Order,
  }))
  mock.runs.set(9, { ...run, id: 9, puzzles })
  const opened = openApp(`/games/potion-shop?run=9${query}`, { user })
  const region = await screen.findByRole('region', { name: 'Potion Shop' }, SLOW)
  await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
  if (query) fireEvent.click(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW))
  await waitFor(() => expect(shut('Skip')).not.toBeNull(), SLOW) // somebody is on the way in
  play(2)
  return opened
}
const goes = () => mock.runs.get(9)!.puzzles.map(({ tries, done, helped }) => ({ tries, done, helped }))
const TWO: Partial<Order> = { parts: [{ thing: 'echo', amount: 2, asked: '2 scoops' }] }
const THREE: Partial<Order> = { parts: [{ thing: 'cloud', amount: 3, asked: '3 scoops' }] }

/** What is said of an order: the asking, and on an early jug what Bramble adds. */
const aloud = (order: Order) => [asks(order), factsFor(order)].filter(Boolean).join(' ')

describe('Potion Shop', () => {
  /** Opens the shop on its first splash screen. */
  const enter = async (query = '') => {
    const opened = openApp(`/games/potion-shop${query}`)
    await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
    return opened
  }
  /** The orders of a chapter one after another, as they are asked for, by pouring exactly that. */
  const serve = (order: Order) => {
    expect(status()).toBe(aloud(order))
    for (const { thing, amount } of order.parts) {
      const jar = `Pour ${thing[0]!.toUpperCase()}${thing.slice(1)}`
      if (order.start > amount) press('Take some out', (order.start - amount) / order.jug.step)
      else press(jar, (amount - order.start) / order.jug.step)
    }
    press('Pull the lever')
    play(PAST)
    play(3)
  }

  it('acts out a chapter behind its title, has its orders one after another, then the next chapter', async () => {
    const { user } = await enter()
    expect(screen.getByRole('heading', { name: CHAPTERS[0]!.title })).toBeInTheDocument()
    for (const name of ['Enter', 'ArrowUp', 'ArrowDown', ' ', 'w']) key(name) // too soon, and nothing comes of it
    play(40) // over and over
    expect(shut('Pull the lever')).toBeNull()
    await user.click(button('Let’s go!'))
    play(2)
    const first = LEVELS.filter(({ chapter }) => chapter === CHAPTERS[0]!.id)
    for (const order of first.slice(0, 4)) serve(order)
    // Straight on to the next chapter's splash screen; its levels and the last one's bonuses are still under Chapters.
    expect(screen.getByRole('heading', { name: CHAPTERS[1]!.title })).toBeInTheDocument()
    expect(mock.runs.size).toBe(0)
    await user.click(button('Chapters'))
    play(2)
    await user.click(button(`Bonus level, ${first[4]!.name}`))
    play(2)
    serve(first[4]!)
    await user.click(button('Chapters'))
    play(2)
    expect(button(`Bonus level, ${first[4]!.name}, done`)).toBeInTheDocument()

    await user.click(button(`Level 2, ${first[1]!.name}, done`)) // once more, for fun
    play(2)
    press('Pull the lever') // an empty jug
    // Every one from there, done before or not.
    for (const order of first.slice(1)) serve(order)
    expect(screen.getByRole('heading', { name: CHAPTERS[1]!.title })).toBeInTheDocument()

    await user.click(button('Chapters'))
    play(2)
    await user.click(button(`Chapter 1, ${CHAPTERS[0]!.title}`))
    await user.click(button('Let’s go!'))
    play(2)
    for (const order of first.slice(0, 2)) serve(order)
    expect(status()).toBe(aloud(first[2]!))
  })

  it('goes on from a wrong order, and skips back to one that was left', async () => {
    const { user } = await enter('?player=2')
    await user.click(button('Chapters'))
    await user.click(button(`Level 2, ${LEVELS[1]!.name}`))
    play(2)
    serve(LEVELS[1]!)
    await user.click(button('Chapters'))
    play(2)
    await user.click(button(`Level 4, ${LEVELS[3]!.name}`))
    play(2)
    press('Pour Wobble')
    press('Pull the lever')
    play(PAST)
    expect(status()).toBe(aloud(LEVELS[3]!)) // the same customer again
    press('Pour Wobble', 3)
    press('Pull the lever')
    play(PAST)
    play(3)
    expect(status()).toBe(aloud(LEVELS[0]!))
    serve(LEVELS[0]!) // and, back for what was left, the second is passed over
    expect(status()).toBe(aloud(LEVELS[2]!))
  })

  it('has surprise orders of a chapter, which go back to the map, and lets anything be mixed', async () => {
    const { user } = await enter()
    await user.click(button('Chapters'))
    play(2)
    expect(button('Chapters')).toBeDisabled()
    const surprise = `Surprise levels of ${CHAPTERS[0]!.title}`
    server.use(startRunFails)
    await user.click(button(surprise))
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('The surprises did not arrive.')
    fireEvent.pointerDown(screen.getByRole('alert')) // pokes nothing behind it
    server.resetHandlers()
    await user.click(button(surprise))
    await waitFor(() => expect(status()).not.toMatch(/Pick a chapter/), SLOW)
    expect(mock.runs.get(1)!.level).toBe(1)
    play(2)
    expect(status()).toMatch(/please!/)
    await user.click(button('Chapters'))
    play(3)
    expect(status()).toMatch(/Pick a chapter/)

    fireEvent.pointerDown(screen.getByRole('list', { name: 'All chapters' })) // pokes nothing behind it
    await user.click(button('Just mix'))
    play(2)
    expect(status()).toBe(MIX)
    await user.click(button('Chapters'))
    server.use(startRunWaits)
    await user.click(button(surprise))
    await waitFor(() => expect(button('Just mix')).toBeDisabled())
  })

  it('shows its picture and how far it has got until the shop is there to be seen', async () => {
    let release!: () => void
    const held = new Promise<void>(resolve => (release = resolve))
    const { BUNDLE_MEDIA_TYPE, packBundle } = await import('strata-react/game')
    const { mockBundleEntry } = await import('../../src/mocks/handlers')
    server.use(
      http.post('*/api/etch/v1/bundle', async ({ request }) => {
        const { paths = [] } = (await request.json()) as { paths?: string[] }
        if (paths.some(p => p.includes('/models/potion'))) await held
        const encoder = new TextEncoder()
        const entries = paths.map(path =>
          path.includes('/models/potion')
            ? { path, status: 404, contentType: 'application/json', body: encoder.encode('{"detail":"missing"}') }
            : mockBundleEntry(path),
        )
        return new HttpResponse(packBundle(entries), { headers: { 'Content-Type': BUNDLE_MEDIA_TYPE } })
      }),
    )
    const opened = openApp('/games/potion-shop')
    expect(await opened.findByRole('img', { name: 'Potion Shop' })).toHaveAttribute(
      'src',
      expect.stringMatching(/cards\/potion-shop\.jpg$/),
    )
    const bar = () => Number(screen.getByRole('meter', { name: 'Loading' }).getAttribute('aria-valuenow'))
    await screen.findByRole('region', { name: 'Potion Shop' }, SLOW)
    // Bulk loading coalesces the initial models into one bundle POST, so while held only the engine step has completed.
    await waitFor(() => expect(bar()).toBeGreaterThan(0), SLOW)
    expect(bar()).toBeLessThan(50)
    release()
    fireEvent.error(screen.getByRole('img', { name: 'Potion Shop' }))
    expect(screen.getByText('Potion Shop', { selector: 'p' })).toBeInTheDocument() // it has no picture
    await waitFor(() => {
      play(0.1)
      expect(screen.queryByRole('meter')).toBeNull()
    }, SLOW)
    expect(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)).toBeInTheDocument()
  })

  it('has a wrong potion put right by the same customer', async () => {
    await open([TWO, THREE])
    expect(status()).toBe('2 scoops of echo, please!')
    await waitFor(() => expect(speech.said.map(({ text }) => text)).toContain('2 scoops'), SLOW)

    press('Pull the lever') // nothing is in the jug, so nobody drinks it
    expect(shut('Pull the lever')).not.toBeNull()
    press('Pour Echo')
    expect(screen.getByText('The potion is at 1.')).toBeInTheDocument()
    press('Pull the lever')
    expect(shut('Pour Echo')).toBeNull()
    play(PAST)
    await waitFor(() => expect(goes()[0]).toEqual({ tries: 1, done: false, helped: false }))
    expect(screen.getByText('The potion is at 1.')).toBeInTheDocument()

    press('Pour Echo', 2)
    press('Take some out')
    expect(screen.getByText('The potion is at 2.')).toBeInTheDocument()
    press('Pull the lever')
    play(8.5)
    expect(HAPPY).toContain(status())
    play(PAST)
    expect(status()).toBe('3 scoops of cloud, please!')
    await waitFor(() => expect(goes()[0]).toEqual({ tries: 2, done: true, helped: false }))
  })

  it('pours while a jar is held, and stops when it is let go or the jug is full', async () => {
    await open([TWO])
    const jar = button('Pour Echo')
    fireEvent.pointerDown(jar)
    play(1)
    fireEvent.pointerUp(jar)
    const after = screen.getByText(/^The potion is at \d/).textContent!.trim()
    expect(after).toMatch(/at [4-6]\./)
    play(1)
    expect(screen.getByText(after)).toBeInTheDocument()
    fireEvent.pointerDown(jar)
    play(3)
    fireEvent.pointerCancel(jar)
    expect(screen.getByText('The potion is at the top.')).toBeInTheDocument()
  })

  it('is played with the keyboard alone', async () => {
    const jug = { top: 10, mark: 1, number: 1, step: 1, unit: 'scoops' }
    const stove = { top: 100, mark: 10, number: 10, step: 5, unit: '°C' }
    const order = { ...TWO, jug, stove, warmth: 20 }
    await open([order, THREE])
    key('z') // not one of its keys
    for (let i = 0; i < 3 && !button('Pour Echo').hasAttribute('data-chosen'); i += 1) key('ArrowRight')
    expect(button('Pour Echo')).toHaveAttribute('data-chosen')
    key('ArrowLeft')
    expect(button('Pour Echo')).not.toHaveAttribute('data-chosen')
    key('ArrowRight')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    for (const name of ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'W', 'w', 'w', 'c']) key(name)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    act(() => void vi.advanceTimersByTime(250)) // the jar goes back by itself
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
    expect(screen.getByText(/^The potion is at 2\. The thermometer is at 20\.$/)).toBeInTheDocument()
    key(' ')
    expect(status()).toBe('2 scoops of echo, at 20 degrees, please!')
    fireEvent.keyDown(button('Pull the lever'), { key: 'Enter' }) // the button does that itself
    fireEvent.keyDown(button('Pull the lever'), { key: ' ' })
    expect(shut('Pull the lever')).not.toBeNull()
    key('Enter')
    expect(shut('Skip')).not.toBeNull()
    key('ArrowUp') // nothing pours, warms or is taken out while somebody drinks
    key('ArrowDown')
    key('w')
    key('Enter')
    await waitFor(() => expect(goes()[0]).toEqual({ tries: 1, done: true, helped: false }))
  })

  it.each([
    ['Warmer', 14, 'too hot'],
    ['Colder', 2, 'too cold'],
  ])('minds how warm it is: %s', async (name, times) => {
    const stove = { top: 100, mark: 10, number: 10, step: 5, unit: '°C' }
    await open([{ ...TWO, stove, warmth: 30 }])
    press('Pour Echo', 2)
    press(name, times)
    press('Pull the lever')
    play(PAST)
    await waitFor(() => expect(goes()[0]).toEqual({ tries: 1, done: false, helped: false }))
  })

  it('has Bramble help a little more each time, and pour it herself in the end', async () => {
    await open([TWO, THREE])
    press('Ask Bramble for help')
    expect(status()).toBe('It needs more echo.')
    press('Ask Bramble for help')
    expect(status()).toBe('Look for 2 on the jug.')
    press('Ask Bramble for help')
    expect(status()).toBe('Count up: 1, 2. Stop at the line.')
    press('Ask Bramble for help')
    expect(status()).toBe('Watch. 2 scoops of echo.')
    play(3.5)
    expect(shut('Pour Echo')).toBeNull()
    play(PAST)
    await waitFor(() => expect(goes()[0]).toEqual({ tries: 1, done: true, helped: true }))
    expect(status()).toBe('3 scoops of cloud, please!')
  })

  it('offers help by itself after the second miss', async () => {
    await open([TWO])
    press('Pour Echo', 3)
    for (const _ of [1, 2]) {
      press('Pull the lever')
      press('Skip')
    }
    expect(status()).toBe('2 scoops of echo, please!')
    await waitFor(() => expect(status()).toBe('That is too much echo. Take some out with the ladle.'), { timeout: 5000 })
  })

  it('does not have Bramble speak up by herself just after she was asked', async () => {
    await open([TWO])
    press('Pour Echo')
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    for (const _ of [1, 2]) {
      press('Pull the lever')
      press('Skip')
    }
    press('Ask Bramble for help')
    expect(status()).toBe('Look for 2 on the jug.')
    key(' ')
    act(() => void vi.advanceTimersByTime(3000))
    expect(status()).toBe('2 scoops of echo, please!')
  })

  it('tells somebody who cannot see it which line the potion is at', async () => {
    const jug = { top: 8, mark: 2, number: 0, step: 1, unit: '' }
    await open([{ jug, parts: [{ thing: 'echo', amount: 4, asked: 'half a jug' }], guide: true }])
    press('Pour Echo', 2)
    expect(screen.getByText('The potion is at the first line.')).toBeInTheDocument()
    press('Pour Echo', 2)
    expect(screen.getByText('The potion is half way up.')).toBeInTheDocument()
  })

  it('puts the shop back when the map is opened in the middle of a joke, and counts nothing', async () => {
    const stove = { top: 100, mark: 10, number: 10, step: 5, unit: '°C' }
    const { user } = await open([{ parts: [...TWO.parts!, ...THREE.parts!], stove, warmth: 30 }])
    press('Pour Echo', 2)
    press('Pour Cloud', 3)
    press('Pull the lever')
    play(3)
    expect(app!.time.timeScale).toBe(0.45) // too cold, so all of it is slow
    await user.click(button('Chapters'))
    expect(app!.time.timeScale).toBe(1)
    play(PAST)
    expect(status()).toMatch(/Pick a chapter/)
    expect(goes()[0]).toEqual({ tries: 0, done: false, helped: false })
  })

  it('lets anything be made once everyone from Flashtap is served', async () => {
    await open([TWO], { done: 4, query: '&from=flashtap' })
    press('Pour Echo', 2)
    press('Pull the lever')
    play(PAST)
    await waitFor(() => expect(status()).toBe(SERVED))
    expect(shut('Show me')).toBeNull() // there is nothing to show
    expect(shut('Ask Bramble for help')).toBeNull()
    key(' ')
    for (const name of ['ArrowUp', 'ArrowUp', 'Enter']) key(name)
    play(PAST)
    expect(goes()[4]).toEqual({ tries: 1, done: true, helped: false }) // it counts for nothing
  })

  it('can be played again when a finished run is opened, and counts nothing', async () => {
    await open([TWO], { done: 5 })
    const before = goes()
    press('Pour Echo', 2)
    press('Pull the lever')
    play(PAST)
    expect(status()).toMatch(/Pick a chapter/)
    expect(goes()).toEqual(before)
  })

  /** Meets Pip, and goes on once what was said has been read. */
  const meet = async (order: Partial<Order>) => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { user } = await open([order], { user: { advanceTimers: vi.advanceTimersByTime } })
    await user.click(button('Sound')) // a recording never ends here, and Pip waits for it
    const read = () => {
      act(() => {
        vi.advanceTimersByTime(10_000)
      })
      return status()
    }
    return { user, read }
  }

  it('has Pip say how the first potion is made, while the player makes it', async () => {
    const { user, read } = await meet(TWO)
    expect(status()).toBe(LESSON.hello)
    fireEvent.pointerDown(screen.getByText(LESSON.hello)) // pressing the words pokes nothing
    expect(read()).toBe(LESSON.sign)
    expect(read()).toBe('2 scoops of echo, please!')
    expect(read()).toBe(LESSON.tap)
    expect(read()).toBe(LESSON.tap) // for as long as it takes
    const other = screen.getAllByRole('button', { name: /^Pour / }).find(one => one.getAttribute('aria-label') !== 'Pour Echo')!
    fireEvent.click(other)
    press('Pull the lever')
    expect(screen.getByText('The potion is at the bottom.')).toBeInTheDocument() // only what Pip asks for comes of anything
    press('Pour Echo')
    expect(status()).toBe(LESSON.more)
    press('Pull the lever') // too soon
    expect(screen.getByTestId('pip')).toBeInTheDocument()
    press('Take some out')
    expect(screen.getByText('The potion is at the bottom.')).toBeInTheDocument() // a step back is allowed
    press('Pour Echo', 3)
    expect(screen.getByText('The potion is at 2.')).toBeInTheDocument() // and never too much
    expect(status()).toBe(LESSON.stuck)
    expect(read()).toBe(LESSON.lever)
    press('Pull the lever')
    expect(screen.queryByTestId('pip')).toBeNull()
    play(PAST)
    await waitFor(() => expect(goes()[0]).toEqual({ tries: 1, done: true, helped: true }))
    expect(status()).toBe('2 scoops of echo, please!') // the next customer, and Pip does not come back unasked

    press('Pour Echo')
    await user.click(button('Show me'))
    expect(status()).toBe(LESSON.hello)
    expect(screen.getByText('The potion is at the bottom.')).toBeInTheDocument()
    press('Pour Echo')
    await user.click(button('Skip'))
    expect(screen.queryByTestId('pip')).toBeNull()
    expect(screen.getByText('The potion is at 1.')).toBeInTheDocument() // what was done stays done
  })

  it('has Pip ask for the ladle and the dragon where they are needed', async () => {
    const stove = { top: 100, mark: 10, number: 10, step: 5, unit: '°C' }
    const { read } = await meet({ ...TWO, start: 3, stove, warmth: 15 })
    for (let n = 0; n < 3; n += 1) read()
    expect(status()).toBe(LESSON.out)
    press('Colder') // the other way
    expect(status()).toBe(LESSON.out)
    press('Take some out')
    expect(status()).toBe(LESSON.dragon)
    press('Take some out') // no more than that
    press('Warmer')
    expect(status()).toBe(LESSON.stuck)
  })

  it('plays a run for Flashtap: no way out or choice of level, and says when it is over', async () => {
    const told = vi.spyOn(window.parent, 'postMessage')
    await open([TWO, THREE], { done: 3, query: '&from=flashtap' })
    for (const name of ['Games', 'Chapters']) expect(screen.queryByRole('button', { name })).toBeNull()
    press('Pour Cloud', 3)
    press('Pull the lever')
    play(PAST)
    play(2)
    await waitFor(() => expect(status()).toBe('2 scoops of echo, please!')) // by itself
    press('Pour Echo', 2)
    press('Pull the lever')
    await waitFor(() => expect(goes()[3]!.done).toBe(true))
    expect(told).not.toHaveBeenCalled() // not before the joke
    play(PAST)
    await waitFor(() => expect(told).toHaveBeenCalledWith({ type: 'strata-game:finished', run: 9 }, '*'))
    expect(told).toHaveBeenCalledOnce()
    expect(mock.runs.size).toBe(1) // Flashtap makes the next one
  })

  it('asks for the same run again when one from Flashtap did not come', async () => {
    const { user } = openApp('/games/potion-shop?run=9&from=flashtap')
    expect(await screen.findByRole('alert', {}, SLOW)).toHaveTextContent('The orders did not come.')
    mock.runs.set(9, { ...(made.runs[3] as unknown as RunOut), id: 9 })
    await user.click(button('Try again'))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(mock.runs.size).toBe(1)
  })

  it('says so when an order is not saved', async () => {
    server.use(reportGoFails)
    await open([TWO])
    press('Pour Echo', 2)
    press('Pull the lever')
    play(PAST)
    await screen.findByText('That order was not saved.', {}, SLOW)
    server.resetHandlers()
    press('Save it again')
    await waitFor(() => expect(goes()[0]!.done).toBe(true))
  })

  it('goes quiet at once when the sound is turned off in the middle of a joke', async () => {
    const audio = fakeAudio()
    const { user } = await open([TWO])
    press('Pour Echo', 2)
    await waitFor(() => {
      press('Take some out')
      expect(audio.started()).toBeGreaterThan(0) // once its sounds have come
    })
    press('Pour Echo', 2)
    press('Pull the lever')
    await user.click(button('Sound'))
    const before = audio.started()
    play(PAST)
    expect(audio.started()).toBe(before)
    vi.unstubAllGlobals()
  })

  it('names what is pressed or rested on, and never over what is being said', async () => {
    const stove = { top: 100, mark: 10, number: 10, step: 5, unit: '°C' }
    await open([{ ...TWO, stove, warmth: 20 }])
    const words = () => speech.said.map(({ text }) => text)
    const down = (name: string) => {
      fireEvent.pointerDown(button(name), { pointerId: 1 })
      fireEvent.pointerUp(button(name), { pointerId: 1 })
    }
    await waitFor(() => expect(words()).not.toEqual([]), SLOW)
    const asked = words().length
    down('Pour Echo') // still being asked for
    expect(words()).toHaveLength(asked)
    const heard = (does: () => void) => {
      stopSpeaking()
      const before = words().length
      does()
      return words().slice(before)
    }
    expect(heard(() => down('Pour Echo'))).toEqual(['Echo'])
    expect(heard(() => down('Pour Echo'))).toEqual([]) // once is enough, however much is poured
    expect(heard(() => down('Take some out'))).toEqual([CALLED.ladle])
    expect(heard(() => down('Warmer'))).toEqual([CALLED.dragon])
    expect(heard(() => down('Colder'))).toEqual([CALLED.penguin])
    expect(heard(() => key('ArrowRight'))[0]).toMatch(/^[A-Z][a-z]+$/)
    expect(heard(() => fireEvent.pointerDown(button('Ask Bramble for help')))).toEqual([]) // she speaks for herself

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const rest = (name: string, pointerType: string) =>
      heard(() => {
        fireEvent.pointerOver(button(name), { pointerType })
        vi.advanceTimersByTime(LINGER)
      })
    expect(rest('Pull the lever', 'touch')).toEqual([])
    expect(rest('Sound', 'mouse')).toEqual([])
    expect(rest('Pull the lever', 'mouse')).toEqual([CALLED.lever])
    expect(rest('Ask Bramble for help', 'mouse')).toEqual([CALLED.bramble])
  })

  it('says the order again when its sign is pressed', async () => {
    await open([TWO])
    const words = () => speech.said.map(({ text }) => text)
    await waitFor(() => expect(words()).not.toEqual([]), SLOW)
    stopSpeaking()
    const before = words().length
    press('Hear the order again')
    await waitFor(() => expect(words().slice(before).join(' ')).toContain('2 scoops'), SLOW)
    expect(status()).toBe(asks({ parts: TWO.parts!, warmth: null } as Order))
  })

  it('keeps an order that was not saved until it is, though a later one was', async () => {
    server.use(reportGoFailsAt(0))
    await open([TWO, THREE])
    press('Pour Echo', 2)
    press('Pull the lever')
    play(PAST)
    press('Pour Cloud', 3)
    press('Pull the lever')
    play(PAST)
    await waitFor(() => expect(goes()[1]!.done).toBe(true), SLOW)
    expect(await screen.findByRole('alert')).toHaveTextContent('That order was not saved.')
    expect(goes()[0]!.done).toBe(false)
    server.resetHandlers()
    press('Save it again')
    await waitFor(() => expect(goes()[0]!.done).toBe(true))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it('lets the things in the shop be poked, and the sound be turned off', async () => {
    const { user } = await open([TWO])
    const main = screen.getByRole('region', { name: 'Potion Shop' }).parentElement!
    fireEvent.pointerDown(button('Games').parentElement!)
    fireEvent.pointerDown(main, { clientX: 1, clientY: 1 }) // nothing there
    picture(app!, 1, 1)
    vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))
    press('Ask Bramble for help')
    play(0.2)
    expect(screen.getByText('It needs more echo.', { selector: ':not([role=status])' }).parentElement!.style.left).toBe('12px')
    expect(button('Pour Echo').style.left).toMatch(/%$/)
    const book = app!.world.findAllByName('group')
    const before = book.map(({ transform }) => transform.position.y)
    for (let x = 2; x < 100; x += 3) for (let y = 2; y < 100; y += 5) fireEvent.pointerDown(main, { clientX: x, clientY: y })
    play(0.3)
    expect(book.filter(({ transform }, n) => transform.position.y > before[n]! + 0.05).length).toBeGreaterThan(2)
    const kinds = [CALLED.bottle, CALLED.book, CALLED.cactus] as string[]
    stopSpeaking()
    for (let x = 2; x < 100; x += 3) fireEvent.pointerDown(main, { clientX: x, clientY: 40 })
    await user.click(button('Sound'))
    expect(kinds).toContain(speech.said.at(-1)!.text)
    const said = speech.said.length
    press('Ask Bramble for help')
    expect(speech.said).toHaveLength(said)
    await user.click(button('Sound'))
  })
})
