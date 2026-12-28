import { describe, expect, it } from 'vite-plus/test'
import made from '../../src/mocks/potion-shop-runs.json'
import { countTo, helpFor, reads, factsFor } from '../../src/games/potion-shop/help'
import {
  type Jug,
  judge,
  ladle,
  newJug,
  type Order,
  pour,
  poured,
  type Scale,
  SHOP_WARMTH,
  slip,
  stops,
  strengths,
  total,
  type Thing,
  warm,
} from '../../src/games/potion-shop/rules'
import { LESSON, lesson, pressed, pressesFor } from '../../src/games/potion-shop/lesson'
import { fitted } from '../../src/games/potion-shop/shop'
import { LEVELS } from '../../src/games/potion-shop/chapters'
import { LINES, PARTS } from '../../src/games/potion-shop/voice'
import { asks, phrases, watch } from '../../src/games/potion-shop/words'

const RUNS = made.runs.map(({ puzzles }) => puzzles.map(({ puzzle }) => puzzle as unknown as Order))
const ORDERS = [...RUNS.flat(), ...LEVELS]
const SCOOPS: Scale = { top: 10, mark: 1, number: 1, step: 1, unit: 'scoops' }
const PLAIN: Scale = { top: 8, mark: 8, number: 0, step: 1, unit: '' }
const FINE: Scale = { top: 200, mark: 10, number: 50, step: 5, unit: 'ml' }

const order = (jug: Scale, parts: Order['parts'], more: Partial<Order> = {}): Order => ({
  id: 'a',
  name: 'A',
  customer: 'goat',
  shape: 'tall',
  jug,
  start: 0,
  guide: false,
  ladle: jug.step,
  parts,
  stove: null,
  warmth: null,
  ...more,
})
const jugOf = (parts: Partial<Record<Thing, number>>, warmth = SHOP_WARMTH): Jug => ({
  layers: Object.entries(parts).map(([thing, amount]) => ({ thing: thing as Thing, amount })),
  warmth,
})

describe('the rules', () => {
  it('say the same as the server about every jug', () => {
    for (const { level, order: at, poured: what, warmth, wrong, slip: why } of made.served) {
      const asked = RUNS[level - 1]![at]!
      const jug = jugOf(what, warmth)
      expect([level, at, judge(asked, jug), slip(asked, jug)]).toEqual([level, at, wrong, why])
    }
  })

  it('pour in layers, and a full jug takes no more', () => {
    let jug = newJug(order(SCOOPS, [{ thing: 'echo', amount: 5, asked: '5 scoops' }]))
    for (const thing of ['echo', 'echo', 'cloud', 'echo'] as const) jug = pour(jug, thing, SCOOPS)
    expect(jug.layers).toEqual([
      { thing: 'echo', amount: 2 },
      { thing: 'cloud', amount: 1 },
      { thing: 'echo', amount: 1 },
    ])
    expect(poured(jug)).toEqual({ echo: 3, cloud: 1 })
    for (let i = 0; i < 20; i += 1) jug = pour(jug, 'echo', SCOOPS)
    expect(total(jug)).toBe(10)
    expect(pour(jug, 'cloud', SCOOPS)).toBe(jug)
  })

  it('ladle off the top, and only what is there', () => {
    let jug = jugOf({ echo: 1, cloud: 2 })
    jug = ladle(jug, SCOOPS)
    expect(poured(jug)).toEqual({ echo: 1, cloud: 1 })
    jug = ladle(ladle(jug, SCOOPS), SCOOPS)
    expect(jug.layers).toEqual([])
    expect(ladle(jug, SCOOPS)).toBe(jug)
  })

  it('warm between the ends of the thermometer', () => {
    const stove: Scale = { top: 50, mark: 2, number: 10, step: 1, unit: '°C' }
    expect(warm(jugOf({}, 50), stove, 1).warmth).toBe(50)
    expect(warm(jugOf({}, 0), stove, -1).warmth).toBe(0)
    expect(warm(jugOf({}, 20), stove, -1).warmth).toBe(19)
  })

  it('work as strongly as they were poured, up to three times', () => {
    const asked = order(SCOOPS, [{ thing: 'echo', amount: 2, asked: '2 scoops' }])
    expect(strengths(asked, jugOf({ echo: 1 }))).toEqual([{ thing: 'echo', strength: 0.5 }])
    expect(strengths(asked, jugOf({ echo: 9 }))).toEqual([{ thing: 'echo', strength: 3 }])
    expect(strengths(asked, jugOf({ cloud: 5 }))).toEqual([{ thing: 'cloud', strength: 1 }])
  })
})

