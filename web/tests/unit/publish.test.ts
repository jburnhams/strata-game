import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vite-plus/test'
import { PUBLISHED } from '../../src/static/games'

const FILE = new URL('../../publish.json', import.meta.url)

describe('publish.json', () => {
  it('lists what the published games use (UPDATE_PUBLISH=1 npm run test:unit writes it)', () => {
    const now = `${JSON.stringify({ format: 'publish@1', games: PUBLISHED.map(({ slug, models, painted, sounds, lines }) => ({ slug, models, painted, sounds, lines })) }, null, 1)}\n`
    if (process.env.UPDATE_PUBLISH) writeFileSync(FILE, now)
    expect(readFileSync(FILE, 'utf8')).toBe(now)
  })

  it('has no line longer than the server will say, as one would leave the whole game without a voice', () => {
    for (const { lines } of PUBLISHED) expect(lines.filter(line => line.length > 200)).toEqual([])
  })
})
