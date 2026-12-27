// What this game uses from Etch. A model that a person has not yet approved there is not served, and plain shapes stand in.
import { etchBestSoundUrl, etchModelUrl } from '../../api'
import type { Order } from './rules'

/** The customers' own names in Etch: ten animals that stand up, with the same bones and the same moves. */
export const customerUrl = (who: Order['customer'] | 'toad' | 'dragon') => etchModelUrl(who, 'potion shop')

export const SHOP = ['room', 'counter', 'lantern', 'cactus', 'jar', 'lever', 'ladle'] as const
export const COLOURS = ['amber', 'green', 'violet', 'blue', 'rose'] as const
export type Piece = (typeof SHOP)[number] | `bottle-${(typeof COLOURS)[number]}` | `book-${(typeof COLOURS)[number]}`

export const pieceUrl = (piece: Piece) => etchModelUrl('potion shop', piece)

const SOUNDS = {
  tap: ['potion shop', 'tap'],
  glug: ['potion shop', 'glug'],
  slop: ['potion shop', 'slop'],
  lever: ['potion shop', 'lever'],
  foomp: ['potion shop', 'foomp'],
  door: ['potion shop', 'door'],
  bell: ['potion shop', 'bell'],
  float: ['potion shop', 'float'],
  gravityOff: ['potion shop', 'gravity off'],
  oh: ['potion shop', 'oh'],
  crash: ['potion shop', 'crash'],
  thud: ['potion shop', 'thud'],
  clink: ['potion shop', 'clink'],
  hm: ['potion shop', 'hm'],
  laugh: ['potion shop', 'laugh'],
  shimmer: ['potion shop', 'shimmer'],
  lampsOut: ['potion shop', 'lamps out'],
  boing: ['potion shop', 'boing'],
  burp: ['potion shop', 'burp'],
  rumble: ['potion shop', 'rumble'],
  clap: ['potion shop', 'clap'],
  gust: ['potion shop', 'gust'],
  sparkle: ['potion shop', 'sparkle'],
  flutter: ['potion shop', 'flutter'],
  pomf: ['potion shop', 'pomf'],
  roll: ['potion shop', 'roll'],
  hello: ['potion shop', 'hello'],
  steam: ['potion shop', 'steam'],
  freeze: ['potion shop', 'freeze'],
  puff: ['potion shop', 'puff'],
  fan: ['potion shop', 'fan'],
} as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, [of, action]]) => [name, etchBestSoundUrl(of, action)])) as Record<
    SoundName,
    string
  >
