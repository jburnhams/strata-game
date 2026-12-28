// The maze as it is built: the living hedge (hedge.ts), Hazel and the treat from Etch (cast.ts), and grass, mud and the trail of
// where the hero has been from plain blocks.
import type { Block, BlockScene } from '../../engine'
import { toWorld } from './camera'
import { addHazel, addTreat, type Move, MOVES, TREATS } from './cast'
import { CHAPTERS } from './chapters'
import { plantHedge } from './hedge'
import { type Heading, HEADINGS, isOpen, type Level, type Spot } from './rules'

export type Maze = {
  readonly hero: Block
  /** Stands the hero at this place in the scene, facing this way. */
  readonly stand: (at: readonly [number, number, number], facing: Heading) => void
  /** Shows the trail over these cells, the newest last; `lasting` of them, or all when null. */
  readonly trail: (cells: readonly Spot[], lasting: number | null) => void
  /** Takes the key up and swings the gate away. */
  readonly unlock: () => void
  /** Holds Hazel at this many seconds into one of her moves. */
  readonly move: (name: Move, seconds: number) => void
  /** Lifts the treat up and turns it, this many seconds after it was found. */
  readonly raise: (seconds: number) => void
  /** Lets the leaves and the creatures move on by this many seconds. */
  readonly live: (seconds: number) => void
}

export function buildMaze(scene: BlockScene, level: Level): Maze {
  const side = level.grid.length
  const at = (spot: Spot, y: number) => {
    const [x, , z] = toWorld(spot, side)
    return [x, y, z] as const
  }
  scene.add('box', { colour: '#7cb342', at: [0, -0.1, 0], size: [side, 0.2, side] })
  const trail = new Map<string, Block>()
  level.grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const spot = { x, y }
      if (isOpen(level.grid, spot)) {
        const dot = scene.add('post', { colour: '#ffe082', at: at(spot, 0.02), size: [0.28, 0.04, 0.28] })
        dot.visible(false)
        trail.set(`${x},${y}`, dot)
      }
    }
  })
  for (const trap of level.traps) {
    scene.add('post', { colour: '#6d4c41', at: at(trap, 0.04), size: [0.9, 0.08, 0.9] })
    scene.add('ball', { colour: '#8d6e63', at: at(trap, 0.08), size: [0.25, 0.15, 0.25] })
  }
  const locks = scene.group()
  if (level.gate) {
    const gate = at(level.gate, 0)
    // Bars across the passage, whichever way it runs.
    const across = isOpen(level.grid, { x: level.gate.x - 1, y: level.gate.y }) ? 'z' : 'x'
    for (const offset of [-0.33, 0, 0.33]) {
      const post = across === 'x' ? [gate[0] + offset, 0.35, gate[2]] : [gate[0], 0.35, gate[2] + offset]
      scene.add('post', { colour: '#8d5524', at: [post[0]!, post[1]!, post[2]!], size: [0.14, 0.7, 0.14], on: locks })
    }
    const rail: [number, number, number] = across === 'x' ? [1, 0.1, 0.08] : [0.08, 0.1, 1]
    scene.add('box', { colour: '#a0672f', at: [gate[0], 0.5, gate[2]], size: rail, on: locks })
  }
  if (level.key) {
    const [x, , z] = at(level.key, 0)
    scene.add('ball', { colour: '#ffd54f', at: [x - 0.15, 0.3, z], size: [0.26, 0.26, 0.12], glow: 0.5, on: locks })
    scene.add('box', { colour: '#ffd54f', at: [x + 0.14, 0.3, z], size: [0.36, 0.08, 0.08], glow: 0.5, on: locks })
    scene.add('box', { colour: '#ffd54f', at: [x + 0.24, 0.22, z], size: [0.08, 0.12, 0.08], glow: 0.5, on: locks })
  }

  const treasure = scene.group()
  treasure.place(...at(level.treasure, 0))
  const chapter = CHAPTERS.findIndex(({ id }) => id === level.chapter)
  const treat = addTreat(scene, TREATS[Math.max(0, chapter) % TREATS.length]!, treasure)

  const hero = scene.group()
  const hazel = addHazel(scene, hero)
  const hedge = plantHedge(scene, level.grid)

  return {
    hero,
    live: hedge.live,
    stand: (place, facing) => {
      hero.place(...place)
      hero.turn(HEADINGS.indexOf(facing) * 90)
    },
    trail: (cells, lasting) => {
      for (const dot of trail.values()) dot.visible(false)
      for (const cell of lasting === null ? cells : cells.slice(-lasting)) trail.get(`${cell.x},${cell.y}`)!.visible(true)
    },
    unlock: () => locks.visible(false),
    move: (name, seconds) => hazel.pose(name, (seconds % MOVES[name]) / MOVES[name]),
    raise: seconds => {
      const up = Math.min(1, seconds / 0.8)
      treat.place(0, up * 0.7, 0)
      treat.scale(1 + up * 0.4, 1 + up * 0.4, 1 + up * 0.4)
      treat.turn(seconds * 60)
    },
  }
}
