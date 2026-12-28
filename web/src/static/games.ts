// What the static edition publishes, and all that each game needs from a server. `web/publish.json` is written from this
// (a unit test keeps it current) for `game export`, which fetches these and nothing else.
import { BIRD_MODELS, MODELS, PAINTED, SOUND_IDS } from '../games/post-island/assets'
import { LINES } from '../games/post-island/words'
import { SHELF } from './shelf'

export const PUBLISHED = [
  {
    ...SHELF[0],
    models: [...Object.values(MODELS).map(model => model.id), ...BIRD_MODELS],
    painted: PAINTED,
    sounds: SOUND_IDS,
    lines: LINES,
  },
] as const
