// What this game uses from Etch beside the shared bakery. It makes nothing of its own: the customers, the goat and the
// sounds are the Potion Shop's, and a model or sound that is not approved there is left out.
import { etchBestSoundUrl, etchModelUrl } from '../../api'

export const HEDGEHOG = etchModelUrl('hedgehog shopper', 'standing')
export const GOAT = etchModelUrl('goat shopper', 'standing')
/** The game's own pieces (learning-research games/cube-cakes/bakery). They face +z, so the scene turns them to the viewer. */
export const piece = (name: 'mouse' | 'mouse-plate' | 'mouse-bench' | 'lever-wide' | 'lever-deep' | 'handle') =>
  etchModelUrl('cube cakes', name)

const SOUNDS = { lever: 'ratchet', pop: 'bounce', bell: 'bell', thud: 'thud', tap: 'tap', gasp: 'gasp' } as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])) as Record<
    SoundName,
    string
  >
