// Where the maze is watched from: high over all of it, closer over the hero, or behind them. The view glides from one to
// the next (`glide`), so coming down into the maze is one movement and not a jump.
import { standBack } from '../../engine/block-scene'
import type { Camera, Heading, Spot } from './rules'

export type Place = readonly [x: number, y: number, z: number]
export type Pose = { readonly from: Place; readonly at: Place }

/** A cell's place in the scene, in metres, with the maze centred and north away from the viewer. */
export const toWorld = ({ x, y }: Spot, side: number): Place => [x - (side - 1) / 2, 0, (side - 1) / 2 - y]

const AHEAD: Record<Heading, readonly [x: number, z: number]> = { north: [0, 1], east: [1, 0], south: [0, -1], west: [-1, 0] }

export function poseFor(mode: Camera, hero: Place, facing: Heading, side: number, aspect: number): Pose {
  const [x, , z] = hero
  if (mode === 'behind') {
    const [dx, dz] = AHEAD[facing]
    return { from: [x - dx * 2.6, 4.6, z - dz * 2.6], at: [x + dx * 1.1, 0, z + dz * 1.1] }
  }
  // Almost straight down: a little lean shows the hedges have height.
  const away = standBack(side, side, aspect, 0.8) * (mode === 'near' ? 0.6 : 1)
  const [cx, cz] = mode === 'near' ? [x, z] : [0, 0]
  return { from: [cx, away * 0.97, cz - away * 0.26], at: [cx, 0, cz] }
}

const mix = (a: Place, b: Place, share: number): Place => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
  a[2] + (b[2] - a[2]) * share,
]

/** Part of the way there, the same part each second however fast the frames come. */
export function glide(now: Pose, to: Pose, seconds: number): Pose {
  const share = 1 - Math.exp(-3 * seconds)
  return { from: mix(now.from, to.from, share), at: mix(now.at, to.at, share) }
}
