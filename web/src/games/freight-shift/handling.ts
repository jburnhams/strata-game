// Handling the cargo with a mouse or a finger: what is under the pointer, where a piece in the hand would land, and where one
// put down on the apron finds room. All in the floor's squares, the apron carrying on off its near side.
import { type Cell, type Job, type Packed, type Piece, type Pose, squares } from './rules'

/** How high up a thing can be pressed, in metres. */
const TALL = 0.8

/** A line into the picture, in the floor's squares and metres of height. */
export type Sight = { readonly from: readonly [x: number, y: number, z: number]; readonly way: readonly [x: number, y: number, z: number] }

/** Where the line meets the floor. */
export function floorUnder({ from, way }: Sight): Cell | null {
  if (way[1] >= 0) return null
  const far = -from[1] / way[1]
  return [from[0] + way[0] * far, from[2] + way[2] * far]
}

/** How far along the line it enters the block over a square, if it does. */
function meets({ from, way }: Sight, [x, z]: Cell): number | null {
  let [enters, leaves] = [0, Number.POSITIVE_INFINITY]
  const sides = [
    [x - 0.5, x + 0.5],
    [0, TALL],
    [z - 0.5, z + 0.5],
  ]
  for (const [axis, [low, high]] of sides.entries()) {
    const [a, b] = [(low! - from[axis]!) / way[axis]!, (high! - from[axis]!) / way[axis]!]
    // A line along a side, from between the two, divides to the two infinities, which leave the others to say.
    enters = Math.max(enters, Math.min(a, b))
    leaves = Math.min(leaves, Math.max(a, b))
  }
  return enters <= leaves ? enters : null
}

/** The nearest piece the line touches anywhere, given where each one stands. */
export function pieceAt(job: Job, stand: Packed, sight: Sight): Piece | null {
  let best: { far: number; piece: Piece } | null = null
  for (const piece of job.pieces)
    for (const cell of squares(piece, stand[piece.id]!)) {
      const far = meets(sight, cell)
      if (far !== null && (!best || far < best.far)) best = { far, piece }
    }
  return best?.piece ?? null
}

/** A piece's squares round its dot, and the box round them. */
function box(piece: Piece, turn: number) {
  const cells = squares(piece, { x: 0, z: 0, turn })
  const [xs, zs] = [cells.map(c => c[0]), cells.map(c => c[1])]
  return { cells, left: Math.min(...xs), right: Math.max(...xs), far: Math.min(...zs), near: Math.max(...zs) }
}

/** Whether a point of the floor is the van's, not the apron's. */
export const onVan = (job: Job, [x, z]: Cell) => x >= -0.7 && x < job.columns && z > -1 && z < job.rows - 0.5

/** Whether a point is on the cab, which is no place for anything. */
export const onCab = (job: Job, [x, z]: Cell) => x < -0.7 && x > -2.4 && z > -1 && z < job.rows - 0.5

/** Where Marlow stands, which nothing is put down on. */
export const marlowsSquare = (job: Job): Cell => [-1.8, job.rows + 0.4]

const within = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high)) + 0 // no -0

/** Where a piece held over this point of the van would stand: its middle as near the point as the squares allow, and not off
 * the floor if the floor can hold it. */
export function aimed(job: Job, piece: Piece, turn: number, [x, z]: Cell): Pose {
  const { left, right, far, near } = box(piece, turn)
  return {
    x: within(Math.round(x - (left + right) / 2), -left, job.columns - 1 - right),
    z: within(Math.round(z - (far + near) / 2), -far, job.rows - 1 - near),
    turn,
  }
}

/** The room nearest to a point of the apron for a piece, clear of the others waiting there. */
export function parked(job: Job, piece: Piece, turn: number, [x, z]: Cell, others: readonly Cell[]): Pose {
  const { cells, left, right, far, near } = box(piece, turn)
  const spare = Math.max(job.columns + 1, 4) - job.columns
  const [wantX, wantZ] = [x - (left + right) / 2, z - (far + near) / 2]
  const [low, high, front] = [-spare / 2 - 0.5 - left, job.columns - 0.5 + spare / 2 - right, job.rows + 0.4 - far]
  const free = (px: number, pz: number) =>
    cells.every(([cx, cz]) => others.every(([ox, oz]) => Math.abs(px + cx - ox) > 0.99 || Math.abs(pz + cz - oz) > 0.99))
  let best: { off: number; x: number; z: number } | null = null
  // Further out a row at a time, until there is a place nearer than the next row could be.
  for (let pz = front; !best || pz - wantZ <= best.off; pz += 0.25)
    for (let px = low; px <= Math.max(low, high); px += 0.25) {
      const off = Math.hypot(px - wantX, pz - wantZ)
      if ((!best || off < best.off) && free(px, pz)) best = { off, x: px, z: pz }
    }
  return { x: best.x, z: best.z, turn }
}
