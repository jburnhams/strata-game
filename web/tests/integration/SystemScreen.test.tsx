import { describe, expect, it } from 'vite-plus/test'
import { systemError, systemNearlyFullHandler, systemUnread } from '../../src/mocks/handlers'
import { openApp, screen } from '../utils/render'
import { server } from '../utils/server'

describe('SystemScreen', () => {
  it('shows app counts, disk usage and links', async () => {
    openApp('/system')
    expect(await screen.findByText('Players')).toBeInTheDocument()
    expect(screen.getByText('Scores kept')).toBeInTheDocument()
    expect(screen.getByText('Save entries')).toBeInTheDocument()
  })

  it('handles nearly full, unread disk and server errors', async () => {
    server.use(systemNearlyFullHandler)
    const full = openApp('/system')
    expect(await full.findByText(/Free space before scores stop saving\./)).toBeInTheDocument()
    full.unmount()

    server.use(systemUnread)
    const unread = openApp('/system')
    expect(await unread.findByText('Everything is running. The data disk could not be read.')).toBeInTheDocument()
    unread.unmount()

    server.use(systemError)
    openApp('/system')
    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not answer (503)')
  })
})
