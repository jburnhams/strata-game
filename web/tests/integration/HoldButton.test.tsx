import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { HoldButton } from '../../src/screens/HoldButton'

afterEach(() => vi.useRealTimers())

describe('a button to hold', () => {
  it('says to hold when it is only tapped, and then is itself again', () => {
    vi.useFakeTimers()
    const held = vi.fn()
    render(<HoldButton onHold={held}>Games</HoldButton>)
    const button = () => screen.getByRole('button')
    fireEvent.pointerDown(button(), { pointerType: 'touch', button: 0 })
    fireEvent.pointerUp(button(), { pointerType: 'touch', button: 0 })
    expect(button()).toHaveAccessibleName('Hold for games')
    act(() => void vi.advanceTimersByTime(3000))
    expect(button()).toHaveAccessibleName('Games')
    expect(held).not.toHaveBeenCalled()
  })

  it('can still be held just before those words go', () => {
    vi.useFakeTimers()
    const held = vi.fn()
    render(<HoldButton onHold={held}>Games</HoldButton>)
    const button = () => screen.getByRole('button')
    fireEvent.pointerDown(button(), { pointerType: 'touch', button: 0 })
    fireEvent.pointerUp(button(), { pointerType: 'touch', button: 0 })
    act(() => void vi.advanceTimersByTime(2400))
    fireEvent.pointerDown(button(), { pointerType: 'touch', button: 0 })
    act(() => void vi.advanceTimersByTime(1100))
    expect(held).toHaveBeenCalledOnce()
  })

  it('lets those words go when the next press is taken away', () => {
    vi.useFakeTimers()
    render(<HoldButton onHold={vi.fn()}>Games</HoldButton>)
    const button = () => screen.getByRole('button')
    fireEvent.pointerDown(button(), { pointerType: 'touch', button: 0 })
    fireEvent.pointerUp(button(), { pointerType: 'touch', button: 0 })
    fireEvent.pointerDown(button(), { pointerType: 'touch', button: 0 })
    fireEvent.pointerCancel(button(), { pointerType: 'touch' })
    act(() => void vi.advanceTimersByTime(3000))
    expect(button()).toHaveAccessibleName('Games')
  })
})
