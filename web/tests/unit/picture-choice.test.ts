import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { choosePicture, pictureChoice } from '../../src/engine/picture-choice'
import { rendering } from '../../src/engine/quality'

const store = () => {
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
  return kept
}

afterEach(() => vi.unstubAllGlobals())

describe('the picture choice', () => {
  it('is left to the game until chosen, and ignores what it does not know', () => {
    const kept = store()
    expect(pictureChoice()).toEqual({ height: 0, fps: 0 })
    choosePicture({ height: 1080, fps: 30 })
    expect(pictureChoice()).toEqual({ height: 1080, fps: 30 })
    kept.set('strata-game.picture', '{"height":5,"fps":"x"}')
    expect(pictureChoice()).toEqual({ height: 0, fps: 0 })
    kept.set('strata-game.picture', 'null')
    expect(pictureChoice()).toEqual({ height: 0, fps: 0 })
  })

  it('copes with blocked storage', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    expect(() => choosePicture({ height: 720, fps: 0 })).not.toThrow()
    expect(pictureChoice()).toEqual({ height: 0, fps: 0 })
  })

  it('draws no taller than chosen at full screen, however small the window is now', () => {
    store()
    const asIs = rendering({ shadows: true }).maxDevicePixelRatio
    choosePicture({ height: 1080, fps: 0 })
    vi.stubGlobal('screen', { width: 3840, height: 2160 })
    vi.stubGlobal('innerHeight', 540)
    expect(rendering({ shadows: true }).maxDevicePixelRatio).toBe(0.5)
    vi.stubGlobal('screen', { width: 900, height: 500 })
    vi.stubGlobal('innerHeight', 500)
    expect(rendering({ shadows: true }).maxDevicePixelRatio).toBe(asIs)
  })
})
