import { audio } from '@ignifx/audio'
import { failed, watchApp } from './trouble'
import {
  type App,
  Camera,
  createMaterialAsset,
  type Entity,
  type Extension,
  Light,
  MeshAsset,
  MeshRenderer,
  Model,
  MODEL_ASSET_TYPE,
  ModelAsset,
  pbrMaterialDefinition,
  Script,
  type ScriptCallbacks,
} from '@ignifx/core'
import { BoxCollider, physics, Rigidbody, SphereCollider } from '@ignifx/physics'
import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url'
import { etchAssets, type EtchService, type FallbackToneKind } from 'strata-react/game'
import { createKinematicSlideDriver } from 'strata-react/game-physics'
import { lowSpec } from './quality'
import { unhurried } from './pace'

// Doorway wrapping Havok 3D (`@ignifx/physics`) + Babylon Lite (`@ignifx/core`) + `strata-react/game-physics`.
// Games import from `../../engine` and never from `@ignifx/*` directly (`tests/unit/engine.test.ts`).

export { havokWasmUrl }

export type Vec3Pos = {
  readonly x: number
  readonly y: number
  readonly z: number
}

export type CameraPreset3D = 'front' | 'side' | 'top'

export type DrawerBounds3D = {
  readonly center: Vec3Pos
  readonly innerSize: Vec3Pos
}

export type Body3DHandle = {
  readonly id: string
  readonly isDestroyed: () => boolean
  readonly getPosition: () => Vec3Pos
  readonly addImpulse: (impulse: Vec3Pos) => void
  readonly destroy: () => void
}

export type Drawer3DHandle = {
  readonly id: string
  readonly setTarget: (progress01: number) => void
  readonly snapTo: (progress01: number) => void
  readonly getProgress: () => number
  readonly getBounds: () => DrawerBounds3D
  readonly step: (dt: number) => void
  readonly destroy: () => void
}

export type BoxContainer3DHandle = {
  readonly id: string
  readonly bounds: DrawerBounds3D
  readonly destroy: () => void
}

export type SpawnBody3DOptions = {
  readonly id: string
  readonly shape: 'sphere' | 'box'
  readonly size: Vec3Pos
  readonly position: Vec3Pos
  readonly mass: number
  readonly isStatic: boolean
  readonly friction: number
  readonly restitution: number
  readonly colour: string
  readonly modelUrl?: string
}

export type SpawnDrawer3DOptions = {
  readonly id: string
  readonly origin: Vec3Pos
  readonly travelZ: number
  readonly outerSize: Vec3Pos
  readonly wallThickness: number
  readonly colour: string
  readonly initialProgress: number
  readonly speed?: number
}

export type SpawnHollowBox3DOptions = {
  readonly id: string
  readonly center: Vec3Pos
  readonly outerSize: Vec3Pos
  readonly wallThickness: number
  readonly colour: string
}

export type PhysicsScene3D = {
  readonly floorY: number
  readonly setGravity: (y: number) => void
  readonly setCameraPreset: (preset: CameraPreset3D) => void
  readonly orbitBy: (deltaYaw: number, deltaPitch: number) => void
  readonly spawnBody: (options: SpawnBody3DOptions) => Body3DHandle
  readonly spawnDrawer: (options: SpawnDrawer3DOptions) => Drawer3DHandle
  readonly spawnHollowBox: (options: SpawnHollowBox3DOptions) => BoxContainer3DHandle
  readonly playSound: (name: string, action: string, fallback: FallbackToneKind, volume: number) => void
  readonly clear: () => void
  readonly dispose: () => void
}

export type Physics3DExtensionsOptions = {
  readonly etchBaseUrl?: string
  readonly defaultLook?: string
  readonly isMuted?: () => boolean
  readonly wasmBinary?: ArrayBuffer
}

export function createPhysics3DExtensions(options?: Physics3DExtensionsOptions): Extension[] {
  const list: Extension[] = [options?.wasmBinary ? physics({ wasmBinary: options.wasmBinary }) : physics(), audio()]
  if (options?.etchBaseUrl) {
    list.push(
      etchAssets({
        baseUrl: options.etchBaseUrl,
        defaultLook: options.defaultLook,
        isMuted: options.isMuted,
      }),
    )
  }
  return list
}

const CAMERA_PRESETS: Record<CameraPreset3D, { yaw: number; pitch: number; distance: number }> = {
  front: { yaw: 0.25, pitch: 0.42, distance: 2.8 },
  side: { yaw: 1.48, pitch: 0.34, distance: 2.8 },
  top: { yaw: 0.0, pitch: 1.32, distance: 3.1 },
}

