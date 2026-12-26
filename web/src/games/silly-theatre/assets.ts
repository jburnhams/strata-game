// Loads live `strata-taxonomy` world facts/colouring and `strata-etch` 3D model metadata for The Silly Theatre,
// falling back gracefully to built-in records when upstream services are unreachable.
import { etchBestSoundUrl, etchModelMetaUrl, taxonomyColouringUrl } from '../../api'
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

export type ColouringInfo = {
  readonly concept_id: number
  readonly any_colour: boolean
  readonly usual: readonly string[]
}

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

const fallback = (name: string, variant: string, conceptId: number, height = 1.0): ModelMetaSummary => ({
  name,
  variant,
  conceptId,
  hasParts: false,
  width: height * 0.6,
  height,
  depth: height * 0.6,
})

export const FALLBACK_META: Readonly<Record<string, ModelMetaSummary>> = {
  bear: fallback('bear', 'standing', -10, 1.65),
  frog: fallback('frog', 'standing', -2, 1.15),
  duck: fallback('duck', 'standing', -3, 1.1),
  cat: fallback('cat', 'standing', -4, 1.25),
  elephant: fallback('elephant', 'standing', -11, 1.7),
  fox: fallback('fox', 'standing', -34, 1.5),
  penguin: fallback('penguin', 'standing', -35, 1.2),
  dragon: fallback('dragon', 'standing', -36, 1.55),
  'top hat': fallback('top hat', '', -28, 0.25),
  crown: fallback('crown', '', -29, 0.2),
  glasses: fallback('glasses', '', -30, 0.12),
  umbrella: fallback('umbrella', '', -31, 0.9),
  shortcake: fallback('shortcake', '', -32, 0.2),
  apple: fallback('apple', '', -12, 0.15),
  balloon: fallback('balloon', '', -16, 0.45),
  chair: fallback('chair', 'theatre', -19, 0.9),
  bicycle: fallback('bicycle', '', -24, 1.0),
  drum: fallback('drum', '', -33, 0.45),
  'theatre stage': fallback('theatre stage', '', -100, 3.6),
  'theatre audience': fallback('theatre audience', '', -101, 1.1),
  tomato: fallback('tomato', 'theatre', -102, 0.18),
}

export async function loadTheatreAssets(taxonomyBaseUrl: string, _look = 'child-vivid', signal?: AbortSignal): Promise<TheatreAssets> {
  const world = await loadWorldCatalog(taxonomyBaseUrl)
  const metaByName: Record<string, ModelMetaSummary> = { ...FALLBACK_META }
  let live = world.some(c => c.id > 0)

  await Promise.all(
    THEATRE_MODELS.map(async ({ name, variant }) => {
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
          const prev = metaByName[name]!
          metaByName[name] = {
            name,
            variant,
            conceptId: data.concept_id,
            hasParts: Array.isArray(data.parts) && data.parts.length > 0,
            width: data.width ?? prev.width,
            height: data.height ?? prev.height,
            depth: data.depth ?? prev.depth,
          }
          live = true
        }
      } catch {
        // Keep built-in fallback metadata for this model.
      }
    }),
  )

  const castNames = new Set(THEATRE_MODELS.map(m => m.name))
  const realIds = [...new Set(world.filter(c => c.id > 0 && castNames.has(c.name)).map(c => c.id))]
  const colouringById: Record<number, ColouringInfo> = {}
  if (realIds.length > 0) {
    try {
      const res = await fetch(taxonomyColouringUrl(realIds), { signal })
      if (res.ok) {
        const rows = (await res.json()) as ColouringInfo[]
        for (const row of rows) colouringById[row.concept_id] = row
      }
    } catch {
      // Leave colouring map empty; director guards `?colour=` strictly on `meta.hasParts`.
    }
  }

  return { world, metaByName, colouringById, live }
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

export const theatreSoundUrls = () =>
  Object.fromEntries(Object.entries(SOUND_SLOTS).map(([key, [name, action]]) => [key, etchBestSoundUrl(name, action)])) as Record<
    TheatreSoundName,
    string
  >
