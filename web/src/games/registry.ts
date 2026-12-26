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
  onExit: () => void
  onFinishRun?: (run: RunResult) => void
  webgpuAvailable?: boolean
}

export type GameDefinition = {
  slug: string
  title: string
  summary: string
  coverName: string
  modes: readonly { id: string; title: string }[]
  packs: readonly { id: string; title: string }[]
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
    load: () => import('./boing-box'),
  },
]

export const findGame = (slug: string | undefined) => GAMES.find(g => g.slug === slug)
