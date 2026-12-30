// What this game uses from Etch. Room, fixtures, wares, and animal helpers come from the shared `../../potion-shop` module;
// a model that a person has not yet approved there is not served, and plain shapes stand in.
import { etchBestSoundUrl } from '../../api'

export {
  BINDINGS,
  type Book,
  BOOKS,
  type Bottle,
  BOTTLES,
  COVERS,
  customerUrl,
  FEATHERS,
  LIQUIDS,
  type Piece,
  pieceUrl,
  SHOP,
  VESSELS,
} from '../../potion-shop'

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
  stir: 'stir',
} as const
export type SoundName = keyof typeof SOUNDS | 'toadGiggle'

export const soundUrls = () =>
  ({
    ...Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])),
    toadGiggle: etchBestSoundUrl('toad', 'giggle'),
  }) as Record<SoundName, string>
