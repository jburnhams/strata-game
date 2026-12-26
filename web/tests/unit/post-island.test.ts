import { createApp, createManualClock } from '@ignifx/core'
import { describe, expect, it, vi } from 'vite-plus/test'
import { openBlockScene } from '../../src/engine'
import { type Card, type Level, LEVELS, run, solve } from '../../src/games/post-island/rules'
import data from '../../src/games/post-island/levels.json'
import { buildIsland, waiting } from '../../src/games/post-island/scene'
import { tell } from '../../src/games/post-island/story'

const level = (id: string) => LEVELS.find(found => found.id === id)!
const cards = (words: string) => words.split(' ') as Card[]
const small = (map: string[], more: Partial<Level> = {}): Level => ({
  id: 'small',
  name: 'Small',
  cards: 'point',
  facing: 'right',
  map,
  given: [],
  kind: 'deliver',
  ...more,
})

describe('the rules', () => {
  // Lengths and plans as printed by check_levels.py beside the spec, which is the reference.
  it.each([
    ['green-1', 'right right'],
    ['green-2', 'right right right right'],
    ['green-3', 'right right up up'],
    ['green-4', 'up right right right down'],
    ['village-1', 'forward forward turn_left forward'],
    ['village-2', 'forward turn_left forward turn_right forward'],
    ['village-3', 'forward forward turn_left forward forward'],
  ])('%s has one shortest plan', (id, plan) => {
    expect(solve(level(id))).toEqual(cards(plan))
  })

  it('green-5 needs five cards and can be done two ways round', () => {
    const { routes_at_least: routes } = data.levels.find(found => found.id === 'green-5')!
    expect(solve(level('green-5'))).toHaveLength(5)
    const ways = ['up right right right down', 'down right right right up'].filter(
      way => run(level('green-5'), cards(way)).end === 'delivered',
    )
    expect(ways).toHaveLength(routes!)
  })

  it('green-6 splashes as given and is mended by swapping the last two', () => {
    const { given } = level('green-6')
    const wrong = run(level('green-6'), given)
    expect([wrong.end, wrong.moves.length]).toEqual(['splash', 3])
    expect(run(level('green-6'), [given[0]!, given[1]!, given[3]!, given[2]!]).end).toBe('delivered')
  })

  it('green-7 stops at the door it says', () => {
    expect(run(level('green-7'), level('green-7').given).end).toBe('delivered')
    expect(level('green-7').answer).toBe('D')
  })

  it('stops at a bump, and at the edge of the island', () => {
    const tree = run(small(['STG']), cards('right right'))
    expect([tree.end, tree.moves.length, tree.place.x]).toEqual(['bump', 1, 0])
    expect(run(small(['S.G']), cards('up')).end).toBe('bump')
  })

  it('does not deliver by passing over the mat, or with no cards', () => {
    expect(run(small(['SG.']), cards('right right')).end).toBe('stopped short')
    expect(run(small(['SG']), []).end).toBe('stopped short')
  })

  it('knows when no plan will do', () => {
    expect(solve(small(['S~G']))).toBeNull()
  })
})

describe('the story', () => {
  it('starts where the robot waits and never jumps', () => {
    for (const one of LEVELS) {
      const story = tell(run(one, one.kind === 'deliver' ? solve(one)! : one.given))
      expect(story.sample(0)).toMatchObject({ x: waiting(one).x, y: waiting(one).y, turn: waiting(one).turn })
      let last = story.sample(0)
      for (let time = 0; time < story.duration; time += 0.01) {
        const pose = story.sample(time)
        expect(Math.hypot(pose.x - last.x, pose.y - last.y)).toBeLessThan(0.1)
        expect(Math.abs(pose.turn - last.turn)).toBeLessThan(15)
        last = pose
      }
    }
  })

  it('turns the short way both ways round', () => {
    const map = ['...', '.S.', '..G']
    const left = tell(run(small(map, { facing: 'up' }), cards('left')))
    expect(left.sample(0.7).turn).toBe(-90)
    const right = tell(run(small(map, { facing: 'left' }), cards('up')))
    expect(right.sample(0.7).turn).toBe(360)
  })

  it('leans into a bump and comes back', () => {
    const story = tell(run(small(['STG']), cards('right')))
    expect(story.sample(0.35).x).toBeCloseTo(0.32)
    expect(story.sample(0.35).squash).toBeLessThan(1)
    expect(story.sample(0.7).x).toBe(0)
  })

  it('has a sound for each thing that happens', () => {
    const heard = (map: string[], ...plan: Card[]) => {
      const story = tell(run(small(map), plan))
      return story.cuesIn(0, story.duration)
    }
    expect(heard(['SG'], 'right')).toEqual(['whir', 'bell', 'cheer'])
    expect(heard(['STG'], 'right')).toEqual(['whir', 'bump', 'puzzled'])
    expect(heard(['S~G'], 'right')).toEqual(['whir', 'splash'])
  })

  it('goes under the water, and opens the door at the end', () => {
    const wet = tell(run(small(['S~G']), cards('right')))
    expect(wet.sample(0.9).lift).toBeLessThan(-0.4)
    expect(wet.sample(0.7).splash).toBeGreaterThan(0.5)
    const home = tell(run(small(['SG']), cards('right')))
    expect(home.sample(0.5).door).toBe(0)
    expect(home.sample(home.duration).door).toBe(1)
  })
})

describe('the island', () => {
  it('builds every level and shows a pose, even with no models to be had', async () => {
    vi.stubGlobal('document', { baseURI: 'http://game/', querySelector: () => null })
    const app = await createApp({ headless: true, clock: createManualClock(), logLevel: 'error' })
    vi.spyOn(app.assets, 'loadAsync').mockRejectedValue(new Error('Etch is not reachable.'))
    const scene = openBlockScene(app, () => undefined)
    for (const one of LEVELS) {
      const island = buildIsland(scene, one)
      island.show({ ...waiting(one), door: 1, splash: 1 })
      // Each door has one flag: a box on a group. Building the next level clears the last.
      const doors = one.map.join('').match(/[ABCDG]/g)!.length
      app.step(1 / 60)
      expect(app.world.findAllByName('group')).toHaveLength(doors)
      // A plain tree has the only cone.
      await vi.waitFor(() => expect(app.world.findAllByName('cone')).toHaveLength((one.map.join('').match(/T/g) ?? []).length))
    }
    app.dispose()
    vi.unstubAllGlobals()
  })
})
