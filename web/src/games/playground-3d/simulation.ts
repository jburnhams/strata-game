import type { Body3DHandle, BoxContainer3DHandle, Drawer3DHandle, PhysicsScene3D } from '../../engine'
import { etchModelUrl } from '../../api'
import { soundActionFor, type WorldConcept } from '../world'
import {
  type CameraPreset3D,
  computeBodySpec3D,
  computeSpatialRelations3D,
  type ContainerBounds3D,
  type DerivedBodySpec3D,
  GRAVITIES_3D,
  type GravityId3D,
  type PresetId3D,
  type ScaleMode3D,
  type SpatialRelation3D,
  type Vec3Pos,
} from './modes'

const MAX_ITEMS = 32
const DRAWER_TRAVEL_Z = 0.3
const DRAWER_ORIGIN: Vec3Pos = { x: -0.35, y: 0.25, z: 0 }
const DRAWER_OUTER_SIZE: Vec3Pos = { x: 0.56, y: 0.16, z: 0.42 }
const WALL_THICKNESS = 0.03

export type SpawnedItemState3D = {
  readonly id: string
  readonly concept: WorldConcept
  readonly spec: DerivedBodySpec3D
  readonly position: Vec3Pos
}

export type Playground3DSnapshot = {
  readonly scaleMode: ScaleMode3D
  readonly gravity: GravityId3D
  readonly preset: PresetId3D
  readonly cameraPreset: CameraPreset3D
  readonly drawerProgress: number
  readonly hasDrawer: boolean
  readonly itemCount: number
  readonly boxCount: number
  readonly selected: SpawnedItemState3D | null
  readonly relations: readonly SpatialRelation3D[]
  readonly selectedRelations: readonly SpatialRelation3D[]
}

export type Playground3DOptions = {
  readonly catalog: readonly WorldConcept[]
  readonly scaleMode?: ScaleMode3D
  readonly gravity?: GravityId3D
  readonly preset?: PresetId3D
  readonly cameraPreset?: CameraPreset3D
  readonly onChange?: (snapshot: Playground3DSnapshot) => void
}

