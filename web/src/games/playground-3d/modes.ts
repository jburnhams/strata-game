import type { WorldConcept } from '../world'

export type ScaleMode3D = 'toybox' | 'real'
export type GravityId3D = 'earth' | 'moon' | 'zero'
export type PresetId3D = 'drawer' | 'desk' | 'animals' | 'free'
export type CameraPreset3D = 'front' | 'side' | 'top'

export type Vec3Pos = {
  readonly x: number
  readonly y: number
  readonly z: number
}

export type GravityDef3D = {
  readonly id: GravityId3D
  readonly title: string
  readonly y: number
}

export const GRAVITIES_3D: Record<GravityId3D, GravityDef3D> = {
  earth: { id: 'earth', title: 'Earth', y: -9.81 },
  moon: { id: 'moon', title: 'Moon', y: -1.62 },
  zero: { id: 'zero', title: 'Float', y: 0 },
}

export const GRAVITY_LIST_3D: readonly GravityDef3D[] = [GRAVITIES_3D.earth, GRAVITIES_3D.moon, GRAVITIES_3D.zero]

export const SCALE_OPTIONS_3D: readonly { value: ScaleMode3D; label: string }[] = [
  { value: 'toybox', label: 'Toybox' },
  { value: 'real', label: 'Real scale' },
]

export const PRESET_OPTIONS_3D: readonly { value: PresetId3D; label: string }[] = [
  { value: 'drawer', label: 'Drawer & desk' },
  { value: 'desk', label: 'Desk & box' },
  { value: 'animals', label: 'Animals' },
  { value: 'free', label: 'Empty' },
]

export const CAMERA_OPTIONS_3D: readonly { value: CameraPreset3D; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'side', label: 'Side' },
  { value: 'top', label: 'Top' },
]

export type DerivedBodySpec3D = {
  readonly shape: 'sphere' | 'box'
  readonly size: Vec3Pos
  readonly radius: number
  readonly mass: number
  readonly isStatic: boolean
  readonly restitution: number
  readonly friction: number
  readonly colour: string
}

export type PositionedItem3D = {
  readonly id: string
  readonly concept: WorldConcept
  readonly spec: DerivedBodySpec3D
  readonly position: Vec3Pos
}

export type ContainerBounds3D = {
  readonly id: string
  readonly name: string
  readonly center: Vec3Pos
  readonly innerSize: Vec3Pos
}

export type SpatialRelation3D = {
  readonly subjectId: string
  readonly subject: string
  readonly kind: 'inside' | 'on_top' | 'touching' | 'on_floor'
  readonly objectId: string | null
  readonly object: string
  readonly sentence: string
}

