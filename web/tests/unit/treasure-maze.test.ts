import { etchModelUrl } from '../../src/api'
import { TREATS } from '../../src/games/treasure-maze/cast'
import { describe, expect, it } from 'vite-plus/test'
import { soundUrls } from '../../src/games/treasure-maze/assets'
import { focusFor, glide, poseFor, toWorld } from '../../src/games/treasure-maze/camera'
import {
  follow,
  headingOf,
  hop,
  LEVELS,
  type Level,
  locked,
  reach,
  safeWay,
  ahead,
  goesOn,
  waysFrom,
} from '../../src/games/treasure-maze/rules'
import type { BlockScene } from '../../src/engine'
import { buildMaze } from '../../src/games/treasure-maze/scene'
import { opening } from '../../src/chapters'
import { CHAPTERS } from '../../src/games/treasure-maze/chapters'
import { LINES } from '../../src/games/treasure-maze/words'

// A passage east from the start that turns south, then splits: treasure to the west, mud to the east.
const level: Level = {
  ...LEVELS[0]!,
  grid: ['#########', '#...#####', '###.#####', '#.......#', '#########'],
  start: { x: 1, y: 1 },
  facing: 'east',
  treasure: { x: 1, y: 3 },
  traps: [{ x: 7, y: 3 }],
}

