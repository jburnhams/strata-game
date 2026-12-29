// Shared client and physics-derivation helpers for `strata-taxonomy` concept-level world facts.
// Reads directly from `strata-taxonomy` via `strata-react/taxonomy` with no bundled fallback catalogue.
import type { FallbackToneKind } from 'strata-react/game'
import { TAXONOMY_MOUNT } from '../api'
import { bundled, STATIC } from '../publish'
import {
  type ColourEntry,
  type Colouring,
  type ConceptOut,
  createTaxonomyApi,
  type Material,
  type PartOut,
  type WorldFactsOut,
  type WorldGapsReport,
} from 'strata-react/taxonomy'

export type { ColourEntry, Colouring, ConceptOut, Material, PartOut, WorldFactsOut, WorldGapsReport }
export type WorldPart = PartOut
export type WorldFacts = WorldFactsOut
export type WorldConcept = ConceptOut

export type DerivedBodySpec = {
  readonly shape: 'circle' | 'box'
  readonly width: number
  readonly height: number
  readonly radius: number
  readonly mass: number
  readonly isStatic: boolean
  readonly restitution: number
  readonly friction: number
}

export type SoundEvent = 'vocal' | 'impact' | 'move' | 'use' | 'ambient'

const DEFAULT_FALLBACK_TONE: Record<SoundEvent, FallbackToneKind> = {
  vocal: 'chime',
  impact: 'bounce',
  move: 'wiggle',
  use: 'pop',
  ambient: 'chime',
}

/** As `game export` writes it (`publish.py`). */
export const WORLD_FILE = 'api/theatre-world.json'

const catalogCache = new Map<string, Promise<readonly WorldConcept[]>>()

export function clearWorldCatalogCache(): void {
  catalogCache.clear()
}

/** Loads live concepts directly from `strata-taxonomy` (`GET /v1/concepts`), propagating errors so callers show Retry. */
export function loadWorldCatalog(taxonomyBase = TAXONOMY_MOUNT): Promise<readonly WorldConcept[]> {
  // The static edition has no catalogue, only what was published of the concepts its games name.
  if (STATIC) return fetch(bundled(WORLD_FILE)).then(async answer => ((await answer.json()) as { concepts: WorldConcept[] }).concepts)
  const api = createTaxonomyApi(taxonomyBase.replace(/\/+$/, ''))
  const key = api.url('/v1/concepts')
  const cached = catalogCache.get(key)
  if (cached) return cached
  const task = (async (): Promise<readonly WorldConcept[]> => {
    try {
      const data = await api.get('/v1/concepts')
      if (!Array.isArray(data?.concepts)) {
        throw new Error('Taxonomy returned an invalid concept book.')
      }
      return data.concepts.filter((item): item is WorldConcept => Boolean(item.name))
    } catch (error) {
      catalogCache.delete(key)
      throw error
    }
  })()
  catalogCache.set(key, task)
  return task
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Converts concept-level world facts into safe Rapier 2D body dimensions, mass, and material parameters. */
export function computeBodySpec(concept: WorldConcept, scaleMode: 'toybox' | 'real'): DerivedBodySpec {
  const w = concept.world
  const isStatic = w?.mass_kg === 0 || Boolean(w?.affordances.includes('immovable'))
  const rawSize = w?.size_m ?? 0.5
  const isRound = w?.shape_hint === 'sphere' || w?.measure === 'd'
  const size =
    scaleMode === 'real' ? clamp(rawSize, 0.22, 2.6) : clamp(0.45 + Math.log10(Math.max(0.05, rawSize) * 10 + 1) * 0.36, 0.42, 1.15)
  const rawMass = w?.mass_kg
  const mass = isStatic
    ? 0
    : rawMass !== null && rawMass !== undefined && rawMass > 0
      ? clamp(rawMass, 0.08, 40)
      : Math.max(0.3, size * size * 2)
  const restitution = w?.restitution ?? (isRound ? 0.72 : 0.22)
  const friction = w?.friction ?? (isRound ? 0.35 : 0.58)
  if (isRound) {
    return { shape: 'circle', width: size, height: size, radius: size / 2, mass, isStatic, restitution, friction }
  }
  const width = concept.name === 'table' ? size * 1.65 : concept.name === 'pencil' ? size * 1.2 : size
  const height = concept.name === 'pencil' ? Math.max(0.18, size * 0.28) : size
  return { shape: 'box', width, height, radius: Math.min(width, height) / 2, mass, isStatic, restitution, friction }
}

/** Picks the canonical Etch sound action and WebAudio fallback tone for a concept event. */
export function soundActionFor(concept: WorldConcept, event: SoundEvent): { action: string; fallback: FallbackToneKind } {
  const actions = concept.world?.sound_actions ?? {}
  const chosen = actions[event] ?? actions.vocal ?? actions.impact ?? actions.use ?? actions.move ?? DEFAULT_FALLBACK_TONE[event]
  const fallback: FallbackToneKind =
    chosen === 'bounce' ||
    chosen === 'merge' ||
    chosen === 'pop' ||
    chosen === 'chime' ||
    chosen === 'drop' ||
    chosen === 'wiggle' ||
    chosen === 'celebrate'
      ? chosen
      : DEFAULT_FALLBACK_TONE[event]
  return { action: chosen, fallback }
}

/** Formats mass for the World Inspector using plain British English wording. */
export function formatMass(massKg: number | null | undefined): string {
  if (massKg === null || massKg === undefined) return 'Unknown'
  if (massKg === 0) return 'Fixed (immovable)'
  if (massKg < 1) return `${Math.round(massKg * 1000)} g`
  return `${Number(massKg.toFixed(1))} kg`
}

/** Formats real-world size for the World Inspector. */
export function formatSize(world: WorldFacts | null | undefined): string {
  if (!world || world.size_m === null) return 'Unknown'
  const label = world.measure === 'h' ? 'tall' : world.measure === 'd' ? 'across' : 'long'
  if (world.size_m < 1) return `${Math.round(world.size_m * 100)} cm ${label}`
  return `${Number(world.size_m.toFixed(2))} m ${label}`
}
