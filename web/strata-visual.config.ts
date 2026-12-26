import { defineVisualConfig } from 'strata-react/visual'
import { handlers } from './src/mocks/handlers'

export default defineVisualConfig({
  time: '2026-12-20T12:00:00Z',
  storybook: 'storybook-static',
  app: {
    dir: 'dist-visual',
    handlers,
    viewports: ['wide', 'phone'],
    routes: [
      { name: 'shelf', path: '/' },
      { name: 'play-missing', path: '/games/missing' },
      { name: 'system', path: '/system' },
      { name: 'settings', path: '/settings', states: { general: [], appearance: { path: '/settings?tab=appearance' } } },
    ],
  },
})