describe('help', () => {
  it('adds what parts of a jug come to, where the jug has lines and no numbers', () => {
    const thirds = order({ ...PLAIN, top: 6, mark: 2 }, [{ thing: 'echo', amount: 6, asked: 'three thirds of a jug' }])
    expect(factsFor(thirds)).toBe('Three thirds make one whole jug.')
    expect(factsFor({ ...thirds, jug: { ...thirds.jug, number: 2 } })).toBe('')
    expect(factsFor(order(thirds.jug, [{ thing: 'echo', amount: 2, asked: '2 scoops' }]))).toBe('')
    const quarters = order({ ...PLAIN, top: 8, mark: 2 }, [{ thing: 'echo', amount: 6, asked: 'three quarters of a jug' }])
    expect(helpFor(quarters, jugOf({}), 2).say).toMatch('the third line')
    expect(helpFor(order(quarters.jug, [{ thing: 'echo', amount: 4, asked: 'two quarters of a jug' }]), jugOf({}), 2).say).toMatch(
      'long line in the middle',
    )
  })

  it('counts the lines up a jug in thirds or fifths', () => {
    const fifths: Scale = { ...PLAIN, top: 10, mark: 2 }
    const asked = order(fifths, [{ thing: 'echo', amount: 4, asked: 'two fifths of a jug' }])
    expect(helpFor(asked, jugOf({}), 2)).toEqual({
      say: 'Count the lines from the bottom. Look for the second line.',
      on: 'jug',
      hint: { glow: [4] },
    })
    expect(reads(fifths, 8, 'It')).toBe('It is at the fourth line.')
    expect(helpFor(order(fifths, [{ thing: 'echo', amount: 10, asked: 'five fifths of a jug' }]), jugOf({}), 2).say).toBe(
      'Fill it right to the top.',
    )
  })

  it('names a value half way between two numbers as that', () => {
    const jug: Scale = { top: 500, mark: 50, number: 100, step: 25, unit: 'ml' }
    const asked = order(jug, [{ thing: 'echo', amount: 350, asked: '350 ml' }])
    expect(helpFor(asked, jugOf({}), 2)).toEqual({
      say: 'It is half way between 300 and 400 on the jug.',
      on: 'jug',
      hint: { glow: [300, 400] },
    })
  })

  it('leads to the right potion, whatever the order, one thing at a time', () => {
    for (const asked of ORDERS) {
      let jug = newJug(asked)
      if (total(jug) > asked.parts[0]!.amount) jug = { ...jug, layers: [] } // it says to take some out first
      for (const [n, { thing }] of asked.parts.entries()) {
        expect(helpFor(asked, jug, 1).say).toBe(`It needs more ${thing}.`)
        const { on, hint } = helpFor(asked, jug, 3)
        expect([on, hint.line]).toEqual(['jug', stops(asked)[n]])
        if (asked.ladle === asked.jug.step) while (total(jug) < hint.line!) jug = pour(jug, thing, asked.jug)
        else jug = pressesFor(asked).at(-1)!.jugs.at(-1)! // a jar and ladle of different sizes take both
      }
      if (asked.stove) {
        const { on, hint } = helpFor(asked, jug, 3)
        expect([on, hint.line]).toEqual(['stove', asked.warmth])
        jug = { ...jug, warmth: hint.line! }
      }
      expect(judge(asked, jug)).toEqual({})
      expect(helpFor(asked, jug, 1).say).toBe('That looks right to me. Pull the lever.')
    }
  })

  const scoops = (amount: number, more?: Partial<Order>) => order(SCOOPS, [{ thing: 'echo', amount, asked: `${amount} scoops` }], more)

  it('speaks to what went wrong', () => {
    const two = order(SCOOPS, [
      { thing: 'echo', amount: 2, asked: '2 scoops' },
      { thing: 'cloud', amount: 5, asked: '5 scoops' },
    ])
    expect(helpFor(two, jugOf({ echo: 2, cloud: 3 }), 2)).toEqual({
      say: 'There were 2 scoops in already. Pour 2 scoops more on top.',
      on: 'jug',
      hint: { line: 2 },
    })
    const one = order(SCOOPS, [
      { thing: 'echo', amount: 1, asked: '1 scoop' },
      { thing: 'cloud', amount: 5, asked: '5 scoops' },
    ])
    expect(helpFor(one, jugOf({ echo: 1, cloud: 4 }), 2).say).toBe('There was 1 scoop in already. Pour 1 scoop more on top.')
    expect(helpFor(two, jugOf({ echo: 2, wobble: 3 }), 1).say).toBe('Nobody asked for wobble. Take it out with the ladle.')
    expect(helpFor(two, jugOf({ echo: 4 }), 1).say).toBe('That is too much echo. Take some out with the ladle.')
    const half = order(FINE, [{ thing: 'echo', amount: 40, asked: 'half of 80 ml' }])
    expect(helpFor(half, jugOf({ echo: 80 }), 2).say).toBe('That is all 80. Now share it into two.')
    const quarter = order(FINE, [{ thing: 'echo', amount: 20, asked: 'a quarter of 80 ml' }])
    expect(helpFor(quarter, jugOf({ echo: 80 }), 2).say).toBe('That is all 80. Now share it into four.')
    // Sixty is one mark above fifty, and somebody who thinks each mark is one pours ten of them.
    const fine = order(FINE, [{ thing: 'echo', amount: 60, asked: '60 ml' }])
    expect(helpFor(fine, jugOf({ echo: 150 }), 2)).toEqual({
      say: 'From 50 to 100 there are 5 spaces. So each space is 10.',
      on: 'jug',
      hint: { spaces: [50, 100] },
    })
  })

  it('leaves its line where the potion has to come to, with whatever else is in and wherever it lies', () => {
    const two = order(SCOOPS, [
      { thing: 'giggles', amount: 2, asked: '2 scoops' },
      { thing: 'echo', amount: 5, asked: '5 scoops' },
    ])
    const line = (...layers: Jug['layers']) => helpFor(two, { layers, warmth: 10 }, 3).hint.line
    const giggles = (amount: number) => ({ thing: 'giggles', amount }) as const
    const echo = (amount: number) => ({ thing: 'echo', amount }) as const
    expect(line()).toBe(2)
    expect(line(giggles(1), echo(5))).toBe(7) // one more on top
    expect(line(echo(5), giggles(3))).toBe(7) // one off the top
    expect(line(giggles(3), echo(5))).toBe(2) // under the echo, so that comes out too
    expect(line(giggles(1), echo(1), giggles(3))).toBe(3) // in two layers
    expect(line(giggles(2), echo(5), giggles(1))).toBe(7) // only the last of it is too much
    expect(line(giggles(1), echo(8))).toBe(6) // what is too much first, as there is no room for more
    expect(helpFor(two, jugOf({ giggles: 1, echo: 8 }), 1).say).toBe('That is too much echo. Take some out with the ladle.')
  })

  it('says where to look before it shows', () => {
    expect(helpFor(scoops(4), jugOf({ echo: 1 }), 2)).toEqual({ say: 'Look for 4 on the jug.', on: 'jug', hint: { glow: [4] } })
    const fine = order(FINE, [{ thing: 'echo', amount: 90, asked: '90 ml' }])
    expect(helpFor(fine, jugOf({}), 2)).toEqual({ say: 'It is close to 100 on the jug.', on: 'jug', hint: { glow: [100] } })
    expect(helpFor(fine, jugOf({}), 3).say).toBe('Count up: 50, 60, 70, 80, 90. Stop at the line.')
    expect(helpFor(scoops(1), jugOf({}), 3).say).toBe('The first mark is 1. Stop at the line.')
    const line = order(PLAIN, [{ thing: 'echo', amount: 3, asked: 'half a jug' }])
    expect(helpFor(line, jugOf({}), 3)).toEqual({ say: 'Here is a line. Stop there.', on: 'jug', hint: { line: 3 } })
    const share = (amount: number) => helpFor(order(PLAIN, [{ thing: 'echo', amount, asked: 'half a jug' }]), jugOf({}), 2).say
    expect([2, 4, 6, 8].map(share)).toEqual([
      'Find half way up. Then half of that.',
      'Half full has as much potion as empty space.',
      'Find half way up. Then half of what is left above it.',
      'Fill it right to the top.',
    ])
  })

  it('sees to the warmth last', () => {
    const stove: Scale = { top: 100, mark: 5, number: 10, step: 5, unit: '°C' }
    const asked = scoops(2, { stove, warmth: 35 })
    expect(helpFor(asked, jugOf({ echo: 2 }), 1).say).toBe('It is too cold. Poke the dragon.')
    expect(helpFor(asked, jugOf({ echo: 2 }, 60), 1).say).toBe('It is too hot. Poke the penguin.')
    expect(helpFor(asked, jugOf({ echo: 2 }), 2)).toEqual({
      say: 'It is half way between 30 and 40 on the thermometer.',
      on: 'stove',
      hint: { glow: [30, 40] },
    })
    expect(helpFor(asked, jugOf({ echo: 2 }), 3).say).toBe('Count up: 30, 35. Stop at the line.')
  })

  it('counts from the last number that is not past it', () => {
    expect(countTo(FINE, 60)).toEqual([50, 60])
    expect(countTo(FINE, 150)).toEqual([50, 100, 150])
    expect(countTo(FINE, 30)).toEqual([10, 20, 30])
  })

  it('does not call a line below the first mark the first mark', () => {
    const jug: Scale = { top: 1000, mark: 100, number: 100, step: 50, unit: 'ml' }
    expect(helpFor(order(jug, [{ thing: 'echo', amount: 50, asked: '50 ml' }]), jugOf({}), 3).say).toBe('Stop at the line.')
  })
})

