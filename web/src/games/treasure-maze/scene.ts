// The maze built from blocks: hedges, grass, the hero, the treasure, mud and the trail of where the hero has been.
import type { Block, BlockScene } from '../../engine'
import { toWorld } from './camera'
import { type Heading, HEADINGS, isOpen, type Level, type Spot } from './rules'

export type Maze = {
  readonly hero: Block
  /** Stands the hero at this place in the scene, facing this way. */
  readonly stand: (at: readonly [number, number, number], facing: Heading) => void
  /** Shows the trail over these cells, the newest last; `lasting` of them, or all when null. */
  readonly trail: (cells: readonly Spot[], lasting: number | null) => void
  /** Takes the key up and swings the gate away. */
  readonly unlock: () => void
  /** Pops the treasure chest open. */
  readonly open: () => void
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
      } else {
      }
    }
  })
  const rows = level.grid.length
  // z runs from the north row downwards: the corner is the north-west one.
  scene.hedge({ wall: (x, y) => !isOpen(level.grid, { x, y }), width: side, depth: rows }, [-side / 2, 0, side / 2], 7)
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

  const chest = scene.group()
  chest.place(...at(level.treasure, 0))
  scene.add('box', { colour: '#8d5524', at: [0, 0.2, 0], size: [0.6, 0.4, 0.45], on: chest })
  const lid = scene.group(chest)
  lid.place(0, 0.4, 0.22)
  scene.add('box', { colour: '#a0672f', at: [0, 0.08, -0.22], size: [0.62, 0.16, 0.47], on: lid })
  scene.add('box', { colour: '#ffd54f', at: [0, 0.3, -0.24], size: [0.12, 0.16, 0.04], glow: 0.4, on: chest })

  const hero = scene.group()
  scene.add('post', { colour: '#e53935', at: [0, 0.3, 0], size: [0.45, 0.45, 0.45], on: hero })
  scene.add('ball', { colour: '#ffcc80', at: [0, 0.68, 0], size: [0.4, 0.4, 0.4], on: hero })
  // A nose, so the way the hero faces can be seen from above.
  scene.add('ball', { colour: '#ff8a65', at: [0, 0.66, 0.22], size: [0.14, 0.14, 0.14], on: hero })

  return {
    hero,
    stand: (place, facing) => {
      hero.place(...place)
      hero.turn(HEADINGS.indexOf(facing) * 90)
    },
    trail: (cells, lasting) => {
      for (const dot of trail.values()) dot.visible(false)
      for (const cell of lasting === null ? cells : cells.slice(-lasting)) trail.get(`${cell.x},${cell.y}`)!.visible(true)
    },
    unlock: () => locks.visible(false),
    open: () => lid.turn(0, 70),
  }
}
