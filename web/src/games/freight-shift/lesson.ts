// What Pip the glove says while the player loads a first van: two things, picked up, turned as needed and put down.
import type { Step } from '../../tutorial'
import { blocked, clashes, type Job, type Packed, type Piece, type Pose, squares } from './rules'
import type { Scene } from './depot'

export const LESSON = {
  hello: 'Hello! I am Pip, the helpful glove. Let us load a van!',
  lift: 'Tap this to pick it up.',
  turn: 'Now tap it twice, and watch it swing round.',
  put: 'Tap this square to put it down.',
  next: 'Good. Now pick up the other one.',
  stuck: 'If you are ever stuck, tap Marlow. Marlow likes to help.',
  go: 'It is all in! Press Dispatch.',
} as const

/** Every way one piece can go in beside those already planned, the fewest taps of Turn first. */
function poses(job: Job, piece: Piece, plan: Packed) {
  const all: { turns: number; pose: Pose }[] = []
  for (const turns of [0, 1, 2, 3])
    for (let z = 0; z < job.rows; z += 1)
      for (let x = 0; x < job.columns; x += 1) {
        const pose = { x, z, turn: (piece.turn + turns) % 4 }
        if (!clashes(job, piece, pose, plan).length) all.push({ turns, pose })
      }
  return all
}

/** The squares a piece covers lying this way, wherever it is put: a bench half round lies as it did. */
function lie(piece: Piece, turn: number) {
  const cells = squares(piece, { x: 0, z: 0, turn })
  const [left, top] = [Math.min(...cells.map(([x]) => x)), Math.min(...cells.map(([, z]) => z))]
  return cells
    .map(([x, z]) => `${x - left},${z - top}`)
    .sort()
    .join(' ')
}

/**
 * Where Pip has each piece go, or null for a job that Pip does not teach. The first is turned as little as will do, and
 * the second is turned if any such place for the first leaves room to, so that turning is taught even in a van with
 * squares to spare.
 */
export function planFor(job: Job): Packed | null {
  const [first, second] = job.pieces
  if (job.stops.length || job.pieces.length !== 2) return null
  let best: { score: number; plan: Packed } | null = null
  for (const a of poses(job, first!, {})) {
    const one = { [first!.id]: a.pose }
    const rest = poses(job, second!, one).filter(b => !blocked(job, { ...one, [second!.id]: b.pose }))
    if (!rest.length) continue
    const turned = rest.find(b => lie(second!, b.pose.turn) !== lie(second!, second!.turn))
    const score = a.turns * 2 + (turned ? 0 : 1)
    if (!best || score < best.score) best = { score, plan: { ...one, [second!.id]: (turned ?? rest[0]!).pose } }
  }
  return best?.plan ?? null
}

/** Pip's steps through a job, for the van as it is now. The last is over when Dispatch is pressed, which ends them all. */
export function lesson(job: Job, plan: Packed, van: Scene, asks: string): readonly Step[] {
  const pieces = job.pieces.flatMap((piece, n): Step[] => {
    const pose = plan[piece.id]!
    const down = !!van.packed[piece.id]
    const held = van.held?.id === piece.id
    const ask = (say: string, at: string, over: boolean): Step => ({ say, at, todo: true, over })
    return [
      ask(n ? LESSON.next : LESSON.lift, `piece-${piece.id}`, held || down),
      // One step, however many taps it takes.
      ...(pose.turn === piece.turn ? [] : [ask(LESSON.turn, `turn-${piece.id}`, down || (held && van.held!.turn === pose.turn))]),
      ask(LESSON.put, `square-${pose.x}-${pose.z}`, down),
    ]
  })
  return [
    { say: LESSON.hello, at: 'picture', mood: 'wave' },
    { say: asks, at: 'picture' },
    ...pieces,
    { say: LESSON.stuck, at: 'marlow' },
    { say: LESSON.go, at: 'dispatch', todo: true, over: false },
  ]
}