type ItemRecord = {
  readonly id: string
  readonly handle: Body3DHandle
  readonly concept: WorldConcept
  readonly spec: DerivedBodySpec3D
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export class Playground3DController {
  readonly #scene: PhysicsScene3D
  readonly #catalog: Map<string, WorldConcept>
  readonly #onChange?: (snapshot: Playground3DSnapshot) => void
  readonly #items = new Map<string, ItemRecord>()
  readonly #boxes: BoxContainer3DHandle[] = []
  #drawer: Drawer3DHandle | null = null
  #drawerTarget = 1
  #scaleMode: ScaleMode3D
  #gravity: GravityId3D
  #preset: PresetId3D
  #cameraPreset: CameraPreset3D
  #waitingForCatalog = false
  #nextId = 1
  #selectedId: string | null = null
  #emitTimer = 0
  #disposed = false

  constructor(scene: PhysicsScene3D, options: Playground3DOptions) {
    this.#scene = scene
    this.#catalog = new Map(options.catalog.map(c => [c.name.toLowerCase(), c]))
    this.#scaleMode = options.scaleMode ?? 'toybox'
    this.#gravity = options.gravity ?? 'earth'
    this.#preset = options.preset ?? 'drawer'
    this.#cameraPreset = options.cameraPreset ?? 'front'
    this.#onChange = options.onChange
    this.#scene.setGravity(GRAVITIES_3D[this.#gravity].y)
    this.#scene.setCameraPreset(this.#cameraPreset)
    this.loadPreset(this.#preset)
  }

  get scaleMode(): ScaleMode3D {
    return this.#scaleMode
  }

  get gravity(): GravityId3D {
    return this.#gravity
  }

  get selectedId(): string | null {
    return this.#selectedId
  }

  setCatalog(catalog: readonly WorldConcept[]): void {
    for (const c of catalog) {
      this.#catalog.set(c.name.toLowerCase(), c)
    }
    if (this.#waitingForCatalog && this.#catalog.size > 0) {
      this.#waitingForCatalog = false
      this.loadPreset(this.#preset)
    }
  }

  setScaleMode(mode: ScaleMode3D): void {
    if (this.#disposed || this.#scaleMode === mode) return
    this.#scaleMode = mode
    const existing = [...this.#items.values()]
      .filter(r => !r.handle.isDestroyed())
      .map(r => ({
        concept: r.concept,
        position: r.handle.getPosition(),
        oldSizeY: r.spec.size.y,
        selected: r.id === this.#selectedId,
      }))
    this.#clearItems()
    let nextSelected: string | null = null
    for (const entry of existing) {
      const nextSpec = computeBodySpec3D(entry.concept, mode)
      const position: Vec3Pos = nextSpec.isStatic
        ? {
            x: entry.position.x,
            y: entry.position.y - entry.oldSizeY / 2 + nextSpec.size.y / 2,
            z: entry.position.z,
          }
        : entry.position
      const id = this.spawnConcept(entry.concept, position, { playSound: false })
      if (id && entry.selected) nextSelected = id
    }
    this.#selectedId = nextSelected
    this.#emit()
  }

  setGravity(id: GravityId3D): void {
    if (this.#disposed) return
    this.#gravity = id
    this.#scene.setGravity(GRAVITIES_3D[id].y)
    this.#emit()
  }

  setCameraPreset(preset: CameraPreset3D): void {
    if (this.#disposed) return
    this.#cameraPreset = preset
    this.#scene.setCameraPreset(preset)
    this.#emit()
  }

  orbitBy(deltaYaw: number, deltaPitch: number): void {
    if (this.#disposed) return
    this.#scene.orbitBy(deltaYaw, deltaPitch)
  }

  setDrawerProgress(progress01: number): void {
    if (this.#disposed || !this.#drawer) return
    this.#drawerTarget = clamp(progress01, 0, 1)
    this.#drawer.setTarget(this.#drawerTarget)
    this.#emit()
  }

  toggleDrawer(): void {
    if (this.#disposed || !this.#drawer) return
    this.setDrawerProgress(this.#drawerTarget >= 0.5 ? 0 : 1)
  }

  getDrawerProgress(): number {
    return this.#drawer ? this.#drawer.getProgress() : 0
  }

  spawnConcept(concept: WorldConcept, at?: Vec3Pos, options?: { readonly playSound?: boolean }): string | null {
    if (this.#disposed || this.#items.size >= MAX_ITEMS) return null
    const spec = computeBodySpec3D(concept, this.#scaleMode)
    const position: Vec3Pos = at ?? {
      x: ((this.#items.size % 5) - 2) * 0.36,
      y: spec.isStatic ? this.#scene.floorY + spec.size.y / 2 : this.#scene.floorY + Math.max(0.6, spec.size.y / 2 + 0.15),
      z: 0.25,
    }
    const id = `item3d-${this.#nextId++}`
    const handle = this.#scene.spawnBody({
      id,
      shape: spec.shape,
      size: spec.size,
      position,
      mass: spec.mass,
      isStatic: spec.isStatic,
      friction: spec.friction,
      restitution: spec.restitution,
      colour: spec.colour,
      modelUrl: etchModelUrl(concept.name),
    })
    this.#items.set(id, { id, handle, concept, spec })
    if (options?.playSound !== false) {
      const { action, fallback } = soundActionFor(concept, 'impact')
      this.#scene.playSound(concept.name, action, fallback, 0.55)
    }
    this.#selectedId = id
    this.#emit()
    return id
  }

  spawnBox(center?: Vec3Pos): string | null {
    if (this.#disposed) return null
    const id = `box3d-${this.#nextId++}`
    const outerSize = { x: 0.64, y: 0.28, z: 0.52 }
    const box = this.#scene.spawnHollowBox({
      id,
      center: center ?? { x: 0.72, y: this.#scene.floorY + outerSize.y / 2, z: 0.1 },
      outerSize,
      wallThickness: WALL_THICKNESS,
      colour: '#a37b52',
    })
    this.#boxes.push(box)
    this.#emit()
    return id
  }

  selectItem(id: string | null): void {
    this.#selectedId = id && this.#items.has(id) ? id : null
    this.#emit()
  }

  bounceAll(): void {
    if (this.#disposed) return
    for (const rec of this.#items.values()) {
      if (rec.spec.isStatic || rec.handle.isDestroyed()) continue
      rec.handle.addImpulse({ x: 0, y: Math.max(0.35, rec.spec.mass * 2.8), z: 0 })
    }
  }

  loadPreset(preset: PresetId3D): void {
    if (this.#disposed) return
    this.#preset = preset
    this.#waitingForCatalog = this.#catalog.size === 0 && preset !== 'free'
    this.#clearAll()
    if (preset === 'drawer') {
      this.#drawerTarget = 1
      this.#drawer = this.#scene.spawnDrawer({
        id: 'drawer',
        origin: DRAWER_ORIGIN,
        travelZ: DRAWER_TRAVEL_Z,
        outerSize: DRAWER_OUTER_SIZE,
        wallThickness: WALL_THICKNESS,
        colour: '#9c6f44',
        initialProgress: 1,
        speed: 0.45,
      })
      this.#spawnByName('pencil', { x: DRAWER_ORIGIN.x, y: DRAWER_ORIGIN.y + 0.08, z: DRAWER_ORIGIN.z + DRAWER_TRAVEL_Z })
      const table = this.#catalog.get('table')
      const tableSpec = table ? computeBodySpec3D(table, this.#scaleMode) : null
      this.#spawnByName('table', { x: 0.55, y: this.#scene.floorY + (tableSpec?.size.y ?? 0.36) / 2, z: -0.25 })
      this.#spawnByName('apple', { x: 0.55, y: this.#scene.floorY + (tableSpec?.size.y ?? 0.36) + 0.14, z: -0.25 })
      this.#spawnByName('ball', { x: 0.18, y: this.#scene.floorY + 0.35, z: 0.52 })
    } else if (preset === 'desk') {
      this.spawnBox({ x: 0.55, y: this.#scene.floorY + 0.14, z: 0.08 })
      const table = this.#catalog.get('table')
      const tableSpec = table ? computeBodySpec3D(table, this.#scaleMode) : null
      this.#spawnByName('table', { x: -0.45, y: this.#scene.floorY + (tableSpec?.size.y ?? 0.36) / 2, z: 0 })
      this.#spawnByName('apple', { x: -0.45, y: this.#scene.floorY + (tableSpec?.size.y ?? 0.36) + 0.16, z: 0 })
      this.#spawnByName('ball', { x: 0.55, y: this.#scene.floorY + 0.38, z: 0.08 })
    } else if (preset === 'animals') {
      this.#spawnByName('mouse', { x: -0.75, y: this.#scene.floorY + 0.3, z: 0.1 })
      this.#spawnByName('cat', { x: -0.25, y: this.#scene.floorY + 0.45, z: 0.1 })
      this.#spawnByName('dog', { x: 0.3, y: this.#scene.floorY + 0.55, z: 0.1 })
      this.#spawnByName('cow', { x: 0.95, y: this.#scene.floorY + 0.85, z: -0.1 })
    }
    this.#emit()
  }

  clear(): void {
    if (this.#disposed) return
    this.#waitingForCatalog = false
    this.#clearAll()
    this.#emit()
  }

  tick(dt: number): void {
    if (this.#disposed) return
    this.#emitTimer += dt
    if (this.#emitTimer >= 0.2) {
      this.#emitTimer = 0
      this.#emit()
    }
  }

  describeRelations(): SpatialRelation3D[] {
    const items = [...this.#items.values()]
      .filter(r => !r.handle.isDestroyed())
      .map(r => ({
        id: r.id,
        concept: r.concept,
        spec: r.spec,
        position: r.handle.getPosition(),
      }))
    const containers: ContainerBounds3D[] = []
    if (this.#drawer) {
      const b = this.#drawer.getBounds()
      containers.push({ id: this.#drawer.id, name: 'drawer', center: b.center, innerSize: b.innerSize })
    }
    for (const box of this.#boxes) {
      containers.push({ id: box.id, name: 'box', center: box.bounds.center, innerSize: box.bounds.innerSize })
    }
    return computeSpatialRelations3D(items, containers, this.#scene.floorY)
  }

  getSnapshot(): Playground3DSnapshot {
    const relations = this.describeRelations()
    const sel = this.#selectedId ? this.#items.get(this.#selectedId) : null
    const selected: SpawnedItemState3D | null =
      sel && !sel.handle.isDestroyed()
        ? {
            id: sel.id,
            concept: sel.concept,
            spec: sel.spec,
            position: sel.handle.getPosition(),
          }
        : null
    const selectedRelations = selected ? relations.filter(r => r.subjectId === selected.id || r.objectId === selected.id) : []
    return {
      scaleMode: this.#scaleMode,
      gravity: this.#gravity,
      preset: this.#preset,
      cameraPreset: this.#cameraPreset,
      drawerProgress: this.#drawer ? this.#drawer.getProgress() : 0,
      hasDrawer: this.#drawer !== null,
      itemCount: this.#items.size,
      boxCount: this.#boxes.length,
      selected,
      relations,
      selectedRelations,
    }
  }

  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    this.#clearAll()
  }

  #spawnByName(name: string, at: Vec3Pos): void {
    const concept = this.#catalog.get(name.toLowerCase())
    if (concept) this.spawnConcept(concept, at, { playSound: false })
  }

  #clearItems(): void {
    for (const rec of this.#items.values()) rec.handle.destroy()
    this.#items.clear()
    this.#selectedId = null
  }

  #clearAll(): void {
    this.#clearItems()
    if (this.#drawer) {
      this.#drawer.destroy()
      this.#drawer = null
    }
    for (const box of this.#boxes) box.destroy()
    this.#boxes.length = 0
  }

  #emit(): void {
    this.#onChange?.(this.getSnapshot())
  }
}

export function createPlayground3D(scene: PhysicsScene3D, options: Playground3DOptions): Playground3DController {
  return new Playground3DController(scene, options)
}
