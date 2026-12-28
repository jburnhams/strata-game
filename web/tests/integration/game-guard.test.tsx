import { createApp, createManualClock, Script, type ScriptCallbacks } from '@ignifx/core'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { renderRoutes, renderWithStrata } from 'strata-react/testing'
import { failed, forget, onTrouble, reportTrouble, watchApp } from '../../src/engine/trouble'
import { GameGuard } from '../../src/screens/GameGuard'

afterEach(() => vi.restoreAllMocks())

describe('GameGuard', () => {
  it('offers to start again when a running game throws, and can be told to carry on', async () => {
    const user = userEvent.setup()
    const opened = vi.fn()
    function Game() {
      useEffect(opened, [])
      return <p>playing</p>
    }
    renderWithStrata(
      <GameGuard home="/">
        <Game />
      </GameGuard>,
    )
    expect(screen.queryByRole('status')).toBeNull()
    act(() => reportTrouble())
    await user.click(screen.getByRole('button', { name: 'Carry on' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(opened).toHaveBeenCalledOnce()
    act(() => void window.dispatchEvent(new ErrorEvent('error')))
    await user.click(screen.getByRole('button', { name: 'Start again' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(opened).toHaveBeenCalledTimes(2)
  })

  it('stands in for a game that cannot be drawn, draws it afresh when asked, and leads back to the games', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const user = userEvent.setup()
    let broken = true
    function Game() {
      if (broken) throw new Error('broken')
      return <p>playing</p>
    }
    const { router } = renderRoutes(
      [
        {
          path: '/play',
          element: (
            <GameGuard home="/?player=2">
              <Game />
            </GameGuard>
          ),
        },
        { path: '/', element: <p>games</p> },
      ],
      { route: '/play' },
    )
    expect(screen.getByRole('alert')).toHaveTextContent('This game stopped')
    broken = false
    await user.click(screen.getByRole('button', { name: 'Start again' }))
    expect(screen.getByText('playing')).toBeInTheDocument()
    broken = true
    act(() => reportTrouble())
    await user.click(screen.getByRole('button', { name: 'Start again' }))
    await user.click(screen.getByRole('button', { name: 'Back to games' }))
    expect(router.state.location.search).toBe('?player=2')
  })

  it('hears what the engine catches in a game’s own step', async () => {
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    class Broken extends Script.define({}) implements ScriptCallbacks {
      static typeId = 'test/Broken'
      update(): void {
        throw new Error('a step')
      }
    }
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    app.registerComponents([Broken])
    watchApp(app)
    renderWithStrata(
      <GameGuard home="/">
        <p>playing</p>
      </GameGuard>,
    )
    app.world.createEntity('it').addComponent(Broken)
    await app.start()
    act(() => app.step(1 / 60))
    expect(screen.getByRole('status')).toHaveTextContent('Something went wrong.')
    expect(logged).toHaveBeenCalled()
    app.dispose()
  })
})

describe('failed', () => {
  it('logs and reports each different failure once, until the game starts afresh', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const heard = vi.fn()
    const stop = onTrouble(heard)
    forget()
    for (let picture = 0; picture < 60; picture += 1) failed(new Error('every picture'))
    failed('something else')
    expect(logged).toHaveBeenCalledTimes(2)
    expect(heard).toHaveBeenCalledTimes(2)
    forget()
    failed(new Error('every picture'))
    expect(logged).toHaveBeenCalledTimes(3)
    stop()
  })
})
