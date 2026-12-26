// Loads live `strata-taxonomy` world facts/colouring and `strata-etch` picture metadata (`regions`, `parts`)
// for The Silly Theatre, falling back gracefully to built-in records when upstream services are unreachable.
import { etchBestSoundUrl, etchPictureMetaUrl, taxonomyColouringUrl } from '../../api'
import { loadWorldCatalog, type WorldConcept } from '../world'

export type PictureRegion = {
  readonly id: string
  readonly label: string
  readonly shape: 'rect' | 'circle' | 'polygon'
  readonly x0?: number
  readonly y0?: number
  readonly x1?: number
  readonly y1?: number
  readonly x?: number
  readonly y?: number
  readonly r?: number
}

export type PictureMetaSummary = {
  readonly name: string
  readonly conceptId: number
  readonly regions: readonly PictureRegion[]
  readonly hasParts: boolean
}

export type ColouringInfo = {
  readonly concept_id: number
  readonly any_colour: boolean
  readonly usual: readonly string[]
}

export type TheatreAssets = {
  readonly world: readonly WorldConcept[]
  readonly metaByName: Readonly<Record<string, PictureMetaSummary>>
  readonly colouringById: Readonly<Record<number, ColouringInfo>>
  readonly live: boolean
}

const CAST_CONCEPTS = [
  'bear',
  'frog',
  'duck',
  'cat',
  'elephant',
  'robot',
  'pirate',
  'queen',
  'top hat',
  'crown',
  'glasses',
  'umbrella',
  'shortcake',
  'apple',
  'balloon',
  'chair',
  'bicycle',
  'drum',
] as const

const ANIMAL_REGIONS: readonly PictureRegion[] = [
  { id: 'head', label: 'head', shape: 'rect', x0: 0.28, y0: 0.16, x1: 0.72, y1: 0.39 },
  { id: 'eyes', label: 'eyes', shape: 'rect', x0: 0.38, y0: 0.28, x1: 0.62, y1: 0.36 },
  { id: 'mouth', label: 'mouth', shape: 'rect', x0: 0.43, y0: 0.39, x1: 0.57, y1: 0.46 },
  { id: 'hand', label: 'hand', shape: 'circle', x: 0.74, y: 0.72, r: 0.07 },
  { id: 'feet', label: 'feet', shape: 'rect', x0: 0.3, y0: 0.85, x1: 0.7, y1: 0.94 },
]

export const FALLBACK_META: Readonly<Record<string, PictureMetaSummary>> = {
  bear: { name: 'bear', conceptId: -10, regions: ANIMAL_REGIONS, hasParts: false },
  frog: { name: 'frog', conceptId: -2, regions: ANIMAL_REGIONS, hasParts: false },
  duck: { name: 'duck', conceptId: -3, regions: ANIMAL_REGIONS, hasParts: false },
  cat: { name: 'cat', conceptId: -4, regions: ANIMAL_REGIONS, hasParts: false },
  elephant: { name: 'elephant', conceptId: -11, regions: ANIMAL_REGIONS, hasParts: false },
  robot: { name: 'robot', conceptId: -25, regions: ANIMAL_REGIONS, hasParts: false },
  pirate: { name: 'pirate', conceptId: -26, regions: ANIMAL_REGIONS, hasParts: false },
  queen: { name: 'queen', conceptId: -27, regions: ANIMAL_REGIONS, hasParts: false },
  'top hat': {
    name: 'top hat',
    conceptId: -28,
    regions: [{ id: 'anchor', label: 'brim', shape: 'circle', x: 0.5, y: 0.78, r: 0.08 }],
    hasParts: true,
  },
  crown: {
    name: 'crown',
    conceptId: -29,
    regions: [{ id: 'anchor', label: 'band', shape: 'circle', x: 0.5, y: 0.72, r: 0.08 }],
    hasParts: false,
  },
  glasses: {
    name: 'glasses',
    conceptId: -30,
    regions: [{ id: 'anchor', label: 'bridge', shape: 'circle', x: 0.5, y: 0.5, r: 0.08 }],
    hasParts: true,
  },
  umbrella: {
    name: 'umbrella',
    conceptId: -31,
    regions: [{ id: 'anchor', label: 'handle', shape: 'circle', x: 0.47, y: 0.88, r: 0.08 }],
    hasParts: false,
  },
  shortcake: {
    name: 'shortcake',
    conceptId: -32,
    regions: [{ id: 'anchor', label: 'base', shape: 'circle', x: 0.5, y: 0.78, r: 0.08 }],
    hasParts: false,
  },
  apple: {
    name: 'apple',
    conceptId: -12,
    regions: [{ id: 'anchor', label: 'core', shape: 'circle', x: 0.5, y: 0.62, r: 0.08 }],
    hasParts: false,
  },
  balloon: {
    name: 'balloon',
    conceptId: -16,
    regions: [{ id: 'anchor', label: 'string', shape: 'circle', x: 0.5, y: 0.9, r: 0.06 }],
    hasParts: true,
  },
  chair: {
    name: 'chair',
    conceptId: -19,
    regions: [
      { id: 'seat', label: 'seat', shape: 'rect', x0: 0.22, y0: 0.52, x1: 0.78, y1: 0.64 },
      { id: 'anchor', label: 'floor', shape: 'circle', x: 0.5, y: 0.9, r: 0.06 },
    ],
    hasParts: true,
  },
  bicycle: {
    name: 'bicycle',
    conceptId: -24,
    regions: [
      { id: 'seat', label: 'saddle', shape: 'rect', x0: 0.3, y0: 0.36, x1: 0.48, y1: 0.46 },
      { id: 'anchor', label: 'wheels', shape: 'circle', x: 0.5, y: 0.88, r: 0.06 },
    ],
    hasParts: true,
  },
  drum: {
    name: 'drum',
    conceptId: -33,
    regions: [{ id: 'anchor', label: 'base', shape: 'circle', x: 0.5, y: 0.78, r: 0.08 }],
    hasParts: true,
  },
}

