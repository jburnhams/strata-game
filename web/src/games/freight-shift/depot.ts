// The depot as this game sees it: the van, built from one-square pieces for whatever floor the job has, the cargo, and
// Marlow. Metres, one to a square; x from the cab to the rear doors, z towards the apron and the viewer, the floor at 0.
//
// The engine's world is left-handed and it turns a glTF model's X about to fit, so with the camera on +Z the world's +X is on
// the screen's left. Everything here is counted as the models are (x to the right) and goes into the world through `kit`,
// `middle` and `shape`, which turn x, and a turn, the other way.
import { type Block, type Room, type RoomOptions, type Spot } from '../../engine'
import { base, MARLOW, model, thing } from './assets'
import { type Finish, finishOf, liveryOf } from './finishes'
import { type Cell, inside, type Job, type Packed, type Piece, type Pose, squares, turned } from './rules'
import type { Heft } from './weights'

type Place = [x: number, y: number, z: number]

const ROAD = -0.6
/** How high a piece in the hand hangs. */
const HELD = 0.95
/** How far up the models' own `dropped` move starts. */
const FALL = 0.55
/** The top of the tag over a piece with somewhere to go. */
const TAG = 1.05
/** The moves strata-etch's `makers/freight_damage.py` gives every piece of cargo, and the seconds each is played in. The first
 * two end as they began; `broken` holds until it is mended. */
const MOVES = { bumped: 1.1, dropped: 1.3, broken: 1.7 } as const
export type Move = keyof typeof MOVES
const GRAVITY = 9.8
/** How high a base's boards are, in metres: what stands on one starts there. */
const DECK = 0.045
/** Seconds into `dropped` that the piece meets the floor. */
const LANDS = Math.sqrt((2 * FALL) / GRAVITY)
const MENDING = 0.7
/** The colour of a plain stand-in for each piece, so they can be told apart without the models. */
const PLAIN: Record<string, string> = {
  piano: '#3b3340',
  'chaise-sofa': '#a8304f',
  'corner-desk': '#b98a50',
  'corner-counter': '#2b7f80',
  'curly-seat': '#6a5aa8',
  'stage-plane': '#d8402f',
  canoe: '#2f7a55',
  bench: '#b3363f',
  'long-bench': '#b07c46',
  sofa: '#1f7a80',
  'corner-seat': '#d39a26',
  'corner-seat-b': '#6f8f3a',
  crate: '#c99b5f',
  'tea-chest': '#d8c08a',
  harp: '#c9a13b',
  'bread-trolley': '#c98a4a',
  wardrobe: '#7fb3c4',
  'rolled-rug': '#a52a3a',
  'trunk-mask': '#9c2a49',
  'trunk-drum': '#1d6f7d',
  'trunk-crown': '#5a3b91',
}

/** Where in the world square (x, z) of the floor has its middle. */
export const middle = (job: Job, [x, z]: Cell): [number, number] => [(job.columns - 1) / 2 - x, z - (job.rows - 1) / 2]

/** Where a piece's model goes so that it covers these squares, and how it is turned. Its origin is the middle of the box
 * round its unturned squares. */
export function stance(piece: Piece, pose: Pose): { at: [number, number]; turn: number } {
  const cells = squares(piece, pose)
  const [xs, zs] = [cells.map(c => c[0]), cells.map(c => c[1])]
  return { at: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2], turn: pose.turn * 90 }
}

/** Where each piece waits on the apron, unturned by nothing but how the job gives it: left to right, then a row nearer. */
export function apron(job: Job): Packed {
  const wide = Math.max(job.columns + 1, 4)
  const out: Record<string, Pose> = {}
  let [left, near, deepest] = [0, job.rows + 0.4, 0]
  for (const piece of job.pieces) {
    const cells = (piece.cells as Cell[]).map(c => turned([c[0] - piece.cells[0]![0]!, c[1] - piece.cells[0]![1]!], piece.turn))
    const [xs, zs] = [cells.map(c => c[0]), cells.map(c => c[1])]
    const [across, deep] = [Math.max(...xs) - Math.min(...xs) + 1, Math.max(...zs) - Math.min(...zs) + 1]
    if (left > 0 && left + across > wide) [left, near, deepest] = [0, near + deepest + 0.3, 0]
    out[piece.id] = { x: left - Math.min(...xs) + (job.columns - wide) / 2, z: near - Math.min(...zs), turn: piece.turn }
    left += across + 0.3
    deepest = Math.max(deepest, deep)
  }
  return out
}

