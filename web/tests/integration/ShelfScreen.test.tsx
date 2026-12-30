import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { addProfileFails, mock, profilesEmpty, profilesError, removeProfileFails, scoresEmpty } from '../../src/mocks/handlers'
import { openApp, screen, waitFor } from '../utils/render'
import { fireEvent } from '@testing-library/react'
import { server } from '../utils/server'

afterEach(() => {
  vi.useRealTimers()
})

describe('ShelfScreen', () => {
  it('shows games, switches players, adds a player, and shows scores', async () => {
    const { user, router } = openApp('/')
    expect(await screen.findByRole('heading', { level: 3, name: 'Post Island' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 4, name: 'Physics Playground 3D' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Drawer & Desk' })).toBeInTheDocument()
    expect(await screen.findByText('Playing as Fox.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Otter Switch to player' }))
    expect(router.state.location.search).toBe('?player=2')
    expect(await screen.findByText('Playing as Otter.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add player' }))
    expect(screen.getByRole('textbox', { name: 'Nickname' })).toBeInvalid()
    await user.type(screen.getByRole('textbox', { name: 'Nickname' }), 'Owl')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Avatar' }), 'owl')
    await user.click(screen.getByRole('button', { name: 'Add player' }))
    expect(await screen.findByText('Added', { selector: '[role=status]' })).toBeInTheDocument()
    expect(mock.profiles.some(p => p.name === 'Owl')).toBe(true)
  })

  it('says how far the player has got in a game with levels', async () => {
    mock.progress = [{ game_slug: 'post-island', level: 3, levels: 12, name: 'Mind the pond', runs: 2, last_score: 0.9 }]
    openApp('/')
    expect(await screen.findByText('Fox is at level 3 of 12: Mind the pond')).toBeInTheDocument()
  })

  it('shows the cover picture where a game has no card', async () => {
    openApp('/')
    const card = (await screen.findByRole('link', { name: 'Play Post Island' })).closest('li')!
    fireEvent.error(card.querySelector('img')!)
    expect(card.querySelector('img')!.getAttribute('src')).toContain('/api/etch/v1/pictures/robot')
  })

  it('removes a player with undo and restores on failure', async () => {
    const first = openApp('/')
    await first.user.click(await first.findByRole('button', { name: 'Remove Fox' }))
    expect(await first.findByText('Removed player “Fox”.')).toBeInTheDocument()
    await first.user.click(first.getByRole('button', { name: 'Undo' }))
    expect(await first.findByRole('button', { name: 'Remove Fox' })).toBeInTheDocument()
    first.unmount()

    server.use(removeProfileFails)
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fail = openApp('/', { user: { advanceTimers: vi.advanceTimersByTime } })
    await fail.user.click(await fail.findByRole('button', { name: 'Remove Fox' }))
    await vi.advanceTimersByTimeAsync(8000)
    expect(await fail.findByText(/is back: removing the player did not go through\./)).toBeInTheDocument()
  })

  it('shows add failure, empty and error states', async () => {
    server.use(addProfileFails)
    const addFail = openApp('/')
    await addFail.user.type(await addFail.findByRole('textbox', { name: 'Nickname' }), 'Bear')
    await addFail.user.click(addFail.getByRole('button', { name: 'Add player' }))
    await waitFor(() => expect(addFail.getByText(/Nothing was saved\./)).toBeInTheDocument())
    addFail.unmount()

    server.use(profilesEmpty, scoresEmpty)
    const empty = openApp('/')
    expect(await empty.findByText('No players yet')).toBeInTheDocument()
    expect(await empty.findByText('No scores yet')).toBeInTheDocument()
    empty.unmount()

    server.use(profilesError)
    openApp('/?player=2')
    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not answer (503)')
    expect(screen.getByRole('button', { name: 'Play Post Island' })).toBeDisabled()
  })
})
