// What this game asks Etch for (strata-etch's `freight` pack, and Marlow). A model that is not approved there is drawn as
// plain shapes, and a sound that is missing is left out.
import { etchBestSoundUrl, etchModelUrl } from '../../api'

/** The crate is the pack's plain model, and so has no variant. */
export const model = (stem: string) => etchModelUrl('freight shift', stem === 'crate' ? '' : stem)
export const MARLOW = etchModelUrl('pangolin')

const SOUNDS = { lift: 'tap', drop: 'thud', turn: 'ratchet', shutter: 'ratchet', bell: 'bell', bump: 'gasp' } as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])) as Record<
    SoundName,
    string
  >
