import { vi } from 'vite-plus/test'

/** Gives the page an AudioContext that makes no sound and counts what was started. */
export function fakeAudio() {
  let started = 0
  class Context {
    destination = {}
    resume = vi.fn(() => Promise.resolve())
    close = vi.fn(() => Promise.resolve())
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
