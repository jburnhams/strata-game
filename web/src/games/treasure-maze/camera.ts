// Where the maze is watched from: high over all of it, closer over the hero, or behind them. The view glides from one to
// the next (`glide`), so coming down into the maze is one movement and not a jump.
import { standBack } from '../../engine/block-scene'
import type { Camera, Heading, Spot } from './rules'

export type Place = readonly [x: number, y: number, z: number]
export type Pose = { readonly from: Place; readonly at: Place }

/** A cell's place in the scene, in metres, with the maze centred and north away from the viewer. */
export const toWorld = ({ x, y }: Spot, side: number): Place => [x - (side - 1) / 2, 0, (side - 1) / 2 - y]

/** How steeply the maze is looked down on: almost straight, with a little lean to show the hedges have height. */
const STEEP = Math.atan2(0.97, 0.26)
const HEDGE = 0.8

const AHEAD: Record<Heading, readonly [x: number, z: number]> = { north: [0, 1], east: [1, 0], south: [0, -1], west: [-1, 0] }

/** `first` is a choice of view from behind, not a camera of any level: out of the hero's own eyes. */
export type View = Camera | 'first'

export function poseFor(mode: View, hero: Place, facing: Heading, side: number, aspect: number): Pose {
  const [x, , z] = hero
  if (mode === 'first') {
    const [dx, dz] = AHEAD[facing]
    return { from: [x - dx * 0.3, 0.62, z - dz * 0.3], at: [x + dx * 1.5, 0.35, z + dz * 1.5] }
  }
  if (mode === 'behind') {
    const [dx, dz] = AHEAD[facing]
    return { from: [x - dx * 2.6, 4.6, z - dz * 2.6], at: [x + dx * 1.1, 0, z + dz * 1.1] }
  }
  // Hedge tops stand nearer the camera than the floor, so their corners need that much more room at the sides.
  const fit = standBack(side, side, aspect, HEDGE, STEEP) + HEDGE * Math.sin(STEEP)
  const away = fit * (mode === 'near' ? 0.6 : 1)
  const [cx, cz] = mode === 'near' ? [x, z] : [0, 0]
  return { from: [cx, away * Math.sin(STEEP), cz - away * Math.cos(STEEP)], at: [cx, 0, cz] }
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

const apart = ({ from, at }: Pose) => Math.hypot(from[0] - at[0], from[1] - at[1], from[2] - at[2])

/**
 * How far off the lens is sharp, or nothing for all of it. It goes by where the camera is, not where it is bound, so the
 * blur comes and goes once the camera is mostly there. From high over the maze all of it is the puzzle; the closest
 * view from above stands at 0.6 of that height and those from behind the hero nearer still.
 *
 * `clear` says the view is already clear over the maze and staying there. It then stays clear: a window made narrower
 * moves the overhead view off, and the camera, still gliding out to it, would count as close for a moment.
 */
export function focusFor(pose: Pose, side: number, aspect: number, clear = false): number | null {
  if (clear) return null
  const away = apart(pose)
  return away < 0.8 * apart(poseFor('whole', [0, 0, 0], 'north', side, aspect)) ? away : null
}
