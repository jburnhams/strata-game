// The server's rules (src/strata_game/freight_shift.py), for the game to judge by. `mocks/freight-shift-runs.json` holds the
// two to the same answers.
import type { Schema } from '../../api'

export type Job = Schema<'Job'>
export type Piece = Job['pieces'][number]
export type Pose = { readonly x: number; readonly z: number; readonly turn: number }
export type Cell = readonly [x: number, z: number]
/** Where each piece that is in the van stands, by its id. The rest are on the apron. */
export type Packed = Readonly<Record<string, Pose>>
export type Blocked = readonly [stop: number, wanted: string, inTheWay: string]

export function turned([x, z]: Cell, turn: number): Cell {
  let [a, b] = [x, z]
  for (let n = 0; n < turn % 4; n += 1) [a, b] = [b, -a]
  return [a + 0, b + 0] // no -0
}

/** The squares a piece covers with its dot on (x, z). */
export function squares(piece: Piece, pose: Pose): Cell[] {
  const [ax, az] = piece.cells[0] as Cell
  return (piece.cells as Cell[]).map(([x, z]) => {
    const [dx, dz] = turned([x - ax, z - az], pose.turn)
    return [pose.x + dx, pose.z + dz]
  })
}

const key = ([x, z]: Cell) => `${x},${z}`

/** Which piece stands on each square. */
export function occupied(job: Job, packed: Packed): Map<string, string> {
  const taken = new Map<string, string>()
  for (const piece of job.pieces) {
    const pose = packed[piece.id]
    if (pose) for (const cell of squares(piece, pose)) taken.set(key(cell), piece.id)
  }
  return taken
}

export const inside = (job: Job, [x, z]: Cell) => x >= 0 && x < job.columns && z >= 0 && z < job.rows

/** The squares of a pose that are off the floor or on another piece; none when it can stand there. */
export function clashes(job: Job, piece: Piece, pose: Pose, packed: Packed): Cell[] {
  const taken = occupied(job, packed)
  return squares(piece, pose).filter(cell => !inside(job, cell) || (taken.get(key(cell)) ?? piece.id) !== piece.id)
}

/** The first stop that cannot be made, for a load that is all in: a due piece slides straight to the doors. */
export function blocked(job: Job, packed: Packed): Blocked | null {
  const aboard = new Map(job.pieces.map(piece => [piece.id, squares(piece, packed[piece.id]!)]))
  for (let stop = 1; stop <= job.stops.length; stop += 1) {
    const due = job.pieces.filter(piece => piece.stop === stop).map(piece => piece.id)
    while (due.length) {
      let stuck: [string, string] | null = null
      let left = false
      for (const [at, ident] of due.entries()) {
        const path = new Set<string>()
        for (const [x, z] of aboard.get(ident)!) for (let far = x + 1; far < job.columns; far += 1) path.add(key([far, z]))
        const other = [...aboard].find(([name, cells]) => name !== ident && cells.some(cell => path.has(key(cell))))
        if (!other) {
          aboard.delete(ident)
          due.splice(at, 1)
          left = true
          break
        }
        stuck ??= [ident, other[0]]
      }
      if (!left) return [stop, ...stuck!]
    }
  }
  return null
}

/** A way of getting the whole load in, and out again in order, that leaves the pieces in `keep` where they are. */
export function solve(job: Job, keep: Packed = {}): Packed | null {
  const order = job.pieces.filter(piece => !keep[piece.id]).toSorted((a, b) => b.cells.length - a.cells.length)
  const place = (at: number, so: Packed): Packed | null => {
    const piece = order[at]
    if (!piece) return blocked(job, so) ? null : so
    for (let turn = 0; turn < 4; turn += 1)
      for (let x = 0; x < job.columns; x += 1)
        for (let z = 0; z < job.rows; z += 1) {
          if (clashes(job, piece, { x, z, turn }, so).length) continue
          const found = place(at + 1, { ...so, [piece.id]: { x, z, turn } })
          if (found) return found
        }
    return null
  }
  return place(0, keep)
}

/** One useful edit towards an answer: the piece and where it goes. What is already in the van stays if it can. */
export function hint(job: Job, packed: Packed): { readonly piece: Piece; readonly pose: Pose } | null {
  const whole = solve(job, packed)
  const right = whole ?? solve(job)
  if (!right) return null
  const same = (piece: Piece) => {
    const now = packed[piece.id]
    return now && squares(piece, now).map(key).toSorted().join() === squares(piece, right[piece.id]!).map(key).toSorted().join()
  }
  const piece = job.pieces.find(one => !same(one))
  return piece ? { piece, pose: right[piece.id]! } : null
}
