import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { frameWatch, lowSpec, rendering, tooSlow } from '../../src/engine/quality'

const device = (hints: object) => vi.stubGlobal('navigator', { hardwareConcurrency: 8, ...hints })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('quality', () => {
  it('draws in full on a capable device, at no more than two pixels for each CSS pixel', () => {
    device({})
    expect(rendering({ shadows: true })).toEqual({ features: { shadows: true }, maxDevicePixelRatio: 2, msaaSamples: 4 })
    expect(rendering({ shadows: true, postProcessing: true }).maxDevicePixelRatio).toBe(1.5) // the brush is wider than that
  })

  it('draws plainly on a weak device or a slow or metered connection', () => {
    for (const hints of [
      { deviceMemory: 2 },
      { hardwareConcurrency: 2 },
      { connection: { saveData: true } },
      { connection: { effectiveType: '3g' } },
    ]) {
      device(hints)
      expect(rendering({ shadows: true })).toEqual({ features: { shadows: false }, maxDevicePixelRatio: 1.5, msaaSamples: 1 })
    }
  })

  it('does as the address asks', () => {
    device({ hardwareConcurrency: 2 })
    vi.stubGlobal('location', { search: '?quality=high' })
    expect(lowSpec()).toBe(false)
    device({})
    vi.stubGlobal('location', { search: '?quality=low' })
    expect(lowSpec()).toBe(true)
  })

  it('draws in full where the device says nothing about itself', () => {
    vi.stubGlobal('location', undefined)
    vi.stubGlobal('navigator', undefined)
    expect(lowSpec()).toBe(false)
    device({ hardwareConcurrency: 0 })
    expect(lowSpec()).toBe(false)
  })

  it('takes the four cores Safari reports for an iPhone as nothing against it', () => {
    device({ hardwareConcurrency: 4 })
    expect(lowSpec()).toBe(false)
  })

  it('draws plainly once a device has been seen to be slow', () => {
    const kept = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
    })
    device({})
    const run = (dt: number) => {
      const watch = frameWatch()
      for (let i = 0; i < 200; i += 1) watch(dt)
      watch(1) // a pause says nothing
    }
    run(1 / 60)
    expect(lowSpec()).toBe(false)
    run(1 / 20)
    expect(lowSpec()).toBe(true)
    run(1 / 20) // already plain: nothing more to learn
    expect(lowSpec()).toBe(true)
  })

  it('carries on where storage is blocked', () => {
    vi.stubGlobal('sessionStorage', undefined)
    device({})
    tooSlow()
    expect(lowSpec()).toBe(false)
  })
})
