// The depot as this game sees it: the van, built from one-square pieces for whatever floor the job has, the cargo, and
// Marlow. Metres, one to a square; x from the cab to the rear doors, z towards the apron and the viewer, the floor at 0.
//
// The engine's world is left-handed and it turns a glTF model's X about to fit, so with the camera on +Z the world's +X is on
// the screen's left. Everything here is counted as the models are (x to the right) and goes into the world through `kit`,
// `middle` and `shape`, which turn x, and a turn, the other way.
import { type Block, type Room, type RoomOptions, type Spot } from '../../engine'
import { MARLOW, model } from './assets'
import { type Cell, inside, type Job, type Packed, type Piece, type Pose, squares, turned } from './rules'

type Place = [x: number, y: number, z: number]

const ROAD = -0.6
/** How high a piece in the hand hangs. */
const HELD = 0.55
/** The colour of a plain stand-in for each piece, so they can be told apart without the models. */
const PLAIN: Record<string, string> = {
  piano: '#3b3340',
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
  dusk: '#b7c6e0',
  duskStrength: 0.8,
  moon: { from: [-5, 4, 3], colour: '#ffc58f', strength: 2.4 },
}

/** What is to be drawn. */
export type Scene = {
  readonly packed: Packed
  /** The piece in the hand, and where it hangs over the floor, if a square has been tried. */
  readonly held: { readonly id: string; readonly pose: Pose | null; readonly turn: number } | null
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
  readonly marlow: (move: string) => void
  readonly step: (dt: number) => void
  readonly spots: () => readonly Spot[]
}

