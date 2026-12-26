import { vi } from 'vite-plus/test'

/** Gives the page an AudioContext that makes no sound and counts what was started. */
export function fakeAudio() {
  let started = 0
  class Context {
    destination = {}
    // Both can be refused by a browser, which must never reach the game.
    resume = vi.fn(() => Promise.reject(new Error('not allowed yet')))
    close = vi.fn(() => Promise.reject(new Error('already closed')))
    decodeAudioData = vi.fn(() => Promise.resolve({}))
    createBufferSource = () => ({ buffer: null, connect: () => undefined, start: () => (started += 1) })
    constructor() {
      contexts.push(this)
    }
  }
  const contexts: Context[] = []
  vi.stubGlobal('AudioContext', Context)
  return { contexts, started: () => started }
}
