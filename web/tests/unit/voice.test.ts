// What a go at any Post Island level can end in is said, so each has its clip. Publishing runs this.
import { describe, expect, it } from 'vite-plus/test'
import { deckOf, LEVELS, run } from '../../src/games/post-island/rules'
import { ask, ending, guessed, LINES } from '../../src/games/post-island/words'

describe('every line a game can say has a clip', () => {
  it('has what each Post Island level asks, and every way a go at it ends', () => {
    const listed = new Set(LINES)
    const missed = new Set<string>()
    const hear = (line: string) => listed.has(line) || missed.add(line)
    let seed = 3
    const pick = (n: number) => (seed = (seed * 48_271) % 2_147_483_647) % n
    for (const level of LEVELS) {
      hear(ask(level))
      const deck = level.hand?.length ? level.hand : deckOf(level)
      // The same plans each time: enough of them to end in every way.
      for (let at = 0; at < 1000; at += 1) {
        const plan = [...(at % 2 ? level.given : []), ...Array.from({ length: 1 + pick(8) }, () => deck[pick(deck.length)]!)]
        hear(ending(level, run(level, level.squares ? plan.slice(0, level.squares) : plan)))
      }
      // Where the plan is there to be read, what is said of an answer, right and wrong.
      if (level.kind === 'predict') for (const right of [true, false]) hear(guessed(level, right, run(level, level.given)))
    }
    expect([...missed]).toEqual([])
  }, 60_000) // every go at every level: more than the usual five seconds on a busy runner
})
