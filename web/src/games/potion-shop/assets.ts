// What this game uses from Etch. A model that a person has not yet approved there is not served, and plain shapes stand in.
import { etchBestSoundUrl, etchModelUrl } from '../../api'
import type { Order } from './rules'

/** The customers as Etch names them: ten animals that stand up, with the same bones and the same moves. */
export const customerUrl = (who: Order['customer'] | 'toad' | 'dragon') => etchModelUrl(`${who} shopper`, 'standing')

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

export const pieceUrl = (piece: Piece, colour = '', material = '') => etchModelUrl('potion shop', piece, '', colour, material)

// Each is held in Etch under `potion shop` and a word from the shared list of sound actions, as it takes no other. No two
// here have the same word, or Etch would give the better of them for both.
const SOUNDS = {
  tap: 'tap',
  glug: 'pour',
  slop: 'slosh',
  lever: 'ratchet',
  foomp: 'explode',
  door: 'creak',
  bell: 'bell',
  float: 'slide',
  gravityOff: 'hum',
  oh: 'gasp',
  crash: 'crash',
  thud: 'thud',
  clink: 'clink',
  hm: 'grunt',
  laugh: 'laugh',
  shimmer: 'chime',
  lampsOut: 'drop',
  boing: 'bounce',
  burp: 'burp',
  rumble: 'rumble',
  clap: 'thunder',
  gust: 'wind',
  sparkle: 'jingle',
  flutter: 'flap',
  pomf: 'land',
  roll: 'roll',
  hello: 'call',
  steam: 'hiss',
  freeze: 'crackle',
  puff: 'whoosh',
  fan: 'whir',
} as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])) as Record<
    SoundName,
    string
  >
