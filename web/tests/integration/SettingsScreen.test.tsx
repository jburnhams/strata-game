import { describe, expect, it } from 'vite-plus/test'
import { mock, saveSettingsFails, settingsError } from '../../src/mocks/handlers'
import { openApp, screen } from '../utils/render'
import { server } from '../utils/server'

describe('SettingsScreen', () => {
  it('loads and saves Etch settings, validates empty fields, and switches to Appearance', async () => {
    const { user } = openApp('/settings')
    const urlInput = await screen.findByRole('textbox', { name: 'Etch server URL' })
    const lookInput = screen.getByRole('textbox', { name: 'Default look' })
    await user.clear(urlInput)
    await user.clear(lookInput)
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(urlInput).toBeInvalid()
    expect(lookInput).toBeInvalid()

    await user.type(urlInput, 'http://127.0.0.1:9999')
    await user.type(lookInput, 'noto')
    await user.click(screen.getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Saved', { selector: '[role=status]' })).toBeInTheDocument()
    expect(mock.settings).toEqual({ etch_url: 'http://127.0.0.1:9999', default_look: 'noto' })

    await user.click(screen.getByRole('tab', { name: 'Appearance' }))
    expect(await screen.findByText('Kept in this browser only.')).toBeInTheDocument()
  })

  it('shows save and load failures', async () => {
    server.use(saveSettingsFails)
    const fail = openApp('/settings')
    await fail.findByRole('textbox', { name: 'Etch server URL' })
    await fail.user.click(fail.getByRole('button', { name: 'Save settings' }))
    expect(await fail.findByText(/The settings were not changed\./)).toBeInTheDocument()
    fail.unmount()

    server.use(settingsError)
    openApp('/settings')
    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not answer (503)')
  })
})
