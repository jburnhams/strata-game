// Which puzzle comes next: everything from where someone went back to, and only what is left for someone catching up.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { Round } from '../../src/runs'
import { REST } from '../../src/runs/Round'

/** `x` is done already. */
const turns = (marks: string) => marks.split('').map((mark, at) => ({ puzzle: { id: `${at + 1}` }, tries: 0, done: mark === 'x' }))

const open = (marks: string, from?: string) => {
  const onEnd = vi.fn<() => void>()
  render(
    <Round
      turns={turns(marks)}
      from={from}
      doneWord="done"
      onEnd={onEnd}
      draw={(puzzle, _number, onTry) => <button onClick={() => onTry(true)}>Solve {puzzle.id}</button>}
    />,
  )
  return onEnd
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
/** Solves one, and waits out the moment before the next. */
const solve = (id: string) => {
  press(`Solve ${id}`)
  act(() => void vi.advanceTimersByTime(REST))
}
const on = (id: string) => expect(screen.getByRole('button', { name: `Solve ${id}` })).toBeInTheDocument()

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

it('plays on through what is done from the one asked for', () => {
  open('.x.', '1')
  solve('1')
  on('2')
})

it('plays on through what is done after Back', () => {
  open('x..') // opens on 2
  press('Back')
  solve('1')
  on('2')
  solve('2')
  on('3')
})

it('passes over what is done once it has come round to what was left', () => {
  const onEnd = open('.x..', '4')
  solve('4')
  on('1')
  solve('1')
  on('3')
  solve('3')
  expect(onEnd).toHaveBeenCalledOnce()
})