const CATEGORY_COLOURS: Readonly<Record<string, string>> = {
  animals: '#d98a4e',
  food: '#d14b4b',
  furniture: '#8b6343',
  toys: '#3f83c4',
  vehicles: '#547a5e',
  nature: '#6a994e',
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function overlapsRange(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(a1, b1) - Math.max(a0, b0) > 0.03
}

/** Converts concept-level Taxonomy world facts into safe Havok 3D body dimensions, physics traits, and a fallback colour. */
export function computeBodySpec3D(concept: WorldConcept, scaleMode: ScaleMode3D): DerivedBodySpec3D {
  const w = concept.world
  const isStatic = w?.mass_kg === 0 || Boolean(w?.affordances.includes('immovable'))
  const rawSize = w?.size_m ?? 0.3
  const isRound = w?.shape_hint === 'sphere' || w?.measure === 'd'
  const base =
    scaleMode === 'real' ? clamp(rawSize, 0.14, 1.4) : clamp(0.18 + Math.log10(Math.max(0.05, rawSize) * 10 + 1) * 0.22, 0.18, 0.56)
  const rawMass = w?.mass_kg
  const mass = isStatic
    ? 0
    : rawMass !== null && rawMass !== undefined && rawMass > 0
      ? clamp(rawMass, 0.05, 40)
      : Math.max(0.2, base * base * base * 12)
  const restitution = w?.restitution ?? (isRound ? 0.68 : 0.18)
  const friction = w?.friction ?? (isRound ? 0.4 : 0.72)
  const colour = CATEGORY_COLOURS[concept.category.toLowerCase()] ?? '#7a7d85'

  if (isRound) {
    return {
      shape: 'sphere',
      size: { x: base, y: base, z: base },
      radius: base / 2,
      mass,
      isStatic,
      restitution,
      friction,
      colour,
    }
  }
  if (concept.name === 'table') {
    const size = { x: base * 1.4, y: base * 0.8, z: base * 0.9 }
    return { shape: 'box', size, radius: base * 0.4, mass, isStatic, restitution, friction, colour }
  }
  if (concept.name === 'pencil') {
    const len = scaleMode === 'real' ? clamp(rawSize, 0.16, 0.24) : 0.22
    const size = { x: len, y: 0.032, z: 0.032 }
    return { shape: 'box', size, radius: 0.016, mass, isStatic, restitution, friction, colour: '#e0b33e' }
  }
  return {
    shape: 'box',
    size: { x: base, y: base, z: base },
    radius: base / 2,
    mass,
    isStatic,
    restitution,
    friction,
    colour,
  }
}

const CONTACT_TOLERANCE = 0.09

/** Computes live British English spatial-relation sentences (`inside`, `on_floor`, `on_top`, `touching`) for 3D bodies and containers. */
export function computeSpatialRelations3D(
  items: readonly PositionedItem3D[],
  containers: readonly ContainerBounds3D[],
  floorY = 0,
): SpatialRelation3D[] {
  const out: SpatialRelation3D[] = []

  for (const item of items) {
    const p = item.position
    const bottom = p.y - item.spec.size.y / 2
    let insideAny = false
    for (const box of containers) {
      const hx = box.innerSize.x / 2
      const hy = box.innerSize.y / 2
      const hz = box.innerSize.z / 2
      const inX = Math.abs(p.x - box.center.x) <= hx + 0.02
      const inY = p.y >= box.center.y - hy - 0.02 && p.y <= box.center.y + hy + 0.06
      const inZ = Math.abs(p.z - box.center.z) <= hz + 0.02
      if (inX && inY && inZ) {
        insideAny = true
        out.push({
          subjectId: item.id,
          subject: item.concept.name,
          kind: 'inside',
          objectId: box.id,
          object: box.name,
          sentence: `The ${item.concept.name} is inside the ${box.name}.`,
        })
      }
    }
    if (!insideAny && !item.spec.isStatic && Math.abs(bottom - floorY) <= CONTACT_TOLERANCE) {
      out.push({
        subjectId: item.id,
        subject: item.concept.name,
        kind: 'on_floor',
        objectId: null,
        object: 'floor',
        sentence: `The ${item.concept.name} is on the floor.`,
      })
    }
  }

  for (let i = 0; i < items.length; i += 1) {
    const a = items[i]!
    const pa = a.position
    const ahx = a.spec.size.x / 2
    const ahy = a.spec.size.y / 2
    const ahz = a.spec.size.z / 2
    for (let j = i + 1; j < items.length; j += 1) {
      const b = items[j]!
      const pb = b.position
      const bhx = b.spec.size.x / 2
      const bhy = b.spec.size.y / 2
      const bhz = b.spec.size.z / 2
      const overlapsXZ =
        overlapsRange(pa.x - ahx, pa.x + ahx, pb.x - bhx, pb.x + bhx) && overlapsRange(pa.z - ahz, pa.z + ahz, pb.z - bhz, pb.z + bhz)
      if (overlapsXZ) {
        if (!a.spec.isStatic && Math.abs(pa.y - ahy - (pb.y + bhy)) <= CONTACT_TOLERANCE) {
          out.push({
            subjectId: a.id,
            subject: a.concept.name,
            kind: 'on_top',
            objectId: b.id,
            object: b.concept.name,
            sentence: `The ${a.concept.name} is on top of the ${b.concept.name}.`,
          })
          continue
        }
        if (!b.spec.isStatic && Math.abs(pb.y - bhy - (pa.y + ahy)) <= CONTACT_TOLERANCE) {
          out.push({
            subjectId: b.id,
            subject: b.concept.name,
            kind: 'on_top',
            objectId: a.id,
            object: a.concept.name,
            sentence: `The ${b.concept.name} is on top of the ${a.concept.name}.`,
          })
          continue
        }
      }
      const dx = Math.abs(pa.x - pb.x) - (ahx + bhx)
      const dy = Math.abs(pa.y - pb.y) - (ahy + bhy)
      const dz = Math.abs(pa.z - pb.z) - (ahz + bhz)
      if (
        dx <= 0.08 &&
        dy <= 0.08 &&
        dz <= 0.08 &&
        (a.spec.shape !== 'sphere' ||
          b.spec.shape !== 'sphere' ||
          Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z) - (a.spec.radius + b.spec.radius) <= 0.08)
      ) {
        out.push({
          subjectId: a.id,
          subject: a.concept.name,
          kind: 'touching',
          objectId: b.id,
          object: b.concept.name,
          sentence: `The ${a.concept.name} is touching the ${b.concept.name}.`,
        })
      }
    }
  }
  return out
}