export function openDepot(room: Room): Depot {
  let job: Job | null = null
  let waitingAt: Packed = {}
  let shaped = 0
  // A block cannot be thrown away, so what has been made is kept and shown again: a van for each floor and its stops, and a
  // block for each piece of cargo. The same room then holds no more however many jobs are played in it.
  const vans = new Map<string, { readonly all: Block; readonly shutter: ReturnType<Room['model']> }>()
  let van: { readonly all: Block; readonly shutter: ReturnType<Room['model']> } | null = null
  const cargo = new Map<string, Block>()
  const pieces = new Map<string, Block>()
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

  const look = (job: Job) => {
    const poses = Object.values(waitingAt)
    const nearest = Math.max(job.rows, ...poses.map(p => p.z + 2))
    const wide = job.columns + 3.4
    const deep = nearest + 1
    const at: Place = [0.3, 0, (nearest - job.rows) / 2]
    const shape = room.shape()
    const upright = shape < 0.8
    // How far back along the line of sight the camera has to be for this many metres to be across the picture. The engine's
    // `fitted` measures along the floor only, which is wrong for a camera this far above what it looks at.
    const across = upright ? job.columns + 3.6 : wide
    const [up, back] = upright ? [2.2 * deep + 3, 1.1 * deep] : [1.5 * deep + 3, deep]
    const far = Math.max(1, across / (2 * Math.hypot(up, back) * Math.tan((32 * Math.PI) / 360) * shape))
    room.look({ from: [at[0], up * far, at[2] + back * far], at, fov: 32 })
  }

  const shape = (kind: 'box' | 'ball' | 'post', options: Parameters<Room['add']>[1] & { at: Place }) =>
    room.add(kind, { ...options, at: [-options.at[0], options.at[1], options.at[2]] })
  const kit = (on: Block, stem: string, [x, y, z]: Place, turn: number, instead: (on: Block) => void) =>
    room.model(model(stem), { on, at: [-x, y, z], turn: -turn, instead })

  const make = (next: Job) => {
    const all = room.group()
    const { columns, rows } = next
    const xs = Array.from({ length: columns }, (_, c) => c - (columns - 1) / 2)
    const zs = Array.from({ length: rows }, (_, r) => r - (rows - 1) / 2)
    xs.forEach((x, c) => {
      zs.forEach((z, r) =>
        kit(all, ['van-floor', 'van-floor-b', 'van-floor-c'][(c + 2 * r) % 3]!, [x, 0, z], 0, on => {
          shape('box', { on, colour: (c + r) % 2 ? '#c08a52' : '#b17a44', at: [0, -0.04, 0], size: [0.98, 0.08, 0.98] })
        }),
      )
      const arch = c === columns - 1 ? '-arch' : ''
      kit(all, `van-wall-far${arch || (c === 0 ? '-blanket' : '')}`, [x, 0, -rows / 2], 0, on => {
        shape('box', { on, colour: '#e9dcc0', at: [0, 0.75, -0.05], size: [1, 1.5, 0.1] })
      })
      kit(all, `van-wall${arch}`, [x, 0, rows / 2], 0, on => {
        shape('box', { on, colour: '#24636a', at: [0, -0.2, 0.05], size: [1, 0.5, 0.08] })
      })
      for (let r = 0; r < 4; r += 1)
        kit(all, ['apron-tile', 'apron-tile-b', 'apron-tile-c'][(c + r) % 3]!, [x, 0, rows / 2 + 1 + r], 0, on => {
          shape('box', { on, colour: '#a9a7a0', at: [0, -0.05, 0], size: [0.96, 0.08, 0.96] })
        })
    })
    kit(all, `van-cab-${rows}`, [-columns / 2, 0, 0], 0, on => {
      shape('box', { on, colour: '#24636a', at: [-0.75, 0.3, 0], size: [1.4, 1, rows + 0.2] })
      shape('box', { on, colour: '#e9dcc0', at: [-0.65, 0.95, 0], size: [1.2, 0.4, rows + 0.2] })
    })
    const shutter = kit(all, `van-shutter-${rows}`, [columns / 2, 0, 0], 0, on => {
      for (const z of [-rows / 2 - 0.05, rows / 2 + 0.05])
        shape('box', { on, colour: '#e9dcc0', at: [0.1, 0.6, z], size: [0.12, 1.2, 0.1] })
    })
    for (const side of [1, -1])
      kit(all, 'van-wheel', [xs.at(-1)!, ROAD, side * (rows / 2 + 0.01)], side > 0 ? 0 : 180, on => {
        shape('ball', { on, colour: '#2b2b30', at: [0, 0.25, 0], size: [0.5, 0.5, 0.16] })
      })
    for (let x = -columns; x <= columns + 1; x += 2)
      kit(all, 'depot-wall', [x, 0, -(rows / 2 + 0.9)], 0, on => {
        shape('box', { on, colour: '#9c5a44', at: [0, 1.2, -0.1], size: [2, 3.6, 0.1] })
      })
    shape('box', { on: all, colour: '#57565c', at: [0, ROAD - 0.05, 1], size: [columns + 9, 0.1, 14] })
    next.stops.forEach((place, at) =>
      kit(all, `sign-${place}`, [columns / 2 + 1.1, 0, rows / 2 + 1 + at * 0.9], 0, on => {
        shape('box', { on, colour: ['#9c2a49', '#d98a3a', '#3a7fb0'][at]!, at: [0, 0.35, 0], size: [0.6, 0.7, 0.1] })
      }),
    )
    return { all, shutter }
  }

  const build = (next: Job) => {
    const key = [next.columns, next.rows, ...next.stops].join()
    van?.all.visible(false)
    van = vans.get(key) ?? make(next)
    vans.set(key, van)
    van.all.visible(true)
    marlow.place(next.columns / 2 + 0.4, ROAD, next.rows / 2 + 0.9)
    marlow.turn(-30)
  }

  const load = (next: Job) => {
    cargo.forEach(block => block.visible(false))
    pieces.clear()
    for (const [n, piece] of next.pieces.entries()) {
      const place = piece.stop ? next.stops[piece.stop - 1]! : ''
      // Which of its kind it is, as a job may hold two alike.
      const key = [piece.cargo, place, next.pieces.slice(0, n).filter(one => one.cargo === piece.cargo).length].join()
      const made = cargo.get(key)
      if (made) {
        pieces.set(piece.id, made)
        continue
      }
      const all = room.group()
      kit(all, piece.cargo, [0, 0, 0], 0, on => {
        const [ax, az] = piece.cells[0] as Cell
        const xs = (piece.cells as Cell[]).map(c => c[0])
        const zs = (piece.cells as Cell[]).map(c => c[1])
        const [mx, mz] = [(Math.min(...xs) + Math.max(...xs)) / 2 - ax, (Math.min(...zs) + Math.max(...zs)) / 2 - az]
        for (const [x, z] of piece.cells as Cell[])
          shape('box', {
            on,
            colour: PLAIN[piece.cargo]!,
            at: [x - ax - mx, 0.2, z - az - mz],
            size: [0.94, 0.4, 0.94],
          })
      })
      // A flat plate with the stop's picture on what is for a stop.
      if (piece.stop)
        kit(all, `tag-${place}`, [0, 1.05, 0], 0, on => {
          shape('ball', { on, colour: ['#9c2a49', '#d98a3a', '#3a7fb0'][piece.stop - 1]!, at: [0, 0, 0], size: [0.3, 0.1, 0.3] })
        })
      cargo.set(key, all)
      pieces.set(piece.id, all)
    }
    unlit()
  }

  // Apron places are counted in the floor's own squares, off its near side, so one sum serves both.
  const stand = (piece: Piece, pose: Pose, y: number) => {
    const all = pieces.get(piece.id)!
    const { at, turn } = stance(piece, pose)
    const [x, z] = middle(job!, at)
    all.place(x, y, z)
    all.turn(-turn)
    all.visible(true)
  }

  const show = (scene: Scene) => {
    if (!job) return
    const lit: { cell: Cell; bad: boolean }[] = [
      ...scene.marked.map(cell => ({ cell, bad: false })),
      ...(scene.wrong ?? []).map(cell => ({ cell, bad: true })),
    ]
    dot.visible(false)
    for (const piece of job.pieces) {
      const held = scene.held?.id === piece.id ? scene.held : null
      const placed = scene.packed[piece.id]
      const home = waitingAt[piece.id]!
      if (held) {
        const pose = held.pose ?? { ...home, turn: held.turn }
        stand(piece, pose, HELD)
        const [dx, dz] = middle(job, [pose.x, pose.z])
        dot.place(dx, HELD + 1.15, dz)
        dot.visible(true)
        if (held.pose) {
          const others = new Set(
            job.pieces.flatMap(one => {
              const pose = one.id === piece.id ? undefined : scene.packed[one.id]
              return pose ? squares(one, pose).map(c => c.join()) : []
            }),
          )
          lit.push(...squares(piece, held.pose).map(cell => ({ cell, bad: !inside(job!, cell) || others.has(cell.join()) })))
        }
      } else if (placed) stand(piece, placed, 0)
      else stand(piece, home, 0)
    }
    squaresLit.forEach(({ good, bad }, n) => {
      const one = lit[n]
      good.visible(!!one && !one.bad)
      bad.visible(!!one?.bad)
      if (!one) return
      const [x, z] = middle(job!, one.cell)
      good.place(x, 0.012, z)
      // Over the top of the cargo, or what it clashes with would hide the mark.
      bad.place(x, HELD + 1.05, z)
      bad.turn(45)
    })
  }

  return {
    welcome: next => {
      job = next
      waitingAt = apron(next)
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
      stand(piece, { ...pose, x: pose.x + far * t }, 0)
    },
    gone: id => pieces.get(id)!.visible(false),
    marlow: clip => {
      move = { clip, t: 0 }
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
    },
    spots: () => {
      if (!job) return []
      const out: Spot[] = []
      for (let x = 0; x < job.columns; x += 1)
        for (let z = 0; z < job.rows; z += 1) {
          const [mx, mz] = middle(job, [x, z])
          out.push([`square-${x}-${z}`, [mx, 0, mz], [0.9, 0.8]])
        }
      for (const piece of job.pieces) {
        const { at } = stance(piece, waitingAt[piece.id]!)
        const [x, z] = middle(job, at)
        out.push([`piece-${piece.id}`, [x, 0.2, z], [0.9, 0.8]])
      }
      const [mx, mz] = [job.columns / 2 + 0.4, job.rows / 2 + 0.9]
      out.push(['marlow', [mx, 0.3, mz], [0.7, 1.2]])
      return out
    },
  }
}