describe('what a screen reader hears of a scale', () => {
  it('is where the top is against the marks, and never a number nobody can see', () => {
    expect([0, 50, 60, 80, 85, 55, 200].map(value => reads(FINE, value))).toEqual([
      'The potion is at the bottom.',
      'The potion is at 50.',
      'The potion is 1 mark above 50.',
      'The potion is 3 marks above 50.',
      'The potion is 3 and a half marks above 50.',
      'The potion is less than a mark above 50.',
      'The potion is at the top.',
    ])
    expect([2, 4, 6].map(value => reads(PLAIN, value, 'It'))).toEqual([
      'It is below half way up.',
      'It is half way up.',
      'It is above half way up.',
    ])
    const quarters: Scale = { ...PLAIN, mark: 2 }
    expect([2, 4, 6].map(value => reads(quarters, value, 'It'))).toEqual([
      'It is at the first line.',
      'It is half way up.',
      'It is at the third line.',
    ])
  })
})

describe('what is said', () => {
  it('asks for everything on the order', () => {
    const stove: Scale = { top: 100, mark: 10, number: 10, step: 5, unit: '°C' }
    const parts: Order['parts'] = [
      { thing: 'echo', amount: 200, asked: 'half of 400 ml' },
      { thing: 'cloud', amount: 300, asked: '300 ml' },
    ]
    const text = asks(order(FINE, parts, { stove, warmth: 40 }))
    expect(text).toBe('Half of 400 millilitres of echo and 300 millilitres of cloud, at 40 degrees, please!')
    expect(phrases(text)).toEqual(['Half of 400 millilitres', 'of echo', 'and 300 millilitres', 'of cloud,', 'at 40 degrees,', 'please!'])
    expect(asks(order(PLAIN, [{ thing: 'echo', amount: 4, asked: 'half a jug' }]))).toBe('Half a jug of echo, please!')
  })

  it('is all recorded before anybody hears it, whatever is asked for and whatever is in the jug', () => {
    const recorded = new Set([...LINES, ...PARTS])
    const missing = new Set<string>()
    const heard = (text: string) => phrases(text).forEach(piece => recorded.has(piece) || missing.add(piece))
    LINES.forEach(heard) // a line cut into pieces would not be found whole
    for (const asked of ORDERS) {
      expect(phrases(asks(asked)).join(' ')).toBe(asks(asked))
      heard(asks(asked))
      heard(watch(asked))
      const { jug, stove, parts } = asked
      const [first, second = { thing: 'moonlight' as Thing }] = parts
      for (let a = 0; a <= jug.top; a += jug.step)
        for (const b of [0, jug.step, jug.mark, jug.top - a, a, (parts[1]?.amount ?? 0) - a].filter(
          more => more >= 0 && a + more <= jug.top,
        ))
          for (const warmth of stove ? [SHOP_WARMTH, asked.warmth!, stove.top] : [SHOP_WARMTH])
            for (const stage of [1, 2, 3]) heard(helpFor(asked, jugOf({ [first!.thing]: a, [second.thing]: b }, warmth), stage).say)
    }
    expect([...missing]).toEqual([])
    // What the server takes at once (`src/strata_game/speech.py`).
    expect(Math.max(LINES.length, PARTS.length)).toBeLessThanOrEqual(1000)
  })
})

