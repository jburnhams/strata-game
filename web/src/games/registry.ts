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
    slug: 'silly-theatre',
    title: 'The Silly Theatre',
    summary: 'Build a sentence from word tiles and watch the puppets act it out literally.',
    coverName: 'stage',
    modes: [{ id: 'requests', title: 'Audience requests' }],
    packs: [{ id: 'cast', title: 'Starter cast' }],
    launchActions: [{ label: 'Play Silly Theatre', mode: 'requests', pack: 'cast' }],
    load: () => import('./silly-theatre'),
  },
]

export const findGame = (slug: string | undefined) => GAMES.find(g => g.slug === slug)
