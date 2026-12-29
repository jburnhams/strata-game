import { describe, expect, it } from 'vite-plus/test'
import { LEVELS } from '../../src/games/freight-shift/chapters'
import { blocked, clashes, hint, type Job, type Packed, solve, squares } from '../../src/games/freight-shift/rules'
import { LINES, PARTS } from '../../src/games/freight-shift/voice'
import { asks, goes, inTheWay, phrases, stuck, waiting } from '../../src/games/freight-shift/words'
import made from '../../src/mocks/freight-shift-runs.json'

const jobs = [...LEVELS, ...made.runs.flatMap(run => run.puzzles.map(one => one.puzzle as unknown as Job))]

describe('the rules of Freight Shift', () => {
  it('covers the same squares and sticks at the same stop as the server', () => {
    for (const one of made.packed) {
      const job = one.job as unknown as Job
      const packed = one.poses as Packed
      for (const piece of job.pieces) {
        expect(squares(piece, packed[piece.id]!)).toEqual((one.squares as Record<string, number[][]>)[piece.id])
        expect(clashes(job, piece, packed[piece.id]!, packed)).toEqual([])
      }
      expect(blocked(job, packed)).toEqual(one.blocked)
    }
  })

  it('has a way to do every job, and leads there one piece at a time from an empty van', () => {
    for (const job of jobs) {
      expect(solve(job)).not.toBeNull()
      let packed: Packed = {}
      for (let n = 0; n <= job.pieces.length; n += 1) {
        const found = hint(job, packed)
        if (!found) break
        packed = { ...packed, [found.piece.id]: found.pose }
      }
      expect(Object.keys(packed)).toHaveLength(job.pieces.length)
      expect(blocked(job, packed)).toBeNull()
      expect(hint(job, packed)).toBeNull()
    }
  })

  it('starts again from an empty floor when what is in cannot be kept, and says nothing for a job with no way', () => {
    const job: Job = LEVELS.find(level => level.stops.length)!
    const stuck = made.packed.find(one => one.job.id !== '' && one.blocked)!
    const theirs = stuck.job as unknown as Job
    expect(hint(theirs, stuck.poses as Packed)).not.toBeNull()
    expect(hint({ ...job, columns: 1, rows: 1 }, {})).toBeNull()
  })

  it('has every line it can say in the list to be recorded', () => {
    const listed = new Set([...LINES, ...PARTS])
    const said = jobs.flatMap(job => [
      asks(job),
      ...job.pieces.flatMap(piece => [
        waiting(piece.cargo),
        inTheWay(piece.cargo),
        goes(piece.cargo),
        ...job.stops.map(place => stuck(piece.cargo, place)),
      ]),
    ])
    expect(said.flatMap(phrases).filter(line => !listed.has(line))).toEqual([])
  })
})
