// What moves round a delivery without being part of it: the sea, what is on it and over it, and the trees. Only capable
// devices draw it, and it stays still for someone who has asked for less motion.
import type { Block, BlockScene } from '../../engine'
import { SEA } from './story'

export type Surroundings = {
  readonly width: number
  readonly depth: number
  /** The trees, with the way each was turned. */
  readonly trees: readonly (readonly [tree: Block, turn: number])[]
}

/** A number from 0 to 1 that is always the same for the same `n`. */
const roll = (n: number) => {
  const value = Math.sin(n * 91.7) * 43758.5453
  return value - Math.floor(value)
}

const TURN = 2 * Math.PI

/** Builds it all, and gives back what moves it on to a time in seconds. */
export function surround(scene: BlockScene, { width, depth, trees }: Surroundings): (time: number) => void {
  const moving: ((time: number) => void)[] = []
  const [halfWide, halfDeep] = [width / 2 + 0.03, depth / 2 + 0.03]

  // Surf that swells and sinks where the sea meets the cliffs: a soft edge of it, with flecks breaking off.
  const sides = [
    [0, -halfDeep, width, 0],
    [0, halfDeep, width, 0],
    [-halfWide, 0, 0, depth],
    [halfWide, 0, 0, depth],
  ] as const
  for (const [i, [x, z, long, deep]] of sides.entries()) {
    const edge = scene.add('box', { colour: '#dff4ff', glow: 0.2, solid: 0.55, at: [x, SEA, z] })
    moving.push(time => {
      const out = 0.2 + 0.08 * Math.sin(time * 1.4 + i)
      edge.scale(long ? long + out : out, 0.015, deep ? deep + out : out)
    })
    const length = long || deep
    for (let j = 0; j < length * 4; j += 1) {
      const n = i * 100 + j
      const along = roll(n) * length - length / 2
      const out = 0.08 + roll(n + 31) * 0.22
      const at = [x + (long ? along : Math.sign(x) * out), SEA, z + (long ? Math.sign(z) * out : along)] as const
      const fleck = scene.add('ball', { colour: '#ffffff', glow: 0.3, at })
      moving.push(time => {
        const size = Math.max(0, Math.sin(time * 1.6 + roll(n + 7) * TURN)) * (0.04 + roll(n + 13) * 0.06)
        fleck.scale(size, 0.015, size)
      })
    }
  }

  // Ripples that catch the light, drifting and coming and going.
  for (let i = 0; i < 90; i += 1) {
    const [x, z] = [roll(i) * 22 - 11, roll(i + 100) * 18 - 8]
    if (Math.abs(x) < halfWide + 0.6 && Math.abs(z) < halfDeep + 0.6) continue
    const ripple = scene.add('ball', { colour: '#8fd8f5', glow: 0.2, at: [x, SEA, z], size: [0.6, 0.02, 0.07] })
    moving.push(time => {
      const phase = time * (0.5 + roll(i + 200) * 0.5) + roll(i + 300) * TURN
      const size = Math.max(0, Math.sin(phase))
      ripple.place(x + Math.sin(phase / 2) * 0.3, SEA + 0.01, z)
      ripple.scale(0.7 * size, 0.02, 0.07 * size)
    })
  }

  // Two little boats, one each side.
  for (const [i, side] of [-1, 1].entries()) {
    const boat = scene.group()
    scene.add('ball', { colour: '#b5533c', at: [0, 0.05, 0], size: [1, 0.24, 0.36], on: boat })
    scene.add('post', { colour: '#6b5b4a', at: [0, 0.45, 0], size: [0.035, 0.75, 0.035], on: boat })
    scene.add('cone', { colour: i ? '#ffe8a3' : '#ffffff', at: [0.17, 0.55, 0], size: [0.34, 0.66, 0.02], on: boat })
    moving.push(time => {
      const bob = Math.sin(time * 1.3 + i * 2)
      boat.place(side * (halfWide + 1.5) + Math.sin(time * 0.11 + i) * 0.5, SEA + 0.06 + bob * 0.04, i * 2 - 0.5)
      boat.turn(side * 25, 0, bob * 5)
    })
  }

  // Gulls wheeling out over the water, behind the island.
  for (let i = 0; i < 3; i += 1) {
    const gull = scene.group()
    const body = scene.add('ball', { colour: '#ffffff', size: [0.06, 0.05, 0.16], on: gull })
    body.place(0, 0, 0)
    const wings = [-1, 1].map(side => {
      const wing = scene.group(gull)
      scene.add('box', { colour: '#e8eef2', at: [side * 0.11, 0, 0], size: [0.2, 0.012, 0.09], on: wing })
      return [wing, side] as const
    })
    moving.push(time => {
      const angle = time * 0.35 + (i * TURN) / 3
      gull.place(Math.sin(angle) * (halfWide + 0.4), 0.2 + 0.2 * Math.sin(time + i), halfDeep + 1.7 + Math.cos(angle) * 0.7)
      gull.turn((angle * 180) / Math.PI + 90)
      for (const [wing, side] of wings) wing.turn(side * 28, 0, side * 28 * Math.sin(time * 6 + i)) // swept back, and beating
    })
  }

  // Butterflies, low over the grass.
  for (const [i, colour] of ['#ff8fb1', '#ffd23d'].entries()) {
    const butterfly = scene.group()
    const wings = [-1, 1].map(side => {
      const wing = scene.group(butterfly)
      scene.add('ball', { colour, at: [side * 0.045, 0, 0], size: [0.09, 0.012, 0.07], on: wing })
      return [wing, side] as const
    })
    moving.push(time => {
      const way = time * (0.23 + i * 0.07) + i * 3
      const [x, z] = [Math.sin(way) * halfWide * 0.8, Math.sin(way * 1.7 + i) * halfDeep * 0.8]
      butterfly.place(x, 0.45 + 0.12 * Math.sin(time * 2.3 + i), z)
      butterfly.turn((Math.atan2(Math.cos(way), Math.cos(way * 1.7 + i)) * 180) / Math.PI)
      for (const [wing, side] of wings) wing.turn(0, 0, side * 55 * Math.abs(Math.sin(time * 9 + i)))
    })
  }

  for (const [i, [tree, turn]] of trees.entries()) moving.push(time => tree.turn(turn, 0, 2.2 * Math.sin(time * 1.1 + i * 1.7)))

  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const move = (time: number) => {
    for (const one of moving) one(time)
  }
  move(0)
  return still ? () => undefined : move
}
