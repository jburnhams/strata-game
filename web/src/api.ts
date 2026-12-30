// Typed API client generated from `web/openapi.json` (`./game openapi` + `npm run api-types`).
import { createTypedApi } from 'strata-react'
import type { paths, Schema } from './api.generated'
import { bundled, STATIC } from './publish'

export type { Schema }
export type Settings = Schema<'GameSettings'>
export type ProfileOut = Schema<'ProfileOut'>
export type ScoreOut = Schema<'ScoreOut'>
export type RunOut = Schema<'RunOut'>
export type MapOut = Schema<'MapOut'>
export type Day = Schema<'Day'>
export type MazeOut = Schema<'MazeOut'>
export type Bell = Schema<'Bell'>
export type TheatreGoal = Schema<'TheatreGoal'>
export type TheatreRequestOut = Schema<'TheatreRequestOut'>
export type ProgressOut = Schema<'ProgressOut'>
export type Folder = Schema<'Folder'>
export type SystemStatus = Schema<'StrataGameSystemInfo'>
export type WorldDistrictSlice = Schema<'WorldDistrictSlice'>
export type WorldDistrictSummary = Schema<'WorldDistrictSummary'>
export type WorldBuildingMeta = Schema<'WorldBuildingMeta'>
export type WorldAssetHint = Schema<'WorldAssetHint'>
export type WorldTownDocument = Schema<'TownDocument'>
export type WorldPlacedBuilding = Schema<'PlacedBuilding'>
export type WorldPlacedFixture = Schema<'PlacedFixture'>
export type WorldGroundPatch = Schema<'GroundPatch'>
export type WorldNetworkNode = Schema<'NetworkNode'>
export type WorldNetworkLink = Schema<'NetworkLink'>
export type WorldInteriorPayload = Schema<'WorldInteriorPayload'>
export type WorldRoom = Schema<'WorldRoom'>
export type WorldFixture = Schema<'WorldFixture'>
export type WorldItemInstance = Schema<'WorldItemInstance'>
export type WorldTurnTheDaySlice = Schema<'WorldTurnTheDaySlice'>

export const api = createTypedApi<paths>()

export const keys = {
  system: ['system'],
  settings: ['settings'],
  profiles: ['profiles'],
  scores: (gameSlug: string) => ['scores', gameSlug],
  run: (id: number) => ['run', id],
  progress: (profileId: number | null) => ['progress', profileId],
  worldTown: (complexity: number) => ['world', 'town', complexity] as const,
  worldTurnTheDay: ['world', 'slices', 'turn-the-day'] as const,
} as const

export const profileLimits = { name: 40 } as const

export function profileProblem(name: string): string | undefined {
  const clean = name.trim()
  if (!clean) return 'Enter a nickname for this player.'
  if (clean.length > profileLimits.name) return `Use at most ${profileLimits.name} characters for the nickname; this is ${clean.length}.`
  return undefined
}

