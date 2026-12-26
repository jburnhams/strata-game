// Typed API client generated from `web/openapi.json` (`./game openapi` + `npm run api-types`).
import { createTypedApi } from 'strata-react'
import type { paths, Schema } from './api.generated'

export type Settings = Schema<'GameSettings'>
export type ProfileOut = Schema<'ProfileOut'>
export type ScoreOut = Schema<'ScoreOut'>
export type Folder = Schema<'Folder'>
export type SystemStatus = Schema<'StrataGameSystemInfo'>

export const api = createTypedApi<paths>()

export const keys = {
  system: ['system'],
  settings: ['settings'],
  profiles: ['profiles'],
  scores: (gameSlug: string) => ['scores', gameSlug],
} as const

export const profileLimits = { name: 40 } as const

export function profileProblem(name: string): string | undefined {
  const clean = name.trim()
  if (!clean) return 'Enter a nickname for this player.'
  if (clean.length > profileLimits.name) return `Use at most ${profileLimits.name} characters for the nickname; this is ${clean.length}.`
  return undefined
}

export const etchBaseUrl = () => api.url('/api/etch')
export const etchPictureUrl = (name: string, size = 128, look?: string) => {
  const params = new URLSearchParams({ size: String(size) })
  if (look) params.set('look', look)
  return api.url(`/api/etch/v1/pictures/${encodeURIComponent(name)}.png?${params.toString()}`)
}
export const storageBaseUrl = (profileId: number, gameSlug: string) =>
  api.url(`/api/profiles/${profileId}/games/${encodeURIComponent(gameSlug)}/storage`)
