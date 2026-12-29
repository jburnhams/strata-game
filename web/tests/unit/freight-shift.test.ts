import { describe, expect, it } from 'vite-plus/test'
import { base, thing } from '../../src/games/freight-shift/assets'
import { LEVELS } from '../../src/games/freight-shift/chapters'
import { blocked, clashes, hint, type Job, type Packed, solve, squares } from '../../src/games/freight-shift/rules'
import { LINES, PARTS } from '../../src/games/freight-shift/voice'
import { harmOf, REAL } from '../../src/games/freight-shift/weights'
import { asks, CALLED, goes, inTheWay, phrases, stuck, waiting } from '../../src/games/freight-shift/words'
import type { WorldConcept } from '../../src/games/world'
import made from '../../src/mocks/freight-shift-runs.json'

const jobs = [...LEVELS, ...made.runs.flatMap(run => run.puzzles.map(one => one.puzzle as unknown as Job))]

describe('what a bump does', () => {
  const known = [
    { name: 'grand piano', world: { mass_kg: 480 } },
    { name: 'harp', world: { mass_kg: 36 } },
    { name: 'sofa', world: null },
  ] as unknown as WorldConcept[]

  it('breaks the lighter of two, and only shakes what is as heavy or whose weight nobody knows', () => {
    expect(harmOf(known, 'piano', 'harp')).toBe('broken')
    expect(harmOf(known, 'harp', 'piano')).toBe('bumped')
    expect(harmOf(known, 'harp', 'harp')).toBe('bumped')
    expect(harmOf(known, 'piano', 'sofa')).toBe('bumped')
    expect(harmOf(known, 'canoe', 'harp')).toBe('bumped')
    expect(harmOf([], 'piano', 'harp')).toBe('bumped')
  })

  it('has a real thing for every piece of cargo there is a word for', () => {
    expect(Object.keys(REAL).toSorted()).toEqual(Object.keys(CALLED).toSorted())
    for (const job of jobs) for (const piece of job.pieces) expect(CALLED).toHaveProperty(piece.cargo)
  })
})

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

describe('what the depot asks Etch for', () => {
  it('has a base for the shape of every piece, and asks for the thing apart from it', () => {
    const wanted: Record<string, string> = {
      crate: '',
      harp: '',
      'tea-chest': '',
      'trunk-mask': '',
      'trunk-drum': '',
      'trunk-crown': '',
      bench: 'two',
      sofa: 'two',
      'bread-trolley': 'two',
      wardrobe: 'two',
      'long-bench': 'three',
      'rolled-rug': 'three',
      canoe: 'four',
      'corner-seat': 'corner',
      'corner-seat-b': 'corner',
      'corner-desk': 'corner',
      piano: 'corner-front',
      'corner-counter': 'long-corner',
      'chaise-sofa': 'ell',
      'stage-plane': 'tee',
      'curly-seat': 'ess',
    }
    for (const piece of LEVELS.flatMap(level => level.pieces)) {
      const asked = new URL(base(piece.cells as [number, number][]), 'http://etch').searchParams.get('variant') ?? ''
      expect(asked, piece.cargo).toBe(wanted[piece.cargo])
    }
    expect(() =>
      base([
        [0, 0],
        [0, 1],
      ]),
    ).toThrow('no base')
    expect(thing('piano')).toContain('/prop/model.glb?variant=piano')
    expect(thing('crate')).not.toContain('variant')
  })
})
