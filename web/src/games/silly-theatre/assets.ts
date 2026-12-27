// Loads live `strata-taxonomy` world facts/colouring and `strata-etch` 3D model metadata for The Silly Theatre.
// Taxonomy is required (errors propagate to `<DataView>`); Etch model metadata derives dimensions from Taxonomy when unavailable.
import { type Colouring, createTaxonomyApi } from 'strata-react/taxonomy'
import { etchBestSoundUrl, etchModelMetaUrl, etchSoundsUrl, etchSoundUrl, TAXONOMY_MOUNT } from '../../api'
import type { SoundSource } from '../../engine'
import { loadWorldCatalog, type WorldConcept } from '../world'

export type ModelMetaSummary = {
  readonly name: string
  readonly variant: string
  readonly conceptId: number
  readonly hasParts: boolean
  readonly width: number
  readonly height: number
  readonly depth: number
}

export type ColouringInfo = Colouring

export type TheatreAssets = {
  readonly world: readonly WorldConcept[]
  readonly metaByName: Readonly<Record<string, ModelMetaSummary>>
  readonly colouringById: Readonly<Record<number, ColouringInfo>>
  readonly live: boolean
}

export const THEATRE_MODELS: readonly { readonly name: string; readonly variant: string }[] = [
  { name: 'bear', variant: 'standing' },
  { name: 'frog', variant: 'standing' },
  { name: 'duck', variant: 'standing' },
  { name: 'cat', variant: 'standing' },
  { name: 'elephant', variant: 'standing' },
  { name: 'fox', variant: 'standing' },
  { name: 'penguin', variant: 'standing' },
  { name: 'dragon', variant: 'standing' },
  { name: 'top hat', variant: '' },
  { name: 'crown', variant: '' },
  { name: 'glasses', variant: '' },
  { name: 'umbrella', variant: '' },
  { name: 'shortcake', variant: '' },
  { name: 'apple', variant: '' },
  { name: 'balloon', variant: '' },
  { name: 'chair', variant: 'theatre' },
  { name: 'bicycle', variant: '' },
  { name: 'drum', variant: '' },
  { name: 'theatre stage', variant: '' },
  { name: 'theatre audience', variant: '' },
  { name: 'tomato', variant: 'theatre' },
]

export const modelVariantOf = (name: string): string => THEATRE_MODELS.find(m => m.name === name)?.variant ?? ''

function defaultMetaFromConcept(name: string, variant: string, concept: WorldConcept | undefined): ModelMetaSummary {
  const height = concept?.world?.size_m ?? 1.0
  return {
    name,
    variant,
    conceptId: concept?.id ?? 0,
    hasParts: false,
    width: height * 0.6,
    height,
    depth: height * 0.6,
  }
}

export async function loadTheatreAssets(taxonomyBase = TAXONOMY_MOUNT, signal?: AbortSignal): Promise<TheatreAssets> {
  const world = await loadWorldCatalog(taxonomyBase)
  const byName = new Map<string, WorldConcept>()
  for (const concept of world) {
    byName.set(concept.name.toLowerCase(), concept)
  }

  const metaByName: Record<string, ModelMetaSummary> = {}
  let etchLive = false

  await Promise.all(
    THEATRE_MODELS.map(async ({ name, variant }) => {
      const base = defaultMetaFromConcept(name, variant, byName.get(name.toLowerCase()))
      metaByName[name] = base
      try {
        const res = await fetch(etchModelMetaUrl(name, variant), { signal })
        if (!res.ok) return
        const data = (await res.json()) as {
          concept_id?: number
          parts?: unknown[] | null
          width?: number
          height?: number
          depth?: number
        }
        if (typeof data.concept_id === 'number') {
          metaByName[name] = {
            name,
            variant,
            conceptId: data.concept_id,
            hasParts: Array.isArray(data.parts) && data.parts.length > 0,
            width: data.width ?? base.width,
            height: data.height ?? base.height,
            depth: data.depth ?? base.depth,
          }
          etchLive = true
        }
      } catch {
        // Keep dimensions derived from the live Taxonomy concept when Etch metadata is unavailable.
      }
    }),
  )

  const castNames = new Set(THEATRE_MODELS.map(m => m.name))
  const realIds = [...new Set(world.filter(c => c.id > 0 && castNames.has(c.name)).map(c => c.id))]
  const colouringById: Record<number, ColouringInfo> = {}
  if (realIds.length > 0) {
    const taxonomyApi = createTaxonomyApi(taxonomyBase)
    try {
      const rows = await taxonomyApi.get('/v1/colouring', { query: { concept: realIds }, signal })
      for (const row of rows) colouringById[row.concept_id] = row
    } catch {
      // Leave colouring map empty; director guards `?colour=` strictly on `meta.hasParts`.
    }
  }

  return { world, metaByName, colouringById, live: etchLive }
}

const SOUND_SLOTS = {
  curtain: ['curtain', 'whoosh'],
  applause: ['stage', 'applause'],
  stage_boo: ['stage', 'boo'],
  snore: ['stage', 'snore'],
  rain: ['cloud with rain', 'rain'],
  bear_growl: ['bear', 'growl'],
  frog_croak: ['frog', 'croak'],
  duck_quack: ['duck', 'quack'],
  cat_meow: ['cat', 'meow'],
  elephant_call: ['elephant', 'call'],
  fox_bark: ['fox', 'bark'],
  penguin_honk: ['penguin', 'honk'],
  dragon_roar: ['dragon', 'roar'],
  drum: ['drum', 'drum'],
  pop: ['balloon', 'pop'],
  break: ['chair', 'break'],
  squish: ['shortcake', 'squish'],
  chew: ['shortcake', 'chew'],
  tomato_splat: ['tomato', 'squish'],
  apple_crunch: ['apple', 'crunch'],
  apple_thud: ['apple', 'thud'],
  crown_clink: ['crown', 'clink'],
  glasses_clink: ['glasses', 'clink'],
  hat_thud: ['top hat', 'thud'],
  bicycle_clatter: ['bicycle', 'clatter'],
  umbrella_open: ['umbrella', 'open'],
  bell: ['bicycle', 'bell'],
  thud: ['chair', 'thud'],
} as const

export type TheatreSoundName = keyof typeof SOUND_SLOTS

export async function fetchVariedSoundUrls(name: string, action: string): Promise<readonly string[]> {
  try {
    const res = await fetch(etchSoundsUrl(name, action))
    if (res.ok) {
      const rows = (await res.json()) as readonly { id?: unknown }[]
      const urls = rows.filter(r => typeof r.id === 'number').map(r => etchSoundUrl(r.id as number))
      if (urls.length > 0) return urls
    }
  } catch {
    // Fall back to the single best sound endpoint if listing takes fails.
  }
  return [etchBestSoundUrl(name, action)]
}

export const theatreSoundUrls = (): Record<TheatreSoundName, SoundSource> => ({
  ...(Object.fromEntries(Object.entries(SOUND_SLOTS).map(([key, [name, action]]) => [key, etchBestSoundUrl(name, action)])) as Record<
    TheatreSoundName,
    SoundSource
  >),
  applause: () => fetchVariedSoundUrls('stage', 'applause'),
})
