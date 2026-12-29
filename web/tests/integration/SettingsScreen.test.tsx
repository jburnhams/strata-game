import { describe, expect, it } from 'vite-plus/test'
import { pictureChoice } from '../../src/engine/picture-choice'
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

  it('keeps the picture choices in this browser', async () => {
    const first = openApp('/settings?tab=picture')
    const { user } = first
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Most detail' }), '1080')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Most pictures a second' }), '30')
    expect(pictureChoice()).toEqual({ height: 1080, fps: 30 })
    first.unmount()
    openApp('/settings?tab=picture')
    expect(await screen.findByRole('combobox', { name: 'Most detail' })).toHaveValue('1080')
    expect(screen.getByRole('combobox', { name: 'Most pictures a second' })).toHaveValue('30')
    localStorage.clear()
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
