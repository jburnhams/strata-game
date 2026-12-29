import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { useFullScreen } from '../../src/screens/immersive'
import { fireEvent, render } from '@testing-library/react'
import { act, openApp, screen, within } from '../utils/render'

function Game({ allowed = true }: { allowed?: boolean }) {
  const { on, can, toggle } = useFullScreen(allowed)
  return can ? (
    <button type="button" aria-pressed={on} onClick={toggle}>
      Full screen
    </button>
  ) : null
}

/** A device that answers yes to these queries. */
const device = (...yes: string[]) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: yes.some(part => query.includes(part)),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))

const screenOf = (held: Element | null) => {
  const request = vi.fn(() => Promise.resolve())
  const exit = vi.fn(() => Promise.resolve())
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => held })
  Object.assign(document.documentElement, { requestFullscreen: request })
  Object.assign(document, { exitFullscreen: exit })
  return { request, exit }
}

const button = () => screen.getByRole('button', { name: 'Full screen' })

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('full screen', () => {
  it('gives Post Island the window always, with its controls floating', async () => {
    device('landscape')
    screenOf(null)
    const { user } = openApp('/games/post-island')
    const toggle = await screen.findByRole('button', { name: 'Full screen' }, { timeout: 20_000 })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(document.querySelector('[data-full]')).not.toBeNull()
    // The splash screen and then the delivery have what they need beside the picture.
    await user.click(screen.getByRole('button', { name: 'Let’s go!' }))
    expect(screen.getByRole('heading', { name: '1. Next door' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Your plan' })).toContainElement(screen.getByRole('button', { name: 'Go' }))
    // Once a card is down the words get out of the way, and what changes it comes out.
    // (The second delivery: on the first Pip has the cards.)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: 'Right' }))
    // In the narrow column beside the picture, going again is said shortly.
    await user.click(screen.getByRole('button', { name: 'Go' }))
    expect(screen.getByRole('button', { name: 'Go again' })).toHaveTextContent('Again')
    expect(screen.getByRole('status').closest('.sr-only')).not.toBeNull()
    // Where there is only a door to name, the doors take the cards' place.
    for (let i = 0; i < 2; i += 1) await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('group', { name: 'Which door?' })).toBeInTheDocument()
    // So do the endings to choose from, in a later chapter opened early. (A press of a key counts as a hold.)
    const open = async (chapter: string, level: string) => {
      await user.click(screen.getByRole('button', { name: 'Chapters' }))
      fireEvent.click(within(screen.getByRole('listitem', { name: chapter })).getByRole('button', { name: 'Open' }), { detail: 0 })
      await user.click(screen.getByRole('button', { name: level }))
    }
    await open('What happens next?', 'Level 2, What will happen?')
    expect(within(screen.getByRole('group', { name: 'What will happen?' })).getByRole('button', { name: 'Splash!' })).toBeInTheDocument()
    // And the cards for a gap in the plan.
    await open('The missing card', 'Level 1, One card is missing')
    expect(screen.getByRole('img', { name: 'Card 4, missing' })).toBeInTheDocument()
    // A hand of cards stands where the cards to add do.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    fireEvent.click(within(screen.getByRole('listitem', { name: 'A hand of cards' })).getByRole('button', { name: 'Open' }), { detail: 0 })
    await user.click(screen.getByRole('button', { name: 'Level 1, Shuffled cards' }))
    expect(screen.getByRole('group', { name: 'Your hand' })).toBeInTheDocument()
    // And so do the stacks of cards after that.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    fireEvent.click(within(screen.getByRole('listitem', { name: 'The shut gate' })).getByRole('button', { name: 'Open' }), { detail: 0 })
    await user.click(screen.getByRole('button', { name: 'Level 4, There and back' }))
    expect(screen.getByRole('button', { name: 'Forward, 6 left' })).toBeInTheDocument()
    screenOf(document.documentElement)
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    screenOf(null)
  }, 60_000)

  it('leaves a phone only the cards, Go and a bin', async () => {
    device('coarse', 'landscape', 'max-height')
    screenOf(null)
    const { user } = openApp('/games/post-island')
    await user.click(await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 }))
    // (The second delivery: on the first Pip has the cards.)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.queryByRole('button', { name: 'Take off' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Right' }))
    expect(screen.queryByRole('slider', { name: 'Rewind' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Earlier' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go' })).toHaveTextContent('')
    await user.click(screen.getByRole('button', { name: 'Go' }))
    expect(screen.getByRole('button', { name: 'Go again' })).toBeEnabled()
    // The bin takes off the last card, and then there is nothing for it to do.
    await user.click(screen.getByRole('button', { name: 'Take off' }))
    expect(screen.queryByRole('button', { name: /^Card 1,/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next card' })).toBeInTheDocument()
    // A full plan still has a bin, though it has no place for another card.
    for (let i = 0; i < 8; i += 1) await user.click(screen.getByRole('button', { name: 'Right' }))
    await user.click(screen.getByRole('button', { name: 'Take off' }))
    expect(screen.queryByRole('button', { name: /^Card 8,/ })).not.toBeInTheDocument()
    // A card dragged onto the bin goes. Each place is 60 wide, in a row from the left.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const at = this.tagName === 'LI' ? [...this.parentElement!.children].indexOf(this) : 0
      return new DOMRect(at * 60, 0, 56, 56)
    })
    const first = screen.getByRole('button', { name: /^Card 1,/ })
    fireEvent.pointerDown(first, { button: 0, isPrimary: true, pointerId: 1, clientX: 500, clientY: 500 })
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 440, clientY: 20 })
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 440, clientY: 20 })
    expect(screen.queryByRole('button', { name: /^Card 7,/ })).not.toBeInTheDocument()
    vi.restoreAllMocks()
  }, 60_000)

  it('has big cards in the plan of Post Island, smaller as there are more, and two rows of them sooner on a phone', async () => {
    for (const [phone, rows] of [
      ['none', 1],
      ['max-width', 2],
    ] as const) {
      device(phone)
      const { user, unmount } = openApp('/games/post-island')
      await user.click(await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 }))
      await user.click(screen.getByRole('button', { name: 'Next' }))
      const size = () => screen.getByRole('region', { name: 'Your plan' }).style.getPropertyValue('--slot')
      expect(size()).toContain('/ 1, min(9rem, 16dvh)')
      for (let i = 0; i < 3; i += 1) await user.click(screen.getByRole('button', { name: 'Right' }))
      expect(size()).toContain('/ 4, min(9rem, 16dvh)') // the three, and the bin
      expect(size().split('100%')).toHaveLength(rows + 1)
      unmount()
      localStorage.clear()
    }
  }, 60_000)

  it('has a toggle for the whole screen in a game that always has the window, which says how it is', async () => {
    let held: Element | null = null
    const { request, exit } = screenOf(null)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => held })
    const turned = (to: Element | null) =>
      act(() => {
        held = to
        document.dispatchEvent(new Event('fullscreenchange'))
      })
    device()
    const view = render(<Game />)
    await userEvent.click(button())
    expect(request).toHaveBeenCalledTimes(1)
    turned(document.documentElement)
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    // The Escape key leaves without the button, which follows.
    turned(null)
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    turned(document.documentElement)
    await userEvent.click(button())
    expect(exit).toHaveBeenCalledTimes(1)
    turned(null)
    view.unmount()

    // Nothing is asked for where Flashtap's page has the game.
    device('coarse', 'landscape')
    localStorage.clear()
    const framed = render(<Game allowed={false} />)
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(1)
    framed.unmount()

    // Turned down before, a touch device held sideways does not ask again. Otherwise the first tap does.
    localStorage.setItem('strata-game.fullscreen', 'off')
    const down = render(<Game />)
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(1)
    down.unmount()
    localStorage.clear()
    const first = render(<Game />)
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(2)
    first.unmount()

    // An iPhone has no such thing, so there is no button for it.
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
    render(<Game />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('is the same on a weak device, on the sky it draws', async () => {
    device('coarse', 'landscape')
    screenOf(null)
    // As after a puzzle that drew too slowly.
    sessionStorage.setItem('strata-game.slow', '1')
    openApp('/games/post-island')
    await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 })
    expect(document.querySelector('[data-full]')).toHaveClass('bg-[#2c5fac]')
    sessionStorage.removeItem('strata-game.slow')
  }, 60_000)

  it('hears the device being turned, and stops listening when the game is left', async () => {
    let sideways = false
    const changed = new Set<() => void>()
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query.includes('coarse') || sideways
      },
      addEventListener: (_: string, listener: () => void) => changed.add(listener),
      removeEventListener: (_: string, listener: () => void) => changed.delete(listener),
    }))
    const { request } = screenOf(null)
    const view = render(<Game />)
    await userEvent.click(document.body)
    expect(request).not.toHaveBeenCalled()
    act(() => {
      sideways = true
      changed.forEach(listener => listener())
    })
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(1)
    // Turned down in another tab since, it does not ask when it is next turned sideways.
    localStorage.setItem('strata-game.fullscreen', 'off')
    for (const to of [false, true])
      act(() => {
        sideways = to
        changed.forEach(listener => listener())
      })
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(changed.size).toBe(0)
  })

  it('remembers being turned down when storage is blocked and the device is turned about', async () => {
    let sideways = true
    const changed = new Set<() => void>()
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query.includes('coarse') || sideways
      },
      addEventListener: (_: string, listener: () => void) => changed.add(listener),
      removeEventListener: (_: string, listener: () => void) => changed.delete(listener),
    }))
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { request } = screenOf(null)
    render(<Game />)
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(1)
    screenOf(document.documentElement)
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    await userEvent.click(button())
    const again = screenOf(null)
    act(() => void document.dispatchEvent(new Event('fullscreenchange')))
    for (const to of [false, true])
      act(() => {
        sideways = to
        changed.forEach(listener => listener())
      })
    await userEvent.click(document.body)
    expect(again.request).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('copes with a browser that can say nothing, refuses, blocks storage, or is already full', async () => {
    vi.stubGlobal('matchMedia', undefined)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const refuse = vi.fn(() => Promise.reject(new Error('no')))
    screenOf(null)
    Object.assign(document.documentElement, { requestFullscreen: refuse })
    const plain = render(<Game />)
    await userEvent.click(button())
    expect(refuse).toHaveBeenCalledTimes(1)
    // It has gone full by itself since, so there is nothing to ask for.
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => document.documentElement })
    await userEvent.click(button())
    expect(refuse).toHaveBeenCalledTimes(1)
    const exit = vi.fn(() => Promise.reject(new Error('no')))
    Object.assign(document, { exitFullscreen: exit })
    plain.unmount()
    expect(exit).toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('gives the screen back where the browser answers after the game is left', async () => {
    device()
    let answer!: () => void
    let held: Element | null = null
    const { exit } = screenOf(null)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => held })
    Object.assign(document.documentElement, { requestFullscreen: () => new Promise<void>(done => (answer = done)) })
    const view = render(<Game />)
    await userEvent.click(button())
    view.unmount()
    held = document.documentElement
    await act(() => Promise.resolve(answer()))
    expect(exit).toHaveBeenCalled()
  })

  it('gives The Silly Theatre the window always, with its controls floating', async () => {
    device('coarse', 'landscape')
    screenOf(null)
    const { user } = openApp('/games/silly-theatre')
    await screen.findByRole('button', { name: 'Full screen' }, { timeout: 20_000 })
    expect(document.querySelector('[data-full]')).not.toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 }))
    expect(screen.getByRole('heading', { name: '1. Pick the animal' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Let the frog jump!')
    expect(screen.queryByRole('button', { name: 'Real-world facts' })).not.toBeInTheDocument()
    // Editing updates the strip while Clear sits directly beside Go.
    await user.click(screen.getByRole('button', { name: 'frog' }))
    expect(screen.getByRole('button', { name: 'Blank 1, frog' })).toBeInTheDocument()
    const clearBtn = screen.getByRole('button', { name: 'Clear' })
    const goBtn = screen.getByRole('button', { name: 'Go' })
    expect(clearBtn).toHaveTextContent('')
    expect(clearBtn.nextElementSibling).toBe(goBtn)
    await user.click(goBtn)
    expect(screen.getByRole('button', { name: 'Go again' })).toBeEnabled()
    expect(screen.getByRole('status')).not.toHaveTextContent('Let the frog jump!')
    // A level to read has its words along the side too.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Read all about it' })).getByRole('button', { name: 'Open' }), {
      detail: 0,
    })
    await user.click(screen.getByRole('button', { name: 'Level 1, Read the words!' }))
    // Free stage floats Tense over the edge and works there.
    await user.click(screen.getByRole('button', { name: 'Free stage' }))
    expect(screen.getByRole('radiogroup', { name: 'Tense' })).toBeInTheDocument()
  }, 60_000)

  it('keeps Silly Theatre compact on a phone held sideways, with Clear beside Go', async () => {
    device('coarse', 'landscape', 'max-height')
    screenOf(null)
    const { user } = openApp('/games/silly-theatre')
    await user.click(await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 }))
    expect(document.querySelector('[data-full]')).not.toBeNull()
    const clearBtn = screen.getByRole('button', { name: 'Clear' })
    const goBtn = screen.getByRole('button', { name: 'Go' })
    expect(clearBtn).toHaveTextContent('')
    expect(goBtn).toHaveTextContent('')
    expect(clearBtn.nextElementSibling).toBe(goBtn)
    await user.click(screen.getByRole('button', { name: 'frog' }))
    await user.click(goBtn)
    expect(screen.getByRole('button', { name: 'Go again' })).toHaveTextContent('')
    // A mixed-hint request with 6 slots turns on the crowded landscape layout for a request.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    fireEvent.click(within(screen.getByRole('listitem', { name: 'How does it go?' })).getByRole('button', { name: 'Open' }), {
      detail: 0,
    })
    await user.click(screen.getByRole('button', { name: 'Level 3, A blue hat' }))
    await user.click(screen.getByRole('button', { name: 'blue' }))
    expect(screen.getByRole('button', { name: 'Blank 1, blue' })).toBeInTheDocument()
    // Free stage with >3 words turns on the crowded landscape layout.
    await user.click(screen.getByRole('button', { name: 'Free stage' }))
    for (const word of ['bear', 'jumps', 'cat', 'sings']) {
      await user.click(screen.getByRole('button', { name: word }))
    }
    expect(screen.getByRole('button', { name: 'Word 4, sings' })).toBeInTheDocument()
  }, 60_000)

  it('has the same on a phone held upright, with only pictures on Clear and Go', async () => {
    device('max-width')
    screenOf(null)
    const { user } = openApp('/games/silly-theatre')
    await screen.findByRole('button', { name: 'Full screen' }, { timeout: 20_000 })
    expect(document.querySelector('[data-full]')).not.toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 }))
    const clearBtn = screen.getByRole('button', { name: 'Clear' })
    const goBtn = screen.getByRole('button', { name: 'Go' })
    expect(clearBtn).toHaveTextContent('')
    expect(goBtn).toHaveTextContent('')
    expect(clearBtn.nextElementSibling).toBe(goBtn)
  }, 60_000)
})
