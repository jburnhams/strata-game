// What the static edition publishes, and all that each game needs from a server. `web/publish.json` is written from this
// (a unit test keeps it current) for `game export`, which fetches these and nothing else.
import { BIRD_MODELS, MODELS, PAINTED, SOUND_IDS } from '../games/post-island/assets'
import { LINES } from '../games/post-island/words'
import { soundUrls as potionSounds } from '../games/potion-shop/assets'
import { CALLERS, FIRST as SHOP_FIRST } from '../games/potion-shop/shop'
import { LINES as POTION_LINES, PARTS as POTION_PARTS } from '../games/potion-shop/voice'
import { SOUND_IDS as MAZE_SOUND_IDS } from '../games/treasure-maze/assets'
import { LINES as MAZE_LINES } from '../games/treasure-maze/words'
import { SHELF } from './shelf'

export const PUBLISHED = [
  {
    ...SHELF[0],
    models: [...Object.values(MODELS).map(model => model.id), ...BIRD_MODELS],
    painted: PAINTED,
    sounds: SOUND_IDS,
    lines: LINES,
  },
  { ...SHELF[1], models: [], painted: [], sounds: MAZE_SOUND_IDS, lines: MAZE_LINES }, // the maze is plain shapes
  {
    ...SHELF[2],
    models: [],
    painted: [],
    sounds: [],
    lines: [...new Set([...POTION_LINES, ...POTION_PARTS])],
    // Asked of the server by name, so each is published as the server's answer.
    asks: [...new Set([...SHOP_FIRST, ...CALLERS, ...Object.values(potionSounds())])],
  },
] as const