describe('Pip', () => {
  const says = (asked: Order, jug = newJug(asked)) => lesson(asked, jug, () => null).filter(({ todo, over }) => !todo || !over)

  it('leads to any order there is, with words that are recorded', () => {
    const recorded = new Set([...LINES, ...PARTS])
    for (const asked of ORDERS) {
      const last = pressesFor(asked).at(-1)!.jugs.at(-1)!
      expect(judge(asked, last)).toEqual({})
      for (const { say } of says(asked)) for (const piece of phrases(say)) expect(recorded).toContain(piece)
      expect(
        says(asked, last)
          .filter(({ todo }) => todo)
          .map(({ say }) => say),
      ).toEqual([LESSON.lever]) // nothing else is left to do
    }
  })

  it('asks for the penguin where it is to be colder', () => {
    const stove = { top: 100, mark: 10, number: 10, step: 5, unit: '°C' }
    const cold = order(PLAIN, [{ thing: 'echo', amount: 1, asked: '1 scoop' }], { stove, warmth: 0 })
    expect(says(cold).map(({ at }) => at)).toEqual(['picture', 'picture', 'picture', 'echo', 'penguin', 'help', 'lever'])
  })

  it('finds the way with a jar and a ladle of different sizes', () => {
    const odd = order({ ...SCOOPS, step: 5 }, [{ thing: 'echo', amount: 2, asked: '2 scoops' }], { ladle: 3 })
    expect(pressesFor(odd).map(({ at, jugs }) => [at, jugs.length])).toEqual([
      ['echo', 1],
      ['ladle', 1],
    ])
    expect(helpFor(odd, newJug(odd), 2).say).toBe('One tap pours 5. The ladle takes 3.')
  })

  it('gives up on an amount that no number of presses can leave', () => {
    const never = order({ ...SCOOPS, step: 4 }, [{ thing: 'echo', amount: 3, asked: '3 scoops' }], { ladle: 2 })
    expect(pressesFor(never)).toEqual([])
  })

  it('knows what leads to the potion and what does not', () => {
    const two = order(PLAIN, [{ thing: 'echo', amount: 2, asked: '2 scoops' }])
    expect(pressed(two, jugOf({ echo: 1 }))).toBe(1)
    expect(pressed(two, jugOf({ cloud: 1 }))).toBeNull()
    expect(pressed(two, jugOf({ echo: 3 }))).toBeNull()
  })
})

describe('the views', () => {
  it('stand back until all of it fits a narrow picture', () => {
    const view = { from: [0, 2, -4], at: [0, 1, 0], fov: 40, across: 3 } as const
    expect(fitted(view, 4).from).toEqual([0, 2, -4])
    const { from } = fitted(view, 0.5)
    expect(2 * -from[2] * Math.tan((40 * Math.PI) / 360) * 0.5).toBeCloseTo(3)
    expect((from[1] - 1) / from[2]).toBeCloseTo(1 / -4) // looking the same way
  })
})
