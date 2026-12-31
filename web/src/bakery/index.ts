// The one Corner Bakery: what is in it and where (src/strata_game/bakery.json, which Market World reads too), and how it and
// its baker are drawn. Turn the Day looks in from the square; Cube Cakes stands inside.
import plan from '../../../src/strata_game/bakery.json'
import { etchModelUrl } from '../api'
import type { Block, ModelBlock, Stage } from '../engine'

type Place = readonly [x: number, y: number, z: number]

export type Piece = {
  readonly id?: string
  readonly kind?: string
  readonly etch?: string
  readonly variant?: string
  readonly on?: string
  readonly at: readonly number[]
  readonly size: readonly number[]
  readonly colour: string
  readonly trim?: string
  readonly scale?: number
  readonly turn?: number
}

export const BAKERY = plan

const BAKER = () => etchModelUrl('badger', 'shopper')

/** Every model the bakery and its baker are drawn from. */
export const bakeryUrls = () => [
  ...[...BAKERY.fixtures, ...BAKERY.wares].flatMap((piece: Piece) => {
    /* v8 ignore next -- every piece in bakery.json has an Etch model; plain pieces stay optional */
    if (!piece.etch) return []
    return [etchModelUrl(piece.etch, piece.variant)]
  }),
  BAKER(),
]

export type Placing = {
  /** Where the middle of the floor goes. */
  readonly at: Place
  /** Metres in the scene for each metre of the plan. */
  readonly scale?: number
  /** Turned round, for a picture looked at from the other side. */
  readonly turned?: boolean
  /** Leaves out what stands on these, so that a game has the top of the counter to itself. */
  readonly clear?: readonly string[]
  /** Leaves out these pieces and what stands on them, so that a game can put its own in their place. */
  readonly without?: readonly string[]
  /** Fixtures that stand this many metres into the floor, by id, for a game that wants them lower. */
  readonly sunk?: Readonly<Record<string, number>>
}

/** Where a place in the plan comes to in the scene. */
export function placed({ at, scale = 1, turned = false }: Placing, [x = 0, y = 0, z = 0]: readonly number[]): [number, number, number] {
  const way = turned ? -1 : 1
  return [at[0] + x * scale * way, at[1] + y * scale, at[2] + z * scale * way]
}

/** Plain shapes for a piece Etch does not have. */
function plain(room: Stage, on: Block, { kind, size, colour, trim }: Piece, scale: number) {
  const [w, h, d] = size.map(n => n * scale) as [number, number, number]
  if (kind === 'shelf') {
    for (const side of [-1, 1]) room.add('box', { on, colour, at: [(side * w) / 2, h / 2, 0], size: [0.07 * scale, h, d] })
    for (const share of [0.28, 0.63, 1]) room.add('box', { on, colour, at: [0, h * share, 0], size: [w, 0.06 * scale, d] })
    return
  }
  room.add('box', { on, colour, at: [0, h / 2, 0], size: [w, h, d] })
  /* v8 ignore next -- a counter without a trim is allowed, and there is none yet */
  if (kind === 'counter') room.add('box', { on, colour: trim ?? colour, at: [0, h + 0.01, 0], size: [w * 1.04, 0.04, d * 1.08] })
}

/** Every fixture and ware, as Etch's models where it has them. */
export function furnish(room: Stage, placing: Placing): void {
  const { scale = 1, turned = false, clear = [], without = [], sunk = {} } = placing
  const pieces: readonly Piece[] = [...BAKERY.fixtures, ...BAKERY.wares]
  for (const piece of pieces) {
    if (piece.on && clear.includes(piece.on)) continue
    if (without.includes(piece.on ?? '') || without.includes(piece.id ?? '')) continue
    const at = placed(placing, piece.at)
    at[1] -= (piece.id && sunk[piece.id]) || 0
    const turn = (piece.turn ?? 0) + (turned ? 180 : 0)
    /* v8 ignore next 5 -- every piece in bakery.json has an Etch model; plain fallback stays for future plans */
    if (!piece.etch) {
      const block = room.group()
      block.place(...at)
      plain(room, block, piece, scale)
      continue
    }
    room.model(etchModelUrl(piece.etch, piece.variant), {
      at,
      turn,
      /* v8 ignore next -- a model may leave its size alone, and none does yet */
      scale: (piece.scale ?? 1) * scale,
      instead: on => {
        if (piece.kind) return plain(room, on, piece, scale)
        const [w, h, d] = piece.size.map(n => n * scale) as [number, number, number]
        room.add('ball', { on, colour: piece.colour, at: [0, h / 2, 0], size: [w, h, d] })
      },
    })
  }
}

