import type { StorageBackend } from '@ignifx/core'
import type { ComponentType } from 'react'

export type RunResult = {
  mode: string
  pack: string
  score: number
  highestTier: number
  durationS: number
}

export type GameComponentProps = {
  initialMode?: string
  initialPack?: string
  defaultLook?: string
  storage?: StorageBackend
  /** Who is playing, for `useRun`; none for a guest. */
  playerId?: number
  onExit: () => void
  onFinishRun?: (run: RunResult) => void
  webgpuAvailable?: boolean
}

export type LaunchAction = {
  readonly label: string
  readonly mode: string
  readonly pack: string
}

export type GameDefinition = {
  slug: string
  title: string
  summary: string
  coverName: string
  modes: readonly { id: string; title: string }[]
  packs: readonly { id: string; title: string }[]
  launchActions: readonly LaunchAction[]
  load: () => Promise<{ default: ComponentType<GameComponentProps> }>
}

export const AVATAR_CHOICES: readonly string[] = ['fox', 'otter', 'owl', 'frog', 'cat', 'duck', 'bear', 'whale']

export const GAMES: readonly GameDefinition[] = [
  {
    slug: 'post-island',
    title: 'Post Island',
    summary: 'Lay out cards to send a robot postie to the right door. An early trial in plain blocks.',
    coverName: 'robot',
    modes: [{ id: 'trial', title: 'First ten deliveries' }],
    packs: [{ id: 'blocks', title: 'Plain blocks' }],
    launchActions: [{ label: 'Play Post Island', mode: 'trial', pack: 'blocks' }],
    load: () => import('./post-island'),
  },
  {
    slug: 'potion-shop',
    title: 'Potion Shop',
    summary: 'Pour what odd customers ask for, up to the right mark, and see what it does to them.',
    coverName: 'alembic',
    modes: [{ id: 'shop', title: 'Thirty-four chapters' }],
    packs: [{ id: 'jars', title: 'Eight jars' }],
    launchActions: [{ label: 'Play Potion Shop', mode: 'shop', pack: 'jars' }],
    load: () => import('./potion-shop'),
  },
  {
    slug: 'cube-cakes',
    title: 'Cube Cakes',
    summary: 'Set the tin, pull the handle, and see whether every mouse gets one cube of cake.',
    coverName: 'cake',
    modes: [{ id: 'bakery', title: 'Four chapters' }],
    packs: [{ id: 'corner', title: 'The Corner Bakery' }],
    launchActions: [{ label: 'Play Cube Cakes', mode: 'bakery', pack: 'corner' }],
    load: () => import('./cube-cakes'),
  },
  {
    slug: 'freight-shift',
    title: 'Freight Shift',
    summary: 'Pack it, send it, see what moves: fit the load in the van, and get it all out again in order.',
    coverName: 'lorry',
    modes: [{ id: 'depot', title: 'Four chapters' }],
    packs: [{ id: 'van', title: 'The removal van' }],
    launchActions: [{ label: 'Play Freight Shift', mode: 'depot', pack: 'van' }],
    load: () => import('./freight-shift'),
  },
  {
    slug: 'treasure-maze',
    title: 'The Treasure Maze',
    summary: 'Look at the maze, then find your way to the treasure, from above and later from inside the hedges.',
    coverName: 'maze',
    modes: [{ id: 'chapters', title: 'Six chapters' }],
    packs: [{ id: 'garden', title: 'Hedge garden' }],
    launchActions: [{ label: 'Play The Treasure Maze', mode: 'chapters', pack: 'garden' }],
    load: () => import('./treasure-maze'),
  },
  {
    slug: 'turn-the-day',
    title: 'Turn the Day',
    summary: 'Set the town clock for every bell, pull the lever, and watch the whole day unfold.',
    coverName: 'clock',
    modes: [{ id: 'week', title: 'Six chapters' }],
    packs: [{ id: 'town', title: 'Clock Tower Square' }],
    launchActions: [{ label: 'Play Turn the Day', mode: 'week', pack: 'town' }],
    load: () => import('./turn-the-day'),
  },
  {
    slug: 'silly-theatre',
    title: 'The Silly Theatre',
    summary: 'Build a sentence from word tiles and watch the puppets act it out literally.',
    coverName: 'stage',
    modes: [{ id: 'requests', title: 'Five chapters' }],
    packs: [{ id: 'cast', title: 'Starter cast' }],
    launchActions: [{ label: 'Play Silly Theatre', mode: 'requests', pack: 'cast' }],
    load: () => import('./silly-theatre'),
  },
  {
    slug: 'playground-3d',
    title: 'Physics Playground 3D',
    summary: 'Explore Havok 3D gravity, a sliding kinematic drawer, Etch models, and Taxonomy world facts.',
    coverName: 'box',
    modes: [
      { id: 'toybox', title: 'Toybox' },
      { id: 'real', title: 'Real scale' },
      { id: 'moon', title: 'Moon gravity' },
    ],
    packs: [
      { id: 'drawer', title: 'Drawer & desk' },
      { id: 'desk', title: 'Desk & box' },
      { id: 'animals', title: 'Animals' },
      { id: 'free', title: 'Empty' },
    ],
    launchActions: [
      { label: 'Drawer & Desk', mode: 'toybox', pack: 'drawer' },
      { label: 'Real Scale', mode: 'real', pack: 'animals' },
      { label: 'Moon Gravity', mode: 'moon', pack: 'drawer' },
    ],
    load: () => import('./playground-3d'),
  },
  {
    slug: 'world',
    title: 'Market World',
    summary: 'Zoom from bird’s-eye town view into street view and step inside buildings, drawers, and live world state.',
    coverName: 'map',
    modes: [
      { id: 'birdseye', title: "Bird's Eye" },
      { id: 'street', title: 'Street View' },
      { id: 'interior', title: 'Interior' },
    ],
    packs: [
      { id: 'market-town', title: 'Market Town' },
      { id: 'house_42', title: '42 Market Row' },
    ],
    launchActions: [
      { label: 'Explore Market Town', mode: 'birdseye', pack: 'market-town' },
      { label: 'Street View', mode: 'street', pack: 'market-town' },
      { label: '42 Market Row', mode: 'interior', pack: 'house_42' },
    ],
    load: () => import('./world-explorer'),
  },
]

export const findGame = (slug: string | undefined) => GAMES.find(g => g.slug === slug)
