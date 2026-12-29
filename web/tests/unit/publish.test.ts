import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vite-plus/test'
import { PUBLISHED } from '../../src/static/games'

const FILE = new URL('../../publish.json', import.meta.url)

describe('publish.json', () => {
  it('lists what the published games use (UPDATE_PUBLISH=1 npm run test:unit writes it)', () => {
    const now = `${JSON.stringify(
      {
        format: 'publish@1',
        games: PUBLISHED.map(game => {
          const { slug, models, painted, sounds, lines } = game
          return {
            slug,
            models,
            painted,
            sounds,
            lines,
            parts: 'parts' in game ? game.parts : [],
            world: 'world' in game ? game.world : [],
            asks: 'asks' in game ? game.asks : [],
            wants: 'wants' in game ? game.wants : [],
          }
        }),
      },
      null,
      1,
    )}\n`
    if (process.env.UPDATE_PUBLISH) writeFileSync(FILE, now)
    expect(readFileSync(FILE, 'utf8')).toBe(now)
  })
})
