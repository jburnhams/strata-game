import { fireEvent, render, renderHook } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { REMIND, type Step, timeFor, Tutorial, useTaught } from '../../src/tutorial'
import { act, screen } from '../utils/render'

const said = vi.hoisted(() => vi.fn())
vi.mock('strata-react', async original => ({
  ...(await original<typeof import('strata-react')>()),
  useSayOnShow: () => {},
  useClips: () => ({ say: said }),
}))

type PageProps = { steps: readonly Step[]; muted?: boolean; onAsk?: (what: string | null) => void; onEnd: () => void }

function Page({ steps, muted = true, onAsk = () => {}, onEnd }: PageProps) {
  const page = useRef<HTMLDivElement>(null)
  return (
    <div ref={page}>
      <div data-teach="board" />
      <div data-teach="button" />
      <Tutorial steps={steps} within={page} muted={muted} onAsk={onAsk} onEnd={onEnd} />
    </div>
  )
}

const pip = () => screen.getByTestId('pip')
const turned = () => (pip().firstElementChild as HTMLElement).style.rotate
const wait = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

/** Where things are, as jsdom lays nothing out. */
let top = 100
beforeEach(() => {
  top = 100
  vi.useFakeTimers()
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(200, top, 400, 100))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('Tutorial', () => {
  it('points at a place in a thing, or to its side, and waits for the player to press what it asks for', () => {
    const [onAsk, onEnd] = [vi.fn(), vi.fn()]
    const steps = (pressed: boolean): Step[] => [
      { say: 'Look here.', at: 'board', spot: () => [0.25, 0.5] },
      { say: 'Press this.', at: 'button', todo: true, over: pressed },
      { say: 'Well done.', at: 'board' },
    ]
    const { rerender } = render(<Page steps={steps(false)} onAsk={onAsk} onEnd={onEnd} />)
    expect(pip().style.translate).toBe('300px 150px')
    expect(onAsk).toHaveBeenLastCalledWith(null)
    wait(timeFor('Look here.'))
    expect(screen.getByRole('status')).toHaveTextContent('Press this.')
    expect(pip().style.translate).toBe('500px 160px')
    expect(pip().querySelector('[data-mood=tap]')).not.toBeNull()
    expect(onAsk).toHaveBeenLastCalledWith('button')
    wait(REMIND * 3)
    expect(screen.getByRole('status')).toHaveTextContent('Press this.')
    rerender(<Page steps={steps(true)} onAsk={onAsk} onEnd={onEnd} />)
    expect(screen.getByRole('status')).toHaveTextContent('Well done.')
    expect(onAsk).toHaveBeenLastCalledWith(null)
    expect(onEnd).not.toHaveBeenCalled()
    wait(timeFor('Well done.'))
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it('says again now and then what to press, unless muted', () => {
    const steps: Step[] = [{ say: 'Press this.', at: 'button', todo: true, over: false }]
    const { rerender } = render(<Page steps={steps} muted={false} onEnd={vi.fn()} />)
    wait(REMIND * 2)
    expect(said.mock.calls).toEqual([['Press this.'], ['Press this.']])
    rerender(<Page steps={steps} onEnd={vi.fn()} />)
    wait(REMIND)
    expect(said).toHaveBeenCalledTimes(2)
  })

  it('follows what it points at, and comes from above near the foot of the screen', () => {
    render(<Page steps={[{ say: 'Hello.', at: 'board', mood: 'wave' }]} onEnd={vi.fn()} />)
    expect(turned()).toBe('0deg')
    top = window.innerHeight - 100
    fireEvent(window, new Event('resize'))
    expect(pip().style.translate).toBe(`500px ${window.innerHeight - 40}px`)
    expect(turned()).toBe('180deg')
  })

  it('comes from the side when what it points at is over the words', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return new DOMRect(200, this.hasAttribute('data-teach') ? 10 : 200, 400, 60)
    })
    render(<Page steps={[{ say: 'Hello.', at: 'board' }]} onEnd={vi.fn()} />)
    expect(turned()).toBe('-90deg')
  })
})

describe('useTaught', () => {
  it('remembers each player for itself', () => {
    const { result } = renderHook(() => useTaught('a-game', 7))
    expect(result.current[0]).toBe(false)
    act(() => result.current[1]())
    expect(result.current[0]).toBe(true)
    expect(renderHook(() => useTaught('a-game', 7)).result.current[0]).toBe(true)
    expect(renderHook(() => useTaught('a-game')).result.current[0]).toBe(false)
  })

  it('follows a change of player', () => {
    const { result, rerender } = renderHook(({ player }) => useTaught('a-game', player), { initialProps: { player: 1 } })
    act(() => result.current[1]())
    rerender({ player: 2 })
    expect(result.current[0]).toBe(false)
    rerender({ player: 1 })
    expect(result.current[0]).toBe(true)
  })

  it('works for one visit where the browser keeps nothing', () => {
    vi.stubGlobal('localStorage', undefined)
    const { result } = renderHook(() => useTaught('a-game'))
    act(() => result.current[1]())
    expect(result.current[0]).toBe(true)
    vi.unstubAllGlobals()
  })
})
