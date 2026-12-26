import { describe, expect, it } from 'vite-plus/test'
import { openApp, screen } from '../utils/render'

describe('App', () => {
  it('renders the Games shelf', async () => {
    const { router } = openApp('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('handles unknown routes', async () => {
    openApp('/does-not-exist')
    expect(await screen.findByRole('heading', { level: 1, name: 'No such page' })).toBeInTheDocument()
  })
})
