import type { App } from '@ignifx/core'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { unhurried } from '../../src/engine/pace'

afterEach(() => vi.unstubAllGlobals())

/** An engine whose loop is run by hand: what it drew, and the pictures it asked the screen for. */
function engine() {
  const asked: ((now: number) => void)[] = []
  vi.stubGlobal('requestAnimationFrame', (draw: (now: number) => void) => asked.push(draw))
  const drawn: number[] = []
  const loop: { _renderFn: ((now: number) => void) | null; _animFrameId: number } = { _renderFn: null, _animFrameId: 0 }
  const start = () => {
    const draw = (now: number) => {
      drawn.push(now)
      loop._animFrameId = requestAnimationFrame(loop._renderFn!)
    }
    loop._renderFn = draw
    asked.push(draw)
  }
  return { app: { lite: { engine: loop } } as unknown as App, asked, drawn, loop, start }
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
    const { app, loop } = engine()
    unhurried(app)()
    expect(loop._renderFn).toBeNull()
    expect(unhurried({ lite: { engine: null } } as unknown as App)).not.toThrow()
  })
})
