// What this game uses from Etch. A model that a person has not yet approved there is not served, and plain shapes stand in.
import { etchBestSoundUrl, etchModelUrl } from '../../api'
import type { Order } from './rules'

/** The customers as Etch names them: ten animals that stand up, with the same bones and the same moves. */
export const customerUrl = (who: Order['customer'] | 'toad' | 'dragon') => etchModelUrl(`${who} shopper`, 'standing')

export const SHOP = ['room', 'counter', 'lantern', 'cactus', 'jar', 'lever', 'ladle'] as const
export const COLOURS = ['amber', 'green', 'violet', 'blue', 'rose'] as const
export type Piece = (typeof SHOP)[number] | `bottle-${(typeof COLOURS)[number]}` | `book-${(typeof COLOURS)[number]}`

export const pieceUrl = (piece: Piece) => etchModelUrl('potion shop', piece)

// Each is what makes the sound and what it does. What it does is a word from the shared list of sound actions, as Etch
// takes no other.
const SOUNDS = {
  tap: ['potion shop', 'tap'],
  glug: ['potion shop', 'pour'],
  slop: ['potion shop', 'slosh'],
  lever: ['potion shop lever', 'ratchet'],
  foomp: ['potion shop', 'explode'],
  door: ['potion shop door', 'creak'],
  bell: ['potion shop', 'bell'],
  float: ['potion shop rising', 'hum'],
  gravityOff: ['potion shop gravity', 'hum'],
  oh: ['potion shop customer', 'gasp'],
  crash: ['potion shop', 'crash'],
  thud: ['potion shop', 'thud'],
  clink: ['potion shop', 'clink'],
  hm: ['potion shop customer', 'grunt'],
  laugh: ['potion shop', 'laugh'],
  shimmer: ['potion shop', 'chime'],
  lampsOut: ['potion shop lamps', 'whoosh'],
  boing: ['potion shop', 'bounce'],
  burp: ['potion shop customer', 'burp'],
  rumble: ['potion shop', 'rumble'],
  clap: ['potion shop', 'thunder'],
  gust: ['potion shop', 'wind'],
  sparkle: ['potion shop', 'jingle'],
  flutter: ['potion shop', 'flap'],
  pomf: ['potion shop cloud', 'land'],
  roll: ['potion shop', 'roll'],
  hello: ['potion shop customer', 'call'],
  steam: ['potion shop steam', 'hiss'],
  freeze: ['potion shop ice', 'crackle'],
  puff: ['potion shop smoke', 'whoosh'],
  fan: ['potion shop fan', 'whir'],
} as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, [of, action]]) => [name, etchBestSoundUrl(of, action)])) as Record<
    SoundName,
    string
  >
