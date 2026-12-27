// What this game uses from Etch. A model that a person has not yet approved there is not served, and plain shapes stand in.
import { etchBestSoundUrl, etchModelUrl } from '../../api'
import type { Order } from './rules'

/** The customers as Etch names them: ten animals that stand up, with the same bones and the same moves. */
export const customerUrl = (who: Order['customer'] | 'toad' | 'dragon') => etchModelUrl(`${who} shopper`, 'standing')

export const SHOP = ['room', 'counter', 'lantern', 'cactus', 'jar', 'lever', 'ladle'] as const
export const COLOURS = ['amber', 'green', 'violet', 'blue', 'rose'] as const
export type Piece = (typeof SHOP)[number] | `bottle-${(typeof COLOURS)[number]}` | `book-${(typeof COLOURS)[number]}`

export const pieceUrl = (piece: Piece) => etchModelUrl('potion shop', piece)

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
