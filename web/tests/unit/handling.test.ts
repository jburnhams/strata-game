import { describe, expect, it } from 'vite-plus/test'
import { aimed, floorUnder, marlowsSquare, onCab, onVan, parked, pieceAt, type Sight } from '../../src/games/freight-shift/handling'
import { heftOf } from '../../src/games/freight-shift/weights'
import { type Job, squares } from '../../src/games/freight-shift/rules'

const bench = {
  id: 'a',
  cargo: 'bench',
  turn: 0,
  stop: 0,
  cells: [
    [0, 0],
    [1, 0],
  ],
}
const crate = { id: 'b', cargo: 'crate', turn: 0, stop: 0, cells: [[0, 0]] }
const job = { id: 'j', name: 'j', columns: 3, rows: 2, stops: [], pieces: [bench, crate] } as unknown as Job
const [long, small] = job.pieces
/** Straight down on to a point of the floor. */
const down = (x: number, z: number): Sight => ({ from: [x, 5, z], way: [0, -1, 0] })
const slant = (x: number, z: number): Sight => ({ from: [x, 4, z + 4], way: [0, -0.7, -0.7] })

describe('handling the cargo', () => {
  it('takes what is under the pointer anywhere on it, the nearer of two', () => {
    const stand = { a: { x: 0, z: 0, turn: 0 }, b: { x: 0, z: 1, turn: 0 } }
    expect(pieceAt(job, stand, down(1.4, 0.4))?.id).toBe('a')
    expect(pieceAt(job, stand, down(0, 1))?.id).toBe('b')
    expect(pieceAt(job, stand, down(2.6, 0))).toBeNull()
    // Looked at from the front, the crate's side is met before the floor behind it, and its top stands over the bench.
    expect(pieceAt(job, stand, slant(0, 0.4))?.id).toBe('b')
  })

  it('finds the floor under the line, unless it points at the sky', () => {
    expect(floorUnder(slant(1, 2))![1]).toBeCloseTo(2)
    expect(floorUnder({ from: [0, 1, 0], way: [0, 1, 0] })).toBeNull()
    expect(onVan(job, [1, 1])).toBe(true)
    expect(onVan(job, [1, 2])).toBe(false)
    expect([onCab(job, [-1.2, 0]), onCab(job, [-0.5, 0]), onCab(job, [-1.2, 3])]).toEqual([true, false, false])
    expect(marlowsSquare(job)[1]).toBeGreaterThan(job.rows)
  })

  it('aims a piece by its middle and keeps it on the floor', () => {
    expect(aimed(job, long!, 0, [1.4, 0.2])).toEqual({ x: 1, z: 0, turn: 0 })
    expect(aimed(job, long!, 0, [2.9, -0.8])).toEqual({ x: 1, z: 0, turn: 0 })
    expect(squares(long!, aimed(job, long!, 2, [-0.9, 1])).map(c => c[0])).toEqual([1, 0])
  })

  it('finds room on the apron nearest to where a piece is put down', () => {
    expect(parked(job, small!, 0, [1, 3.4], [])).toEqual({ x: 1, z: 3.4, turn: 0 })
    const beside = parked(job, small!, 0, [1, 3.4], [[1, 3.4]])
    expect(Math.max(Math.abs(beside.x - 1), Math.abs(beside.z - 3.4))).toBeGreaterThan(0.99)
    expect(Math.hypot(beside.x - 1, beside.z - 3.4)).toBeLessThan(1.3)
    // Never on the van, nor off the sides.
    const edge = parked(job, long!, 0, [9, 0], [])
    expect(squares(long!, edge).every(([x, z]) => x <= 3 && z >= 2.4)).toBe(true)
  })
})

describe('how a piece takes a fall', () => {
  it('goes by its weight, or by its size where nobody knows the weight', () => {
    const known = (mass_kg: number) => [{ name: 'grand piano', world: { mass_kg } }] as unknown as Parameters<typeof heftOf>[0]
    expect([20, 50, 300].map(mass => heftOf(known(mass), 'piano', 1))).toEqual(['light', 'medium', 'heavy'])
    expect([1, 2, 3].map(squares => heftOf([], 'piano', squares))).toEqual(['light', 'medium', 'heavy'])
  })
})
