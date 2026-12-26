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

export const GAMES: readonly GameDefinition[] = [
  {
    slug: 'boing-box',
    title: 'BoingBox',
    summary: 'Drop, bounce and merge cute animals or fruit with sounds from Etch.',
    coverName: 'frog',
    modes: [
      { id: 'little', title: 'Little' },
      { id: 'toybox', title: 'Toybox' },
      { id: 'classic', title: 'Classic' },
      { id: 'bouncy', title: 'Bouncy' },
    ],
    packs: [
      { id: 'animals', title: 'Animals' },
      { id: 'fruit', title: 'Fruit' },
    ],
    launchActions: [
      { label: 'Play Little (age 4)', mode: 'little', pack: 'animals' },
      { label: 'Toybox', mode: 'toybox', pack: 'animals' },
      { label: 'Classic', mode: 'classic', pack: 'animals' },
      { label: 'Bouncy Fruit', mode: 'bouncy', pack: 'fruit' },
    ],
    load: () => import('./boing-box'),
  },
  {
    slug: 'playground-2d',
    title: 'Physics Playground 2D',
    summary: 'Drop everyday things driven by Taxonomy size, mass, materials and sounds in Rapier 2D.',
    coverName: 'ball',
    modes: [
      { id: 'toybox', title: 'Toybox' },
      { id: 'real', title: 'Real scale' },
      { id: 'moon', title: 'Moon gravity' },
    ],
    packs: [
      { id: 'desk', title: 'Desk & box' },
      { id: 'animals', title: 'Animals' },
      { id: 'free', title: 'Empty' },
    ],
    launchActions: [
      { label: 'Play Toybox', mode: 'toybox', pack: 'desk' },
      { label: 'Real Scale', mode: 'real', pack: 'animals' },
      { label: 'Moon Gravity', mode: 'moon', pack: 'desk' },
    ],
    load: () => import('./playground-2d'),
  },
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
]

export const findGame = (slug: string | undefined) => GAMES.find(g => g.slug === slug)
