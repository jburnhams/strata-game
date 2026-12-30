import { describe, expect, it, vi } from 'vite-plus/test'
import { createActs } from '../../src/engine/acts'
import { bent, blurred, graded } from '../../src/engine/blur'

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

describe('a blur wider than the picture', () => {
  it('goes on with the edges', () => {
    expect([...blurred([9, 90, 200, 255], 1, 1, 3)].slice(0, 3)).toEqual([9, 90, 200])
  })
})

describe('blur that grows with distance', () => {
  const [width, height] = [16, 8]
  /** Stripes of black and white, two dots wide, grey from column `from` on. */
  const photo = (from: number) =>
    Uint8Array.from({ length: width * height * 4 }, (_, i) => {
      const x = Math.floor(i / 4) % width
      return x >= from ? 120 : x % 4 < 2 ? 0 : 255
    })

  it('gives what the further lens sees past its own blur, and the rest the further one', () => {
    const out = graded([photo(width), photo(8)], width, height, [0, 0])
    expect(out[(4 * width + 2) * 4]).toBe(255) // the same to both
    expect(out[(4 * width + 12) * 4]).toBe(0) // only the near lens saw these stripes
    expect(out[(4 * width + 14) * 4]).toBe(255)
  })

  it('blurs the further away, and hides as much as it is told', () => {
    const out = graded([photo(width), photo(8)], width, height, [0, 2], 0.5)
    expect(out[3]).toBe(128)
    expect(out[(4 * width + 2) * 4]).toBeLessThan(255)
  })
})

describe('thick glass', () => {
  const [width, height] = [41, 3]
  const ramp = () => Uint8Array.from({ length: width * height * 4 }, (_, i) => (Math.floor(i / 4) % width) * 6)

  it('draws what is behind it larger in the middle, squeezed at the sides, and leaves what is outside the box', () => {
    const out = ramp()
    bent(out, width, height, [10, 1, 30, 2])
    const at = (x: number, y: number) => out[(y * width + x) * 4]!
    expect(at(20, 1)).toBe(120) // the very middle stays
    expect(at(24, 1)).toBeLessThan(144)
    expect(at(24, 1)).toBeGreaterThan(120)
    expect(at(29, 1)).toBeGreaterThan(29 * 6) // drawn in from further out
    expect(at(9, 1)).toBe(54)
    expect(at(24, 0)).toBe(144)
  })

  it('may run off the picture', () => {
    const out = ramp()
    bent(out, width, height, [-10, -10, 60, 20])
    expect(out).toHaveLength(width * height * 4)
  })
})
