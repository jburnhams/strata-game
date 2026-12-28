import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { useFullScreen, useImmersive } from '../../src/screens/immersive'
import { fireEvent, render } from '@testing-library/react'
import { act, openApp, screen, within } from '../utils/render'

function Game({ allowed = true }: { allowed?: boolean }) {
  const { full, toggle } = useImmersive(allowed)
  return (
    <button type="button" aria-pressed={full} onClick={toggle}>
      Full screen
    </button>
  )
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
  it('starts on a touch device held sideways, and takes the screen at the first tap', async () => {
    device('coarse', 'landscape')
    const { request } = screenOf(null)
    render(<Game />)
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    expect(request).not.toHaveBeenCalled()
    await userEvent.click(document.body)
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not start with a mouse, upright, or where it is not allowed', () => {
    for (const [yes, allowed] of [
      [['landscape'], true],
      [['coarse'], true],
      [['coarse', 'landscape'], false],
    ] as const) {
      device(...yes)
      const view = render(<Game allowed={allowed} />)
      expect(button()).toHaveAttribute('aria-pressed', 'false')
      view.unmount()
    }
  })

  it('goes on and off with its toggle, keeps the choice, and gives the screen back on leaving', async () => {
    device()
    const user = userEvent.setup()
    const out = screenOf(null)
    const view = render(<Game />)
    await user.click(button())
    expect(out.request).toHaveBeenCalledTimes(1)
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    view.unmount()
    const held = screenOf(document.documentElement)
    const again = render(<Game />)
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    await user.click(button())
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    expect(held.exit).toHaveBeenCalled()
    again.unmount()
  })

  it('follows the device as it is turned, and copes where it can say nothing or refuses', async () => {
    let sideways = false
    const changed = new Set<() => void>()
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return query.includes('coarse') || sideways
      },
      addEventListener: (_: string, listener: () => void) => changed.add(listener),
      removeEventListener: (_: string, listener: () => void) => changed.delete(listener),
    }))
    const view = render(<Game />)
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    act(() => {
      sideways = true
      changed.forEach(listener => listener())
    })
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    view.unmount()
    expect(changed.size).toBe(0)

    vi.stubGlobal('matchMedia', undefined)
    const refuse = vi.fn(() => Promise.reject(new Error('no')))
    screenOf(null)
    Object.assign(document.documentElement, { requestFullscreen: refuse })
    const plain = render(<Game />)
    await userEvent.click(button())
    expect(refuse).toHaveBeenCalled()
    plain.unmount()
    const exit = vi.fn(() => Promise.reject(new Error('no')))
    screenOf(document.documentElement)
    Object.assign(document, { exitFullscreen: exit })
    render(<Game />).unmount()
    expect(exit).toHaveBeenCalled()
  })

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
    for (let i = 0; i < 5; i += 1) await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(screen.getByRole('group', { name: 'Which door?' })).toBeInTheDocument()
    // So do the endings to choose from.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: 'Level 8, What will happen?' }))
    expect(within(screen.getByRole('group', { name: 'What will happen?' })).getByRole('button', { name: 'Splash!' })).toBeInTheDocument()
    // And the cards for a gap in the plan.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    await user.click(screen.getByRole('button', { name: 'Level 5, One card is missing' }))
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
    const Whole = () => {
      const { on, can, toggle } = useFullScreen(true)
      return can ? (
        <button type="button" aria-pressed={on} onClick={toggle}>
          Full screen
        </button>
      ) : null
    }
    let held: Element | null = null
    const { request, exit } = screenOf(null)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => held })
    const turned = (to: Element | null) =>
      act(() => {
        held = to
        document.dispatchEvent(new Event('fullscreenchange'))
      })
    device()
    const view = render(<Whole />)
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

    // Turned down before, a touch device held sideways does not ask again. Otherwise the first tap does.
    device('coarse', 'landscape')
    const down = render(<Whole />)
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(1)
    down.unmount()
    localStorage.clear()
    const first = render(<Whole />)
    await userEvent.click(document.body)
    expect(request).toHaveBeenCalledTimes(2)
    first.unmount()

    // An iPhone has no such thing, so there is no button for it.
    Reflect.deleteProperty(document.documentElement, 'requestFullscreen')
    render(<Whole />)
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

  it('stays off when it is turned off while the browser is still answering, and where storage is blocked', async () => {
    device('coarse', 'landscape')
    let answer!: () => void
    let held: Element | null = null
    const { exit } = screenOf(null)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => held })
    Object.assign(document.documentElement, { requestFullscreen: () => new Promise<void>(resolve => (answer = resolve)) })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const user = userEvent.setup()
    render(<Game />)
    await user.click(button()) // the finger lifts, which asks, and then the click turns it off
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    held = document.documentElement
    await act(() => Promise.resolve(answer()))
    expect(exit).toHaveBeenCalled()
    // Already full: there is nothing to ask for.
    await user.click(button())
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    vi.restoreAllMocks()
  })

  it('gives Silly Theatre the window, with its controls floating, and back again', async () => {
    device('coarse', 'landscape')
    screenOf(null)
    const { user } = openApp('/games/silly-theatre')
    const toggle = await screen.findByRole('button', { name: 'Full screen' }, { timeout: 20_000 })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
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
    expect(screen.getByRole('button', { name: 'Again' })).toBeEnabled()
    expect(screen.getByRole('status')).not.toHaveTextContent('Let the frog jump!')
    // Reading level in full screen hides the hover-to-hear helper line.
    await user.click(screen.getByRole('button', { name: 'Chapters' }))
    fireEvent.click(within(screen.getByRole('listitem', { name: 'Read all about it' })).getByRole('button', { name: 'Open' }), {
      detail: 0,
    })
    await user.click(screen.getByRole('button', { name: 'Level 1, Read the words!' }))
    expect(screen.queryByText('Hover or tap any word to hear it.')).not.toBeInTheDocument()
    // Free stage floats Tense over the edge and works in full screen.
    await user.click(screen.getByRole('button', { name: 'Free stage' }))
    expect(screen.getByRole('radiogroup', { name: 'Tense' })).toBeInTheDocument()
    await user.click(toggle)
    expect(document.querySelector('[data-full]')).toBeNull()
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

  it('starts Silly Theatre windowed on a phone held upright and toggles full screen', async () => {
    device('max-width')
    screenOf(null)
    const { user } = openApp('/games/silly-theatre')
    const toggle = await screen.findByRole('button', { name: 'Full screen' }, { timeout: 20_000 })
    expect(document.querySelector('[data-full]')).toBeNull()
    await user.click(await screen.findByRole('button', { name: 'Let’s go!' }, { timeout: 20_000 }))
    const clearBtn = screen.getByRole('button', { name: 'Clear' })
    const goBtn = screen.getByRole('button', { name: 'Go' })
    expect(clearBtn).toHaveTextContent('')
    expect(goBtn).toHaveTextContent('')
    expect(clearBtn.nextElementSibling).toBe(goBtn)
    await user.click(toggle)
    expect(document.querySelector('[data-full]')).not.toBeNull()
    await user.click(toggle)
    expect(document.querySelector('[data-full]')).toBeNull()
  }, 60_000)
})
