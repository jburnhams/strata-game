import type { Block, BlockScene, ModelBlock } from './block-scene'
import type { Vec3Tuple } from './frames'

// Shared distance-based LOD controller for Etch models (`full` up close, coarser levels further away).
// Falls back cleanly toward `full` when a requested coarse level is unavailable (e.g. HTTP 422/400),
// and only builds the plain-shape `instead` stand-in once every level down to `full` has failed.

export type DetailLevel = 'full' | 'medium' | 'low' | 'tiny' | 'speck'

export const DETAIL_ORDER: readonly DetailLevel[] = ['full', 'medium', 'low', 'tiny', 'speck']

export type LodBands = {
  readonly full: number
  readonly medium: number
  readonly low: number
  readonly tiny: number
  readonly hysteresis: number
}

export const DEFAULT_LOD_BANDS: LodBands = {
  full: 16,
  medium: 30,
  low: 48,
  tiny: 72,
  hysteresis: 2.5,
}

export type ChooseDetailOptions = {
  readonly bands?: Partial<LodBands>
  readonly finest?: DetailLevel
  readonly coarsest?: DetailLevel
}

/** Pick a `DetailLevel` for a camera distance, using hysteresis so models do not flicker near band edges. */
export function chooseDetailLevel(distance: number, current: DetailLevel | null, options: ChooseDetailOptions = {}): DetailLevel {
  const b: LodBands = { ...DEFAULT_LOD_BANDS, ...options.bands }
  const thresholds = [b.full, b.medium, b.low, b.tiny] as const
  const minIdx = DETAIL_ORDER.indexOf(options.finest ?? 'full')
  const maxIdx = Math.max(minIdx, DETAIL_ORDER.indexOf(options.coarsest ?? 'speck'))
  if (current === null) {
    let idx = minIdx
    while (idx < maxIdx && distance > thresholds[idx]!) idx += 1
    return DETAIL_ORDER[idx]!
  }
  let idx = Math.max(minIdx, Math.min(maxIdx, DETAIL_ORDER.indexOf(current)))
  while (idx < maxIdx && distance > thresholds[idx]! + b.hysteresis) idx += 1
  while (idx > minIdx && distance < thresholds[idx - 1]! - b.hysteresis) idx -= 1
  return DETAIL_ORDER[idx]!
}

export type LodModelOptions = {
  readonly at: Vec3Tuple
  readonly turn?: number
  readonly scale?: number
  readonly on?: Block
  readonly supportsLod: boolean
  readonly urlFor: (level: DetailLevel) => string
  readonly bands?: Partial<LodBands>
  readonly finest?: DetailLevel
  readonly onLoad?: (level: DetailLevel, model: ModelBlock) => void
  readonly instead: (on: Block) => void
}

export type LodController = {
  readonly add: (options: LodModelOptions) => Block
  readonly update: (cameraEye: Vec3Tuple) => void
  readonly dispose: () => void
}

type LevelState = {
  readonly block: ModelBlock
  status: 'loading' | 'ready' | 'failed'
}

type LodEntry = {
  readonly root: Block
  readonly options: LodModelOptions
  readonly levels: Map<DetailLevel, LevelState>
  target: DetailLevel | null
  shown: DetailLevel | null
  standIn: Block | null
}

function bestCandidate(entry: LodEntry, desired: DetailLevel): DetailLevel | null {
  for (let i = DETAIL_ORDER.indexOf(desired); i >= 0; i -= 1) {
    const level = DETAIL_ORDER[i]!
    if (entry.levels.get(level)?.status !== 'failed') return level
  }
  return null
}

export function createLodController(scene: BlockScene): LodController {
  const entries: LodEntry[] = []
  let disposed = false

  const showOnly = (entry: LodEntry, next: DetailLevel) => {
    if (entry.shown !== null && entry.shown !== next) {
      entry.levels.get(entry.shown)!.block.visible(false)
    }
    entry.standIn?.visible(false)
    entry.levels.get(next)!.block.visible(true)
    entry.shown = next
  }

  const ensureStandIn = (entry: LodEntry) => {
    if (entry.standIn || entry.shown !== null) return
    entry.standIn = scene.group(entry.root)
    entry.options.instead(entry.standIn)
  }

  const ensureLevel = (entry: LodEntry, desired: DetailLevel) => {
    entry.target = desired
    const candidate = bestCandidate(entry, desired)
    if (candidate === null) {
      ensureStandIn(entry)
      return
    }
    const existing = entry.levels.get(candidate)
    if (existing) {
      if (existing.status === 'ready') showOnly(entry, candidate)
      return
    }
    let state: LevelState | undefined
    let earlyLoad = false
    const onReady = (ready: LevelState) => {
      if (disposed) return
      ready.status = 'ready'
      entry.options.onLoad?.(candidate, ready.block)
      if (entry.shown === null || bestCandidate(entry, entry.target!) === candidate) {
        showOnly(entry, candidate)
      }
    }
    const block = scene.model(entry.options.urlFor(candidate), {
      on: entry.root,
      scale: entry.options.scale,
      onLoad: () => {
        if (state) onReady(state)
        else earlyLoad = true
      },
      instead: () => {
        if (disposed) return
        state!.status = 'failed'
        block.visible(false)
        ensureLevel(entry, entry.target!)
      },
    })
    state = { block, status: 'loading' }
    entry.levels.set(candidate, state)
    if (earlyLoad) onReady(state)
    else block.visible(false)
  }

  return {
    add: options => {
      const root = scene.group(options.on)
      root.place(...options.at)
      root.turn(options.turn ?? 0)
      entries.push({
        root,
        options,
        levels: new Map(),
        target: null,
        shown: null,
        standIn: null,
      })
      return root
    },
    update: cameraEye => {
      if (disposed) return
      for (const entry of entries) {
        const { at, supportsLod, bands, finest } = entry.options
        const desired = supportsLod
          ? chooseDetailLevel(Math.hypot(at[0] - cameraEye[0], at[1] - cameraEye[1], at[2] - cameraEye[2]), entry.target, {
              bands,
              finest,
            })
          : 'full'
        ensureLevel(entry, desired)
      }
    },
    dispose: () => {
      disposed = true
      entries.length = 0
    },
  }
}
