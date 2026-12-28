import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, expect } from 'vite-plus/test'
import '@testing-library/jest-dom/vitest'
import { installLayoutShims } from 'strata-react/testing'
import { unlisted } from '../../src/speech/unlisted'
import { resetMock, server } from './server'

// jsdom does no layout and has no ResizeObserver: Strata's shims give measuring components (tables,
// virtual lists) a box to render into, and a working localStorage where Node 25+ hides jsdom's. Real layout is checked by the visual suite in Chromium.
installLayoutShims()
Element.prototype.scrollIntoView = () => undefined

// An endpoint without a handler fails the test, so a screen cannot quietly depend on a real server.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetMock()
  document.documentElement.classList.remove('dark')
  // Every line a game said here has its clip: one that has not is added to the game's `lines`.
  const missed = [...unlisted]
  unlisted.clear()
  expect(missed).toEqual([])
})
afterAll(() => server.close())
