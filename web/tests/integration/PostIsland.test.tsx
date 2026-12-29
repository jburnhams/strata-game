import { fireEvent } from '@testing-library/react'
import { answerTo } from '../../src/games/post-island/reading'
import { stopSpeaking } from 'strata-react'
import { installFakeSpeech } from 'strata-react/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/post-island/PostIslandView' // loaded ahead, so no test waits for the lazy import
import { fakeAudio } from '../utils/audio'
import { mock, reportGoFails, startRunFails, startRunWaits, storageFails } from '../../src/mocks/handlers'
import made from '../../src/mocks/post-island-runs.json'
import type { RunOut } from '../../src/api'
import { REST } from '../../src/runs/Round'
import { type Level, LEVELS, solve } from '../../src/games/post-island/rules'
import { opening } from '../../src/chapters'
import { CHAPTERS } from '../../src/games/post-island/chapters'
import { LESSON, LESSON_LINES, lesson, routeOf, suits, intro } from '../../src/games/post-island/lesson'
import { ask, LINES } from '../../src/games/post-island/words'
import { LINGER } from '../../src/speech'
import { timeFor } from '../../src/tutorial'
import { server } from '../utils/server'
import { act, openApp, screen, waitFor, within } from '../utils/render'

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

/** What the guest has done. Every chapter is open unless it says otherwise. */
const has = (kept: { done?: readonly string[]; opened?: readonly string[]; last?: string }) =>
  localStorage.setItem('chapters:post-island:guest', JSON.stringify({ opened: CHAPTERS.map(({ id }) => id), ...kept }))
/** All the levels of a chapter but its bonus one. */
const mainOf = (id: string) => LEVELS.filter(({ chapter, bonus }) => chapter === id && !bonus).map(level => level.id)