export const ROOM: RoomOptions = {
  view: { from: [0, 9, 8], at: [0, 0, 1.2], fov: 32 },
  finish: 'dusk',
  lens: true,
  // The last of the day: blue from the sky, a low orange sun, and the depot's own lamps.
  dusk: '#6f86c8',
  duskStrength: 0.75,
  moon: { from: [-8, 3.5, 3], colour: '#ff9e66', strength: 0.9 },
}

/** The electric lamps: the two on the wall shine down on the van, and the two on posts over the yard. Across, up and out. */
const LAMPS = [
  { at: [-2.4, 1.9, -1.55], towards: [-0.8, 0, 0.3], strength: 55 },
  { at: [2.4, 1.9, -1.55], towards: [0.8, 0, 0.3], strength: 55 },
  { at: [-3.9, 2.6, 4.2], towards: [-0.5, 0, 2.6], strength: 100 },
  { at: [3.9, 2.6, 4.2], towards: [0.5, 0, 2.6], strength: 100 },
] as const

/** What is to be drawn. */
export type Scene = {
  readonly packed: Packed
  /** The piece in the hand, and where it hangs over the floor, if a square has been tried. */
  readonly held: {
    readonly id: string
    readonly pose: Pose | null
    readonly turn: number
    /** The point of the floor the pointer is over, which what is in the hand follows. */
    readonly over?: Cell
  } | null
  /** The van has driven off with what was packed. */
  readonly gone?: boolean
  /** Where pieces that have been put down on the apron wait, if not where they started. */
  readonly waiting?: Packed
  /** Squares to point out, such as where a hint would have a piece go. */
  readonly marked: readonly Cell[]
  /** Squares of what is in the way, struck through over the top of it. */
  readonly wrong?: readonly Cell[]
}

export type Depot = {
  readonly welcome: (job: Job) => void
  readonly show: (scene: Scene) => void
  /** The shutter, from open at 0 to shut at 1. */
  readonly shutter: (t: number) => void
  /** A due piece on its way out of the doors, `t` of the way, stopping `short` squares from where it started. */
  readonly leave: (id: string, pose: Pose, t: number, short?: number) => void
  readonly gone: (id: string) => void
  /** Something happens to a piece where it stands; `landed` is called when a dropped one meets the floor. */
  readonly happen: (id: string, move: Move, landed?: () => void) => void
  /** What was broken goes back together. */
  readonly mend: () => void
  readonly marlow: (move: string) => void
  /** Marlow `t` of the way from where he stands to beside a piece that waits there. */
  readonly stride: (pose: Pose, t: number) => void
  /** A piece let go of where it cannot be, `t` of the way from hitting what is there to lying where it started. */
  readonly fling: (id: string, from: Pose, to: Pose, heft: Heft, on: 'piece' | 'cab', t: number) => void
  /** The van and its load `t` of the way out of the picture. */
  readonly drive: (packed: Packed, t: number) => void
  readonly step: (dt: number) => void
  readonly spots: () => readonly Spot[]
  /** Where each piece on the apron waits. */
  readonly homes: () => Packed
}

/** A van: the whole depot it stands in, the part that drives, and its shutter. */
type Van = { readonly all: Block; readonly truck: Block; readonly shutter: ReturnType<Room['model']> }
/** A piece: all of it, its model, and the tag that floats over it with how high that is. */
type Cargo = { readonly all: Block; readonly body: Pick<ReturnType<Room['model']>, 'pose'>; readonly lift: (y: number) => void }
type Moving = { readonly move: Move; t: number; back: boolean; landed: (() => void) | undefined }

