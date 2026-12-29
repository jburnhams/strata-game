// @vitest-environment jsdom
// The public site has only what `publish.json` lists, so whatever a published game asks Etch for must be in it: each game's
// scenes are built here and every address they ask for is looked up.
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import manifest from '../../publish.json'
import { type BlockScene, openRoom, type Room } from '../../src/engine'
import { openCakeShop, ROOM } from '../../src/games/cube-cakes/shop'
import { openDepot } from '../../src/games/freight-shift/depot'
import freightLevels from '../../src/games/freight-shift/levels.json'
import type { Job } from '../../src/games/freight-shift/rules'
import { GAMES } from '../../src/games/registry'
import { LEVELS as MAZE_LEVELS } from '../../src/games/treasure-maze/rules'
import { buildMaze } from '../../src/games/treasure-maze/scene'
import { openShop } from '../../src/games/potion-shop/shop'
import { SHELF } from '../../src/static/shelf'
import { openTown, TURN_THE_DAY_TOWN } from '../../src/town'
import { fakePen, openPhysicsApp } from '../utils/room'

/** Games that are played at home only: each explores what only a running server has. */
const AT_HOME = ['playground-3d', 'world']

// Every level of the maze is built, which takes a while on a busy machine.
vi.setConfig({ testTimeout: 180_000 })
afterEach(() => vi.restoreAllMocks())

const missing = (slug: string, asked: readonly string[]) => {
  const game = manifest.games.find(one => one.slug === slug)!
  const published = new Set<string>([...game.asks, ...('wants' in game ? (game.wants as string[]) : [])])
  const path = (url: string) => url.replace(/^https?:\/\/[^/]+/, '')
  return [...new Set(asked.map(path))].filter(url => !published.has(url))
}

/** Which addresses a room is asked to draw models from. */
async function inRoom(open: (room: Room) => void): Promise<string[]> {
  fakePen()
  const opened = await openPhysicsApp()
  const room = openRoom(opened.app, () => undefined, ROOM)
  const asked: string[] = []
  try {
    open({ ...room, model: (url, options) => (asked.push(url), room.model(url, options)) })
  } finally {
    opened.app.dispose()
  }
  return asked
}

describe('the public site', () => {
  it('has every game, but those that need a server', () => {
    expect(GAMES.map(game => game.slug).filter(slug => !SHELF.some(shelved => shelved.slug === slug))).toEqual(AT_HOME)
  })

  it('has everything the maze draws', () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', (url: URL) => (asked.push(url.pathname + url.search), Promise.resolve(new Response('', { status: 404 }))))
    const block = { entity: {}, place: () => {}, turn: () => {}, visible: () => {}, pose: () => {}, scale: () => {} }
    const scene = {
      add: () => block,
      group: () => block,
      surface: () => block,
      scatter: () => ({ moved: () => {} }),
      model: (url: string) => (asked.push(url), block),
    }
    for (const level of MAZE_LEVELS) buildMaze(scene as unknown as BlockScene, level)
    vi.unstubAllGlobals()
    expect(asked.length).toBeGreaterThan(10)
    expect(missing('treasure-maze', asked)).toEqual([])
  })

  it('has everything the potion shop opens with', async () => {
    const potions = await inRoom(room => void openShop(room, () => {}))
    expect(potions.length).toBeGreaterThan(10)
    expect(missing('potion-shop', potions)).toEqual([])
  })

  it('has everything the cake shop and the town draw', async () => {
    const cakes = await inRoom(room => void openCakeShop(room))
    expect(cakes.length).toBeGreaterThan(10)
    expect(missing('cube-cakes', cakes)).toEqual([])
    const town = await inRoom(room => void openTown(room, TURN_THE_DAY_TOWN, 1))
    expect(town.length).toBeGreaterThan(5)
    expect(missing('turn-the-day', town)).toEqual([])
  })

  it('has everything the van is loaded from', async () => {
    const van = await inRoom(room => {
      const depot = openDepot(room)
      for (const job of freightLevels as unknown as Job[]) depot.welcome(job)
    })
    expect(van.length).toBeGreaterThan(20)
    expect(missing('freight-shift', van)).toEqual([])
  })
})