const TARGET: Vec3Pos = { x: 0.05, y: 0.28, z: 0.1 }
const FLOOR_Y = 0
const WALL_HEIGHT = 0.28
const WALL_HALF_SPAN = 2.4

class PhysicsFrameDriver extends Script.define({}) implements ScriptCallbacks {
  static typeId = 'strata/PhysicsFrameDriver3D'
  onFrame!: (dt: number) => void

  update(dt: number): void {
    this.onFrame(dt)
  }
}

function channel(hex: string, from: number): number {
  const value = Number.parseInt(hex.slice(from, from + 2), 16) / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function getEtch(app: App): EtchService | null {
  const candidate = (app as Partial<{ etch: EtchService }>).etch
  return candidate && typeof candidate.playSound === 'function' ? candidate : null
}

type WallPart = { readonly size: Vec3Pos; readonly center: Vec3Pos }

function hollowBoxParts(outerSize: Vec3Pos, wall: number): { parts: WallPart[]; innerSize: Vec3Pos } {
  const ox = outerSize.x
  const oy = outerSize.y
  const oz = outerSize.z
  return {
    parts: [
      { size: { x: ox, y: wall, z: oz }, center: { x: 0, y: wall / 2, z: 0 } },
      { size: { x: ox, y: oy, z: wall }, center: { x: 0, y: oy / 2, z: oz / 2 - wall / 2 } },
      { size: { x: ox, y: oy, z: wall }, center: { x: 0, y: oy / 2, z: -oz / 2 + wall / 2 } },
      { size: { x: wall, y: oy, z: oz }, center: { x: -ox / 2 + wall / 2, y: oy / 2, z: 0 } },
      { size: { x: wall, y: oy, z: oz }, center: { x: ox / 2 - wall / 2, y: oy / 2, z: 0 } },
    ],
    innerSize: { x: Math.max(0.05, ox - wall * 2), y: Math.max(0.05, oy - wall), z: Math.max(0.05, oz - wall * 2) },
  }
}

export function openPhysicsScene3D(app: App, options?: { readonly onFrame?: (dt: number) => void }): PhysicsScene3D {
  watchApp(app)
  app.registerComponents([PhysicsFrameDriver])
  const camera = app.world.createEntity('camera-3d')
  camera.addComponent(Camera, { fov: 38, far: 100, clearColor: { r: 0.88, g: 0.92, b: 0.96, a: 1 } })

  let yaw = CAMERA_PRESETS.front.yaw
  let pitch = CAMERA_PRESETS.front.pitch
  let distance = CAMERA_PRESETS.front.distance
  const applyCamera = () => {
    const cosP = Math.cos(pitch)
    camera.transform.localPosition.set(
      TARGET.x + Math.sin(yaw) * cosP * distance,
      TARGET.y + Math.sin(pitch) * distance,
      TARGET.z + Math.cos(yaw) * cosP * distance,
    )
    camera.transform.lookAt(TARGET)
  }
  applyCamera()

  const sun = app.world.createEntity('sun-3d')
  sun.transform.localPosition.set(-3, 7, 4)
  sun.transform.lookAt(TARGET)
  sun.addComponent(Light, { type: 'directional', intensity: 2.4 }).shadows.enabled = !lowSpec()
  app.world.createEntity('sky-3d').addComponent(Light, { type: 'hemispheric', intensity: 0.95 })

  const boxMesh = MeshAsset.box(app, { size: 1 })
  const sphereMesh = MeshAsset.sphere(app, { diameter: 1, segments: 20 })
  const paints = new Map<string, ReturnType<typeof createMaterialAsset>>()
  const paint = (colour: string) => {
    let found = paints.get(colour)
    if (!found) {
      const baseColor = { r: channel(colour, 1), g: channel(colour, 3), b: channel(colour, 5), a: 1 }
      found = createMaterialAsset(app, pbrMaterialDefinition({ name: colour, baseColor, metallic: 0.05, roughness: 0.72 }), [])
      paints.set(colour, found)
    }
    return found
  }

  const addMeshChild = (parent: Entity, name: string, shape: 'box' | 'sphere', size: Vec3Pos, offset: Vec3Pos, colour: string): Entity => {
    const visual = app.world.createEntity(name, { parent })
    visual.transform.localPosition.set(offset.x, offset.y, offset.z)
    visual.transform.localScale.set(size.x, size.y, size.z)
    visual.addComponent(MeshRenderer, {
      mesh: shape === 'sphere' ? sphereMesh : boxMesh,
      materials: [paint(colour)],
    })
    return visual
  }

  // Static floor (`y = 0` top surface) and perimeter curbs so loose objects stay inside the stage.
  const floorMat = { friction: 0.78, staticFriction: 0.8, restitution: 0.1 }
  const makeStaticWall = (name: string, center: Vec3Pos, size: Vec3Pos, colour: string) => {
    const e = app.world.createEntity(name)
    e.transform.position = { ...center }
    e.addComponent(BoxCollider, { size, inlineMaterial: floorMat })
    e.addComponent(Rigidbody, { bodyType: 'static', mass: 0 })
    addMeshChild(e, `${name}-mesh`, 'box', size, { x: 0, y: 0, z: 0 }, colour)
  }
  makeStaticWall('floor-3d', { x: 0, y: FLOOR_Y - 0.1, z: 0 }, { x: WALL_HALF_SPAN * 2, y: 0.2, z: WALL_HALF_SPAN * 2 }, '#d4d8df')
  makeStaticWall(
    'curb-back',
    { x: 0, y: WALL_HEIGHT / 2, z: -WALL_HALF_SPAN },
    { x: WALL_HALF_SPAN * 2, y: WALL_HEIGHT, z: 0.1 },
    '#b8bec9',
  )
  makeStaticWall(
    'curb-front',
    { x: 0, y: WALL_HEIGHT / 2, z: WALL_HALF_SPAN },
    { x: WALL_HALF_SPAN * 2, y: WALL_HEIGHT, z: 0.1 },
    '#b8bec9',
  )
  makeStaticWall(
    'curb-left',
    { x: -WALL_HALF_SPAN, y: WALL_HEIGHT / 2, z: 0 },
    { x: 0.1, y: WALL_HEIGHT, z: WALL_HALF_SPAN * 2 },
    '#b8bec9',
  )
  makeStaticWall(
    'curb-right',
    { x: WALL_HALF_SPAN, y: WALL_HEIGHT / 2, z: 0 },
    { x: 0.1, y: WALL_HEIGHT, z: WALL_HALF_SPAN * 2 },
    '#b8bec9',
  )

  const spawned = new Set<Entity>()
  const drawers = new Set<Drawer3DHandle>()
  let disposed = false
  let started = false
  let pendingGravity: number | null = null

  const driver = camera.addComponent(PhysicsFrameDriver)
  // Held back only to a rate chosen in Settings.
  const paced = unhurried(app, undefined, 0)
  driver.onFrame = dt => {
    if (disposed) return
    paced()
    started = true
    if (pendingGravity !== null) {
      app.physics.gravity = { x: 0, y: pendingGravity, z: 0 }
      pendingGravity = null
    }
    try {
      for (const d of drawers) d.step(dt)
      options?.onFrame?.(dt)
    } catch (error) {
      failed(error) // once, or the engine logs it on every picture
    }
  }

  const removeEntity = (entity: Entity) => {
    spawned.delete(entity)
    if (!entity.isDestroyed) entity.destroy()
  }

  const clear = () => {
    for (const d of drawers) d.destroy()
    drawers.clear()
    for (const entity of spawned) {
      if (!entity.isDestroyed) entity.destroy()
    }
    spawned.clear()
  }

  return {
    floorY: FLOOR_Y,
    setGravity: y => {
      if (started) {
        app.physics.gravity = { x: 0, y, z: 0 }
      } else {
        pendingGravity = y
      }
    },
    setCameraPreset: preset => {
      const p = CAMERA_PRESETS[preset]
      yaw = p.yaw
      pitch = p.pitch
      distance = p.distance
      applyCamera()
    },
    orbitBy: (deltaYaw, deltaPitch) => {
      yaw += deltaYaw
      pitch = clamp(pitch + deltaPitch, 0.12, 1.42)
      applyCamera()
    },
    spawnBody: opts => {
      const entity = app.world.createEntity(opts.id)
      entity.transform.position = { ...opts.position }
      const inlineMaterial = {
        friction: opts.friction,
        staticFriction: opts.friction,
        restitution: opts.restitution,
      }
      if (opts.shape === 'sphere') {
        entity.addComponent(SphereCollider, { radius: opts.size.x / 2, inlineMaterial })
      } else {
        entity.addComponent(BoxCollider, { size: opts.size, inlineMaterial })
      }
      const rb = entity.addComponent(Rigidbody, {
        bodyType: opts.isStatic ? 'static' : 'dynamic',
        mass: opts.isStatic ? 0 : opts.mass,
      })
      const standIn = addMeshChild(entity, `${opts.id}-mesh`, opts.shape, opts.size, { x: 0, y: 0, z: 0 }, opts.colour)
      if (opts.modelUrl) {
        const resolved = new URL(opts.modelUrl, document.baseURI).href
        app.assets.loadAsync<ModelAsset>(resolved, { type: MODEL_ASSET_TYPE }).then(
          model => {
            if (entity.isDestroyed || disposed) return
            const holder = app.world.createEntity(`${opts.id}-model`, { parent: entity })
            const s = Math.max(opts.size.x, opts.size.y, opts.size.z)
            holder.transform.localScale.set(s, s, s)
            holder.addComponent(Model, { model, castShadows: true, receiveShadows: true })
            standIn.destroy()
          },
          () => undefined,
        )
      }
      spawned.add(entity)
      return {
        id: opts.id,
        isDestroyed: () => entity.isDestroyed,
        getPosition: () => ({
          x: entity.transform.position.x,
          y: entity.transform.position.y,
          z: entity.transform.position.z,
        }),
        addImpulse: impulse => {
          if (!entity.isDestroyed && !opts.isStatic) rb.addImpulse(impulse)
        },
        destroy: () => removeEntity(entity),
      }
    },
    spawnDrawer: opts => {
      const entity = app.world.createEntity(opts.id)
      const { parts, innerSize } = hollowBoxParts(opts.outerSize, opts.wallThickness)
      const drawerMat = { friction: 0.9, staticFriction: 0.92, restitution: 0.0 }
      for (const [idx, part] of parts.entries()) {
        entity.addComponent(BoxCollider, { size: part.size, center: part.center, inlineMaterial: drawerMat })
        addMeshChild(entity, `${opts.id}-wall-${idx}`, 'box', part.size, part.center, opts.colour)
      }
      const slide = createKinematicSlideDriver(entity, {
        origin: opts.origin,
        axis: { x: 0, y: 0, z: 1 },
        min: 0,
        max: opts.travelZ,
        speed: opts.speed ?? 0.45,
        initialProgress: opts.initialProgress,
      })
      spawned.add(entity)
      const handle: Drawer3DHandle = {
        id: opts.id,
        setTarget: progress01 => slide.setTarget(progress01),
        snapTo: progress01 => slide.snapTo(progress01),
        getProgress: () => slide.getProgress(),
        getBounds: () => ({
          center: {
            x: opts.origin.x,
            y: opts.origin.y + opts.wallThickness + innerSize.y / 2,
            z: opts.origin.z + slide.getOffset(),
          },
          innerSize,
        }),
        step: dt => {
          if (!entity.isDestroyed) slide.step(dt)
        },
        destroy: () => {
          drawers.delete(handle)
          removeEntity(entity)
        },
      }
      drawers.add(handle)
      return handle
    },
    spawnHollowBox: opts => {
      const entity = app.world.createEntity(opts.id)
      entity.transform.position = { x: opts.center.x, y: opts.center.y - opts.outerSize.y / 2, z: opts.center.z }
      const { parts, innerSize } = hollowBoxParts(opts.outerSize, opts.wallThickness)
      const boxMat = { friction: 0.8, staticFriction: 0.82, restitution: 0.08 }
      for (const [idx, part] of parts.entries()) {
        entity.addComponent(BoxCollider, { size: part.size, center: part.center, inlineMaterial: boxMat })
        addMeshChild(entity, `${opts.id}-wall-${idx}`, 'box', part.size, part.center, opts.colour)
      }
      entity.addComponent(Rigidbody, { bodyType: 'static', mass: 0 })
      spawned.add(entity)
      return {
        id: opts.id,
        bounds: {
          center: {
            x: opts.center.x,
            y: opts.center.y - opts.outerSize.y / 2 + opts.wallThickness + innerSize.y / 2,
            z: opts.center.z,
          },
          innerSize,
        },
        destroy: () => removeEntity(entity),
      }
    },
    playSound: (name, action, fallback, volume) => {
      const etch = getEtch(app)
      if (!etch) return
      void etch.playSound(name, action, { fallback, volume })
    },
    clear,
    dispose: () => {
      if (disposed) return
      disposed = true
      clear()
    },
  }
}