/** Where the static edition keeps what the server answers at `path`: the same name as `publish.py`'s `filed`. */
export const filed = (path: string) => {
  const ending = path.includes('/model.glb')
    ? 'glb'
    : path.includes('.wav')
      ? 'mp3'
      : path.includes('/pictures/')
        ? 'svg'
        : path.includes('/canopy.png')
          ? 'png'
          : 'json'
  // A tar holds names up to 100 letters, so a long path is cut and told apart by its FNV-1a number.
  const hash = new TextEncoder().encode(path).reduce((all, byte) => Math.imul(all ^ byte, 16_777_619) >>> 0, 2_166_136_261)
  const name = path.replace(/^\/api\//, '').replaceAll(/[^a-zA-Z0-9]+/g, '_')
  return `api/${name.slice(0, 70)}_${hash.toString(16).padStart(8, '0')}.${ending}`
}
/** An answer from the server, or in the static edition the file of it that was published. */
export const served = (path: string) => (STATIC ? bundled(filed(path)) : api.url(path))

export const etchBaseUrl = () => api.url('/api/etch')
let resetEtchFetchImpl: (() => void) | null = null
/** Registers the bulk Etch fetcher's cache-clearing callback without importing `strata-react/game` eagerly. */
export const registerEtchFetchReset = (fn: () => void): void => {
  resetEtchFetchImpl = fn
}
/** Clears cached bulk Etch asset entries and fallback state (for tests and reloads). */
export const resetEtchFetch = (): void => {
  resetEtchFetchImpl?.()
}
// Unprefixed mount path for `createTaxonomyApi`; `taxonomyBaseUrl()` applies `appBase()` for raw `fetch`.
export const TAXONOMY_MOUNT = '/api/taxonomy'
export const taxonomyBaseUrl = () => api.url(TAXONOMY_MOUNT)
export const taxonomyConceptsUrl = () => api.url('/api/taxonomy/v1/concepts')
export const etchPictureUrl = (name: string, _size = 128, look?: string, colour?: string) => {
  const params = new URLSearchParams({ format: 'svg', background: 'transparent' })
  if (look) params.set('look', look)
  if (colour) params.set('colour', colour)
  return served(`/api/etch/v1/pictures/${encodeURIComponent(name)}?${params.toString()}`)
}
export const etchBestSoundUrl = (name: string, action: string) => {
  const params = new URLSearchParams({ name, action })
  return served(`/api/etch/v1/sounds/best.wav?${params.toString()}`)
}
export const etchSoundsUrl = (name: string, action: string) => {
  const params = new URLSearchParams({ name, action })
  return served(`/api/etch/v1/sounds?${params.toString()}`)
}
export const taxonomyColouringUrl = (conceptIds: readonly number[]) => {
  const params = new URLSearchParams()
  for (const id of conceptIds) params.append('concept', String(id))
  return api.url(`/api/taxonomy/v1/colouring?${params.toString()}`)
}
export type EtchGlbOptions = {
  readonly normalize?: boolean
  readonly maxTexture?: number
}

export const etchModelUrl = (
  name: string,
  variant = '',
  detail = '',
  colour = '',
  material = '',
  /** A colour for each named part. */
  partColours: Readonly<Record<string, string>> = {},
  /** A material for each named part. */
  partMaterials: Readonly<Record<string, string>> = {},
  options: EtchGlbOptions = {},
) => {
  const params = new URLSearchParams()
  if (variant) params.set('variant', variant)
  if (detail) params.set('detail', detail)
  if (colour) params.set('colour', colour)
  if (material) params.set('material', material)
  for (const [part, shade] of Object.entries(partColours)) {
    if (shade) params.set(`colour.${part}`, shade)
  }
  for (const [part, mat] of Object.entries(partMaterials)) {
    if (mat) params.set(`material.${part}`, mat)
  }
  if (options.normalize) params.set('normalize', 'true')
  if (options.maxTexture !== undefined) params.set('max_texture', String(options.maxTexture))
  const qs = params.toString()
  return served(`/api/etch/v1/models/${encodeURIComponent(name)}/model.glb${qs ? `?${qs}` : ''}`)
}
/** Foliage heaped from these leaf models (`name` or `name:variant`), as a texture that repeats; or its normal map. */
export const etchCanopyUrl = (leaves: readonly string[], normals = false) => {
  const params = new URLSearchParams(leaves.map(leaf => ['leaf', leaf]))
  // Brightened as the sprigs themselves are.
  params.set('light', '1.4')
  if (normals) params.set('normals', 'true')
  return served(`/api/etch/v1/canopy.png?${params.toString()}`)
}
export const etchModelMetaUrl = (name: string, variant = '') => {
  const params = new URLSearchParams()
  if (variant) params.set('variant', variant)
  const qs = params.toString()
  return served(`/api/etch/v1/models/${encodeURIComponent(name)}/meta${qs ? `?${qs}` : ''}`)
}
/** A game's wide picture, for while it loads. */
export const cardUrl = (slug: string) => (STATIC ? bundled(`cards/${slug}.jpg`) : api.url(`/api/cards/${slug}.jpg`))
export const cardVideoUrl = (slug: string) => api.url(`/api/cards/${slug}.mp4`)
/** One model or sound by its number in Etch, which always means the same bytes. The public site keeps each model in full
 * only, so `detail` changes nothing there. */
export const etchInstanceUrl = (id: number, colour?: string, detail?: string, options: EtchGlbOptions = {}) => {
  if (STATIC) return bundled(`etch/models/${id}${colour ? `-${colour.slice(1)}` : ''}.glb`)
  const params = new URLSearchParams()
  if (colour) params.set('colour', colour)
  if (detail) params.set('detail', detail)
  if (options.normalize) params.set('normalize', 'true')
  if (options.maxTexture !== undefined) params.set('max_texture', String(options.maxTexture))
  const qs = params.toString()
  return api.url(`/api/etch/v1/instances/${id}/model.glb${qs ? `?${qs}` : ''}`)
}
export const etchSoundUrl = (id: number) => (STATIC ? bundled(`etch/sounds/${id}.mp3`) : api.url(`/api/etch/v1/sounds/${id}.wav`))
export const storageBaseUrl = (profileId: number, gameSlug: string) =>
  api.url(`/api/profiles/${profileId}/games/${encodeURIComponent(gameSlug)}/storage`)