beforeEach(() => {
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
  // Pip has brought everything in, unless a test forgets it: the first delivery, and each kind of question.
  for (const game of ['', '-door', '-works', '-end', '-gap', '-miss', '-card', '-extra'])
    for (const player of ['guest', 1, 2, 3]) localStorage.setItem(`taught:post-island${game}:${player}`, 'yes')
  has({})
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

// A whole engine starts for each test, which takes seconds on a busy machine.
const SLOW = { timeout: 20_000 }
vi.setConfig({ testTimeout: 60_000 })

const stage = async (name: string) => {
  const region = await screen.findByRole('region', { name }, SLOW)
  await waitFor(() => expect(region).toHaveAttribute('data-ready', 'true'), SLOW)
}
const play = (seconds: number) =>
  act(() => {
    for (let i = 0; i < seconds * 60; i += 1) {
      clock!.advance(1000 / 60)
      app!.step(1 / 60)
    }
  })
type User = ReturnType<typeof openApp>['user']
/** Past a chapter's splash screen. */
const begin = async (user: User) => user.click(await screen.findByRole('button', { name: 'Let’s go!' }, SLOW))
/** From the first splash screen to the delivery with this id, by the map. */
const visit = async (user: User, id: string) => {
  await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
  await visitFromHere(user, id)
}
const visitFromHere = async (user: User, id: string) => {
  const level = LEVELS.find(level => level.id === id)!
  const own = LEVELS.filter(({ chapter }) => chapter === level.chapter)
  await user.click(screen.getByRole('button', { name: 'Chapters' }))
  await user.click(screen.getByRole('button', { name: new RegExp(`level( \\d)?, ${level.name}`, 'i') }))
  await stage(`Delivery ${[...own.filter(({ bonus }) => !bonus), ...own.filter(({ bonus }) => bonus)].indexOf(level) + 1}, ${level.name}`)
}
/** The first level of the map maker's that deals turning cards. */
const FIRST_HAND_OF_TURNS = 77
const button = (name: string) => screen.getByRole('button', { name })
const plan = () =>
  within(screen.getByRole('list', { name: 'Cards in order' }))
    .queryAllByRole('button', { name: /^Card/ })
    .map(card => card.getAttribute('aria-label')!.replace(/^Card \d, /, ''))
const key = (name: string) => fireEvent.keyDown(document.body, { key: name })

/** Longer than a finished delivery stays before the next. */
const rest = () => act(() => new Promise(done => setTimeout(done, REST + 300)))
const WORDS = { up: 'Up', right: 'Right', down: 'Down', left: 'Left' } as Record<string, string>
const solveIt = async (user: ReturnType<typeof openApp>['user'], run: RunOut, at: number) => {
  for (const card of solve(run.puzzles[at]!.puzzle as Level)!) await user.click(button(WORDS[card]!))
  await user.click(button('Go'))
  play(8)
  expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
}

describe('Pip', () => {
  const says = () => screen.getByRole('status').textContent!
  /** Lets a step go by, and says what comes next. */
  const step = () => {
    act(() => {
      vi.advanceTimersByTime(timeFor(says()))
    })
    return says()
  }
  const meet = async () => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { user } = openApp('/games/post-island', { user: { advanceTimers: vi.advanceTimersByTime } })
    await begin(user)
    await user.click(button('Sound')) // a recording never ends here, and Pip waits for it
    await stage('Delivery 1, Next door')
    return user
  }

  it('guides the player through the first delivery, who makes the plan', async () => {
    const user = await meet()
    expect(says()).toBe(LESSON.hello)
    expect(screen.getByTestId('pip')).toBeInTheDocument()
    expect(button('Right')).toBeDisabled()
    key('ArrowRight') // nothing has been asked for yet
    expect(step()).toBe(LESSON.who)
    expect(step()).toBe(LESSON.mat)
    expect(step()).toBe(LESSON.plan)
    expect(plan()).toEqual([])
    expect(step()).toBe('Tap Right to put down the first card.')
    expect(step()).toBe('Tap Right to put down the first card.') // for as long as it takes
    for (const other of ['Up', 'Left', 'Go']) expect(button(other)).toBeDisabled()
    for (const other of ['ArrowUp', 'Enter', 'Backspace']) key(other)
    expect(plan()).toEqual([])
    await user.click(button('Right'))
    expect(plan()).toEqual(['Right'])
    expect(says()).toBe(LESSON.still)
    expect(button('Right')).toBeDisabled()
    expect(step()).toBe('Now tap Right, to plan the next step.')
    key('ArrowRight')
    expect(plan()).toEqual(['Right', 'Right'])
    expect(says()).toBe(LESSON.whole)
    expect(button('Go')).toBeDisabled()
    expect(step()).toBe(LESSON.go)
    await user.click(button('Go'))
    expect(says()).toBe(LESSON.watch)
    expect(step()).toBe(LESSON.watch) // for as long as she takes
    play(8)
    expect(says()).toBe(LESSON.yours)
    expect(screen.getByText('0 of 5 delivered')).toBeInTheDocument()
    step()
    expect(screen.queryByTestId('pip')).toBeNull()
    expect(screen.getByText('1 of 5 delivered')).toBeInTheDocument() // the plan was the player's own
  })

  it('can be skipped, keeping the cards so far, and asked for again', async () => {
    const user = await meet()
    for (let steps = 0; steps < 4; steps += 1) step()
    await user.click(button('Right'))
    await user.click(button('Skip'))
    expect(says()).toBe(ask(LEVELS[0]!))
    expect(localStorage.getItem('taught:post-island:guest')).toBe('yes')
    await user.click(button('Right'))
    expect(plan()).toEqual(['Right', 'Right'])

    await user.click(button('Chapters'))
    await user.click(button('Chapter 1, First deliveries'))
    await begin(user)
    await stage('Delivery 1, Next door')
    expect(says()).toBe(ask(LEVELS[0]!))
    await user.click(button('Up'))
    await user.click(button('Show me'))
    expect(says()).toBe(LESSON.hello)
    expect(plan()).toEqual([])
  })

  it('has a recording of every line', () => {
    expect(LINES).toEqual(expect.arrayContaining([...LESSON_LINES, 'Show me', 'Skip']))
    const going = { laid: 0, off: false, arrived: false, spot: () => null }
    for (const level of LEVELS.filter(suits)) {
      for (const { say } of lesson(routeOf(level), going)) expect(LESSON_LINES).toContain(say)
    }
  })

  it('has no lesson for a puzzle that its words do not fit', () => {
    const fits = LEVELS.filter(suits).map(({ id }) => id)
    expect(fits).toContain(LEVELS[0]!.id)
    for (const id of ['predict', 'fix'] as const) expect(LEVELS.filter(suits).some(({ kind }) => kind === id)).toBe(false)
  })
})

describe('Post Island', () => {
  it('opens each chapter with a splash screen that acts out the new thing, and has a map to pick any from', async () => {
    const { user } = openApp('/games/post-island')
    await stage('First deliveries')
    expect(screen.getByRole('heading', { level: 2, name: 'First deliveries' })).toBeInTheDocument()
    play(12) // more than once through, with a rest between
    await user.click(button('Chapters'))
    expect(button('Chapters')).toBeDisabled()
    expect(screen.getByRole('status')).toHaveTextContent('Pick a chapter.')
    await user.click(button('Chapter 5, Something nasty'))
    await stage('Something nasty')
    expect(screen.getByRole('status')).toHaveTextContent('Can you find a way round?')
    await begin(user)
    await stage('Delivery 1, Sticky slime')
    // From the last of its levels, Next goes to the map.
    for (let i = 0; i < 5; i += 1) await user.click(button('Next'))
    expect(screen.getByRole('list', { name: 'All chapters' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Next chapter' })).not.toBeInTheDocument()
  })

  it('opens the next chapter after most of the levels, and then has a bonus level', async () => {
    has({ opened: [], done: mainOf('start').slice(0, 2) })
    const { user } = openApp('/games/post-island')
    await begin(user)
    await stage('Delivery 3, Round the corner')
    await user.click(button('Chapters'))
    expect(button('Chapter 2, So many parcels')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /^Bonus level/ })).not.toBeInTheDocument()
    await user.click(button('Level 3, Round the corner'))
    await stage('Delivery 3, Round the corner')
    for (const card of ['Right', 'Right', 'Up', 'Up', 'Go']) await user.click(button(card))
    play(9)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
    await user.click(button('Chapters'))
    expect(button('Level 3, Round the corner, done')).toBeInTheDocument()
    expect(button('Chapter 2, So many parcels')).toBeEnabled()
    expect(button('Bonus level, Two ways round')).toBeInTheDocument()
    // A grown-up can open one before its time. (A press of a key counts as a hold.)
    const later = within(screen.getByRole('listitem', { name: 'Jump!' }))
    fireEvent.click(later.getByRole('button', { name: 'Open' }), { detail: 0 })
    expect(button('Chapter 16, Jump!')).toBeEnabled()
    expect(button('Chapter 17, Hop or step?')).toBeDisabled()
  })

  it('opens at what is left to do, but plays a chapter picked on the map from its start', async () => {
    has({ done: mainOf('start').slice(0, 2), last: 'start' })
    const { user } = openApp('/games/post-island')
    await begin(user)
    await stage('Delivery 3, Round the corner')
    await user.click(button('Chapters'))
    await user.click(screen.getByRole('button', { name: /^Chapter 1, / }))
    await begin(user)
    await stage(`Delivery 1, ${LEVELS.find(level => level.id === mainOf('start')[0])!.name}`)
  })

  it.each([
    ['start', true],
    ['detective', false],
  ])('goes on by itself at the end of a chapter: %s', async (id, goesOn) => {
    const own = LEVELS.filter(({ chapter }) => chapter === id)
    has({ done: own.map(level => level.id), last: id })
    const { user } = openApp('/games/post-island')
    // Its last, the bonus ones being after the others.
    const last = [...own.filter(level => !level.bonus), ...own.filter(level => level.bonus)].at(-1)!
    await visit(user, last.id)
    // The first chapter opens on building, and the last on reading.
    if (goesOn) {
      for (const card of solve(last)!) await user.click(button(WORDS[card]!))
      await user.click(button('Go'))
    } else {
      const at = Number(answerTo(last))
      await user.click(within(screen.getByRole('list', { name: 'Cards in order' })).getAllByRole('button')[at]!)
    }
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent(goesOn ? 'Delivered!' : /You (read it right|took out the right card)!/)
    // Straight to the next chapter's splash screen, with no map on the way; only after the very last is there one.
    if (goesOn) expect(await screen.findByRole('heading', { name: 'So many parcels' }, SLOW)).toBeInTheDocument()
    else expect(await screen.findByText(/the very last chapter/, undefined, SLOW)).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'All chapters' }) === null).toBe(goesOn)
  })

  it('keeps a player’s place with their profile, and adds to what is there', async () => {
    const where = '2\0post-island\0chapters\0progress'
    const there = { done: mainOf('start'), opened: [], last: 'start' }
    mock.storage.set(where, { kind: 'json', json: JSON.stringify(there), bytes_base64: null })
    const { user } = openApp('/games/post-island?player=2')
    await stage('So many parcels') // the one to go on with
    // Another device does more in the meantime.
    mock.storage.set(where, { kind: 'json', json: JSON.stringify({ ...there, opened: ['jump'] }), bytes_base64: null })
    await begin(user)
    await waitFor(() => expect(JSON.parse(mock.storage.get(where)!.json!)).toEqual({ ...there, opened: ['jump'], last: 'parcels' }))
  })

  it('plays on when the player’s place cannot be read or saved, and says so', async () => {
    server.use(storageFails)
    const { user } = openApp('/games/post-island?player=2')
    await stage('First deliveries')
    await user.click(button('Chapters'))
    expect(screen.getByRole('alert')).toHaveTextContent('Your ticks could not be saved.')
    server.resetHandlers()
    await user.click(button('Level 1, Next door'))
    await waitFor(() => expect(mock.storage.size).toBe(1))
    await user.click(button('Chapters'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    server.use(storageFails)
    await user.click(button('Level 1, Next door'))
    await user.click(button('Chapters'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
  })

  it('keeps a guest’s place while the page is open, where the browser keeps nothing', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('no room')
    })
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    for (const card of ['Right', 'Right', 'Go']) await user.click(button(card))
    play(7)
    vi.restoreAllMocks()
    await user.click(button('Chapters'))
    expect(button('Level 1, Next door, done')).toBeInTheDocument()
  })

  it('has surprise levels of any open chapter, and comes back to the map', async () => {
    const { user } = openApp('/games/post-island')
    await screen.findByRole('button', { name: 'Let’s go!' }, SLOW)
    await user.click(button('Chapters'))
    await user.click(button('Surprise levels of First deliveries'))
    await stage('Delivery 1, Next door')
    for (const name of ['Easier', 'Harder', 'New set']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    const run = mock.runs.get(1)!
    for (let at = 0; at < 5; at += 1) {
      await stage(`Delivery ${at + 1}, Next door`)
      await solveIt(user, run, at)
      if (at < 4) await user.click(button('Next'))
    }
    expect(await screen.findByRole('list', { name: 'All chapters' }, SLOW)).toBeInTheDocument()
    expect(mock.runs.size).toBe(1)
  })

  it('delivers, counts it, and rewinds', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    play(0.1)
    expect(screen.getByRole('slider', { name: 'Rewind' })).toBeDisabled()
    expect(plan()).toEqual([]) // a plan to make starts empty
    await user.click(button('Right'))
    await user.click(button('Right'))
    expect(plan()).toEqual(['Right', 'Right'])
    await user.click(button('Go'))
    play(0.3)
    expect(button('Card 1, Right')).toHaveAttribute('aria-current', 'step')
    play(7)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
    expect(screen.getByText('1 of 5 delivered')).toBeInTheDocument()

    await user.click(button('Card 2, Right'))
    expect(button('Card 2, Right')).toHaveAttribute('aria-current', 'step')
    act(() => screen.getByRole('slider', { name: 'Rewind' }).focus())
    await user.keyboard('{Home}')
    expect(button('Card 1, Right')).toHaveAttribute('aria-current', 'step')
    play(1)
    expect(button('Card 1, Right')).toHaveAttribute('aria-current', 'step')

    await user.click(button('Go again'))
    play(0.1)
    expect(screen.getByRole('status')).toHaveTextContent('Lay out the cards')
  })

  const deliver = async (user: ReturnType<typeof openApp>['user']) => {
    await user.click(button('Right'))
    await user.click(button('Right'))
    await user.click(button('Go'))
    play(7)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
  }

  it('goes on to the next delivery by itself, unless something is pressed first', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    await deliver(user)
    act(() => screen.getByRole('slider', { name: 'Rewind' }).focus())
    await user.keyboard('{Home}')
    await rest()
    expect(button('Card 1, Right')).toBeInTheDocument()
    await user.click(button('Go again'))
    play(7)
    expect(await screen.findByRole('heading', { name: /^2\. / }, SLOW)).toBeInTheDocument()
  })

  it('goes back for a delivery that was skipped', async () => {
    const run = made.runs[0] as RunOut
    mock.runs.set(7, { ...run, id: 7, puzzles: run.puzzles.map((one, at) => ({ ...one, tries: 1, done: at !== 1 && at !== 4 })) })
    const { user } = openApp('/games/post-island?run=7')
    await stage('Delivery 2, Next door')
    for (let at = 2; at < 5; at += 1) await user.click(button('Next'))
    await stage('Delivery 5, Next door')
    await solveIt(user, run, 4)
    expect(await screen.findByRole('heading', { name: '2. Next door' }, SLOW)).toBeInTheDocument()
    // With them all done, back to the map.
    await stage('Delivery 2, Next door')
    await solveIt(user, run, 1)
    expect(await screen.findByRole('list', { name: 'All chapters' }, SLOW)).toBeInTheDocument()
  })

  it('plays a run for Flashtap: no way out or choice of level, and says when it is over', async () => {
    const told = vi.spyOn(window.parent, 'postMessage')
    const run = made.runs[0] as RunOut
    const done = run.puzzles.map(puzzle => ({ ...puzzle, tries: 1, done: puzzle.position < 3 }))
    mock.runs.set(7, { ...run, id: 7, puzzles: done })
    const { user } = openApp('/games/post-island?run=7&from=flashtap')
    await screen.findByRole('heading', { name: 'First deliveries' }, SLOW)
    expect(screen.queryByRole('group', { name: 'Chapters' })).not.toBeInTheDocument()
    await begin(user)
    await stage('Delivery 4, Next door')
    expect(screen.getByRole('heading', { level: 1, name: 'Post Island' })).toBeInTheDocument() // for screen readers
    expect(screen.getAllByRole('button', { name: 'Sound' })).toHaveLength(1)
    for (const name of ['Games', 'Easier', 'Harder', 'New set', 'Next level', 'Chapters'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Starters' })).not.toBeInTheDocument()
    await solveIt(user, run, 3)
    await stage('Delivery 5, Next door') // by itself
    await solveIt(user, run, 4)
    expect(told).not.toHaveBeenCalled() // not before the last dance
    await waitFor(() => expect(told).toHaveBeenCalledWith({ type: 'strata-game:finished', run: 7 }, '*'), SLOW)
    expect(mock.runs.size).toBe(1) // Flashtap makes the next one
  })

  it('edits the plan with buttons', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    expect(screen.queryByRole('button', { name: 'Take off' })).not.toBeInTheDocument() // nothing to bin yet
    for (const card of ['Right', 'Up', 'Down']) await user.click(button(card))
    expect(button('Take off')).not.toHaveAttribute('aria-pressed') // the next card's place is the bin
    // A direction takes the place of the picked card, until the space at the end is picked again.
    await user.click(button('Card 2, Up'))
    expect(button('Next card')).toHaveAttribute('aria-pressed', 'false')
    await user.click(button('Left'))
    expect(plan()).toEqual(['Right', 'Left', 'Down'])
    expect(button('Card 2, Left')).toHaveAttribute('aria-pressed', 'true')
    await user.click(button('Next card'))
    await user.click(button('Up'))
    expect(plan()).toEqual(['Right', 'Left', 'Down', 'Up'])

    await user.click(button('Card 3, Down'))
    await user.click(button('Later'))
    expect(plan()).toEqual(['Right', 'Left', 'Up', 'Down'])
    expect(button('Later')).toBeDisabled()
    for (let i = 0; i < 3; i += 1) await user.click(button('Earlier'))
    expect(plan()).toEqual(['Down', 'Right', 'Left', 'Up'])
    expect(button('Earlier')).toBeDisabled()

    await user.click(button('Card 1, Down')) // it is picked, so this takes it off
    expect(plan()).toEqual(['Right', 'Left', 'Up'])
    await user.click(button('Take off')) // none is picked, so the last goes
    expect(plan()).toEqual(['Right', 'Left'])
    await user.click(button('Card 1, Right'))
    await user.click(button('Card 1, Right')) // tapped again, it comes off
    expect(plan()).toEqual(['Left'])
  })

  it('plays from the keyboard, up to eight cards', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    key('ArrowUp')
    key('Backspace')
    expect(plan()).toEqual([])
    key('Backspace')
    key('Enter')
    key('x')
    expect(button('Go')).toBeDisabled()
    for (let i = 0; i < 9; i += 1) key('ArrowUp')
    expect(plan()).toHaveLength(8)
    expect(button('Up')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Next card' })).not.toBeInTheDocument()
    fireEvent.keyDown(button('Card 1, Up'), { key: 'Enter' }) // picks the card, so it must not also press Go
    expect(button('Go')).toBeInTheDocument()
    key('Enter')
    play(7)
    expect(screen.getByRole('status')).toHaveTextContent('Bump! A tree was in the way. The parcel goes to the red doormat.')
    // A card after the bump was never done, so it has no moment to show.
    const reached = button('Card 1, Up').getAttribute('aria-current')
    await user.click(button('Card 8, Up'))
    expect(button('Card 1, Up').getAttribute('aria-current')).toBe(reached)
    fireEvent.keyDown(window, { key: 'Backspace' }) // like Take off: card 8 is picked, so it goes
    expect(plan()).toHaveLength(7)
    key('ArrowRight')
    await user.click(button('Card 1, Up'))
    key('ArrowDown') // replaces the picked card in place
    expect(plan()[0]).toBe('Down')
    key('Backspace') // the picked one, not the last
    expect(plan().at(-1)).toBe('Right')
  })

  it('says what went wrong', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    await user.click(button('Right'))
    await user.click(button('Go'))
    play(7)
    expect(screen.getByRole('status')).toHaveTextContent('The cards ran out, and she is not on the red doormat yet.')
    for (let i = 0; i < 4; i += 1) await user.click(button('Next'))
    await stage('Delivery 5, Mind the pond')
    await user.click(button('Right'))
    await user.click(button('Go'))
    play(7)
    expect(screen.getByRole('status')).toHaveTextContent('Splash! She went in the water. The parcel goes to the red doormat.')
    expect(screen.getByText('0 of 5 delivered')).toBeInTheDocument()
  })

  it('asks which door, with nothing to press but the doors', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-7')
    expect(screen.getByRole('status')).toHaveTextContent('Press its colour.')
    for (const name of ['Go', 'Take off', 'Earlier', 'Down']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    key('ArrowUp')
    key('Backspace')
    key('Enter')
    expect(within(screen.getByRole('list', { name: 'Cards in order' })).getAllByRole('img')).toHaveLength(4)
    expect(screen.getByRole('slider', { name: 'Rewind' })).toBeDisabled()
    await user.click(button('Blue'))
    expect(button('Blue')).toHaveAttribute('aria-pressed', 'true')
    play(6)
    expect(screen.getByRole('status')).toHaveTextContent('She stopped at the purple door.')
    await user.click(button('Purple'))
    play(7)
    expect(screen.getByRole('status')).toHaveTextContent('Yes, the purple door!')
    expect(screen.getByText('1 of 5 delivered')).toBeInTheDocument()
  })

  it.each([
    ['read-start-1', 'Yes or no?', 'No', 'Not this time. She gets there.', 'Yes', 'You read it right! She gets there.'],
    [
      'read-start-2',
      'What will happen?',
      'Bump!',
      'Not this time. She goes in the water.',
      'Splash!',
      'You read it right! She goes in the water.',
    ],
    ['read-parcels-2', 'Which door?', 'Red', 'The yellow door gets no parcel.', 'Yellow', 'Yes, there is no parcel for the yellow door!'],
  ])('asks about a plan to read, and says what came of it: %s', async (id, group, wrong, said, right, praised) => {
    const { user } = openApp('/games/post-island')
    await visit(user, id)
    expect(screen.getByRole('status')).toHaveTextContent('Follow the cards with your finger.')
    expect(screen.queryByRole('button', { name: 'Go' })).not.toBeInTheDocument()
    // Doors that get a parcel are not told of, as that would say which one does not.
    expect(screen.queryByRole('list', { name: /door/i })).not.toBeInTheDocument()
    const answers = within(screen.getByRole('group', { name: group }))
    await user.click(answers.getByRole('button', { name: wrong }))
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent(said)
    expect(screen.getByText(/^0 of/)).toBeInTheDocument()
    await user.click(answers.getByRole('button', { name: right }))
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent(praised)
    expect(screen.getByText(/^1 of/)).toBeInTheDocument()
  })

  it('says which door a plan is for, where it is asked whether it gets there', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'read-parcels-1')
    expect(screen.getByRole('status')).toHaveTextContent('Will Tuppence get to the red doormat?')
    expect(within(screen.getByRole('list', { name: 'The door' })).getByRole('listitem')).toHaveTextContent('Red')
  })

  it('has a gap in the plan, and tries the card that is pressed in it', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'gap-start')
    expect(screen.getByRole('status')).toHaveTextContent('One card is missing. Press the card that takes Tuppence to the red doormat.')
    const cards = within(screen.getByRole('list', { name: 'Cards in order' }))
    expect(cards.getByRole('img', { name: 'Card 4, missing' })).toHaveTextContent('?')
    expect(screen.queryByRole('button', { name: 'Go' })).not.toBeInTheDocument()
    const choices = within(screen.getByRole('group', { name: 'Which card is missing?' }))
    await user.click(choices.getByRole('button', { name: 'Up' }))
    expect(cards.getByRole('img', { name: 'Card 4, Up' })).toBeInTheDocument()
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent('The parcel goes to the red doormat.')
    expect(screen.getByText(/^0 of/)).toBeInTheDocument()
    await user.click(choices.getByRole('button', { name: 'Right' }))
    expect(cards.getByRole('img', { name: 'Card 4, Right' })).toBeInTheDocument()
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent('That is the missing card! Delivered!')
    expect(screen.getByText(/^1 of/)).toBeInTheDocument()
  })

  it('has a card too many, and takes out the one that is pressed', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'extra-round-1')
    expect(screen.getByRole('status')).toHaveTextContent('This plan has one card too many.')
    const level = LEVELS.find(one => one.id === 'extra-round-1')!
    const cards = () => within(screen.getByRole('list', { name: 'Cards in order' })).queryAllByRole('button')
    expect(cards()).toHaveLength(level.given.length)
    await user.click(cards()[Number(answerTo(level))]!)
    expect(within(screen.getByRole('list', { name: 'Cards in order' })).getAllByRole('button')).toHaveLength(level.given.length - 1)
    for (const card of cards()) expect(card).toBeDisabled()
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent('You took out the right card! Delivered!')
  })

  it.each([
    ['green-7', 'door', 'Purple'],
    ['extra-round-1', 'extra', null],
  ])('has Pip bring in a question the first time: %s', async (id, asks, answer) => {
    localStorage.removeItem(`taught:post-island-${asks}:guest`)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { user } = openApp('/games/post-island', { user: { advanceTimers: vi.advanceTimersByTime } })
    await begin(user)
    await user.click(button('Sound'))
    await visitFromHere(user, id)
    const says = () => screen.getByRole('status').textContent!
    const lines = intro(asks as 'door', false).map(({ say }) => say)
    for (const line of lines) {
      expect(says()).toBe(line)
      act(() => {
        vi.advanceTimersByTime(timeFor(line))
      })
    }
    expect(says()).toBe(lines.at(-1)) // for as long as it takes
    const level = LEVELS.find(one => one.id === id)!
    await user.click(
      answer
        ? button(answer)
        : within(screen.getByRole('list', { name: 'Cards in order' })).getAllByRole('button')[Number(answerTo(level))]!,
    )
    expect(screen.queryByTestId('pip')).toBeNull()
    expect(localStorage.getItem(`taught:post-island-${asks}:guest`)).toBe('yes')
  })

  it('asks which card goes wrong, and is answered in the plan', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'read-big-1')
    expect(screen.getByRole('status')).toHaveTextContent('Press the card where it happens.')
    const [first, , , wrong] = within(screen.getByRole('list', { name: 'Cards in order' })).getAllByRole('button')
    await user.click(first!)
    expect(first).toHaveAttribute('aria-pressed', 'true')
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent('Not this time. It goes wrong at card 4.')
    await user.click(wrong!)
    play(16)
    expect(screen.getByRole('status')).toHaveTextContent('You read it right! It goes wrong at card 4.')
  })

  it('ticks each door as it gets its parcel, and holds more cards for several', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-9')
    const doors = within(screen.getByRole('list', { name: 'Doors, in order' }))
    expect(doors.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Blue', 'Red'])
    for (const card of ['Right', 'Down', 'Down', 'Up', 'Up', 'Right']) await user.click(button(card))
    await user.click(button('Go'))
    play(3)
    expect(doors.getAllByLabelText('delivered')).toHaveLength(1)
    play(9)
    expect(doors.getAllByLabelText('delivered')).toHaveLength(2)
    expect(screen.getByRole('status')).toHaveTextContent('Every parcel delivered!')
    for (let i = 0; i < 9; i += 1) key('ArrowUp')
    expect(plan()).toHaveLength(12)
    for (let i = 0; i < 12; i += 1) key('Backspace')
    await user.click(button('Back'))
    await user.click(button('Next'))
    await stage('Delivery 6, Blue first')
    for (const card of ['Right', 'Right']) await user.click(button(card))
    await user.click(button('Go'))
    play(7)
    expect(screen.getByRole('status')).toHaveTextContent('Not the red door yet! The blue door comes first.')
  })

  it('names the doors to visit in any order', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-8')
    const doors = within(screen.getByRole('list', { name: 'Doors, in any order' }))
    expect(doors.getAllByRole('listitem')).toHaveLength(2)
  })

  it('draws the squares there are to fill, and says when a way needs more', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-10')
    expect(screen.getByRole('status')).toHaveTextContent('You only have 5 squares for cards.')
    const spaces = () => screen.queryAllByRole('button', { name: /^(Next card|Empty square|Take off)$/ })
    expect(spaces()).toHaveLength(5)
    for (const card of ['Right', 'Up', 'Up', 'Right']) await user.click(button(card))
    expect(spaces()).toHaveLength(1)
    await user.click(button('Right'))
    expect(spaces()).toEqual([button('Take off')]) // a full plan still has a bin
    expect(button('Right')).toBeDisabled()
    await user.click(button('Go'))
    play(9)
    expect(screen.getByRole('status')).toHaveTextContent('That way needs more squares than you have.')
  })

  it('deals a hand, takes each card from it once, and waits for the last', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'hand-3')
    expect(screen.getByRole('status')).toHaveTextContent('Play every card in your hand to take Tuppence to the red doormat.')
    const hand = within(screen.getByRole('group', { name: 'Your hand' }))
    const holds = () => hand.getAllByRole('button').map(card => card.getAttribute('aria-label'))
    expect(holds()).toEqual(['Up, 1 left', 'Right, 3 left', 'Down, 1 left'])
    expect(screen.getAllByRole('button', { name: /^(Next card|Empty square)$/ })).toHaveLength(5)
    for (const card of ['Right, 3 left', 'Right, 2 left', 'Right, 1 left']) await user.click(button(card))
    expect(button('Right, 0 left')).toBeDisabled()
    fireEvent.pointerDown(button('Right, 0 left'), { button: 0, isPrimary: true, pointerId: 1, clientX: 5, clientY: 5 })
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 90, clientY: 90 })
    expect(screen.queryByTestId('held-card')).not.toBeInTheDocument()
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 90, clientY: 90 })
    for (const other of ['ArrowRight', 'ArrowLeft']) key(other) // none left, and none dealt
    expect(plan()).toEqual(['Right', 'Right', 'Right'])
    // That is the way there, but there are cards to play yet.
    await user.click(button('Go'))
    expect(screen.getByRole('status')).toHaveTextContent('Not yet! Play every card in your hand first.')
    expect(button('Go')).toHaveAttribute('aria-disabled', 'true')
    // One card taken for another goes back to the hand.
    await user.click(button('Card 3, Right'))
    await user.click(button('Up, 1 left'))
    expect(holds()).toEqual(['Up, 0 left', 'Right, 1 left', 'Down, 1 left'])
    expect(screen.getByRole('status')).toHaveTextContent('Play every card in your hand to')
    await user.click(button('Next card'))
    key('ArrowDown')
    key('ArrowRight')
    expect(button('Go')).not.toHaveAttribute('aria-disabled')
    await user.click(button('Go'))
    play(9)
    expect(screen.getByRole('status')).toHaveTextContent('Bump! A tree was in the way.')
  })

  it('keeps the cards in stacks after that, with a number where they can run out', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'gate-3')
    const stacks = within(screen.getByRole('group', { name: 'Your hand' }))
    const holds = () => stacks.getAllByRole('button').map(card => card.getAttribute('aria-label'))
    expect(holds()).toEqual(['Forward, 6 left', 'Turn left, 2 left', 'Turn right, 2 left'])
    for (const card of ['Turn left, 2 left', 'Turn left, 1 left']) await user.click(button(card))
    expect(button('Turn left, 0 left')).toBeDisabled()
    // The strip is full before the cards are gone.
    for (let n = 6; n > 0; n -= 1) await user.click(button(`Forward, ${n} left`))
    expect(plan()).toHaveLength(8)
    expect(button('Turn right, 2 left')).toBeDisabled()
    await user.click(button('Card 8, Forward'))
    expect(button('Turn right, 2 left')).toBeEnabled()

    // No number, no end of them.
    await visitFromHere(user, 'danger-2')
    const add = within(screen.getByRole('group', { name: 'Add a card' }))
    expect(add.getAllByRole('button').map(card => card.getAttribute('aria-label'))).toEqual(['Up', 'Right', 'Down', 'Left'])
    for (let n = 0; n < 8; n += 1) await user.click(button('Left'))
    expect(plan()).toHaveLength(8)
    expect(button('Left')).toBeDisabled()
  })

  it('drags a card from the hand', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'hand-2')
    expect(screen.getByRole('status')).toHaveTextContent('You have more cards than you need.')
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 56, 56))
    fireEvent.pointerDown(button('Down, 2 left'), { button: 0, isPrimary: true, pointerId: 1, clientX: 500, clientY: 500 })
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 20, clientY: 20 })
    expect(screen.getByTestId('held-card')).toBeInTheDocument()
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 20, clientY: 20 })
    vi.restoreAllMocks()
    expect(plan()).toEqual(['Down'])
    expect(button('Down, 1 left')).toBeInTheDocument()
    expect(button('Go')).not.toHaveAttribute('aria-disabled') // the others are to spare
  })

  it('deals a big step and a loop, and shows how many times round she is', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'big-1')
    fireEvent.keyDown(document.body, { key: 'ArrowRight', shiftKey: true })
    key('ArrowRight')
    expect(plan()).toEqual(['Big step right', 'Right'])
    await user.click(button('Go'))
    play(0.3)
    expect(button('Card 1, Big step right')).toHaveAttribute('aria-current', 'step')
    play(0.8)
    expect(button('Card 1, Big step right')).toHaveAttribute('aria-current', 'step') // both squares are the one card

    await visitFromHere(user, 'loop-1')
    key('5')
    key('4')
    await user.click(button('Right, 1 left'))
    expect(plan()).toEqual(['Do it four times', 'Right'])
    await user.click(button('Go'))
    play(0.3)
    expect(button('Card 2, Right')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByTestId('pass')).toHaveTextContent('1')
    play(0.8)
    expect(screen.getByTestId('pass')).toHaveTextContent('2')
    play(12)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
    expect(screen.queryByTestId('pass')).not.toBeInTheDocument()
    await user.click(button('Card 2, Right')) // its last time round
    expect(screen.getByTestId('pass')).toHaveTextContent('4')
    await user.click(button('Card 1, Do it four times')) // it does nothing itself, so the picture stays
    expect(screen.getByTestId('pass')).toHaveTextContent('4')
  })

  it('shows a loop in a plan to follow', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'loop-5')
    await user.click(button('Yellow'))
    play(3)
    expect(screen.getByTestId('pass')).toHaveTextContent('2')
    play(12)
    expect(screen.getByRole('status')).toHaveTextContent('Yes, the yellow door!')
  })

  it('deals an if and a loop with no number, from the keyboard too', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'if-1')
    expect(button('Look ahead, 1 left')).toBeInTheDocument()
    for (const name of ['u', 'i', 'j', 'f']) key(name)
    expect(plan()).toEqual(['Keep going', 'Look ahead', 'Jump', 'Forward'])
    await user.click(button('Go'))
    play(20)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
  })

  it('deals turning cards too', async () => {
    const run = made.runs[FIRST_HAND_OF_TURNS - 1] as RunOut
    mock.runs.set(7, { ...run, id: 7 })
    const { user } = openApp('/games/post-island?run=7')
    const at = run.puzzles.findIndex(({ level }) => level === FIRST_HAND_OF_TURNS)
    await stage(`Delivery 1, ${run.puzzles[0]!.name}`)
    for (let i = 0; i < at; i += 1) await user.click(button('Next'))
    const level = run.puzzles[at]!.puzzle as Level
    expect(new Set(solve(level)!)).toEqual(new Set(level.hand))
    const hand = within(screen.getByRole('group', { name: 'Your hand' }))
    expect(hand.getByRole('button', { name: /^Forward, / })).toBeEnabled()
  })

  it('has both kinds of card at first, shows which way she will face, and says each card', async () => {
    const speech = installFakeSpeech()
    try {
      const { user } = openApp('/games/post-island')
      await visit(user, 'village-0')
      expect(screen.getByRole('status')).toHaveTextContent('Forward goes the way Tuppence is looking.')
      for (const card of ['Forward', 'Right', 'Turn left']) await user.click(button(card))
      key('f')
      expect(plan()).toEqual(['Forward', 'Right', 'Turn left', 'Forward'])
      const facing = (name: string) => button(name).querySelector('[data-faces]')?.getAttribute('data-faces')
      expect(['Card 1, Forward', 'Card 2, Right', 'Card 3, Turn left', 'Card 4, Forward'].map(facing)).toEqual([
        'right',
        undefined, // an arrow says its own way
        'up',
        'up',
      ])
      const before = speech.clips().length
      await user.click(button('Go'))
      play(8)
      expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
      const clip = (line: string) => `/api/speech/${LINES.indexOf(line)}.wav`
      const done = speech.clips().slice(before)
      expect(done.filter(line => line !== clip('Go')).slice(0, 4)).toEqual(['Forward', 'Right', 'Turn left', 'Forward'].map(clip))
      // What she never gets to is not said.
      for (let i = 0; i < 4; i += 1) key('Backspace')
      for (const card of ['ArrowLeft', 'f']) key(card)
      const then = speech.clips().length
      key('Enter')
      play(8)
      expect(screen.getByRole('status')).toHaveTextContent('She fell off the edge of the island.')
      expect(speech.clips().slice(then)).toContain(clip('Left'))
      expect(speech.clips().slice(then)).not.toContain(clip('Forward'))
    } finally {
      speech.uninstall()
    }
  })

  it('has no card for the way she cannot turn, and room for the long way round', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'village-7')
    expect(screen.getByRole('status')).toHaveTextContent('She can only turn left!')
    expect(screen.queryByRole('button', { name: 'Turn right' })).not.toBeInTheDocument()
    key('ArrowRight')
    expect(plan()).toEqual([])
    for (const card of ['f', 'l', 'l', 'l', 'f', 'f']) key(card)
    await user.click(button('Go'))
    play(11)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
  })

  it('mends a plan so that it goes to the colour asked for', async () => {
    has({ done: mainOf('parcels') }) // it is that chapter's bonus level
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-12')
    expect(screen.getByRole('status')).toHaveTextContent('This plan should go to the blue door')
    const door = within(screen.getByRole('list', { name: 'The door' }))
    expect(door.getByRole('listitem')).toHaveTextContent('Blue')
    await user.click(button('Go'))
    play(8)
    expect(screen.getByRole('status')).toHaveTextContent('That is the red door. The parcel is for the blue door.')
    expect(door.queryByLabelText('delivered')).not.toBeInTheDocument()
    await user.click(button('Card 3, Down'))
    await user.click(button('Up'))
    await user.click(button('Go'))
    play(8)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
    expect(door.getByLabelText('delivered')).toBeInTheDocument()
  })

  it('fetches the feather and tickles the dragon, or is got by it', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-15')
    expect(screen.getByRole('status')).toHaveTextContent('Fetch the feather to tickle the dragon.')
    for (let i = 0; i < 3; i += 1) key('ArrowRight')
    key('Enter')
    play(9)
    expect(screen.getByRole('status')).toHaveTextContent('The dragon got her! Fetch the feather first.')
    for (let i = 0; i < 2; i += 1) key('Backspace')
    for (const way of ['Down', 'Up', 'Right', 'Right', 'Right']) key(`Arrow${way}`)
    key('Enter')
    play(12)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
  })

  it('drags cards into another order, and up from below', async () => {
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    for (const card of ['Right', 'Up', 'Down']) await user.click(button(card))
    // Each square is 60 wide, in a row from the left.
    const place = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const at = this.tagName === 'LI' ? [...this.parentElement!.children].indexOf(this) : 0
      return new DOMRect(at * 60, 0, 56, 56)
    })
    const drag = (from: HTMLElement, x: number, y = 20) => {
      fireEvent.pointerDown(from, { button: 0, isPrimary: true, pointerId: 1, clientX: 500, clientY: 500 })
      fireEvent.pointerMove(window, { pointerId: 1, clientX: x, clientY: y })
      expect(screen.getByTestId('held-card')).toBeInTheDocument()
      fireEvent.pointerUp(window, { pointerId: 1, clientX: x, clientY: y })
      fireEvent.click(from) // as the browser does when it is let go over the same button
      expect(screen.queryByTestId('held-card')).not.toBeInTheDocument()
    }
    const settle = () => act(() => new Promise(done => setTimeout(done, 10)))
    drag(button('Card 1, Right'), 140) // on the third
    expect(plan()).toEqual(['Up', 'Down', 'Right'])
    await settle()
    drag(button('Card 1, Up'), 200) // on the next card's place, which is the bin
    expect(plan()).toEqual(['Down', 'Right'])
    await settle()
    drag(button('Up'), 140) // back, from below, on the same place
    expect(plan()).toEqual(['Down', 'Right', 'Up'])
    await settle()
    drag(button('Card 3, Up'), 140) // on its own square
    drag(button('Card 1, Down'), 20, 900) // far from any
    expect(plan()).toEqual(['Down', 'Right', 'Up'])
    await settle()
    drag(button('Left'), 80)
    expect(plan()).toEqual(['Down', 'Left', 'Up'])
    await settle()
    place.mockRestore()
    await user.click(button('Card 1, Down'))
    expect(button('Card 1, Down')).toHaveAttribute('aria-pressed', 'true')
  })

  it('says the name of a button that is pressed or that the mouse rests on', async () => {
    const speech = installFakeSpeech()
    try {
      const { user } = openApp('/games/post-island')
      await begin(user)
      await stage('Delivery 1, Next door')
      const clip = (line: string) => `/api/speech/${LINES.indexOf(line)}.wav`
      await waitFor(() => expect(speech.clips()).toEqual([clip(opening(CHAPTERS[0]!, 0)), clip('Let’s go!'), clip(ask(LEVELS[0]!))]))
      const linger = () => act(() => new Promise(done => setTimeout(done, LINGER + 100)))
      const over = (name: string, pointerType: string) => fireEvent.pointerOver(button(name), { pointerType })
      over('Up', 'mouse')
      await linger()
      expect(speech.clips()).toHaveLength(3) // not while it is saying what to do
      await user.click(button('Right'))
      await user.click(button('Card 1, Right'))
      expect(speech.clips().slice(3)).toEqual([clip('Right'), clip('Right')])
      act(() => stopSpeaking())
      over('Up', 'touch')
      over('Down', 'mouse')
      over('Left', 'mouse')
      await linger()
      expect(speech.clips().slice(5)).toEqual([clip('Left')])
      await user.click(button('Sound'))
      await user.click(button('Up'))
      expect(speech.clips()).toHaveLength(6)
    } finally {
      speech.uninstall()
    }
  })

  it('makes sounds while it plays, and none when rewound or turned off', async () => {
    const { contexts, started } = fakeAudio()
    const { user } = openApp('/games/post-island')
    await visit(user, 'green-1')
    await waitFor(() => expect(contexts[0]!.decodeAudioData).toHaveBeenCalledTimes(21))
    await user.click(button('Right'))
    await user.click(button('Right'))
    expect(started()).toBe(2) // the tap of each card
    await user.click(button('Go'))
    play(7)
    expect(started()).toBe(6) // two moves, the bell and the cheer
    act(() => screen.getByRole('slider', { name: 'Rewind' }).focus())
    await user.keyboard('{Home}')
    play(1)
    expect(started()).toBe(6)
    await user.click(button('Sound'))
    expect(button('Sound')).toHaveAttribute('aria-pressed', 'false')
    await user.click(button('Go again'))
    play(7)
    expect(started()).toBe(6)
  })

  it('says what to do once, then what happened, unless turned off', async () => {
    const speech = installFakeSpeech()
    try {
      const { user } = openApp('/games/post-island')
      await begin(user)
      await stage('Delivery 1, Next door')
      const clip = (line: string) => `/api/speech/${LINES.indexOf(line)}.wav`
      // Without the names of the buttons pressed on the way.
      const names = ['Let’s go!', ...LINES.slice(LINES.indexOf('Up'))].map(clip)
      const said = () => speech.clips().filter(line => !names.includes(line))
      const bump = clip('Bump! A tree was in the way. The parcel goes to the red doormat.')
      await waitFor(() => expect(said()).toEqual([clip(opening(CHAPTERS[0]!, 0)), clip(ask(LEVELS[0]!))]))
      await user.click(button('Up'))
      await user.click(button('Go'))
      play(7)
      expect(said()).toEqual([clip(opening(CHAPTERS[0]!, 0)), clip(ask(LEVELS[0]!)), bump])
      await user.click(button('Up')) // the words go back to what to do, which is not said again
      expect(said()).toHaveLength(3)
      await user.click(button('Go'))
      play(7)
      expect(said()).toHaveLength(4)
      await user.click(button('Sound'))
      await user.click(button('Go again'))
      play(7)
      expect(said()).toHaveLength(4)
      await user.click(screen.getByRole('button', { name: /^Say: Bump!/ }))
      expect(said()).toHaveLength(5)
    } finally {
      speech.uninstall()
    }
  })

  const openBag = async (route = '/games/post-island') => {
    const { user } = openApp(route)
    await user.click(await screen.findByRole('button', { name: 'Chapters' }, SLOW))
    await user.click(button('Surprise levels of First deliveries'))
    return { user }
  }

  it('keeps how each delivery of a bag went for the player', async () => {
    const { user } = await openBag('/games/post-island?player=2')
    await stage('Delivery 1, Next door')
    const words = { up: 'Up', right: 'Right', down: 'Down', left: 'Left' } as Record<string, string>
    for (const [index, { puzzle }] of mock.runs.get(1)!.puzzles.entries()) {
      await stage(`Delivery ${index + 1}, Next door`)
      if (index === 0) {
        await user.click(button('Go')) // with no cards there is no go
        await user.click(button(words[solve(puzzle as Level)![0]!]!))
        await user.click(button('Go'))
        play(7)
        expect(screen.getByRole('status')).toHaveTextContent('The cards ran out')
        key('Backspace')
      }
      for (const card of solve(puzzle as Level)!) await user.click(button(words[card]!))
      await user.click(button('Go'))
      play(5)
      expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
      if (index === 2) break
      await user.click(button('Next'))
    }
    expect(screen.getByText('3 of 5 delivered')).toBeInTheDocument()
    // Again for fun: it is already done, so nothing more is said about it.
    await user.click(button('Go again'))
    play(5)
    const run = mock.runs.get(1)!
    expect([run.profile_id, ...run.puzzles.map(puzzle => puzzle.tries)]).toEqual([2, 2, 1, 1, 0, 0])
  })

  it('goes on with the same run after a reload', async () => {
    const run = made.runs.find(one => one.name === 'The grand round') as RunOut
    mock.runs.set(7, { ...run, id: 7, puzzles: run.puzzles.map((one, at) => (at < 2 ? { ...one, tries: 1, done: true } : one)) })
    const { user } = openApp('/games/post-island?run=7')
    await stage('Delivery 3, The grand round')
    expect(screen.getByText('2 of 5 delivered')).toBeInTheDocument()
    const names = { forward: 'Forward', turn_left: 'Turn left', turn_right: 'Turn right' } as Record<string, string>
    const cards = solve(run.puzzles[2]!.puzzle as Level)!
    expect(cards).toContain('jump')
    for (const card of cards) {
      if (card === 'jump') key('j')
      else await user.click(screen.getByRole('button', { name: new RegExp(`^${names[card]!}, \\d+ left$`) }))
    }
    expect(plan()).toContain('Jump')
    await user.click(button('Go'))
    play(20)
    expect(screen.getByRole('status')).toHaveTextContent('Every parcel delivered!')
  })

  it('says that a bag is on its way', async () => {
    server.use(startRunWaits)
    await openBag()
    expect(await screen.findByText('Packing some surprises…')).toBeInTheDocument()
    expect(button('Level 1, Next door')).toBeDisabled() // it would only be taken away again
  })

  it('takes no run for a number that cannot be one', async () => {
    openApp('/games/post-island?run=0')
    expect(await screen.findByRole('heading', { name: 'First deliveries' }, SLOW)).toBeInTheDocument()
  })

  it('says so when a bag does not come', async () => {
    server.use(startRunFails)
    await openBag()
    expect(await screen.findByRole('alert')).toHaveTextContent('The surprises did not arrive.')
    expect(screen.getByRole('list', { name: 'All chapters' })).toBeInTheDocument()
  })

  it('says so when a go is not saved, and the game goes on', async () => {
    server.use(reportGoFails)
    mock.runs.set(1, made.runs[0] as RunOut)
    const { user } = openApp('/games/post-island?run=1')
    await stage('Delivery 1, Next door')
    // The server gives 0 for no set number of squares, and there is still one for the next card.
    expect(button('Next card')).toBeInTheDocument()
    await user.click(button('Up'))
    await user.click(button('Go'))
    play(7)
    expect(await screen.findByText('That go was not saved.', undefined, SLOW)).toBeInTheDocument()
    expect(button('Go again')).toBeEnabled()
    server.resetHandlers()
    await user.click(button('Save it again'))
    await waitFor(() => expect(mock.runs.get(1)!.puzzles[0]!.tries).toBe(1))
    await waitFor(() => expect(screen.queryByText('That go was not saved.')).toBeNull())
  })

  it('does not leave a finished bag whose last go is not saved', async () => {
    server.use(reportGoFails)
    const run = made.runs[0] as RunOut
    mock.runs.set(7, { ...run, id: 7, puzzles: run.puzzles.map((one, at) => ({ ...one, tries: at && 1, done: at > 0 })) })
    const { user } = openApp('/games/post-island?run=7')
    await stage('Delivery 1, Next door')
    await solveIt(user, run, 0)
    await rest()
    expect(mock.runs.size).toBe(1)
    expect(screen.getByRole('heading', { name: '1. Next door' })).toBeInTheDocument()
  })

  it('goes back to the shelf', async () => {
    openApp('/games/post-island')
    fireEvent.click(await screen.findByRole('button', { name: 'Games' }), { detail: 0 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument()
  })
})
