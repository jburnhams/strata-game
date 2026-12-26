export type ScaleMode = 'toybox' | 'real'
export type GravityId = 'earth' | 'moon' | 'zero'
export type PresetId = 'desk' | 'animals' | 'free'
export type PropKind = 'box' | 'ramp' | 'seesaw'

export type GravityDef = {
  readonly id: GravityId
  readonly title: string
  readonly y: number
}

export const GRAVITIES: Record<GravityId, GravityDef> = {
  earth: { id: 'earth', title: 'Earth', y: -9.81 },
  moon: { id: 'moon', title: 'Moon', y: -1.62 },
  zero: { id: 'zero', title: 'Float', y: 0 },
}

export const GRAVITY_LIST: readonly GravityDef[] = [GRAVITIES.earth, GRAVITIES.moon, GRAVITIES.zero]

export const SCALE_OPTIONS: readonly { value: ScaleMode; label: string }[] = [
  { value: 'toybox', label: 'Toybox' },
  { value: 'real', label: 'Real scale' },
]

export const PRESET_OPTIONS: readonly { value: PresetId; label: string }[] = [
  { value: 'desk', label: 'Desk & box' },
  { value: 'animals', label: 'Animals' },
  { value: 'free', label: 'Empty' },
]
