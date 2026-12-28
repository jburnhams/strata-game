// What this game uses from Etch, by number, so it keeps the look and sound it was tested with. A model that a person has not yet
// approved in Etch is not served, and its plain shape stands in.
import { etchInstanceUrl, etchSoundUrl } from '../../api'

/** `scale` takes each from its real size to the board's, where a square is 1 metre. */
export const MODELS = {
  tuppence: { id: 5336, scale: 1.1 },
  house: { id: 4559, scale: 0.1 },
  cottage: { id: 4095, scale: 0.095 },
  cabin: { id: 3990, scale: 0.17 },
  tree: { id: 5542, scale: 0.15 },
  pine: { id: 5543, scale: 0.14 },
  duck: { id: 4169, scale: 0.7 },
  parcel: { id: 4798, scale: 1.1 },
  log: { id: 4656, scale: 1.5 },
  dragon: { id: 5391, scale: 0.78 },
  fire: { id: 4222, scale: 1.1 },
  bucket: { id: 3979, scale: 1.3 },
  mop: { id: 4727, scale: 0.7 },
  feather: { id: 4209, scale: 2.2 },
  // What grows and lies on the ground, made to the size of the board.
  shortGrass: { id: 5591, scale: 0.8 },
  tallGrass: { id: 5592, scale: 0.65 },
  wispyGrass: { id: 5593, scale: 0.6 },
  sprig: { id: 5595, scale: 0.7 },
  daisies: { id: 5588, scale: 0.75 },
  buttercups: { id: 5578, scale: 0.75 },
  poppies: { id: 5599, scale: 0.7 },
  cornflowers: { id: 5587, scale: 0.75 },
  pinks: { id: 5598, scale: 0.75 },
  bluebells: { id: 5577, scale: 0.7 },
  lavender: { id: 5594, scale: 0.65 },
  dandelions: { id: 5589, scale: 0.7 },
  clover: { id: 5586, scale: 0.75 },
  fern: { id: 5590, scale: 0.6 },
  toadstools: { id: 5602, scale: 0.75 },
  mushrooms: { id: 5583, scale: 0.9 },
  pebbles: { id: 5596, scale: 0.75 },
  sandPebbles: { id: 5597, scale: 0.65 },
  // The cliff, the sea and the air.
  darkStone: { id: 5584, scale: 1 },
  lightStone: { id: 5585, scale: 1 },
  whiteBoat: { id: 5603, scale: 1 },
  yellowBoat: { id: 5604, scale: 1 },
  gull: { id: 5600, scale: 1 },
  gullWing: { id: 5601, scale: 1 },
  butterfly: { id: 5579, scale: 1.2 },
  pinkWing: { id: 5580, scale: 1 },
  yellowWing: { id: 5582, scale: 1 },
  blueWing: { id: 5581, scale: 1 },
} as const
export type ModelName = keyof typeof MODELS

export const modelUrl = (name: ModelName) => etchInstanceUrl(MODELS[name].id)

const SOUNDS = {
  tap: 66,
  whir: 67,
  bump: 68,
  splash: 69,
  bell: 70,
  cheer: 71,
  puzzled: 72,
  scream: 95,
  huff: 96,
  grumble: 97,
  stuck: 98,
  dance: 99,
  whoosh: 79,
  pop: 73,
  squish: 102,
  thud: 104,
  giggle: 115,
  burp: 119,
  sizzle: 116,
  whistle: 117,
  boing: 118,
} as const
export type SoundName = keyof typeof SOUNDS

export const SOUND_IDS: readonly number[] = Object.values(SOUNDS)

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, id]) => [name, etchSoundUrl(id)])) as Record<SoundName, string>
