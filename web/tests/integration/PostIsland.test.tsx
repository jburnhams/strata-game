import { fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import '../../src/games/post-island/PostIslandView' // loaded ahead, so no test waits for the lazy import
import { fakeAudio } from '../utils/audio'
import { postIslandRunError } from '../../src/mocks/handlers'
import made from '../../src/mocks/post-island-runs.json'
import { type Level, solve } from '../../src/games/post-island/rules'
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

beforeEach(() => {
  Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true })
})

afterEach(() => vi.unstubAllGlobals())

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
const button = (name: string) => screen.getByRole('button', { name })
const plan = () =>
  within(screen.getByRole('list', { name: 'Cards in order' }))
    .queryAllByRole('button')
    .map(card => card.getAttribute('aria-label')!.replace(/^Card \d, /, ''))
const key = (name: string) => fireEvent.keyDown(document.body, { key: name })

describe('Post Island', () => {
  it('delivers, counts it, and rewinds', async () => {
    const { user } = openApp('/games/post-island')
    await stage('Delivery 1, Next door')
    play(0.1)
    expect(screen.getByRole('slider', { name: 'Rewind' })).toBeDisabled()
    await user.click(button('Right'))
    expect(plan()).toEqual(['Right', 'Right'])
    await user.click(button('Go'))
    play(0.3)
    expect(button('Card 1, Right')).toHaveAttribute('aria-current', 'step')
    play(4)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
    expect(screen.getByText('1 of 10 delivered')).toBeInTheDocument()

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

  it('edits the plan with buttons', async () => {
    const { user } = openApp('/games/post-island')
    await stage('Delivery 1, Next door')
    await user.click(button('Up'))
    await user.click(button('Card 1, Right'))
    await user.click(button('Down'))
    expect(plan()).toEqual(['Right', 'Down', 'Up'])
    expect(button('Card 2, Down')).toHaveAttribute('aria-pressed', 'true')
    await user.click(button('Later'))
    expect(plan()).toEqual(['Right', 'Up', 'Down'])
    expect(button('Later')).toBeDisabled()
    await user.click(button('Earlier'))
    await user.click(button('Earlier'))
    expect(plan()).toEqual(['Down', 'Right', 'Up'])
    expect(button('Earlier')).toBeDisabled()
    await user.click(button('Card 1, Down'))
    expect(button('Take off')).toBeDisabled()
    await user.click(button('Card 1, Down'))
    await user.click(button('Take off'))
    expect(plan()).toEqual(['Right', 'Up'])
  })

  it('plays from the keyboard, up to eight cards', async () => {
    const { user } = openApp('/games/post-island')
    await stage('Delivery 1, Next door')
    key('Backspace')
    expect(screen.getByText('No cards yet')).toBeInTheDocument()
    key('Backspace')
    key('Enter')
    key('x')
    expect(button('Go')).toBeDisabled()
    for (let i = 0; i < 9; i += 1) key('ArrowUp')
    expect(plan()).toHaveLength(8)
    expect(button('Up')).toBeDisabled()
    fireEvent.keyDown(button('Card 1, Up'), { key: 'Enter' }) // picks the card, so it must not also press Go
    expect(button('Go')).toBeInTheDocument()
    key('Enter')
    play(3)
    expect(screen.getByRole('status')).toHaveTextContent('Bump!')
    // A card after the bump was never done, so it has no moment to show.
    const reached = button('Card 1, Up').getAttribute('aria-current')
    await user.click(button('Card 8, Up'))
    expect(button('Card 1, Up').getAttribute('aria-current')).toBe(reached)
    fireEvent.keyDown(window, { key: 'Backspace' })
    expect(plan()).toHaveLength(7)
  })

  it('says what went wrong', async () => {
    const { user } = openApp('/games/post-island')
    await stage('Delivery 1, Next door')
    await user.click(button('Go'))
    play(3)
    expect(screen.getByRole('status')).toHaveTextContent('The cards ran out, and she is not on the doormat.')
    for (let i = 0; i < 3; i += 1) await user.click(button('Next'))
    await stage('Delivery 4, Mind the pond')
    await user.click(button('Right'))
    await user.click(button('Go'))
    play(4)
    expect(screen.getByRole('status')).toHaveTextContent('Splash! She went in the water.')
    expect(screen.getByText('0 of 10 delivered')).toBeInTheDocument()
  })

  it('asks which door, and only then will go', async () => {
    const { user } = openApp('/games/post-island')
    for (let i = 0; i < 6; i += 1) await user.click(await screen.findByRole('button', { name: 'Next' }))
    await stage('Delivery 7, Where will it stop?')
    expect(button('Go')).toBeDisabled()
    key('ArrowUp')
    key('Backspace')
    expect(plan()).toHaveLength(4)
    await user.click(screen.getByRole('radio', { name: 'Blue' }))
    await user.click(button('Go'))
    play(6)
    expect(screen.getByRole('status')).toHaveTextContent('She stopped at the purple door. Rewind and watch.')
    expect(screen.getByText('0 of 10 delivered')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Purple' }))
    await user.click(button('Go'))
    play(6)
    expect(screen.getByRole('status')).toHaveTextContent('Yes, the purple door!')
    expect(screen.getByText('1 of 10 delivered')).toBeInTheDocument()
    await user.click(button('Back'))
    expect(screen.getByRole('status')).toHaveTextContent('Somebody muddled this plan.')
  })

  it('makes sounds while it plays, and none when rewound or turned off', async () => {
    const { contexts, started } = fakeAudio()
    const { user } = openApp('/games/post-island')
    await stage('Delivery 1, Next door')
    await waitFor(() => expect(contexts[0]!.decodeAudioData).toHaveBeenCalledTimes(7))
    await user.click(button('Right'))
    expect(started()).toBe(1) // the tap of the card
    await user.click(button('Go'))
    play(4)
    expect(started()).toBe(5) // two moves, the bell and the cheer
    act(() => screen.getByRole('slider', { name: 'Rewind' }).focus())
    await user.keyboard('{Home}')
    play(1)
    expect(started()).toBe(5)
    await user.click(button('Sound'))
    expect(button('Sound')).toHaveAttribute('aria-pressed', 'false')
    await user.click(button('Go again'))
    play(4)
    expect(started()).toBe(5)
  })

  it('opens a bag of fresh maps, harder or easier', async () => {
    const { user, router } = openApp('/games/post-island')
    await stage('Delivery 1, Next door')
    await user.click(screen.getByRole('radio', { name: 'Postbag' }))
    expect(await screen.findByText('Level 1 of 12: Next door')).toBeInTheDocument()
    expect(screen.getByText('0 of 5 delivered')).toBeInTheDocument()
    expect(button('Easier')).toBeDisabled()
    await user.click(button('Harder'))
    expect(await screen.findByText('Level 2 of 12: Round the corner')).toBeInTheDocument()
    await user.click(button('Next'))
    const { search } = router.state.location
    await user.click(button('New bag'))
    expect(router.state.location.search).toMatch(/^\?bag=2-\d+$/)
    expect(router.state.location.search).not.toBe(search)
    expect(await screen.findByRole('heading', { name: '1. Round the corner' })).toBeInTheDocument()
    await user.click(button('Easier'))
    expect(await screen.findByText('Level 1 of 12: Next door')).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'First ten' }))
    expect(await screen.findByText('0 of 10 delivered')).toBeInTheDocument()
  })

  it('has a jump card where a map needs one', async () => {
    const { user } = openApp('/games/post-island?bag=12-1')
    await stage('Delivery 1, Everything at once')
    expect(button('Harder')).toBeDisabled()
    const names = { forward: 'Forward', turn_left: 'Turn left', turn_right: 'Turn right' } as Record<string, string>
    const cards = solve(made.runs[11]!.maps[0] as Level)!
    expect(cards).toContain('jump')
    for (const card of cards) {
      if (card === 'jump') key('j')
      else await user.click(button(names[card]!))
    }
    expect(plan()).toContain('Jump')
    await user.click(button('Go'))
    play(8)
    expect(screen.getByRole('status')).toHaveTextContent('Delivered!')
  })

  it('says so when the bag cannot be had', async () => {
    server.use(postIslandRunError)
    openApp('/games/post-island?bag=3-1')
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument()
  })

  it('goes back to the shelf', async () => {
    openApp('/games/post-island')
    fireEvent.click(await screen.findByRole('button', { name: 'Games' }), { detail: 0 })
    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument()
  })
})
