import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChapterSplash } from '../../src/chapters'
import { opening } from '../../src/chapters/words'
import { REST, Round } from '../../src/runs/Round'

const chapter = { id: 'one', title: 'First things', hint: 'Press the button.' }
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('a chapter’s title screen', () => {
  const show = () => {
    const onGo = vi.fn()
    render(
      <ChapterSplash chapter={chapter} at={0} muted wide={false} onGo={onGo}>
        <p>picture</p>
        <button type="button">Again</button>
      </ChapterSplash>,
    )
    return onGo
  }
  const heard = () => wait(opening(chapter, 0).length * 70)

  it('counts three, two, one once it has been read, and goes on', async () => {
    const onGo = show()
    const go = screen.getByRole('button', { name: 'Let’s go!' })
    await heard()
    for (const left of ['3', '2', '1']) {
      expect(go).toHaveTextContent(`Let’s go!${left}`)
      await wait(1000)
    }
    expect(onGo).toHaveBeenCalledOnce()
    await wait(10_000)
    expect(onGo).toHaveBeenCalledOnce()
  })

  it('waits for someone who presses something else, but not for a press on the picture', async () => {
    const onGo = show()
    fireEvent.pointerDown(screen.getByText('picture'))
    await heard()
    expect(screen.getByRole('button', { name: 'Let’s go!' })).toHaveTextContent('3')
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Again' }))
    await wait(10_000)
    expect(onGo).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Let’s go!' })).not.toHaveTextContent('3')
  })
})

describe('a finished level', () => {
  const show = () =>
    render(
      <Round
        doneWord="found"
        turns={['a', 'b'].map(id => ({ puzzle: { id }, tries: 0, done: false }))}
        draw={({ id }, _, onTry) => (
          <>
            <p>level {id}</p>
            <button type="button" onClick={() => onTry(true)}>
              Win
            </button>
            <button type="button" disabled>
              Up
            </button>
          </>
        )}
      />,
    )

  it('goes on though the player is still pressing what no longer does anything', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Win' }))
    fireEvent.keyDown(document.body, { key: 'ArrowUp' })
    fireEvent.pointerDown(screen.getByText('level a'))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Up' }))
    await wait(REST)
    expect(screen.getByText('level b')).toBeInTheDocument()
  })

  it('stays for someone who uses a control', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Win' }))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Win' }))
    await wait(REST * 2)
    expect(screen.getByText('level a')).toBeInTheDocument()
  })
})
