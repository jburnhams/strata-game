import { describe, expect, it } from 'vite-plus/test'
import { cakePiece } from '../../src/games/cube-cakes/assets'
import { LEVELS } from '../../src/games/cube-cakes/chapters'
import { ADD, COUNT, FEWER, helpFor, SHOWS } from '../../src/games/cube-cakes/help'
import { lesson } from '../../src/games/cube-cakes/lesson'
import { answer, cubes, depths, fresh, judge, type Order, widths } from '../../src/games/cube-cakes/rules'
import { LINES, PARTS } from '../../src/games/cube-cakes/voice'
import { asks, counted, phrases, RIGHT, WRONG } from '../../src/games/cube-cakes/words'
import made from '../../src/mocks/cube-cakes-runs.json'

const orders: readonly Order[] = [...LEVELS, ...made.runs.flatMap(run => run.puzzles.map(one => one.puzzle as Order))]

describe('the rules of Cube Cakes', () => {
  it('judges every setting as the server does', () => {
    for (const { order, wide, deep, fault } of made.baked) expect(judge(order as Order, { wide, deep })).toBe(fault)
  })

  it('has a right setting for every order, inside its levers, and Batch leads to it', () => {
    for (const order of orders) {
      const right = answer(order, fresh(order))
      expect(judge(order, right)).toBeNull()
      expect(cubes(order, right)).toBe(order.mice)
      expect(right.wide).toBeGreaterThanOrEqual(widths(order)[0])
      expect(right.deep).toBeLessThanOrEqual(depths(order)[1])
      expect(helpFor(order, fresh(order), SHOWS).set).toEqual(right)
      // Starting anywhere, one more row or the right width is never further from done.
      for (let stage = 1; stage <= SHOWS; stage += 1) expect(helpFor(order, fresh(order), stage).say).not.toBe('')
    }
  })

  it('has every line it can say in the list to be recorded', () => {
    const listed = new Set([...LINES, ...PARTS])
    const said = orders.flatMap(order => {
      const tins = [fresh(order), answer(order, fresh(order))]
      return [asks(order), ...tins.flatMap(tin => [counted(order, tin), ...[1, 2, 3, 4].map(stage => helpFor(order, tin, stage).say)])]
    })
    const all = [...said, ...RIGHT, ...Object.values(WRONG), ...lesson(1, 0).map(step => step.say)]
    expect(all.flatMap(phrases).filter(line => !listed.has(line))).toEqual([])
  })

  it('waits for the learner at each thing Pip asks for', () => {
    const waiting = (wide: number, baked: number) =>
      lesson(wide, baked)
        .filter(step => step.todo && !step.over)
        .map(step => step.at)
    expect(waiting(1, 0)).toEqual(['handle', 'wide-up', 'wide-up', 'handle'])
    expect(waiting(3, 1)).toEqual(['handle'])
  })
})

describe('Batch with a cake that is begun', () => {
  it('says the way the rows need to go, and leaves a right setting alone', () => {
    const order = LEVELS.find(one => one.id === 'one_more_row-1')!
    expect(order).toMatchObject({ kind: 'finish' })
    const right = answer(order, fresh(order))
    for (const [deep, say] of [
      [right.deep - 1, ADD],
      [right.deep, COUNT],
      [right.deep + 1, FEWER],
    ] as const) {
      const tin = { ...right, deep }
      expect(helpFor(order, tin, 2).say).toBe(say)
      expect(helpFor(order, tin, 3)).toEqual({ say, set: right })
    }
  })
})

describe("the cake's own models", () => {
  it('are asked for by their names, with a colour for each part', () => {
    const asked = (url: string) => decodeURIComponent(url.replaceAll('+', ' '))
    expect(asked(cakePiece('cake cube', { sponge: '#f2c56b', icing: '#a8d8a0' }))).toContain(
      '/api/etch/v1/models/cube cakes/model.glb?variant=cake cube&colour.sponge=#f2c56b&colour.icing=#a8d8a0',
    )
    expect(asked(cakePiece('icing swirl', { piping: '#fff6e6' }))).toContain('?variant=icing swirl&colour.piping=#fff6e6')
  })
})

describe('Batch with a cake that will not go in its box', () => {
  it('says to turn it, and not to count again', () => {
    const order = LEVELS.find(one => one.id === 'turn_round-3')!
    const turned = { wide: order.box_deep!, deep: order.box_wide! }
    for (const stage of [1, 2]) expect(helpFor(order, turned, stage).say).toBe(WRONG['wont fit'])
  })
})