describe('the maze rules', () => {
  it('turns left and right from the way you face', () => {
    expect(headingOf('north', 'left')).toBe('west')
    expect(headingOf('west', 'right')).toBe('north')
    expect(headingOf('east', 'back')).toBe('west')
  })

  it('hops one room, and stops at a hedge', () => {
    expect(hop(level, level.start, 'east')).toEqual({
      cells: [
        { x: 2, y: 1 },
        { x: 3, y: 1 },
      ],
      facing: 'east',
      end: 'stopped',
    })
    expect(hop(level, level.start, 'north').end).toBe('wall')
    expect(hop(level, { x: 3, y: 3 }, 'west').end).toBe('found')
    expect(hop(level, { x: 5, y: 3 }, 'east').end).toBe('trapped')
  })

  it('steps one square ahead, and walks on only where there is no way off', () => {
    expect(ahead(level, level.start, 'east').cells).toHaveLength(1)
    expect(ahead(level, level.start, 'west').end).toBe('wall')
    expect(goesOn(level, level.start, 'east')).toBe(true)
    expect(goesOn(level, level.start, 'west')).toBe(false)
  })

  it('follows a passage round its bends as far as the next split, the mud or the treasure', () => {
    const walk = follow(level, level.start, 'east')
    expect(walk.cells[walk.cells.length - 1]).toEqual({ x: 3, y: 3 })
    expect(walk).toMatchObject({ facing: 'south', end: 'stopped' })
    expect(follow(level, { x: 3, y: 3 }, 'west').end).toBe('found')
    expect(follow(level, { x: 3, y: 3 }, 'east').end).toBe('trapped')
    expect(follow(level, level.start, 'west').end).toBe('wall')
    // Off the edge of the picture counts as hedge.
    expect(follow(level, { x: 40, y: 1 }, 'east').end).toBe('wall')
    expect(follow(level, { x: 1, y: 40 }, 'east').end).toBe('wall')
    // It comes to rest on the start, and at a dead end.
    expect(follow(level, { x: 3, y: 1 }, 'west').cells).toHaveLength(2)
    expect(follow({ ...level, start: { x: 5, y: 1 } }, { x: 3, y: 1 }, 'west').end).toBe('stopped')
  })

  it('walks to a pressed place only along one open way', () => {
    expect(reach(level, level.start, { x: 3, y: 2 })).toEqual({
      cells: [
        { x: 2, y: 1 },
        { x: 3, y: 1 },
        { x: 3, y: 2 },
      ],
      facing: 'south',
      end: 'stopped',
    })
    expect(reach(level, level.start, { x: 2, y: 1 })!.facing).toBe('east')
    expect(reach(level, level.start, { x: 3, y: 3 })!.end).toBe('stopped')
    expect(reach(level, level.start, level.treasure)).toBeNull()
  })

  it('has a safe way through every maze made by hand', () => {
    for (const one of LEVELS) {
      const way = safeWay(one)
      expect(way[0]).toEqual(one.start)
      expect(way[way.length - 1]).toEqual(one.treasure)
      expect(waysFrom(one.grid, one.start)).toContain(one.facing)
    }
    expect(safeWay({ ...level, traps: [{ x: 3, y: 2 }] })).toEqual([])
  })

  it('takes a shut gate for hedge, and goes by the key', () => {
    const gated: Level = {
      ...level,
      gate: { x: 3, y: 2 },
      key: { x: 5, y: 1 },
      grid: ['#########', '#.....###', '###.#####', '#.......#', '#########'],
    }
    expect(locked(level)).toBe(level)
    expect(locked(gated).grid[2]).toBe('#########')
    expect(follow(locked(gated), gated.start, 'east').cells.at(-1)).toEqual({ x: 5, y: 1 })
    expect(safeWay(gated)).toContainEqual(gated.key)
    expect(safeWay({ ...gated, key: { x: 1, y: 3 } })).toEqual([])
  })

  it('bars the passage whichever way it runs', () => {
    const bars = (gate: { x: number; y: number }) => {
      const sizes: unknown[] = []
      const block = { place: () => {}, turn: () => {}, visible: () => {}, pose: () => {} }
      const scene = {
        add: (_: string, spec: { size: unknown }) => (sizes.push(spec.size), block),
        group: () => block,
        model: () => block,
        surface: () => ({ ...block, entity: {}, dress: () => {} }),
        scatter: () => ({ moved: () => undefined }),
      }
      buildMaze(scene as unknown as BlockScene, { ...level, gate })
      return sizes
    }
    expect(bars({ x: 2, y: 1 })).toContainEqual([0.08, 0.1, 1])
    expect(bars({ x: 3, y: 2 })).toContainEqual([1, 0.1, 0.08])
  })

  const staged = (built: Level) => {
    const shapes: string[] = []
    const asked: string[] = []
    const calls: unknown[][] = []
    const note =
      (what: string) =>
      (...args: unknown[]) =>
        calls.push([what, ...args])
    const block = { place: note('place'), turn: note('turn'), visible: () => {}, pose: note('pose'), scale: note('scale') }
    const scene = {
      add: (kind: string) => (shapes.push(kind), block),
      group: () => block,
      surface: () => ({ ...block, entity: {}, dress: () => {} }),
      scatter: () => ({ moved: () => undefined }),
      model: (url: string, spec: { instead: (on: unknown) => void }) => (asked.push(url), spec.instead(block), block),
    }
    return { maze: buildMaze(scene as unknown as BlockScene, built), shapes, asked, calls }
  }

  it('stands plain shapes in for Hazel and her treat, poses her and lifts the treat', () => {
    const { maze, shapes, calls } = staged(level)
    expect(shapes).toContain('ball')
    calls.length = 0
    maze.move('walk', 1)
    expect(calls).toEqual([['pose', 'walk', expect.closeTo(0.25)]])
    calls.length = 0
    maze.raise(0.8)
    expect(calls).toEqual([
      ['place', 0, 0.7, 0],
      ['scale', 1.4, 1.4, 1.4],
      ['turn', 48],
    ])
  })

  it('hides a different treat for each chapter, going round again after the last', () => {
    const treat = (chapter: string) => staged({ ...level, chapter }).asked[0]
    CHAPTERS.forEach(({ id }, at) => expect(treat(id)).toBe(etchModelUrl(TREATS[at % TREATS.length]!)))
    expect(treat('no such chapter')).toBe(etchModelUrl(TREATS[0]!))
  })

  it('has a line for every chapter, and a sound by number', () => {
    CHAPTERS.forEach((chapter, at) => expect(LINES).toContain(opening(chapter, at)))
    expect(soundUrls().cheer).toContain('/api/etch/')
  })
})

