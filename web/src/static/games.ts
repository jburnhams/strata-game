// What the static edition publishes, and all that each game needs from a server. `web/publish.json` is written from this
// (a unit test keeps it current) for `game export`, which fetches these and nothing else.
import { MODELS, SOUND_IDS } from '../games/post-island/assets'
import { LINES } from '../games/post-island/words'

export const PUBLISHED = [
  {
    slug: 'post-island',
    title: 'Post Island',
    summary: 'Lay out cards to send a robot postie to the right door.',
    models: Object.values(MODELS).map(model => model.id),
    sounds: SOUND_IDS,
    lines: LINES,
  },
] as const
