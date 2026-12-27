import { describe, expect, it, vi } from 'vite-plus/test'
import { createActs } from '../../src/engine/acts'
import { blurred } from '../../src/engine/blur'

describe('a blurred picture', () => {
  const picture = (width: number, height: number, at: (x: number, y: number) => number) =>
    Uint8Array.from({ length: width * height * 4 }, (_, n) => at(Math.floor(n / 4) % width, Math.floor(n / 4 / width)))

  it('leaves one colour as it is, right to the edges', () => {
    const flat = blurred(
      picture(9, 7, () => 90),
      9,
      7,
      2,
      0.5,
    )
    expect(new Set(flat.filter((_, n) => n % 4 !== 3))).toEqual(new Set([90]))
    expect(flat[3]).toBe(128)
  })

  it('spreads a bright dot the same each way', () => {
    const dot = blurred(
      picture(15, 15, (x, y) => (x === 7 && y === 7 ? 255 : 0)),
      15,
      15,
      2,
    )
    const at = (x: number, y: number) => dot[(y * 15 + x) * 4]!
    expect(at(7, 7)).toBeLessThan(200)
    expect(at(7, 7)).toBeGreaterThan(at(9, 7))
    expect([at(5, 7), at(7, 5), at(7, 9)]).toEqual([at(9, 7), at(9, 7), at(9, 7)])
    expect(at(0, 0)).toBe(0)
  })
})

describe('acts', () => {
  const act = (name: string, did: string[]) => ({
    seconds: 1,
    start: () => did.push(`${name} starts`),
    step: vi.fn(),
    end: () => did.push(`${name} ends`),
  })

  it('come one after another, then what is to be done after them', () => {
    const [did, acts] = [[] as string[], createActs()]
    acts.step(1) // with nothing on
    expect(acts.busy()).toBe(false)
    const first = act('one', did)
    acts.play([first, act('two', did)], () => did.push('then'))
    acts.step(0.5)
    expect(first.step).toHaveBeenLastCalledWith(0.5, 0.5)
    acts.step(0.6)
    expect(did).toEqual(['one starts', 'one ends', 'two starts'])
    acts.step(1)
    acts.step(0.1)
    expect(did.slice(3)).toEqual(['two ends', 'then'])
    expect(acts.busy()).toBe(false)
  })

  it('end as if they had been watched when they are skipped, and come to nothing when they are cut', () => {
    const [did, acts] = [[] as string[], createActs()]
    const all = ['one starts', 'one ends', 'two starts', 'two ends']
    acts.play([act('one', did), act('two', did)], () => did.push('then'))
    acts.skip()
    expect(did).toEqual([...all, 'then'])
    did.length = 0
    acts.play([act('one', did), act('two', did)], () => did.push('then'))
    acts.cut()
    expect(did).toEqual(all)
  })

  it('leave alone what the end of one begins', () => {
    const [did, acts] = [[] as string[], createActs()]
    acts.play([{ seconds: 0.1, end: () => acts.play([act('new', did)], () => undefined) }, act('old', did)], () => undefined)
    acts.step(0.2)
    expect(did).toEqual(['new starts'])
  })
})