export function openDepot(room: Room): Depot {
  let job: Job | null = null
  let waitingAt: Packed = {}
  let shaped = 0
  /** How many metres of height look as long as a metre of floor from up here: what makes a button, which stands, cover a square. */
  let steep = 1
  // A block cannot be thrown away, so what has been made is kept and shown again: a van for each floor and its stops, and a
  // block for each piece of cargo. The same room then holds no more however many jobs are played in it.
  const vans = new Map<string, Van>()
  let van: Van | null = null
  const cargo = new Map<string, Cargo>()
  const pieces = new Map<string, Cargo>()
  /** Where each waits as things are now. */
  let homesNow: Packed = {}
  const moving = new Map<Cargo, Moving>()
  const squaresLit = Array.from({ length: 12 }, () => ({
    good: room.add('box', { colour: '#63c66f', at: [0, 0.012, 0], size: [0.9, 0.012, 0.9], glow: 0.5, solid: 0.65 }),
    bad: room.add('box', { colour: '#e0473d', at: [0, 0.014, 0], size: [0.9, 0.012, 0.3], glow: 0.6 }),
  }))
  const dot = room.add('ball', { colour: '#fff6d8', at: [0, 0, 0], size: [0.22, 0.22, 0.22], glow: 0.8 })
  const unlit = () => [dot, ...squaresLit.flatMap(one => [one.good, one.bad])].forEach(block => block.visible(false))
  unlit()
  const marlow = room.model(MARLOW, {
    at: [0, ROAD, 0],
    unique: true,
    instead: on => {
      shape('post', { on, colour: '#3d4379', at: [0, 0.65, 0], size: [0.45, 0.6, 0.35] })
      shape('ball', { on, colour: '#a0683a', at: [0, 1.15, 0], size: [0.36, 0.36, 0.36] })
    },
  })
  let move = { clip: 'idle', t: 0 }
  // Only those on the wall cast shadows: each shadow draws the yard again.
  const lamps = LAMPS.map(({ at, towards, strength }, n) =>
    room.lamp({ at, colour: '#ffc27a', strength, reach: 11, cone: { degrees: 105, towards, shadows: n < 2 } }),
  )
  /** Where lamp `n` hangs for a van this many squares across: those on the wall go back with it. */
  const hung = (n: number, rows: number): Place => {
    const [x, y, z] = LAMPS[n]!.at
    return [x, y, n < 2 ? -(rows / 2 + 0.55) : z]
  }

  /** How near the viewer the load on the apron comes. */
  const reach = (job: Job) => Math.max(...job.pieces.flatMap(piece => squares(piece, waitingAt[piece.id]!).map(([, z]) => z + 1)))
  const look = (job: Job) => {
    const poses = Object.values(waitingAt)
    const nearest = Math.max(job.rows, ...poses.map(p => p.z + 2), reach(job))
    const wide = job.columns + 3.4
    const deep = nearest + 1
    const at: Place = [0.3, 0, (nearest - job.rows) / 2]
    const shape = room.shape()
    const upright = shape < 0.8
    // How far back along the line of sight the camera has to be for this many metres to be across the picture. The engine's
    // `fitted` measures along the floor only, which is wrong for a camera this far above what it looks at.
    const across = upright ? job.columns + 3.6 : wide
    const [up, back] = upright ? [2.2 * deep + 3, 1.1 * deep] : [1.5 * deep + 3, deep]
    // Less than at the middle of the picture, as the far side is seen lower; more would have two rows' buttons overlap.
    steep = (0.65 * up) / back
    const far = Math.max(1, across / (2 * Math.hypot(up, back) * Math.tan((32 * Math.PI) / 360) * shape))
    room.look({ from: [at[0], up * far, at[2] + back * far], at, fov: 32 })
  }

  const shape = (kind: 'box' | 'ball' | 'post', options: Parameters<Room['add']>[1] & { at: Place }) =>
    room.add(kind, { ...options, at: [-options.at[0], options.at[1], options.at[2]] })
  const kit = (on: Block, stem: string, [x, y, z]: Place, turn: number, instead: (on: Block) => void, livery: Finish | null = null) =>
    room.model(model(stem, livery), { on, at: [-x, y, z], turn: -turn, instead })

  const make = (next: Job, deep: number) => {
    const all = room.group()
    const truck = room.group(all)
    const { columns, rows } = next
    const livery = liveryOf(next)
    /** A piece of the van, in this job's colours. */
    const body: typeof kit = (on, stem, at, turn, instead) => kit(on, stem, at, turn, instead, livery)
    const xs = Array.from({ length: columns }, (_, c) => c - (columns - 1) / 2)
    const zs = Array.from({ length: rows }, (_, r) => r - (rows - 1) / 2)
    xs.forEach((x, c) => {
      zs.forEach((z, r) =>
        kit(truck, ['van-floor', 'van-floor-b', 'van-floor-c'][(c + 2 * r) % 3]!, [x, 0, z], 0, on => {
          shape('box', { on, colour: (c + r) % 2 ? '#c08a52' : '#b17a44', at: [0, -0.04, 0], size: [0.98, 0.08, 0.98] })
        }),
      )
      const arch = c === columns - 1 ? '-arch' : ''
      body(truck, `van-wall-far${arch || (c === 0 ? '-blanket' : '')}`, [x, 0, -rows / 2], 0, on => {
        shape('box', { on, colour: '#e9dcc0', at: [0, 0.75, -0.05], size: [1, 1.5, 0.1] })
      })
      body(truck, `van-wall${arch}`, [x, 0, rows / 2], 0, on => {
        shape('box', { on, colour: '#24636a', at: [0, -0.2, 0.05], size: [1, 0.5, 0.08] })
      })
      for (let r = 0; r < deep; r += 1)
        kit(all, ['apron-tile', 'apron-tile-b', 'apron-tile-c'][(c + r) % 3]!, [x, 0, rows / 2 + 1 + r], 0, on => {
          shape('box', { on, colour: '#a9a7a0', at: [0, -0.05, 0], size: [0.96, 0.08, 0.96] })
        })
    })
    body(truck, `van-cab-${rows}`, [-columns / 2, 0, 0], 0, on => {
      shape('box', { on, colour: '#24636a', at: [-0.75, 0.3, 0], size: [1.4, 1, rows + 0.2] })
      shape('box', { on, colour: '#e9dcc0', at: [-0.65, 0.95, 0], size: [1.2, 0.4, rows + 0.2] })
    })
    const shutter = body(truck, `van-shutter-${rows}`, [columns / 2, 0, 0], 0, on => {
      for (const z of [-rows / 2 - 0.05, rows / 2 + 0.05])
        shape('box', { on, colour: '#e9dcc0', at: [0.1, 0.6, z], size: [0.12, 1.2, 0.1] })
    })
    for (const side of [1, -1])
      body(truck, 'van-wheel', [xs.at(-1)!, ROAD, side * (rows / 2 + 0.01)], side > 0 ? 0 : 180, on => {
        shape('ball', { on, colour: '#2b2b30', at: [0, 0.25, 0], size: [0.5, 0.5, 0.16] })
      })
    for (let x = -12; x <= 12; x += 2)
      kit(all, 'depot-wall', [x, 0, -(rows / 2 + 0.9)], 0, on => {
        shape('box', { on, colour: '#9c5a44', at: [0, 1.2, -0.1], size: [2, 3.6, 0.1] })
      })
    shape('box', { on: all, colour: '#77757c', at: [0, ROAD - 0.05, 3], size: [44, 0.1, 30] })
    // The yard's painted lines, what is stacked by the wall, and the lamps: a bulkhead on the wall and a post each side.
    for (const side of [-1, 1]) {
      shape('box', { on: all, colour: '#c99b2e', at: [side * (columns / 2 + 2.3), ROAD + 0.005, 3], size: [0.12, 0.02, 7] })
      // Two side by side and one on top: a crate is 0.86 across and 0.8 high.
      for (const [dx, y, dz] of [
        [0, 0, 0],
        [0.92, 0, 0.1],
        [0.46, 0.8, 0.05],
      ] as const)
        room.model(thing('crate'), {
          on: all,
          at: [-side * (columns / 2 + 2.7 + dx), ROAD + y, -rows / 2 - 0.2 + dz],
          instead: on => void shape('box', { on, colour: '#8a6a44', at: [0, 0.4, 0], size: [0.86, 0.8, 0.86] }),
        })
    }
    for (let n = 0; n < LAMPS.length; n += 1) {
      const [x, y, z] = hung(n, rows)
      const post = n > 1
      if (post) shape('post', { on: all, colour: '#232a30', at: [x, (y + ROAD) / 2, z - 0.15], size: [0.12, y - ROAD, 0.12] })
      shape('box', { on: all, colour: '#232a30', at: [x, y + 0.12, z - 0.1], size: [0.55, 0.14, 0.4] })
      shape('ball', { on: all, colour: '#ffd9a0', at: [x, y, z], size: [0.3, 0.2, 0.3], glow: 1.6 })
    }
    next.stops.forEach((place, at) =>
      kit(all, `sign-${place}`, [columns / 2 + 1.1, 0, rows / 2 + 1 + at * 0.9], 0, on => {
        shape('box', { on, colour: ['#9c2a49', '#d98a3a', '#3a7fb0'][at]!, at: [0, 0.35, 0], size: [0.6, 0.7, 0.1] })
      }),
    )
    return { all, truck, shutter }
  }

  const build = (next: Job) => {
    // Big pieces wait in a second row, further out than the paving usually goes.
    const deep = Math.max(4, Math.ceil(reach(next) - next.rows))
    const key = [next.columns, next.rows, deep, JSON.stringify(liveryOf(next)), ...next.stops].join()
    van?.all.visible(false)
    van = vans.get(key) ?? make(next, deep)
    vans.set(key, van)
    van.all.visible(true)
    van.truck.place(0, 0, 0)
    lamps.forEach((lamp, n) => lamp.place(...hung(n, next.rows)))
    home()
  }

  /** Where Marlow stands when nothing has him elsewhere. */
  const post = (job: Job): Place => [job.columns / 2 + 1.3, ROAD, job.rows / 2 + 0.9]
  const home = () => {
    marlow.place(...post(job!))
    marlow.turn(-30)
  }

  /** Whatever a piece was in the middle of, it is over: whole, and where it stands. */
  const still = (one: Cargo) => {
    const now = moving.get(one)
    if (!now) return
    // A clip keys only what it moves, so it has to be left at rest, which a drop is at its end and the rest at their start.
    one.body.pose(now.move, now.move === 'dropped' ? 1 : 0)
    if (now.move === 'dropped') one.all.entity.transform.localPosition.y = 0
    one.lift(0)
    moving.delete(one)
  }

  const load = (next: Job) => {
    cargo.forEach(one => {
      still(one)
      one.all.visible(false)
    })
    pieces.clear()
    for (const [n, piece] of next.pieces.entries()) {
      const place = piece.stop ? next.stops[piece.stop - 1]! : ''
      // Which of its kind it is, as a job may hold two alike.
      const finish = finishOf(next, piece)
      const alike = next.pieces.slice(0, n).filter(one => one.cargo === piece.cargo).length
      const key = [piece.cargo, place, alike, JSON.stringify(finish)].join()
      const made = cargo.get(key)
      if (made) {
        pieces.set(piece.id, made)
        continue
      }
      const all = room.group()
      const cells = piece.cells as Cell[]
      const [xs, zs] = [cells.map(c => c[0]), cells.map(c => c[1])]
      const [mx, mz] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
      // The base and what stands on it are two models with the same moves, played together.
      const under = room.model(base(cells), {
        on: all,
        at: [0, 0, 0],
        unique: true,
        // A slab as high as the deck, so that what stands on it never floats.
        instead: on => {
          for (const [x, z] of cells) shape('box', { on, colour: '#a59c8e', at: [x - mx, DECK / 2, z - mz], size: [0.98, DECK, 0.98] })
        },
      })
      const top = room.model(thing(piece.cargo, finish), {
        on: all,
        at: [0, DECK, 0],
        unique: true, // two alike must not break together
        instead: on => {
          for (const [x, z] of cells) shape('box', { on, colour: PLAIN[piece.cargo]!, at: [x - mx, 0.2, z - mz], size: [0.94, 0.4, 0.94] })
        },
      })
      const body = {
        pose: (...args: Parameters<typeof top.pose>) => {
          under.pose(...args)
          top.pose(...args)
        },
      }
      // A flat plate with the stop's picture on what is for a stop: over the middle of its squares, not of the box round them,
      // which on a corner is a gap.
      const mean = (of: number[]) => of.reduce((sum, n) => sum + n, 0) / of.length
      const over: Place = [mean(xs) - mx, TAG, mean(zs) - mz]
      const tag =
        piece.stop &&
        kit(all, `tag-${place}`, over, 0, on => {
          shape('ball', { on, colour: ['#9c2a49', '#d98a3a', '#3a7fb0'][piece.stop - 1]!, at: [0, 0, 0], size: [0.3, 0.1, 0.3] })
        })
      const one: Cargo = { all, body, lift: y => tag && tag.place(-over[0], TAG + y, over[2]) }
      cargo.set(key, one)
      pieces.set(piece.id, one)
    }
    unlit()
  }

  // Apron places are counted in the floor's own squares, off its near side, so one sum serves both.
  const stand = (piece: Piece, pose: Pose, y: number) => {
    const { all } = pieces.get(piece.id)!
    const { at, turn } = stance(piece, pose)
    const [x, z] = middle(job!, at)
    all.place(x, y, z)
    all.turn(-turn)
    all.visible(true)
  }

  const show = (scene: Scene) => {
    if (!job) return
    homesNow = { ...waitingAt, ...scene.waiting }
    const lit: { cell: Cell; bad: boolean }[] = [
      ...scene.marked.map(cell => ({ cell, bad: false })),
      ...(scene.wrong ?? []).map(cell => ({ cell, bad: true })),
    ]
    dot.visible(false)
    for (const piece of job.pieces) {
      const held = scene.held?.id === piece.id ? scene.held : null
      const placed = scene.packed[piece.id]
      const home = homesNow[piece.id]!
      if (held) {
        const pose = held.pose ?? { ...home, turn: held.turn }
        still(pieces.get(piece.id)!)
        stand(piece, pose, HELD)
        const [cx, cz] = stance(piece, pose).at
        const [dx, dz] = middle(job, held.over ?? [cx, cz])
        // It hangs under the pointer, between the squares it would land on.
        if (held.over) pieces.get(piece.id)!.all.place(dx, HELD, dz)
        dot.place(dx, HELD + 1.15, dz)
        dot.visible(true)
        if (held.pose) {
          const others = new Set(
            job.pieces.flatMap(one => {
              const pose = one.id === piece.id ? undefined : scene.packed[one.id]
              return pose ? squares(one, pose).map(c => c.join()) : []
            }),
          )
          // On the apron there is always room.
          const off = (cell: Cell) => cell[1] < job!.rows && (!inside(job!, cell) || others.has(cell.join()))
          lit.push(...squares(piece, held.pose).map(cell => ({ cell, bad: off(cell) })))
        }
      } else if (placed) {
        stand(piece, placed, 0)
        if (scene.gone) pieces.get(piece.id)!.all.visible(false)
      } else stand(piece, home, 0)
    }
    squaresLit.forEach(({ good, bad }, n) => {
      const one = lit[n]
      good.visible(!!one && !one.bad)
      bad.visible(!!one?.bad)
      if (!one) return
      const [x, z] = middle(job!, one.cell)
      good.place(x, 0.012, z)
      // Over the top of the cargo, or what it clashes with would hide the mark.
      bad.place(x, HELD + 0.4, z)
      bad.turn(45)
    })
  }

  return {
    welcome: next => {
      job = next
      waitingAt = apron(next)
      homesNow = waitingAt
      build(next)
      load(next)
      van!.shutter.pose('roll', 0)
      move = { clip: 'idle', t: 0 }
      shaped = 0
    },
    show,
    shutter: t => van?.shutter.pose('roll', Math.min(0.999, t)),
    leave: (id, pose, t, short) => {
      const piece = job!.pieces.find(one => one.id === id)!
      const far = short ?? job!.columns + 1.5
      still(pieces.get(id)!)
      stand(piece, { ...pose, x: pose.x + far * t }, 0)
    },
    gone: id => pieces.get(id)!.all.visible(false),
    happen: (id, move, landed) => {
      const one = pieces.get(id)!
      still(one)
      moving.set(one, { move, t: 0, back: false, landed })
    },
    mend: () =>
      moving.forEach(now => {
        now.back = now.move === 'broken'
      }),
    marlow: clip => {
      move = { clip, t: 0 }
    },
    stride: (pose, t) => {
      const [x, y, z] = post(job!)
      const [px, pz] = middle(job!, [pose.x, pose.z])
      // Beside it, on the side he comes from.
      const [tx, tz] = [px + 1, pz]
      marlow.place(x + (tx - x) * t, y * (1 - t), z + (tz - z) * t)
      marlow.turn(t < 1 ? (Math.atan2(tx - x, tz - z) * 180) / Math.PI : -90)
      if (t === 0) home()
    },
    fling: (id, from, to, heft, on, t) => {
      const piece = job!.pieces.find(one => one.id === id)!
      const one = pieces.get(id)!
      still(one)
      const [start, end] = [stance(piece, from), stance(piece, to)]
      const hit = on === 'cab' ? 1.15 : 0.55
      // Down on to what is there, then off it and back to where it started.
      const fall = Math.min(1, t / 0.25)
      const u = Math.max(0, (t - 0.25) / 0.75)
      // What is heavy lies where it crashed before it is dragged off; the rest is away at once.
      const gone = heft === 'heavy' ? Math.max(0, (u - 0.45) / 0.55) : u
      const [ax, az] = middle(job!, start.at)
      const [bx, bz] = middle(job!, end.at)
      const fade = 1 - u
      let y = t < 0.25 ? HELD + (hit - HELD) * fall * fall : hit * (1 - gone)
      let [spin, tilt, roll] = [-(start.turn + (end.turn - start.turn) * gone), 0, 0]
      if (heft === 'light') {
        y += 1.3 * Math.abs(Math.sin(u * 3 * Math.PI)) * fade
        spin += 720 * u
        tilt = 30 * Math.sin(u * 6 * Math.PI) * fade
      } else if (heft === 'medium') {
        roll = 360 * u
        // It turns about its foot, so is lifted by as much as that would sink it.
        y += 0.6 * Math.abs(Math.sin(u * 2 * Math.PI))
      } else if (t >= 0.25) {
        const shaking = Math.max(0, 1 - u / 0.45)
        roll = 22 * (1 - gone) + 6 * Math.sin(u * 60) * shaking
        tilt = -12 * (1 - gone)
      }
      one.all.place(ax + (bx - ax) * gone, t === 1 ? 0 : y, az + (bz - az) * gone)
      one.all.turn(spin, t === 1 ? 0 : tilt, t === 1 ? 0 : roll)
      one.all.visible(true)
    },
    drive: (packed, t) => {
      // Off the way it faces, which in the world is +x.
      const off = t * (job!.columns + 12)
      van!.truck.place(off, 0, 0)
      for (const piece of job!.pieces) {
        const pose = packed[piece.id]
        if (!pose) continue
        stand(piece, pose, 0)
        const [x, z] = middle(job!, stance(piece, pose).at)
        pieces.get(piece.id)!.all.place(x + off, 0, z)
      }
    },
    step: dt => {
      const now = room.shape()
      if (job && now !== shaped) {
        shaped = now
        // Only the camera: what has driven off stays gone.
        look(job)
      }
      move.t = (move.t + dt / 2.4) % 1
      marlow.pose(move.clip, move.t)
      for (const [one, now] of moving) {
        now.t = Math.min(1, now.t + (now.back ? -dt / MENDING : dt / MOVES[now.move]))
        const seconds = now.t * MOVES[now.move]
        if (now.move === 'dropped') {
          // The model falls the last of the way by itself; the rest is made up by lowering all of it as it goes.
          const share = Math.max(0, 1 - (seconds / LANDS) ** 2)
          one.all.entity.transform.localPosition.y = (HELD - FALL) * share
          one.lift(FALL * share)
        }
        if (now.landed && seconds >= LANDS) {
          now.landed()
          now.landed = undefined
        }
        if (now.t <= 0 || (now.t === 1 && now.move !== 'broken')) still(one)
        else one.body.pose(now.move, now.t)
      }
    },
    spots: () => {
      if (!job) return []
      const out: Spot[] = []
      for (let x = 0; x < job.columns; x += 1)
        for (let z = 0; z < job.rows; z += 1) {
          const [mx, mz] = middle(job, [x, z])
          out.push([`square-${x}-${z}`, [mx, 0, mz], [0.95, 0.95 * steep]])
        }
      for (const piece of job.pieces) {
        // All of the box round it, so that a long piece can be picked up by its end: no two boxes on the apron meet.
        const pose = homesNow[piece.id]!
        const [x, z] = middle(job, stance(piece, pose).at)
        const across = new Set(squares(piece, pose).map(c => c[0])).size
        const deep = new Set(squares(piece, pose).map(c => c[1])).size
        out.push([`piece-${piece.id}`, [x, 0.2, z], [across - 0.1, (deep - 0.1) * steep]])
      }
      const [mx, , mz] = post(job)
      out.push(['marlow', [mx, 0.3, mz], [0.9, 1.4]])
      return out
    },
    homes: () => homesNow,
  }
}
