// What moving does in a maze: pure, so it is tested without a picture. A cell is `x` east and `y` south; a `#` is a wall.
import data from './levels.json'

export type Heading = 'north' | 'east' | 'south' | 'west'
export type Turn = 'ahead' | 'right' | 'back' | 'left'
export type Camera = 'whole' | 'near' | 'behind'
export type Spot = { readonly x: number; readonly y: number }

export type Level = {
  /** An extra maze of its chapter, offered once the next one is open. */
  readonly bonus?: boolean
  readonly id: string
  readonly name: string
  readonly chapter: string
  readonly grid: readonly string[]
  readonly start: Spot
  readonly facing: Heading
  readonly treasure: Spot
  readonly traps: readonly Spot[]
  /** A locked gate on the way and the key that opens it, in the chapters that have them. */
  readonly gate?: Spot | null
  readonly key?: Spot | null
  readonly point: boolean
  readonly camera: Camera
  readonly study: number | null
  readonly zooms: number | null
  readonly overview: boolean
  readonly trail: number | null
}

export const LEVELS = data as readonly Level[]

export const HEADINGS: readonly Heading[] = ['north', 'east', 'south', 'west']
const TURNS: readonly Turn[] = ['ahead', 'right', 'back', 'left']
const STEPS: Record<Heading, Spot> = { north: { x: 0, y: -1 }, east: { x: 1, y: 0 }, south: { x: 0, y: 1 }, west: { x: -1, y: 0 } }

export const step = (at: Spot, way: Heading): Spot => ({ x: at.x + STEPS[way].x, y: at.y + STEPS[way].y })
export const same = (a: Spot, b: Spot) => a.x === b.x && a.y === b.y
export const isOpen = (grid: readonly string[], { x, y }: Spot) => (grid[y]?.[x] ?? '#') !== '#'
export const waysFrom = (grid: readonly string[], at: Spot) => HEADINGS.filter(way => isOpen(grid, step(at, way)))

/** The way meant by "left" for someone facing `facing`. */
export const headingOf = (facing: Heading, turn: Turn) => HEADINGS[(HEADINGS.indexOf(facing) + TURNS.indexOf(turn)) % 4]!
const opposite = (way: Heading) => headingOf(way, 'back')

export type Walk = {
  /** The cells walked over, in order, without the one it started on. */
  readonly cells: readonly Spot[]
  /** Which way the walker faces at the end. */
  readonly facing: Heading
  readonly end: 'stopped' | 'trapped' | 'found' | 'wall'
}

const ended = (level: Level, at: Spot): Walk['end'] | null =>
  level.traps.some(trap => same(trap, at)) ? 'trapped' : same(level.treasure, at) ? 'found' : null

/** Which way it is from a cell to the one beside it. */
export const towards = (from: Spot, to: Spot) => HEADINGS.find(way => same(step(from, way), to))!

/** One room that way: what an arrow does while the maze is seen from above. */
export function hop(level: Level, from: Spot, way: Heading): Walk {
  const cells: Spot[] = []
  let at = from
  for (let n = 0; n < 2 && isOpen(level.grid, step(at, way)); n += 1) {
    at = step(at, way)
    cells.push(at)
    const end = ended(level, at)
    if (end) return { cells, facing: way, end }
  }
  return { cells, facing: way, end: cells.length ? 'stopped' : 'wall' }
}

/** One square straight ahead: what Ahead does from behind the hero, where the turning is the player's to do. */
export function ahead(level: Level, from: Spot, way: Heading): Walk {
  const at = step(from, way)
  if (!isOpen(level.grid, at)) return { cells: [], facing: way, end: 'wall' }
  return { cells: [at], facing: way, end: ended(level, at) ?? 'stopped' }
}

/** Whether a held Ahead walks on from this cell: there is a way straight on, and none off to the side. */
export const goesOn = (level: Level, at: Spot, way: Heading) =>
  isOpen(level.grid, step(at, way)) && waysFrom(level.grid, at).every(next => next === way || next === opposite(way))

/**
 * Along that way and round its bends until there is a choice to make, a dead end, a trap or the treasure: what pressing
 * the maze does, so nobody has to steer into walls.
 */
export function follow(level: Level, from: Spot, way: Heading): Walk {
  const cells: Spot[] = []
  let at = from
  let facing = way
  while (isOpen(level.grid, step(at, facing))) {
    at = step(at, facing)
    cells.push(at)
    const end = ended(level, at)
    if (end) return { cells, facing, end }
    const on = waysFrom(level.grid, at).filter(next => next !== opposite(facing))
    if (on.length !== 1 || same(at, level.start)) break
    facing = on[0]!
  }
  return { cells, facing, end: cells.length ? 'stopped' : 'wall' }
}

/**
 * Where pressing a cell takes the hero: along one open way, only as far as the next split, so pressing the treasure does
 * not solve the maze. Null when the cell is not on such a way.
 */
export function reach(level: Level, from: Spot, to: Spot): Walk | null {
  for (const way of HEADINGS) {
    const walk = follow(level, from, way)
    const index = walk.cells.findIndex(cell => same(cell, to))
    if (index < 0) continue
    const cells = walk.cells.slice(0, index + 1)
    const before = cells.length > 1 ? cells[cells.length - 2]! : from
    return { cells, facing: towards(before, to), end: index === walk.cells.length - 1 ? walk.end : 'stopped' }
  }
  return null
}

/** The level as it walks while its gate is shut: the gate is as good as hedge. */
export function locked(level: Level): Level {
  if (!level.gate) return level
  const { x, y } = level.gate
  const grid = level.grid.map((row, at) => (at === y ? `${row.slice(0, x)}#${row.slice(x + 1)}` : row))
  return { ...level, grid }
}

/** The shortest safe way between two cells, both included; empty when there is none. */
function wayBetween(level: Level, from: Spot, to: Spot): Spot[] {
  const key = ({ x, y }: Spot) => `${x},${y}`
  const before = new Map<string, Spot | null>([[key(from), null]])
  const queue: Spot[] = [from]
  for (const at of queue) {
    if (same(at, to)) {
      const way = [at]
      for (let back = before.get(key(at)); back; back = before.get(key(back))) way.unshift(back)
      return way
    }
    for (const next of waysFrom(level.grid, at).map(way => step(at, way))) {
      if (!before.has(key(next)) && !level.traps.some(trap => same(trap, next))) {
        before.set(key(next), at)
        queue.push(next)
      }
    }
  }
  return []
}

/** The shortest safe way to the treasure, by way of the key where there is a gate. Every level has one. */
export function safeWay(level: Level): readonly Spot[] {
  if (!level.key) return wayBetween(level, level.start, level.treasure)
  const toKey = wayBetween(locked(level), level.start, level.key)
  const on = wayBetween(level, level.key, level.treasure)
  return toKey.length && on.length ? [...toKey, ...on.slice(1)] : []
}
