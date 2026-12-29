// What this game asks Etch for (strata-etch's `freight` pack, and Marlow). A model that is not approved there is drawn as
// plain shapes, and a sound that is missing is left out.
import { etchBestSoundUrl, etchModelUrl } from '../../api'

/** A piece of the depot, the van or a lorry. */
export const model = (stem: string) => etchModelUrl('freight shift', stem)

/** A thing that is carried, on its own: a prop any game may ask for. The crate is the plain one, and so has no variant. */
export const thing = (stem: string) => etchModelUrl('prop', stem === 'crate' ? '' : stem)

/** The footprints a base is made for, as squares `x,z` in order. */
const SHAPES: Record<string, string> = {
  '0,0': '',
  '0,0 1,0': 'two',
  '0,0 1,0 2,0': 'three',
  '0,0 1,0 2,0 3,0': 'four',
  '0,0 0,1 1,0': 'corner',
  '0,0 0,1 1,1': 'corner-front',
  '0,0 0,1 0,2 1,0 2,0': 'long-corner',
  '0,0 1,0 2,0 2,1': 'ell',
  '0,0 1,0 1,1 2,0': 'tee',
  '0,0 1,0 1,1 2,1': 'ess',
}

/** The base under a thing of these squares. A `pallet` of each is in the pack too. */
export const base = (cells: readonly (readonly [number, number])[]) => {
  const key = [...cells]
    .map(([x, z]) => `${x},${z}`)
    .sort()
    .join(' ')
  const shape = SHAPES[key]
  if (shape === undefined) throw new Error(`Freight Shift has no base for the squares ${key}.`)
  return etchModelUrl('fitted base', shape)
}
export const MARLOW = etchModelUrl('pangolin')

const SOUNDS = { lift: 'tap', drop: 'thud', turn: 'ratchet', shutter: 'ratchet', bell: 'bell', bump: 'gasp' } as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])) as Record<
    SoundName,
    string
  >
