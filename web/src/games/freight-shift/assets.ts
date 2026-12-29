// What this game asks Etch for (strata-etch's `freight` pack, and Marlow). A model that is not approved there is drawn as
// plain shapes, and a sound that is missing is left out.
import { etchBestSoundUrl, etchModelUrl } from '../../api'
import levels from './levels.json'
import { CALLED, PLACES } from './words'

/** The crate is the pack's plain model, and so has no variant. */
export const model = (stem: string) => etchModelUrl('freight shift', stem === 'crate' ? '' : stem)
export const MARLOW = etchModelUrl('pangolin')

/** Every model any job can draw: the cargo, the van and depot around it, and Marlow. */
export function freightUrls() {
  const rows = [...new Set(levels.map(job => job.rows))]
  const places = Object.keys(PLACES)
  const stems = [
    ...Object.keys(CALLED),
    'van-floor',
    'van-floor-b',
    'van-floor-c',
    'van-wall',
    'van-wall-arch',
    'van-wheel',
    'depot-wall',
    'van-wall-far',
    'van-wall-far-arch',
    'van-wall-far-blanket',
    'apron-tile',
    'apron-tile-b',
    'apron-tile-c',
    ...rows.flatMap(row => [`van-cab-${row}`, `van-shutter-${row}`]),
    ...places.flatMap(place => [`sign-${place}`, `tag-${place}`]),
  ]
  return [MARLOW, ...stems.map(model)]
}

const SOUNDS = { lift: 'tap', drop: 'thud', turn: 'ratchet', shutter: 'ratchet', bell: 'bell', bump: 'gasp' } as const
export type SoundName = keyof typeof SOUNDS

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, action]) => [name, etchBestSoundUrl('potion shop', action)])) as Record<
    SoundName,
    string
  >
