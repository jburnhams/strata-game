import { createApp, createManualClock } from '@ignifx/core'
import { describe, expect, it, vi } from 'vite-plus/test'
import { openBlockScene } from '../../src/engine'
import { etchInstanceUrl } from '../../src/api'
import { BIRDS, PAINTED } from '../../src/games/post-island/assets'
import { flock } from '../../src/games/post-island/birds'

describe('the birds', () => {
  it('cross the sky, leave it, and others come', async () => {
    vi.stubGlobal('document', { baseURI: 'http://game/', querySelector: () => null })
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    const asked: string[] = []
    vi.spyOn(app.assets, 'loadAsync').mockImplementation(url => {
      asked.push(url as string)
      return new Promise(() => undefined) as never
    })
    let seed = 1
    const fly = flock(
      openBlockScene(app, () => undefined),
      6,
      3,
      () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    )
    expect(asked.filter(url => url.includes('colour=')).length).toBeGreaterThan(8)
    fly(0)
    const aloft = () => app.world.findAllByName('group').filter(group => group.active && group.transform.localPosition.y > 0.5)
    expect(aloft()).toHaveLength(4)
    const seen = new Set<object>()
    const sizes = new Set<number>()
    for (let i = 0; i < 4000; i += 1) {
      fly(0.1)
      for (const bird of aloft()) {
        seen.add(bird)
        sizes.add(bird.transform.localScale.x)
      }
      expect(aloft().length).toBeLessThanOrEqual(4)
    }
    expect(seen.size).toBeGreaterThan(10) // most of the kinds and shades have had a turn
    expect(sizes.size).toBeGreaterThan(10)
    app.dispose()
    vi.unstubAllGlobals()
  })

  it('still picks one when the dice come to the very end', async () => {
    vi.stubGlobal('document', { baseURI: 'http://game/', querySelector: () => null })
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    vi.spyOn(app.assets, 'loadAsync').mockImplementation(() => new Promise(() => undefined) as never)
    expect(() =>
      flock(
        openBlockScene(app, () => undefined),
        6,
        3,
        () => 1,
      )(0.1),
    ).not.toThrow()
  })

  it('are asked of Etch by number and colour', () => {
    expect(etchInstanceUrl(5, '#aabbcc')).toContain('/instances/5/model.glb?colour=%23aabbcc')
    expect(PAINTED).toContain(`${BIRDS[0]!.body}#dde2e8`)
  })
})
