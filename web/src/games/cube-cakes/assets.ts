// What this game uses from Etch beside the shared bakery. It makes nothing of its own: the customers, the goat and the
// sounds are the Potion Shop's, and a model or sound that is not approved there is left out.
import { etchBestSoundUrl, etchModelUrl } from '../../api'

export const GOAT = etchModelUrl('goat', 'shopper')
/** Who leads the mice in: the hedgehog, or with a box for the cake to fit, the penguin. */
export const HEDGEHOG = etchModelUrl('hedgehog', 'shopper')
export const PENGUIN = etchModelUrl('penguin', 'shopper')
/** The game's own pieces (learning-research games/cube-cakes/bakery). They face +z, so the scene turns them to the viewer. */
const OWN = 'cube cakes'
const PIECES = ['mouse', 'lever-wide', 'lever-deep', 'handle', 'bread-shelf'] as const
export const piece = (name: (typeof PIECES)[number]) => etchModelUrl(OWN, name)
/** One of the cake's own models with its parts in these colours. */
export const cakePiece = (name: 'cake cube' | `icing ${string}`, parts: Readonly<Record<string, string>>) =>
  etchModelUrl(OWN, name, '', '', '', parts)

/** Loaves and buns for the shelves behind, which are there to be full and not looked at. */
export const BAKED = ['bread', 'bagel', 'baguette bread', 'croissant'] as const
/** Each row its own sponge and icing, so that the rows can be seen in the cake. Colour is never the only sign: see `TOPPINGS`. */
export const SPONGES = ['#f2c56b', '#e8a15a', '#f2c56b', '#e8a15a', '#f2c56b', '#e8a15a'] as const
export const ICINGS = ['#f6a5c0', '#a8d8a0', '#b9c4ee', '#ffd98a', '#e4b3e6', '#9fdcd6'] as const
/** Each row's shape, as Etch's model and as the plain block standing for it. */
export const TOPPINGS = [
  { name: 'dot', plain: 'ball' },
  { name: 'star', plain: 'post' },
  { name: 'heart', plain: 'cone' },
  { name: 'ring', plain: 'box' },
  { name: 'diamond', plain: 'ball' },
  { name: 'swirl', plain: 'post' },
] as const
export const PIPING = '#fff6e6'

/** Every model this room asks for beside the bakery's own. */
export const shopUrls = () => [
  GOAT,
  HEDGEHOG,
  PENGUIN,
  ...PIECES.map(piece),
  ...BAKED.map(name => etchModelUrl(name)),
  ...TOPPINGS.flatMap(({ name }, row) => [
    cakePiece('cake cube', { sponge: SPONGES[row]!, icing: ICINGS[row]! }),
    cakePiece(`icing ${name}`, { piping: PIPING }),
  ]),
]

const SOUNDS: Readonly<Record<string, readonly [concept: string, action: string]>> = {
  lever: ['potion shop', 'ratchet'],
  pop: ['potion shop', 'bounce'],
  bell: ['bakery', 'bell'],
  thud: ['potion shop', 'thud'],
  tap: ['potion shop', 'tap'],
  gasp: ['potion shop', 'gasp'],
  giggle: ['badger', 'giggle'],
}
export type SoundName = 'lever' | 'pop' | 'bell' | 'thud' | 'tap' | 'gasp' | 'giggle'

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, [concept, action]]) => [name, etchBestSoundUrl(concept, action)])) as Record<
    SoundName,
    string
  >