describe('the camera', () => {
  const hero = toWorld({ x: 1, y: 1 }, 9)

  it('puts north away from the viewer', () => {
    expect(hero).toEqual([-3, 0, 3])
  })

  it('comes closer chapter by chapter, and stands behind the way you face', () => {
    const whole = poseFor('whole', hero, 'north', 9, 1.5)
    const near = poseFor('near', hero, 'north', 9, 1.5)
    expect(whole.at).toEqual([0, 0, 0])
    expect(near.at).toEqual([-3, 0, 3])
    expect(near.from[1]).toBeLessThan(whole.from[1])
    expect(poseFor('behind', hero, 'north', 9, 1.5).from[2]).toBeLessThan(hero[2])
    expect(poseFor('behind', hero, 'south', 9, 1.5).from[2]).toBeGreaterThan(hero[2])
    expect(poseFor('behind', hero, 'east', 9, 1.5).from[0]).toBeLessThan(hero[0])
    expect(poseFor('behind', hero, 'west', 9, 1.5).from[0]).toBeGreaterThan(hero[0])
  })

  it('fits every hedge corner in the whole view', () => {
    const reach = Math.tan((32 * Math.PI) / 360)
    for (const [side, aspect] of [
      [7, 1],
      [7, 0.75],
      [9, 1.5],
    ] as const) {
      const [, y, z] = poseFor('whole', hero, 'north', side, aspect).from
      const length = Math.hypot(y, z)
      const [up, along] = [y / length, -z / length]
      for (const corner of [-side / 2, side / 2]) {
        const depth = length + corner * along - 0.8 * up
        expect(side / 2 / (depth * reach * aspect)).toBeLessThan(1)
        expect(Math.abs(0.8 * along + corner * up) / (depth * reach)).toBeLessThan(1)
      }
    }
  })

  it('can look out of the hero’s eyes, below the hedge tops', () => {
    const eyes = poseFor('first', hero, 'east', 9, 1.5)
    expect(eyes.from[1]).toBeLessThan(0.8)
    expect(eyes.at[0]).toBeGreaterThan(eyes.from[0])
  })

  it('glides there instead of jumping', () => {
    const from = { from: [0, 10, 0], at: [0, 0, 0] } as const
    const to = { from: [0, 0, 0], at: [2, 0, 0] } as const
    expect(glide(from, to, 0)).toEqual(from)
    const part = glide(from, to, 0.2)
    expect(part.from[1]).toBeGreaterThan(0)
    expect(part.from[1]).toBeLessThan(10)
    expect(glide(from, to, 10).at[0]).toBeCloseTo(2)
  })
})

describe('the lens over the maze', () => {
  const whole = poseFor('whole', [0, 0, 0], 'north', 9, 1.5)
  const behind = poseFor('behind', [0, 0, 0], 'north', 9, 1.5)

  it('is off from high over it and on close by', () => {
    expect(focusFor(whole, 9, 1.5)).toBeNull()
    expect(focusFor(behind, 9, 1.5)).toBeCloseTo(Math.hypot(3.7, 4.6), 5)
    expect(focusFor(poseFor('near', [0, 0, 0], 'north', 9, 1.5), 9, 1.5)).not.toBeNull()
  })

  it('stays off over the maze when the window is made narrower, while the camera glides out', () => {
    const now = glide(whole, poseFor('whole', [0, 0, 0], 'north', 9, 0.6), 1 / 60)
    expect(focusFor(now, 9, 0.6)).not.toBeNull() // by distance alone it would count as close
    expect(focusFor(now, 9, 0.6, true)).toBeNull()
  })

  it('goes by where the camera is on the way, not where it is bound', () => {
    expect(focusFor(glide(behind, whole, 1 / 60), 9, 1.5)).not.toBeNull()
    expect(focusFor(glide(whole, behind, 1 / 60), 9, 1.5)).toBeNull()
  })
})
