// What this game uses from Etch, by number, so it keeps the look and sound it was tested with. A model that a person has not yet
// approved in Etch is not served, and its plain shape stands in.
import { etchInstanceUrl, etchSoundUrl } from '../../api'

/** `scale` takes each from its real size to the board's, where a square is 1 metre. */
export const MODELS = {
  tuppence: { id: 5336, scale: 1.1 },
  house: { id: 5627, scale: 0.1 },
  cottage: { id: 5626, scale: 0.095 },
  cabin: { id: 5625, scale: 0.17 },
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
  // Fuller trees and bushes, which a weak device does without.
  oak: { id: 5619, scale: 0.3 },
  birch: { id: 5620, scale: 0.32 },
  willow: { id: 5621, scale: 0.34 },
  poplar: { id: 5622, scale: 0.29 },
  appleTree: { id: 5623, scale: 0.35 },
  spruce: { id: 5624, scale: 0.31 },
  bush: { id: 5616, scale: 0.5 },
  berryBush: { id: 5617, scale: 0.46 },
  flowerBush: { id: 5618, scale: 0.46 },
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
  butterfly: { id: 5579, scale: 1.2 },
  pinkWing: { id: 5580, scale: 1 },
  yellowWing: { id: 5582, scale: 1 },
  blueWing: { id: 5581, scale: 1 },
} as const
export type ModelName = keyof typeof MODELS

/** The colours Etch may repaint what grows: leaves, petals or caps. '' is as drawn, listed again to come up more often. */
export const SHADES: Partial<Record<ModelName, readonly string[]>> = {
  tree: ['', '', '#4c9a2a', '#b4cc34', '#e8962a', '#f08fb8'],
  pine: ['', '', '#10604a', '#4a8a24'],
  oak: ['', '', '#e8962a'],
  birch: ['', '#b4cc34'],
  poplar: ['', '#4c9a2a'],
  spruce: ['', '#10604a'],
  bush: ['', '#b4cc34'],
  flowerBush: ['', '#3f8a3a'],
  shortGrass: ['', '#5aa01e', '#2c7a40'],
  tallGrass: ['', '#64a81c', '#2f8048'],
  wispyGrass: ['', '#9aba30', '#3f9a50'],
  sprig: ['', '#2e8a4a', '#8aac20'],
  clover: ['', '#2f8444'],
  fern: ['', '#5c961c', '#1f7650'],
  daisies: ['', '#ffc9e4', '#cfe4ff'],
  buttercups: ['', '#ff9a1f', '#fff27a'],
  poppies: ['', '#ff7a1a', '#f4508c'],
  cornflowers: ['', '#8a5ae0', '#58b4f0'],
  pinks: ['', '#ffffff', '#d85ad0'],
  bluebells: ['', '#4a86e8', '#b06ae0'],
  lavender: ['', '#6f70dc', '#d27ac8'],
  dandelions: ['', '#ffe23a'],
  toadstools: ['', '#e8781e', '#a8469a'],
  mushrooms: ['', '#a86a44', '#e8c48a'],
}

/** What stands on a tree's square: the two plain trees everywhere, and the rest on a device that can draw them. */
export const PLAIN_TREES = ['tree', 'pine'] as const
export const TREES = ['tree', 'oak', 'bush', 'birch', 'pine', 'appleTree', 'flowerBush', 'willow', 'spruce', 'berryBush', 'poplar'] as const
const RICH: readonly ModelName[] = TREES.filter(name => !(PLAIN_TREES as readonly ModelName[]).includes(name))
/** The model numbers a weak device never draws, so need not fetch. */
export const RICH_IDS: readonly number[] = RICH.map(name => MODELS[name].id)

/** A colour Etch repaints a bird's feathers, or as it was drawn. */
type Shade = readonly [body?: string, wing?: string]
const plain = (colour: string): Shade => [colour, colour]

/** The birds: their models, how far out a wing sits, how fast they go and beat, how often one is seen, and their shades. */
export const BIRDS: readonly {
  readonly body: number
  readonly wing: number
  readonly out: number
  readonly speed: number
  readonly beat: number
  readonly often: number
  readonly shades: readonly Shade[]
}[] = [
  // Gull, tern, puffin, goose, parrot, pelican.
  { body: 5600, wing: 5601, out: 0.12, speed: 1.6, beat: 6, often: 4, shades: [[], ['#dde2e8', '#c3ccd6'], ['#f3e9d8', '#e3d5bd']] },
  { body: 5613, wing: 5614, out: 0.11, speed: 2.4, beat: 9, often: 3, shades: [[], plain('#b3c0cf'), plain('#e2e6ea')] },
  { body: 5611, wing: 5612, out: 0.09, speed: 2, beat: 13, often: 2, shades: [[], plain('#3d3531')] },
  { body: 5605, wing: 5606, out: 0.15, speed: 1.5, beat: 5, often: 1.5, shades: [[], plain('#8f939b'), plain('#a98a66')] },
  { body: 5607, wing: 5608, out: 0.11, speed: 1.8, beat: 8, often: 1, shades: [[], plain('#2f8fd8'), plain('#37a34a')] },
  { body: 5609, wing: 5610, out: 0.19, speed: 1.1, beat: 3.5, often: 0.6, shades: [[], plain('#d9cdbb')] },
]

export const birdUrl = (id: number, colour?: string) => etchInstanceUrl(id, colour)

/** What the static edition has to bring of them: each model by number, and each repainted one as `number#rrggbb`. */
export const BIRD_MODELS: readonly number[] = BIRDS.flatMap(bird => [bird.body, bird.wing])
export const PAINTED: readonly string[] = [
  ...BIRDS.flatMap(bird =>
    bird.shades.flatMap(([body, wing]) => [...(body ? [`${bird.body}${body}`] : []), ...(wing ? [`${bird.wing}${wing}`] : [])]),
  ),
  ...(Object.keys(SHADES) as ModelName[]).flatMap(name =>
    [...new Set(SHADES[name])].filter(Boolean).map(colour => `${MODELS[name].id}${colour}`),
  ),
]

export const modelUrl = (name: ModelName, colour?: string) => etchInstanceUrl(MODELS[name].id, colour)

/** One of a model's colours, by a number from 0 to 1, so the same place is always the same colour. */
export function shadeUrl(name: ModelName, roll: number) {
  const shades = SHADES[name] ?? ['']
  return modelUrl(name, shades[Math.floor(roll * shades.length)] || undefined)
}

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

/** Tuppence's colours, for what draws them without their model: the stand-in on the island and the "Bump!" picture. */
export const TUPPENCE = { body: '#1fa39a', eye: '#fff3b0', bag: '#b0713a', wheel: '#f2c230' } as const
