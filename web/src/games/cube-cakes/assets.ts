// What this game uses from Etch beside the shared bakery. It makes nothing of its own: the customers, the goat and the
// sounds are the Potion Shop's, and a model or sound that is not approved there is left out.
import { etchBestSoundUrl, etchModelUrl } from '../../api'

export const GOAT = etchModelUrl('goat shopper', 'standing')
/** Who leads the mice in: the hedgehog, or with a box for the cake to fit, the penguin. */
export const HEDGEHOG = etchModelUrl('hedgehog shopper', 'standing')
export const PENGUIN = etchModelUrl('penguin shopper', 'standing')
/** The game's own pieces (learning-research games/cube-cakes/bakery). They face +z, so the scene turns them to the viewer. */
const OWN = 'cube cakes'
export const piece = (name: 'mouse' | 'lever-wide' | 'lever-deep' | 'handle' | 'bread-shelf') => etchModelUrl(OWN, name)
/** One of the cake's own models with its parts in these colours. */
export const cakePiece = (name: 'cake cube' | `icing ${string}`, parts: Readonly<Record<string, string>>) =>
  etchModelUrl(OWN, name, '', '', '', parts)

const SOUNDS = { lever: 'ratchet', pop: 'bounce', bell: 'bell', thud: 'thud', tap: 'tap', gasp: 'gasp' } as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])) as Record<
    SoundName,
    string
  >
