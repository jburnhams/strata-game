import { fireEvent, render, renderHook } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { REACH, type Step, timeFor, Tutorial, useTaught } from '../../src/tutorial'
import { act, screen } from '../utils/render'

function Page({ steps, onEnd }: { steps: readonly Step[]; onEnd: () => void }) {
  const page = useRef<HTMLDivElement>(null)
  return (
    <div ref={page}>
      <div data-teach="board" />
      <div data-teach="button" />
      <Tutorial steps={steps} within={page} muted onEnd={onEnd} />
    </div>
  )
}

const pip = () => screen.getByTestId('pip')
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
  it('points at a place in a thing, or to its side, and presses it on getting there', () => {
    const [press, onEnd] = [vi.fn(), vi.fn()]
    const steps: Step[] = [
      { say: 'Look here.', at: 'board', spot: () => [0.25, 0.5] },
      { say: 'I press this.', at: 'button', act: press },
    ]
    const { unmount } = render(<Page steps={steps} onEnd={onEnd} />)
    expect(pip().style.translate).toBe('300px 150px')
    wait(timeFor('Look here.'))
    expect(screen.getByRole('status')).toHaveTextContent('I press this.')
    expect(pip().style.translate).toBe('500px 160px')
    expect(press).not.toHaveBeenCalled()
    wait(REACH)
    expect(press).toHaveBeenCalledTimes(1)
    expect(pip().querySelector('[data-mood=tap]')).not.toBeNull()
    wait(timeFor('I press this.'))
    expect(onEnd).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('follows what it points at, and comes from above near the foot of the screen', () => {
    render(<Page steps={[{ say: 'Hello.', at: 'board', mood: 'wave' }]} onEnd={vi.fn()} />)
    expect(pip().querySelector('.rotate-180')).toBeNull()
    top = window.innerHeight - 100
    fireEvent(window, new Event('resize'))
    expect(pip().style.translate).toBe(`500px ${window.innerHeight - 40}px`)
    expect(pip().querySelector('.rotate-180')).not.toBeNull()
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
