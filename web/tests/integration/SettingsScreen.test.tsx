import { describe, expect, it } from 'vite-plus/test'
import { mock, saveSettingsFails, settingsError } from '../../src/mocks/handlers'
import { openApp, screen } from '../utils/render'
import { server } from '../utils/server'

describe('SettingsScreen', () => {
  it('loads and saves default look, validates empty field, and switches to Appearance', async () => {
    const { user } = openApp('/settings')
    const lookInput = await screen.findByRole('textbox', { name: 'Default look' })
    await user.clear(lookInput)
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(lookInput).toBeInvalid()

    await user.type(lookInput, 'noto')
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Saved', { selector: '[role=status]' })).toBeInTheDocument()
    expect(mock.settings).toEqual({ default_look: 'noto' })
    expect(screen.getByText(/GAME_ETCH_URL/)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Appearance' }))
    expect(await screen.findByText('Kept in this browser only.')).toBeInTheDocument()
  })

  it('shows save and load failures', async () => {
    server.use(saveSettingsFails)
    const fail = openApp('/settings')
    await fail.findByRole('textbox', { name: 'Default look' })
    await fail.user.click(fail.getByRole('button', { name: 'Save settings' }))
    expect(await fail.findByText(/The settings were not changed\./)).toBeInTheDocument()
    fail.unmount()

    server.use(settingsError)
    openApp('/settings')
    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not answer (503)')
  })
})
