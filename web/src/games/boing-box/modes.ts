export type ModeId = 'toybox' | 'little' | 'classic' | 'bouncy'

export type ModeDef = {
  readonly id: ModeId
  readonly title: string
  readonly summary: string
  readonly maxTiers: number
  readonly maxDropTier: number
  readonly gravity: number
  readonly restitution: number
  readonly friction: number
  readonly aimGuide: boolean
  readonly pairGlow: boolean
  readonly overflowMode: 'none' | 'rescue' | 'gameover'
  readonly overflowSeconds: number
  readonly freePick: boolean
  readonly leaderboard: boolean
}

export const MODES: Record<ModeId, ModeDef> = {
  toybox: {
    id: 'toybox',
    title: 'Toybox',
    summary: 'Free play with no game over, pick any friend and bounce the box.',
    maxTiers: 12,
    maxDropTier: 6,
    gravity: -8.5,
    restitution: 0.34,
    friction: 0.45,
    aimGuide: true,
    pairGlow: true,
    overflowMode: 'none',
    overflowSeconds: 0,
    freePick: true,
    leaderboard: false,
  },
  little: {
    id: 'little',
    title: 'Little',
    summary: 'Made for age 4: 7 tiers, gentle bounces, matching glow and bubble-wave rescue.',
    maxTiers: 7,
    maxDropTier: 3,
    gravity: -9.5,
    restitution: 0.22,
    friction: 0.55,
    aimGuide: true,
    pairGlow: true,
    overflowMode: 'rescue',
    overflowSeconds: 2.5,
    freePick: false,
    leaderboard: false,
  },
  classic: {
    id: 'classic',
    title: 'Classic',
    summary: '10 tiers, steady physics, 3-second top line and family leaderboard.',
    maxTiers: 10,
    maxDropTier: 4,
    gravity: -11.5,
    restitution: 0.28,
    friction: 0.48,
    aimGuide: true,
    pairGlow: false,
    overflowMode: 'gameover',
    overflowSeconds: 3.0,
    freePick: false,
    leaderboard: true,
  },
  bouncy: {
    id: 'bouncy',
    title: 'Bouncy',
    summary: 'Lively high-bounce physics with no aim guide and leaderboard.',
    maxTiers: 12,
    maxDropTier: 4,
    gravity: -10.8,
    restitution: 0.58,
    friction: 0.32,
    aimGuide: false,
    pairGlow: false,
    overflowMode: 'gameover',
    overflowSeconds: 2.5,
    freePick: false,
    leaderboard: true,
  },
}

export const MODE_LIST: readonly ModeDef[] = [MODES.little, MODES.toybox, MODES.classic, MODES.bouncy]
