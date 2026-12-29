import { createNullEngine, startEngine } from '@babylonjs/lite'
import type { App } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { unhurried } from '../../src/engine/pace'

afterEach(() => vi.unstubAllGlobals())

/** The engine's own loop, with nothing to draw and a screen run by hand: the pictures it drew, and those it asked the screen for.
 * It is the real one so that an update which changes how it loops, on which the pace depends, fails here. */
function engine() {
  const asked: ((now: number) => void)[] = []
  vi.stubGlobal('requestAnimationFrame', (draw: (now: number) => void) => asked.push(draw))
  const lite = createNullEngine()
  const drawn: number[] = []
  Object.assign(lite, { canvas: {}, _flushGpuRetirements: () => drawn.push(1) }) // the last thing it does for each picture
  return { app: { lite: { engine: lite } } as unknown as App, asked, drawn, start: () => void startEngine(lite) }
}

/** Runs the screen at this many pictures a second for half a second, and says how many were drawn. */
function run({ asked, drawn }: ReturnType<typeof engine>, calm: () => void, rate: number) {
  const before = drawn.length
  for (let i = 0; i < rate / 2; i += 1) {
    calm()
    asked.shift()!((i * 1000) / rate)
  }
  return drawn.length - before
}

describe('the pace', () => {
  it('leaves out every other picture on a fast screen, and none on others', () => {
    for (const [rate, drawn] of [
      [120, 30],
      [90, 45],
      [60, 30],
    ] as const) {
      const it_ = engine()
      it_.start()
      expect(run(it_, unhurried(it_.app), rate)).toBeLessThanOrEqual(drawn + 1)
      expect(it_.drawn.length).toBeGreaterThanOrEqual(drawn)
    }
  })

  it('holds when the engine is started again', () => {
    const it_ = engine()
    it_.start()
    const calm = unhurried(it_.app)
    run(it_, calm, 120)
    it_.asked.length = 0
    it_.start()
    expect(run(it_, calm, 120)).toBeLessThanOrEqual(31)
  })

  it('changes nothing where there is no loop', () => {
    const { app, asked } = engine()
    unhurried(app)()
    expect(asked).toEqual([])
    expect(unhurried({ lite: { engine: null } } as unknown as App)).not.toThrow()
  })

  it('keeps to a chosen rate', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{"fps":30}' })
    for (const rate of [60, 120, 144]) {
      const it_ = engine()
      it_.start()
      const drawn = run(it_, unhurried(it_.app), rate)
      expect(drawn).toBeGreaterThanOrEqual(14)
      expect(drawn).toBeLessThanOrEqual(17) // the engine draws one or two itself before it is held
    }
  })

  it('holds nothing back where only a chosen rate should', () => {
    const it_ = engine()
    it_.start()
    expect(run(it_, unhurried(it_.app, undefined, 0), 120)).toBeGreaterThanOrEqual(60)
  })
})
