// The one Bramble's Potion Shop: what is in it and where (src/strata_game/potion_shop.json, which Market World reads too),
// and how it and Bramble are drawn. Standalone Potion Shop looks in from the front (`turned: true`); Turn the Day faces the square.
import plan from '../../../src/strata_game/potion_shop.json'
import { etchModelUrl } from '../api'
import type { Block, ModelBlock, Stage } from '../engine'

type Place = readonly [x: number, y: number, z: number]

export const POTION_SHOP = plan

/** Shared fixture lookups by plan id so reordering `potion_shop.json` never swaps roles. */
export const POTION_COUNTER = POTION_SHOP.fixtures.find(f => f.id === 'potion_counter')!
export const POTION_SHELVES = POTION_SHOP.fixtures.find(f => f.id === 'potion_shelves')!

/** Shared fallback display colour for unrecoloured wares (e.g. cacti) when a GLB fails to load. */
export const DEFAULT_WARE_COLOUR = '#5f9a61'

/** The customers as Etch names them: standing animals on the full 30-bone carry rig with all 36 shared moves. */
export const customerUrl = (who: string) => etchModelUrl(who, 'shopper')

export const SHOP = ['room', 'counter', 'lantern', 'cactus', 'jar', 'lever', 'ladle'] as const

/** One model a shape, with its width, height and depth in metres. Its colour and material are asked for, and Etch repaints it. */
export const BOTTLES = {
  'bottle-round': [0.31, 0.45, 0.31],
  'bottle-tall': [0.18, 0.6, 0.18],
  'bottle-flask': [0.38, 0.45, 0.38],
  'bottle-square': [0.23, 0.41, 0.23],
  'bottle-gourd': [0.26, 0.5, 0.26],
} as const
export const BOOKS = {
  'book-plain': [0.086, 0.38, 0.28],
  'book-thin': [0.05, 0.44, 0.26],
  'book-fat': [0.14, 0.3, 0.26],
  'book-small': [0.066, 0.26, 0.21],
} as const
export type Bottle = keyof typeof BOTTLES
export type Book = keyof typeof BOOKS
export type Piece = (typeof SHOP)[number] | Bottle | Book | 'feather'

/** The first is what lies in the jar. */
export const FEATHERS = ['#ffe3c2', '#ff9d8a', '#ffc98f'] as const

/** What a bottle holds, and what a book is bound in, which is darker. */
export const LIQUIDS = ['#f9ad50', '#6fcf90', '#ad7ce7', '#61adee', '#ee7ca2'] as const
export const COVERS = ['#b77f38', '#509769', '#7e59aa', '#457eae', '#ae5975'] as const

/** What a book is bound in, and the few bottles that are not glass, as Etch names them. Nothing said is as it was made. */
export const BINDINGS = ['leather material', 'cardboard material'] as const
export const VESSELS = ['', '', 'porcelain', '', 'silver metal', '', 'copper'] as const

export const sizeOf = (shape: Bottle | Book) => ({ ...BOTTLES, ...BOOKS })[shape]

export const pieceUrl = (piece: Piece, colour = '', material = '') => etchModelUrl('potion shop', piece, '', colour, material)

const BRAMBLE = () => customerUrl('toad')

/** Every model the shared Potion Shop room, fixtures, wares, lanterns, and Bramble are drawn from. */
export const potionShopUrls = () => [
  pieceUrl('room'),
  pieceUrl('counter'),
  pieceUrl('lantern'),
  ...new Set(POTION_SHOP.wares.map(ware => pieceUrl(ware.variant as Piece, ware.colour, ware.material))),
  BRAMBLE(),
]

export type Placing = {
  /** Where the middle of the floor goes. */
  readonly at: Place
  /** Metres in the scene for each metre of the plan. */
  readonly scale?: number
  /** `true` matches standalone Potion Shop (camera at -Z looking +Z); `false` opens towards +Z for Turn the Day. */
  readonly turned?: boolean
  /** Optional parent block for the room shell and fixtures. */
  readonly on?: Block
}

/** Where a canonical RH Y-up plan coordinate lands in the engine scene (`ignifx` mirrors GLB X via `__root__`). */
export function placed({ at, scale = 1, turned = false }: Placing, point: readonly number[]): [number, number, number] {
  const [x, y, z] = point as Place
  return turned ? [at[0] + x * scale, at[1] + y * scale, at[2] - z * scale] : [at[0] - x * scale, at[1] + y * scale, at[2] + z * scale]
}

