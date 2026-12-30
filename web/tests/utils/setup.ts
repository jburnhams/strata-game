import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vite-plus/test'
import '@testing-library/jest-dom/vitest'
import { installLayoutShims } from 'strata-react/testing'
import { resetEtchFetch } from '../../src/api'
import { unlisted } from '../../src/speech/unlisted'
import { resetMock, server } from './server'

// jsdom does no layout and has no ResizeObserver: Strata's shims give measuring components (tables,
// virtual lists) a box to render into, and a working localStorage where Node 25+ hides jsdom's. Real layout is checked by the visual suite in Chromium.
installLayoutShims()
Element.prototype.scrollIntoView = () => undefined

// jsdom plays no sound and draws no canvas, and says so on every call. Stand in for what it lacks, as a browser that may
// not start sound does; a test that needs more puts its own in with `vi.spyOn`.
if (typeof HTMLMediaElement !== 'undefined') {
  HTMLMediaElement.prototype.play = () => Promise.resolve()
  HTMLMediaElement.prototype.pause = () => undefined
  HTMLCanvasElement.prototype.getContext = () => null
}

// A warning or an error in the console fails the test that made it. A test that means to cause one watches the console
// itself (`vi.spyOn`), which takes its place here, and says what it expects.
const complaints: string[] = []
// Anything else jsdom has not got it writes past the console, so that is listened for too.
const jsdom = (globalThis as { jsdom?: { virtualConsole: { on: (event: 'jsdomError', heard: (error: Error) => void) => void } } }).jsdom
jsdom?.virtualConsole.on('jsdomError', error => complaints.push(`jsdom: ${error.message}`))
beforeEach(() => {
  for (const level of ['warn', 'error'] as const)
    vi.spyOn(console, level).mockImplementation((...said: unknown[]) => void complaints.push(`${level}: ${said.map(String).join(' ')}`))
})

// An endpoint without a handler fails the test, so a screen cannot quietly depend on a real server.
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetMock()
  resetEtchFetch()
  document.documentElement.classList.remove('dark')
  // Every line a game said here has its clip: one that has not is added to the game's `lines`.
  const missed = [...unlisted]
  unlisted.clear()
  expect(missed).toEqual([])
  expect(complaints.splice(0)).toEqual([])
})
afterAll(() => server.close())
