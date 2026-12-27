import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { lowSpec, rendering } from '../../src/engine/quality'

const device = (hints: object) => vi.stubGlobal('navigator', { hardwareConcurrency: 8, ...hints })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('quality', () => {
  it('draws in full on a capable device, at no more than two pixels for each CSS pixel', () => {
    device({})
    expect(rendering({ shadows: true })).toEqual({ features: { shadows: true }, maxDevicePixelRatio: 2, msaaSamples: 4 })
  })

  it('draws plainly on a weak device or a slow or metered connection', () => {
    for (const hints of [
      { deviceMemory: 2 },
      { hardwareConcurrency: 4 },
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
})
