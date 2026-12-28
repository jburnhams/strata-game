// Sounds from Etch, by number. The models are plain shapes until the maze's own are made and approved there.
import { etchSoundUrl } from '../../api'

const SOUNDS = { tap: 66, bump: 68, splash: 69, cheer: 71 } as const
export type SoundName = keyof typeof SOUNDS

export const SOUND_IDS: readonly number[] = Object.values(SOUNDS)

export const soundUrls = () =>
  Object.fromEntries(Object.entries(SOUNDS).map(([name, id]) => [name, etchSoundUrl(id)])) as Record<SoundName, string>
