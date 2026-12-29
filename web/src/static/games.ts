// What the static edition publishes, and all that each game needs from a server. `web/publish.json` is written from this
// (a unit test keeps it current) for `game export`, which fetches these and nothing else.
import { bakeryUrls } from '../bakery'
import { potionShopUrls } from '../potion-shop'
import { shopUrls, soundUrls as cakeSounds } from '../games/cube-cakes/assets'
import { LINES as CAKE_LINES, PARTS as CAKE_PARTS } from '../games/cube-cakes/voice'
import { freightUrls, soundUrls as vanSounds } from '../games/freight-shift/assets'
import { LINES as VAN_LINES, PARTS as VAN_PARTS } from '../games/freight-shift/voice'
import { REAL } from '../games/freight-shift/weights'
import { BIRD_MODELS, MODELS, PAINTED, SOUND_IDS } from '../games/post-island/assets'
import { LINES } from '../games/post-island/words'
import { soundUrls as potionSounds } from '../games/potion-shop/assets'
import { CALLERS, FIRST as SHOP_FIRST } from '../games/potion-shop/shop'
import { LINES as POTION_LINES, PARTS as POTION_PARTS } from '../games/potion-shop/voice'
import { THEATRE_MODELS, theatreAsks } from '../games/silly-theatre/assets'
import { TRAY_GROUPS, wordPicture } from '../games/silly-theatre/vocab'
import { PHRASE_LINES, PROMPT_LINES } from '../games/silly-theatre/words'
import { SOUND_IDS as MAZE_SOUND_IDS } from '../games/treasure-maze/assets'
import { castUrls } from '../games/treasure-maze/cast'
import { hedgeUrls } from '../games/treasure-maze/hedge'
import { LINES as MAZE_LINES } from '../games/treasure-maze/words'
import { soundUrls as clockSounds } from '../games/turn-the-day/assets'
import { CHAPTERS as CLOCK_CHAPTERS, LEVELS as CLOCK_LEVELS } from '../games/turn-the-day/chapters'
import { FIXED_LINES, JOB_LABELS } from '../games/turn-the-day/words'
import { chapterLines } from '../chapters'
import { TURN_THE_DAY_TOWN } from '../town/layout'
import { townUrls } from '../town/scene'
import { SHELF } from './shelf'

export const PUBLISHED = [
  {
    ...SHELF[0],
    models: [...Object.values(MODELS).map(model => model.id), ...BIRD_MODELS],
    painted: PAINTED,
    sounds: SOUND_IDS,
    lines: LINES,
  },
  {
    ...SHELF[1],
    models: [],
    painted: [],
    sounds: MAZE_SOUND_IDS,
    lines: MAZE_LINES,
    asks: [...castUrls(), ...hedgeUrls()],
  },
  {
    ...SHELF[2],
    models: [],
    painted: [],
    sounds: [],
    lines: [...new Set([...POTION_LINES, ...POTION_PARTS])],
    // Asked of the server by name, so each is published as the server's answer.
    asks: [...new Set([...SHOP_FIRST, ...CALLERS, ...Object.values(potionSounds())])],
  },
  {
    ...SHELF[3],
    models: [],
    painted: [],
    sounds: [],
    lines: PROMPT_LINES,
    // Pieces of sentences, stitched together as they are said.
    parts: PHRASE_LINES,
    // What the words are like, of the cast alone.
    world: THEATRE_MODELS.map(model => model.name),
    asks: theatreAsks([...new Set(TRAY_GROUPS.flatMap(group => group.words.flatMap(word => wordPicture(word) ?? [])))]),
  },
  {
    ...SHELF[4],
    models: [],
    painted: [],
    sounds: [],
    lines: CAKE_LINES,
    // Pieces of sentences, stitched together as they are said.
    parts: CAKE_PARTS,
    asks: [...new Set([...bakeryUrls(), ...shopUrls(), ...Object.values(cakeSounds())])],
  },
  {
    ...SHELF[5],
    models: [],
    painted: [],
    sounds: [],
    lines: [
      ...new Set([
        ...FIXED_LINES,
        ...Object.values(JOB_LABELS),
        ...chapterLines(CLOCK_CHAPTERS),
        ...CLOCK_LEVELS.flatMap(day => day.bells.map(bell => bell.says)),
      ]),
    ],
    asks: [...new Set([...townUrls(TURN_THE_DAY_TOWN), ...bakeryUrls(), ...potionShopUrls(), ...Object.values(clockSounds())])],
  },
  {
    ...SHELF[6],
    models: [],
    painted: [],
    sounds: [],
    lines: VAN_LINES,
    parts: VAN_PARTS,
    // How heavy each piece is, which decides what a bump breaks.
    world: [...new Set(Object.values(REAL))],
    asks: [...new Set(Object.values(vanSounds()))],
    // Not all approved in Etch yet: each goes out once it is, and until then is a plain shape, as at home.
    wants: freightUrls(),
  },
] as const
