import { describe, expect, it } from 'vite-plus/test'
import { freightUrls, model, thing } from '../../src/games/freight-shift/assets'
import { CALLED } from '../../src/games/freight-shift/words'
import { finishOf, FINISHES, LIVERIES, liveryOf, worn } from '../../src/games/freight-shift/finishes'
import type { Job, Piece } from '../../src/games/freight-shift/rules'

const job = (id: string) => ({ id }) as Job
const piece = (id: string, cargo: string) => ({ id, cargo }) as Piece
const names = Array.from({ length: 40 }, (_, n) => `job-${n}`)

describe('finishes', () => {
  it('gives a job the same look each time it is played, and other jobs other looks', () => {
    const sofas = names.map(id => finishOf(job(id), piece('a', 'sofa')))
    expect(names.map(id => finishOf(job(id), piece('a', 'sofa')))).toEqual(sofas)
    expect(new Set(sofas)).toEqual(new Set([null, ...FINISHES.sofa!]))
    expect(new Set(names.map(id => liveryOf(job(id))))).toEqual(new Set([null, ...LIVERIES]))
    expect(finishOf(job('a'), piece('a', 'no-such-thing'))).toBeNull()
  })

  it('leaves alone what is called by its colour', () => {
    const coloured = Object.keys(CALLED).filter(stem => /\b(red|yellow|green|blue)\b/.test(CALLED[stem]!))
    expect(coloured).toEqual(['chaise-sofa', 'corner-seat', 'corner-seat-b'])
    for (const stem of coloured) expect(FINISHES[stem]).toBeUndefined()
  })

  it('paints only the parts a piece of the van has', () => {
    const [red] = LIVERIES
    expect(worn('van-cab-2', red!)).toEqual(red)
    expect(worn('van-wheel', red!)).toEqual({ stripe: red!.stripe })
    expect(worn('van-floor', red!)).toEqual({})
    expect(worn('van-wall', null)).toEqual({})
    expect(model('apron-tile', red!)).toBe(model('apron-tile'))
  })

  it('lists every look the depot can draw', () => {
    const urls = freightUrls()
    expect(urls).toContain(thing('sofa', FINISHES.sofa![0]))
    expect(urls).toContain(model('van-wheel', LIVERIES[1]))
  })
})
