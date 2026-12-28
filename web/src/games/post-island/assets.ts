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
  shortGrass: { id: 5558, scale: 0.8 },
  tallGrass: { id: 5559, scale: 0.65 },
  wispyGrass: { id: 5560, scale: 0.6 },
  sprig: { id: 5562, scale: 0.7 },
  daisies: { id: 5555, scale: 0.75 },
  buttercups: { id: 5545, scale: 0.75 },
  poppies: { id: 5566, scale: 0.7 },
  cornflowers: { id: 5554, scale: 0.75 },
  pinks: { id: 5565, scale: 0.75 },
  bluebells: { id: 5544, scale: 0.7 },
  lavender: { id: 5561, scale: 0.65 },
  dandelions: { id: 5556, scale: 0.7 },
  clover: { id: 5553, scale: 0.75 },
  fern: { id: 5557, scale: 0.6 },
  toadstools: { id: 5569, scale: 0.75 },
  mushrooms: { id: 5550, scale: 0.9 },
  pebbles: { id: 5563, scale: 0.75 },
  sandPebbles: { id: 5564, scale: 0.65 },
  // The cliff, the sea and the air.
  darkStone: { id: 5551, scale: 1 },
  lightStone: { id: 5552, scale: 1 },
  whiteBoat: { id: 5570, scale: 1 },
  yellowBoat: { id: 5571, scale: 1 },
  gull: { id: 5576, scale: 1 },
  gullWing: { id: 5568, scale: 1 },
  butterfly: { id: 5572, scale: 1.2 },
  pinkWing: { id: 5574, scale: 1 },
  yellowWing: { id: 5575, scale: 1 },
  blueWing: { id: 5573, scale: 1 },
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
