// What this game uses from Etch beside the shared bakery. It makes nothing of its own: the customers, the goat and the
// sounds are the Potion Shop's, and a model or sound that is not approved there is left out.
import { etchBestSoundUrl, etchModelUrl, served } from '../../api'

export const GOAT = etchModelUrl('goat shopper', 'standing')
/** Who brings a box for the cake to fit. */
export const PENGUIN = etchModelUrl('penguin shopper', 'standing')
/** The game's own pieces (learning-research games/cube-cakes/bakery). They face +z, so the scene turns them to the viewer. */
export const piece = (name: 'mouse' | 'lever-wide' | 'lever-deep' | 'handle' | 'bread-shelf') => etchModelUrl('cube cakes', name)

/** One of the cake's own models with its parts in these colours. */
export const cakePiece = (name: 'cake cube' | `icing ${string}`, colours: Readonly<Record<string, string>>) => {
  const params = new URLSearchParams({ variant: name })
  for (const [part, colour] of Object.entries(colours)) params.set(`colour.${part}`, colour)
  return served(`/api/etch/v1/models/cube%20cakes/model.glb?${params.toString()}`)
}

const SOUNDS = { lever: 'ratchet', pop: 'bounce', bell: 'bell', thud: 'thud', tap: 'tap', gasp: 'gasp' } as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])) as Record<
    SoundName,
    string
  >