/** The floor and the walls behind and beside, open at the front as a dolls' house is, with wainscoting and a framed back window. */
export function shell(room: Stage, placing: Placing, sides = true): { readonly windowPane?: Block } {
  const { scale = 1, turned = false } = placing
  const [w, h, d] = BAKERY.size.map(n => n * scale) as [number, number, number]
  const way = turned ? -1 : 1
  const [x, y, z] = placing.at
  const backZ = z - (way * d) / 2
  const innerZ = backZ + way * 0.06
  room.add('box', { colour: BAKERY.floor, at: [x, y - 0.04, z], size: [w, 0.1, d] })
  room.add('box', { colour: BAKERY.wall, at: [x, y + h / 2, backZ], size: [w, h, 0.1] })
  // Warm timber wainscoting and baseboard along the back wall.
  room.add('box', { colour: '#9b6b43', at: [x, y + h * 0.17, innerZ], size: [w - 0.08, h * 0.34, 0.04] })
  room.add('box', { colour: BAKERY.trim, at: [x, y + h * 0.34, innerZ], size: [w - 0.04, 0.07 * scale, 0.07] })
  room.add('box', { colour: '#6e492c', at: [x, y + 0.07 * scale, innerZ], size: [w - 0.04, 0.14 * scale, 0.06] })
  room.add('box', { colour: BAKERY.trim, at: [x, y + h, backZ], size: [w + 0.2, 0.14, 0.2] })
  let windowPane: Block | undefined
  if (sides) {
    // Framed bakery window in the upper middle of the back wall (glows warm orange pre-dawn in Turn the Day; omitted in Cube Cakes where the bread shelf stands behind).
    const winY = y + h * 0.62
    const winW = 1.55 * scale
    const winH = 1.0 * scale
    windowPane = room.add('box', {
      colour: '#ffe0a6',
      at: [x, winY, innerZ],
      size: [winW - 0.12 * scale, winH - 0.12 * scale, 0.03],
      glow: 0.25,
      castShadows: false,
      receiveShadows: false,
    })
    for (const side of [-1, 1]) {
      room.add('box', { colour: BAKERY.trim, at: [x + (side * winW) / 2, winY, innerZ], size: [0.09 * scale, winH + 0.08 * scale, 0.08] })
      room.add('box', { colour: BAKERY.trim, at: [x, winY + (side * winH) / 2, innerZ], size: [winW + 0.12 * scale, 0.09 * scale, 0.09] })
    }
    room.add('box', { colour: BAKERY.trim, at: [x, winY, innerZ + way * 0.02], size: [winW, 0.045 * scale, 0.05] })
    room.add('box', { colour: BAKERY.trim, at: [x, winY, innerZ + way * 0.02], size: [0.045 * scale, winH, 0.05] })
    for (const side of [-1, 1]) {
      const sx = x + (side * w) / 2
      room.add('box', { colour: BAKERY.wall, at: [sx, y + h / 2, z], size: [0.1, h, d] })
      room.add('box', { colour: '#9b6b43', at: [sx - side * 0.06, y + h * 0.17, z], size: [0.04, h * 0.34, d - 0.08] })
      room.add('box', { colour: BAKERY.trim, at: [sx - side * 0.06, y + h * 0.34, z], size: [0.06, 0.07 * scale, d - 0.04] })
      room.add('box', { colour: '#6e492c', at: [sx - side * 0.06, y + 0.07 * scale, z], size: [0.06, 0.14 * scale, d - 0.04] })
    }
  }
  return { windowPane }
}

/** A badger in plain shapes, until Etch has one: black and white face, apron and a baker's hat. */
function badger(room: Stage, on: Block) {
  room.add('post', { on, colour: '#8c8f96', at: [0, 0.5, 0], size: [0.5, 0.72, 0.38] })
  room.add('box', { on, colour: '#f3e9d2', at: [0, 0.42, 0.18], size: [0.34, 0.5, 0.06] })
  room.add('ball', { on, colour: '#f7f5ef', at: [0, 1.07, 0], size: [0.46, 0.42, 0.4] })
  for (const side of [-1, 1]) {
    room.add('box', { on, colour: '#26262b', at: [side * 0.11, 1.09, 0.17], size: [0.09, 0.3, 0.1] })
    room.add('ball', { on, colour: '#26262b', at: [side * 0.19, 1.27, 0], size: [0.12, 0.12, 0.08] })
    room.add('ball', { on, colour: '#4a4c52', at: [side * 0.3, 0.55, 0.08], size: [0.18, 0.18, 0.18] })
  }
  room.add('ball', { on, colour: '#26262b', at: [0, 0.99, 0.21], size: [0.1, 0.08, 0.08] })
  room.add('post', { on, colour: '#ffffff', at: [0, 1.34, 0], size: [0.26, 0.14, 0.26] })
  room.add('ball', { on, colour: '#ffffff', at: [0.03, 1.45, 0], size: [0.34, 0.2, 0.32] })
}

/** Batch, who runs the Corner Bakery in every game that has it. */
export const batch = (room: Stage, at: Place, turn = 0): ModelBlock =>
  room.model(BAKER(), { at, turn, unique: true, instead: on => badger(room, on) })