export function regionPoint(
  regions: readonly PictureRegion[],
  id: string,
  fallback: readonly [number, number],
  edge: 'top' | 'center' | 'bottom' = 'center',
): readonly [number, number] {
  const found = regions.find(r => r.id === id)
  if (!found) return fallback
  if (found.shape === 'circle' && found.x !== undefined && found.y !== undefined) {
    return [found.x, found.y]
  }
  if (found.shape === 'rect' && found.x0 !== undefined && found.y0 !== undefined && found.x1 !== undefined && found.y1 !== undefined) {
    const cx = (found.x0 + found.x1) / 2
    const cy = edge === 'top' ? found.y0 : edge === 'bottom' ? found.y1 : (found.y0 + found.y1) / 2
    return [cx, cy]
  }
  return fallback
}

export async function loadTheatreAssets(taxonomyBaseUrl: string, look = 'child-vivid', signal?: AbortSignal): Promise<TheatreAssets> {
  const world = await loadWorldCatalog(taxonomyBaseUrl)
  const metaByName: Record<string, PictureMetaSummary> = { ...FALLBACK_META }
  let live = world.some(c => c.id > 0)

  await Promise.all(
    CAST_CONCEPTS.map(async name => {
      try {
        const res = await fetch(etchPictureMetaUrl(name, look), { signal })
        if (!res.ok) return
        const data = (await res.json()) as {
          concept_id?: number
          regions?: PictureRegion[] | null
          parts?: unknown[] | null
        }
        if (Array.isArray(data.regions) && data.regions.length > 0) {
          metaByName[name] = {
            name,
            conceptId: data.concept_id ?? metaByName[name]!.conceptId,
            regions: data.regions,
            hasParts: Array.isArray(data.parts) && data.parts.length > 0,
          }
          live = true
        }
      } catch {
        // Keep built-in fallback metadata for this concept.
      }
    }),
  )

  const realIds = [
    ...new Set(world.filter(c => c.id > 0 && CAST_CONCEPTS.includes(c.name as (typeof CAST_CONCEPTS)[number])).map(c => c.id)),
  ]
  const colouringById: Record<number, ColouringInfo> = {}
  if (realIds.length > 0) {
    try {
      const res = await fetch(taxonomyColouringUrl(realIds), { signal })
      if (res.ok) {
        const rows = (await res.json()) as ColouringInfo[]
        for (const row of rows) colouringById[row.concept_id] = row
      }
    } catch {
      // Leave colouring map empty; director falls back to asset parts and category rules.
    }
  }

  return { world, metaByName, colouringById, live }
}

const SOUND_SLOTS = {
  curtain: ['curtain', 'whoosh'],
  applause: ['stage', 'applause'],
  rain: ['cloud with rain', 'rain'],
  bear_growl: ['bear', 'growl'],
  frog_croak: ['frog', 'croak'],
  duck_quack: ['duck', 'quack'],
  cat_meow: ['cat', 'meow'],
  elephant_call: ['elephant', 'call'],
  pirate_laugh: ['pirate', 'laugh'],
  queen_sing: ['queen', 'sing'],
  robot_beep: ['robot', 'beep'],
  robot_whir: ['robot', 'whir'],
  robot_thud: ['robot', 'thud'],
  drum: ['drum', 'drum'],
  pop: ['balloon', 'pop'],
  break: ['chair', 'break'],
  squish: ['shortcake', 'squish'],
  chew: ['shortcake', 'chew'],
  umbrella_open: ['umbrella', 'open'],
  bell: ['bicycle', 'bell'],
} as const

export type TheatreSoundName = keyof typeof SOUND_SLOTS

export const theatreSoundUrls = () =>
  Object.fromEntries(Object.entries(SOUND_SLOTS).map(([key, [name, action]]) => [key, etchBestSoundUrl(name, action)])) as Record<
    TheatreSoundName,
    string
  >