/** Model yaw in engine degrees matching `ignifx` LH Y-up conventions. */
export const yawOf = (turned: boolean, canonicalTurn = 0) => (turned ? 180 - canonicalTurn : -canonicalTurn)

/** The crooked room shell and shelf planks, as Etch's `potion shop:room` GLB with plain-box fallback. */
export function shell(room: Stage, placing: Placing): Block {
  const { scale = 1, turned = false, on } = placing
  const shelves = POTION_SHELVES
  return room.model(pieceUrl('room'), {
    on,
    at: placing.at,
    scale,
    turn: yawOf(turned),
    instead: raw => {
      // `raw` already has `turn: yawOf(turned)` applied; lay fallback boxes in canonical local coords scaled by `scale`.
      room.add('box', {
        on: raw,
        colour: POTION_SHOP.wall,
        at: [0, 1.7 * scale, -2.45 * scale],
        size: [7.4 * scale, 3.6 * scale, 0.1 * scale],
      })
      room.add('box', {
        on: raw,
        colour: POTION_SHOP.floor,
        at: [0, -0.05 * scale, -0.4 * scale],
        size: [7.4 * scale, 0.1 * scale, 6 * scale],
      })
      for (const y of shelves.tiers!) {
        room.add('box', {
          on: raw,
          colour: shelves.colour,
          at: [-shelves.at[0] * scale, y * scale, shelves.at[2] * scale],
          size: [3.9 * scale, 0.07 * scale, 0.42 * scale],
        })
      }
    },
  })
}

/** The lanterns that hang over the shop. */
export function hangLanterns(room: Stage, placing: Placing): readonly ModelBlock[] {
  const { scale = 1, turned = false, on } = placing
  return POTION_SHOP.lanterns.map(lantern =>
    room.model(pieceUrl('lantern'), {
      on,
      at: placed(placing, lantern.at),
      scale,
      turn: yawOf(turned),
      instead: raw =>
        room.add('ball', {
          on: raw,
          colour: '#ffb052',
          glow: 2,
          at: [0, -0.95 * scale, 0],
          size: [0.22 * scale, 0.26 * scale, 0.22 * scale],
        }),
    }),
  )
}

/** Counter, hanging lanterns, and static wares for read-only shop displays such as Turn the Day. */
export function furnish(room: Stage, placing: Placing): { readonly lanterns: readonly ModelBlock[] } {
  const { scale = 1, turned = false, on } = placing
  const counter = POTION_COUNTER
  room.model(pieceUrl(counter.variant as Piece), {
    on,
    at: placed(placing, counter.at),
    scale: counter.scale! * scale,
    turn: yawOf(turned, counter.turn),
    instead: raw => {
      const [w, h, d] = counter.size.map(n => n * scale) as [number, number, number]
      room.add('box', { on: raw, colour: counter.colour, at: [0, h / 2, 0], size: [w, h, d] })
    },
  })
  const lanterns = hangLanterns(room, placing)
  for (const ware of POTION_SHOP.wares) {
    const [sx, sy, sz] = ware.size.map(n => n * ware.scale * scale) as [number, number, number]
    room.model(pieceUrl(ware.variant as Piece, ware.colour, ware.material), {
      on,
      at: placed(placing, ware.at),
      scale: ware.scale * scale,
      turn: yawOf(turned, ware.turn),
      instead: raw => room.add('box', { on: raw, colour: ware.colour || DEFAULT_WARE_COLOUR, at: [0, sy / 2, 0], size: [sx, sy, sz] }),
    })
  }
  return { lanterns }
}

/** Bramble the toad standing on her barrel behind the counter in every game that has her shop. */
export function bramble(room: Stage, at: Place, turn = 180, scale = 1, on?: Block): { readonly group: Block; readonly toad: ModelBlock } {
  const group = room.group(on)
  group.place(...at)
  if (scale !== 1) group.scale(scale, scale, scale)
  room.add('post', { on: group, colour: '#5a3018', at: [0, -0.14, 0], size: [0.8, 0.28, 0.5] })
  const toad = room.model(BRAMBLE(), {
    on: group,
    turn,
    unique: true,
    instead: raw => {
      room.add('ball', { on: raw, colour: '#8a6a3c', at: [0, 0.6, 0], size: [0.7, 0.8, 0.6] })
      room.add('ball', { on: raw, colour: '#8a6a3c', at: [0, 1.1, 0], size: [0.55, 0.4, 0.45] })
      for (const x of [-0.14, 0.14]) room.add('ball', { on: raw, colour: '#ffe9a8', at: [x, 1.28, 0.2], size: [0.14, 0.14, 0.14] })
    },
  })
  return { group, toad }
}
