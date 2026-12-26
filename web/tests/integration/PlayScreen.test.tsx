import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import * as registry from '../../src/games/registry'
import { mock, saveScoreFails, settingsError } from '../../src/mocks/handlers'
import { openApp } from '../utils/render'
import { server } from '../utils/server'

function stubGame(): registry.GameDefinition {
  const StubView = (props: registry.GameComponentProps) => (
    <div>
      <p data-testid="default-look">{props.defaultLook ?? 'none'}</p>
      <p data-testid="mode">{props.initialMode ?? ''}</p>
      <p data-testid="pack">{props.initialPack ?? ''}</p>
      <button
        type="button"
        onClick={() => props.onFinishRun?.({ mode: 'trial', pack: 'blocks', score: 42, highestTier: 3, durationS: 12 })}
      >
        Finish run
      </button>
      <button type="button" onClick={props.onExit}>
        Exit
      </button>
    </div>
  )
  return {
    slug: 'stub-game',
    title: 'Stub Game',
    summary: 'Minimal stub for PlayScreen host tests.',
    coverName: 'robot',
    modes: [{ id: 'trial', title: 'Trial' }],
    packs: [{ id: 'blocks', title: 'Blocks' }],
    launchActions: [{ label: 'Play Stub', mode: 'trial', pack: 'blocks' }],
    load: () => Promise.resolve({ default: StubView }),
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('PlayScreen', () => {
  it('shows missing game notice for unknown slug', async () => {
    openApp('/games/unknown')
    expect(await screen.findByText('No such game')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to games' })).toHaveAttribute('href', '/')
  })

  it('loads the real registered Post Island game and falls back cleanly on settings error', async () => {
    server.use(settingsError)
    const { router } = openApp('/games/post-island?player=abc')

    expect(await screen.findByRole('heading', { level: 1, name: 'Post Island' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Games' }), { detail: 0 })
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(router.state.location.search).toBe('')
  })

  it('submits scores for a player and preserves player on exit', async () => {
    vi.spyOn(registry, 'findGame').mockReturnValue(stubGame())
    const user = userEvent.setup()
    const beforeScores = mock.scores.length
    const { router } = openApp('/games/stub-game?player=1&mode=trial&pack=blocks')

    expect(await screen.findByTestId('default-look')).toHaveTextContent('child-vivid')
    expect(screen.getByTestId('mode')).toHaveTextContent('trial')
    expect(screen.getByTestId('pack')).toHaveTextContent('blocks')

    await user.click(screen.getByRole('button', { name: 'Finish run' }))
    await waitFor(() => expect(mock.scores.length).toBe(beforeScores + 1))
    expect(mock.scores[0]?.score).toBe(42)

    await user.click(screen.getByRole('button', { name: 'Exit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(router.state.location.search).toBe('?player=1')
  })

  it('retains a failed score submission for retry and allows dismissal', async () => {
    vi.spyOn(registry, 'findGame').mockReturnValue(stubGame())
    server.use(saveScoreFails)
    const user = userEvent.setup()
    const beforeScores = mock.scores.length
    openApp('/games/stub-game?player=2&mode=trial&pack=blocks')

    await user.click(await screen.findByRole('button', { name: 'Finish run' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Score not saved.')
    expect(mock.scores.length).toBe(beforeScores)

    server.resetHandlers()
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(mock.scores.length).toBe(beforeScores + 1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    server.use(saveScoreFails)
    await user.click(screen.getByRole('button', { name: 'Finish run' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('skips posting scores for guest play and exits to shelf root', async () => {
    vi.spyOn(registry, 'findGame').mockReturnValue(stubGame())
    const beforeScores = mock.scores.length
    const { router } = openApp('/games/stub-game')

    fireEvent.click(await screen.findByRole('button', { name: 'Finish run' }))
    await Promise.resolve()
    expect(mock.scores.length).toBe(beforeScores)

    fireEvent.click(screen.getByRole('button', { name: 'Exit' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(router.state.location.search).toBe('')
  })
})
