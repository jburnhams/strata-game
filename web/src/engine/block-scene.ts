import {
  acquireTexture,
  addAnimationGroup,
  createMeshFromData,
  type AnimationGroup,
  type AnimationManager,
  createAnimationManager,
  enableAnimationBlending,
  markMaterialUboDirty,
  type PbrMaterialProps,
  playAnimation,
  removeAnimationGroup,
  setAnimationWeight,
  setPbrEmissive,
  stopAnimation,
  type Texture2D,
  updateAnimationManager,
} from '@babylonjs/lite'
import { failed, watchApp } from './trouble'
import {
  type App,
  type AssetHandle,
  Camera,
  createMaterialAsset,
  type Entity,
  TextureAsset,
  InstancedMeshRenderer,
  Light,
  type LiteSceneNode,
  type MaterialAsset,
  MESH_ASSET_TYPE,
  MeshAsset,
  MeshRenderer,
  Model,
  MODEL_ASSET_TYPE,
  ModelAsset,
  pbrMaterialDefinition,
  Script,
  type ScriptCallbacks,
  Vec3,
} from '@ignifx/core'
import type { MeshData } from './mesh-data'
import type { Picture } from './picture'
import { unhurried } from './pace'
import { upkeep } from './upkeep'
import { frameWatch, lowSpec } from './quality'

// A 3D scene of plain coloured shapes and of models from Etch, where a shape can stand in for a model that is missing.
// Units are metres, y is up, and a turn of 0 faces away from the camera with 90 to the right (unless `options.camera` moves it).

export type BlockShape = 'box' | 'ball' | 'post' | 'cone'

export type BlockSceneOptions = {
  /** Sky / clear colour hex (`#rrggbb`). */
  readonly sky?: string
  /** Seen as a cartoon game is: through a long lens, in richer colours. */
  readonly cartoon?: boolean
  /** Fixed camera placement; disables `frame()` auto-repositioning when set. */
  readonly camera?: {
    readonly position: readonly [x: number, y: number, z: number]
    readonly lookAt: readonly [x: number, y: number, z: number]
    readonly fov?: number
  }
  /** Main directional light position. */
  readonly sunAt?: readonly [x: number, y: number, z: number]
  /** Main directional light, 2.6 and white unless said. */
  readonly sunIntensity?: number
  readonly sunColour?: string
  /** Hemispheric fill light intensity. */
  readonly skyIntensity?: number
  readonly skyColour?: string
}

export type BlockOptions = {
  readonly colour: string
  readonly at?: readonly [x: number, y: number, z: number]
  readonly size?: readonly [x: number, y: number, z: number]
  /** How strongly it shines by itself; 0 unless said. */
  readonly glow?: number
  /** How solid it is, from 0 to 1. Anything under 1 is seen through. */
  readonly solid?: number
  /** Skip scene lighting so sky/emissive props render at their exact colour. */
  readonly unlit?: boolean
  /** Whether this block casts or receives shadows (both true unless said). */
  readonly castShadows?: boolean
  readonly receiveShadows?: boolean
  /** Moves, turns and scales with this block. */
  readonly on?: Block
}

export type ModelOptions = {
  /** Metres in the scene for each metre of the model. */
  readonly scale?: number
  readonly at?: readonly [x: number, y: number, z: number]
  /** Degrees, as in `Block.turn`. */
  readonly turn?: number
  readonly on?: Block
  /** Load an independent `ModelAsset` skeleton and animation groups for this instance (`#inst=<n>`). */
  readonly unique?: boolean
  /** Optional callback once the GLB model has finished loading into the scene. */
  readonly onLoad?: () => void
  /** Draws plain shapes on this block if the model cannot be loaded, so a game never has a hole in it. */
  readonly instead: (on: Block) => void
}

export type Block = {
  readonly entity: Entity
  readonly place: (x: number, y: number, z: number) => void
  /** Faces it this way, then leans it forwards by `tilt` the way it faces, and optionally rolls by `roll`. */
  readonly turn: (degrees: number, tilt?: number, roll?: number) => void
  /** Points this block's +Z axis at a world-space point (used for celestial billboards). */
  readonly lookAt: (x: number, y: number, z: number) => void
  readonly scale: (x: number, y: number, z: number) => void
  readonly visible: (shown: boolean) => void
  /** Poses a loaded skeletal model's named clip at normalized time `t` in `[0, 1]`. */
  readonly pose: (clip: string, t: number) => void
  /** Attaches another block to a named bone/node on a loaded model; returns whether it bound immediately. */
  readonly attach: (bone: string, child: Block) => boolean
}

/** A texture to repeat over a surface, and the lie of it, so light falls on its leaves or stones. */
export type Skin = { readonly colour: Picture; readonly relief?: Picture }

export type SurfaceBlock = Block & {
  /** Puts `skin` on it, over the shape and vertex colours of `mesh`, which has `uvs`. */
  readonly dress: (mesh: MeshData, skin: Skin) => void
}

export type ModelBlock = Block & {
  /** Swings the named part of the model about a point in the model's own metres, anticlockwise as seen from its front. */
  readonly swing: (part: string, about: readonly [x: number, y: number], degrees: number) => void
  /** Turns the named part of the model about its own origin and one of its axes, anticlockwise looking back along the axis.
   * Asked for before the model has its parts, it is done as soon as it has. */
  readonly turnPart: (part: string, axis: 'x' | 'z', degrees: number) => void
  /** Paints its parts with these colours in turn, or with none leaves its own, and has it shine by itself by `glow`. Only a
   * `unique` model can be painted, as others share their colours. Up to `parts` of them, when not all. */
  readonly paint: (colours: readonly string[], glow: number, parts?: number) => void
  /** How brightly the parts that shine by themselves do, 1 for as they were made. Only for a `unique` model. */
  readonly dim: (share: number) => void
}

export type SunState = {
  readonly at: readonly [number, number, number]
  readonly intensity: number
  readonly colour: string
  readonly skyColour?: string
  readonly skyIntensity?: number
  readonly groundColour?: string
}

/** One mesh drawn in many places at once. */
export type Scatter = {
  /** Draws them where the matrices now say, after they have been written over. */
  readonly moved: () => void
}

export type ScatterOptions = {
  /** Drawn instead for those further than `beyond` metres from the camera; the two are dithered into each other over `over`. */
  readonly far?: MeshData
  readonly beyond?: number
  readonly over?: number
  readonly castShadows?: boolean
}

export type BlockScene = {
  /** What the picture is seen from. */
  readonly camera: Entity
  /** Moves the camera here, looking there. Only for a scene opened with a camera of its own. */
  readonly aim: (from: readonly [x: number, y: number, z: number], at: readonly [x: number, y: number, z: number]) => void
  /** The picture's width over its height. */
  readonly aspect: () => number
  readonly add: (shape: BlockShape, options: BlockOptions) => Block
  /** A mesh of the game's own, coloured by its vertices. */
  readonly surface: (mesh: MeshData) => SurfaceBlock
  /** `mesh` drawn once for each of `matrices` (16 numbers each, column by column), which the caller keeps and may write over. */
  readonly scatter: (mesh: MeshData, matrices: Float32Array, options?: ScatterOptions) => Scatter
  /** A `.glb` model that stands on `at`. It appears when it has loaded; the block can be moved straight away. */
  readonly model: (url: string, options: ModelOptions) => ModelBlock
  /** Loads a model that will be wanted, and keeps it. Settles either way: `model` copes with one that is missing. */
  readonly ready: (url: string) => Promise<void>
  /** An unseen point that other blocks can sit on. */
  readonly group: (on?: Block) => Block
  /** Points the camera at a floor of this size, and keeps all of it in view as the canvas changes shape. */
  readonly frame: (width: number, depth: number) => void
  /** Where a place is in the picture, as shares of its width and height, or null when it is behind the viewer. */
  readonly onPicture: (x: number, y: number, z: number) => readonly [left: number, top: number] | null
  /** Updates the camera clear colour (`#rrggbb`). */
  readonly setSky: (colour: string) => void
  /** Updates the main directional light and optional hemispheric fill light. */
  readonly setSun: (state: SunState) => void
  /** Moves the camera and optionally updates its vertical field of view in degrees. */
  readonly setCamera: (
    position: readonly [x: number, y: number, z: number],
    lookAt: readonly [x: number, y: number, z: number],
    fov?: number,
  ) => void
  /** Removes every block. */
  readonly clear: () => void
}

class FrameDriver extends Script.define({}) implements ScriptCallbacks {
  static typeId = 'strata/FrameDriver'
  onFrame!: (dt: number) => void // set as soon as it is added

  update(dt: number): void {
    this.onFrame(dt)
  }
}

function channel(hex: string, from: number): number {
  const value = Number.parseInt(hex.slice(from, from + 2), 16) / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4 // materials take linear light
}

export function hexColor(hex: string) {
  return { r: channel(hex, 1), g: channel(hex, 3), b: channel(hex, 5), a: 1 }
}

/** Lights take the colour as it is written; materials take it in linear light. */
export function srgb(hex: string) {
  const part = (from: number) => Number.parseInt(hex.slice(from, from + 2), 16) / 255
  return { r: part(1), g: part(3), b: part(5), a: 1 }
}

const VIEW = 32 // degrees from the top of the picture to the bottom
const SLOPE = Math.PI / 4 // how far down the camera looks
/** Flat like a cartoon game's art, and square on, so up, left and right mean what their arrows show. All in degrees. */
const CARTOON = { slope: 45, fov: 12 }
const DEFAULT_SKY = { r: 0.5, g: 0.78, b: 0.88, a: 1 }
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

type GltfSampler = {
  readonly input: ArrayLike<number>
  readonly output: ArrayLike<number>
  readonly interpolation: number
}

type GltfChannel = {
  readonly nodeIdx: number
  readonly samplerIdx: number
  readonly path: number
}

type GltfNodeRest = {
  readonly tx: number
  readonly ty: number
  readonly tz: number
  readonly rx: number
  readonly ry: number
  readonly rz: number
  readonly rw: number
  readonly sx: number
  readonly sy: number
  readonly sz: number
}

type GltfMixerGroup = AnimationGroup & {
  readonly _gltfMixer?: readonly [
    { readonly channels: readonly GltfChannel[]; readonly samplers: readonly GltfSampler[] },
    readonly GltfNodeRest[],
    ...unknown[],
  ]
}

/** What plays a loaded model's clips. The clips belong to the model, not to any one copy of it on show, and Lite lets only one
 * manager hold them, so every copy shares this. */
type Mixer = {
  readonly manager: AnimationManager
  readonly groups: ReadonlyMap<string, AnimationGroup>
  readonly claimed: readonly AnimationGroup[]
}

function keyframeSpan(input: ArrayLike<number>, t: number, step: boolean): readonly [number, number, number] {
  const last = input.length - 1
  if (last <= 0 || t <= input[0]!) return [0, 0, 0]
  if (t >= input[last]!) return [last, last, 0]
  let lo = 0
  let hi = last
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1
    if (input[mid]! <= t) lo = mid
    else hi = mid
  }
  if (step) return [lo, lo, 0]
  return [lo, hi, (t - input[lo]!) / (input[hi]! - input[lo]!)]
}

/** Copies animated glTF joint TRS from `group._gltfMixer` onto the cloned `SceneNode`s so `Model.attachToNode` tracks skeletal poses. */
export function syncJointNodes(group: AnimationGroup, jointNodes: ReadonlyMap<number, LiteSceneNode>): void {
  const mixer = (group as GltfMixerGroup)._gltfMixer
  if (!mixer || jointNodes.size === 0) return
  const [clip, restNodes] = mixer
  for (const [nodeIdx, node] of jointNodes) {
    const rest = restNodes[nodeIdx]
    if (!rest) continue
    node.position.set(rest.tx, rest.ty, rest.tz)
    node.rotationQuaternion.set(rest.rx, rest.ry, rest.rz, rest.rw)
    node.scaling.set(rest.sx, rest.sy, rest.sz)
  }
  for (const ch of clip.channels) {
    const node = jointNodes.get(ch.nodeIdx)
    const sampler = node ? clip.samplers[ch.samplerIdx] : undefined
    if (!node || !sampler || sampler.input.length === 0) continue
    const [a, b, f] = keyframeSpan(sampler.input, group.currentTime, sampler.interpolation === 1)
    const out = sampler.output
    if (ch.path === 0 || ch.path === 2) {
      const i = a * 3
      const j = b * 3
      const x = out[i]! + (out[j]! - out[i]!) * f
      const y = out[i + 1]! + (out[j + 1]! - out[i + 1]!) * f
      const z = out[i + 2]! + (out[j + 2]! - out[i + 2]!) * f
      if (ch.path === 0) node.position.set(x, y, z)
      else node.scaling.set(x, y, z)
    } else if (ch.path === 1) {
      const i = a * 4
      const j = b * 4
      const ax = out[i]!
      const ay = out[i + 1]!
      const az = out[i + 2]!
      const aw = out[i + 3]!
      let bx = out[j]!
      let by = out[j + 1]!
      let bz = out[j + 2]!
      let bw = out[j + 3]!
      if (ax * bx + ay * by + az * bz + aw * bw < 0) {
        bx = -bx
        by = -by
        bz = -bz
        bw = -bw
      }
      const rx = ax + (bx - ax) * f
      const ry = ay + (by - ay) * f
      const rz = az + (bz - az) * f
      const rw = aw + (bw - aw) * f
      const len = Math.hypot(rx, ry, rz, rw)
      if (len > 0) node.rotationQuaternion.set(rx / len, ry / len, rz / len, rw / len)
    }
  }
}

/** How far back the camera stands for a floor, with things up to `height` on it, to fill a picture of this shape. */
export function standBack(width: number, depth: number, aspect: number, height = 1.6, slope = SLOPE, view = VIEW): number {
  const reach = Math.tan((view * Math.PI) / 360)
  const [up, along] = [Math.sin(slope), Math.cos(slope)]
  const near = (depth / 2) * along
  const front = ((depth / 2) * up) / reach + near
  const back = ((depth / 2) * up + height * along) / reach - near + height * up
  const sides = width / 2 / (reach * aspect) + near
  return Math.max(front, back, sides) * 1.05
}

type Coat = {
  readonly material: PbrMaterialProps
  readonly own: readonly [number, number, number, number]
  readonly shine: [number, number, number]
  readonly lit: readonly [number, number, number]
}

/** Every material of a model. */
function materialsOf(model: ModelAsset): Set<PbrMaterialProps> {
  const found = new Set<PbrMaterialProps>()
  const look = (node: LiteSceneNode & { material?: PbrMaterialProps }) => {
    if (node.material) found.add(node.material)
    for (const child of node.children) look(child)
  }
  for (const entity of model.lite.container?.entities ?? []) if ('children' in entity) look(entity)
  return found
}

const kept = new WeakSet<ModelAsset>()

/** Keeps a loaded model's textures for as long as the model is kept. The renderer counts only the things on show that use one, and
 * throws it away with the last of them, so the next one to be shown would use a texture that is gone. Every frame with that in it
 * is refused, and the picture is black. */
function keep(model: ModelAsset) {
  if (kept.has(model)) return
  kept.add(model)
  for (const material of materialsOf(model))
    for (const value of Object.values(material) as unknown[])
      if (value && typeof value === 'object' && 'texture' in value && 'view' in value) acquireTexture(value as Texture2D)
}

/** The materials of a model that is not on show yet, made ready to shine: that cannot be added to one that has been drawn. */
function coatsOf(model: ModelAsset): Coat[] {
  return Array.from(materialsOf(model), material => {
    const lit = (material as { _emissiveColor?: [number, number, number] })._emissiveColor ?? [0, 0, 0]
    const shine: [number, number, number] = [...lit]
    setPbrEmissive(material, shine)
    return { material, own: material.baseColorFactor ?? [1, 1, 1, 1], shine, lit: [...lit] }
  })
}

type Part = Pick<LiteSceneNode, 'position' | 'rotationQuaternion'>

/** Turns a part whose own origin is the model's about another point. There is nothing to turn until the model has loaded. */
export function swing(part: Part | undefined, x: number, y: number, degrees: number) {
  if (!part) return
  const angle = (degrees * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  part.rotationQuaternion.set(0, 0, Math.sin(angle / 2), Math.cos(angle / 2))
  part.position.set(x - (x * cos - y * sin), y - (x * sin + y * cos), 0)
}

/** Turns a part that has its own origin, as a clock's hand has. There is nothing to turn until the model has loaded. */
export function turnPart(part: Pick<Part, 'rotationQuaternion'> | undefined, axis: 'x' | 'z', degrees: number) {
  const half = (degrees * Math.PI) / 360
  part?.rotationQuaternion.set(axis === 'x' ? Math.sin(half) : 0, 0, axis === 'z' ? Math.sin(half) : 0, Math.cos(half))
}

export function openBlockScene(app: App, onFrame: (dt: number) => void, options: BlockSceneOptions = {}): BlockScene {
  app.registerComponents([FrameDriver])
  const eye = app.world.createEntity('camera')
  const fixedCamera = options.camera
  const point = new Vec3()
  const camera = eye.addComponent(Camera, {
    fov: fixedCamera?.fov ?? (options.cartoon ? CARTOON.fov : VIEW),
    far: 360,
    clearColor: options.sky ? hexColor(options.sky) : DEFAULT_SKY,
  })
  if (fixedCamera) {
    eye.transform.localPosition.set(...fixedCamera.position)
    eye.transform.lookAt({ x: fixedCamera.lookAt[0], y: fixedCamera.lookAt[1], z: fixedCamera.lookAt[2] })
  }
  const view = options.cartoon ? CARTOON : { slope: (SLOPE * 180) / Math.PI, fov: VIEW }
  let floor = [1, 1] as readonly [width: number, depth: number]
  let shape = 0
  const fit = () => {
    if (fixedCamera) return
    const canvas = app.renderer.surface
    const next = canvas ? canvas.width / canvas.height : 1
    if (next === shape) return
    shape = next
    const slope = (view.slope * Math.PI) / 180
    const away = standBack(...floor, shape, 1.6, slope, view.fov)
    if (!low && options.cartoon) sunlight.shadows.maxDistance = away * 1.8
    eye.transform.localPosition.set(0, away * Math.sin(slope), -away * Math.cos(slope))
    eye.transform.lookAt({ x: 0, y: 0, z: 0 })
  }
  watchApp(app)
  const low = lowSpec()
  const watch = frameWatch()
  const calm = unhurried(app, upkeep(app))
  // A model has no parts until the frame after it has loaded, so what was asked of them by then is kept.
  const early = new Map<Block, { readonly has: () => boolean; readonly turns: Map<string, () => void> }>()
  const turnEarly = () => {
    for (const [block, { has, turns }] of early) {
      if (!block.entity.isDestroyed && !has()) continue
      early.delete(block)
      if (!block.entity.isDestroyed) for (const turn of turns.values()) turn()
    }
  }
  eye.addComponent(FrameDriver).onFrame = dt => {
    // Caught here, as the engine would log the same failure on every picture from now on.
    try {
      calm()
      watch(dt)
      fit()
      turnEarly()
      onFrame(dt)
    } catch (error) {
      failed(error)
    }
  }
  const sun = app.world.createEntity('sun')
  // In full the sun is lower, like late afternoon, so things throw longer shadows.
  const sunAt = options.sunAt ?? (low ? [-6, 12, -5] : [-9, 9, -4])
  sun.transform.localPosition.set(...sunAt)
  sun.transform.lookAt({ x: 0, y: 0, z: 0 })
  const sunlight = sun.addComponent(Light, { type: 'directional', intensity: (options.sunIntensity ?? 2.6) * (low ? 1 : 1.55) })
  sunlight.color = srgb(options.sunColour ?? (low ? '#ffffff' : '#ffe6bd'))
  sunlight.shadows.enabled = !low
  if (!low) {
    // Finer, and soft at the edges.
    sunlight.shadows.technique = 'pcf'
    sunlight.shadows.mapSize = 2048
    // Deep enough to be seen on a bright screen.
    sunlight.shadows.darkness = 0.25
    sunlight.shadows.maxDistance = 40
  }
  const fill = app.world
    .createEntity('sky light')
    .addComponent(Light, { type: 'hemispheric', intensity: (options.skyIntensity ?? 0.9) * (low ? 1 : 0.85) })
  if (options.skyColour) fill.color = srgb(options.skyColour)
  else if (!low) fill.color = srgb('#b9d4ff') // shade is bluer than sunlight

  const meshes: Record<BlockShape, AssetHandle<MeshAsset>> = {
    box: MeshAsset.box(app, { size: 1 }),
    ball: MeshAsset.sphere(app, { diameter: 1, segments: 20 }),
    post: MeshAsset.cylinder(app, { height: 1, diameter: 1 }),
    cone: MeshAsset.cylinder(app, { height: 1, diameterBottom: 1, diameterTop: 0 }),
  }
  const paints = new Map<string, AssetHandle<MaterialAsset>>()
  const paint = (colour: string, glow = 0, solid = 1, unlit = false) => {
    const name = `${colour} ${glow} ${solid} ${unlit}`
    let found = paints.get(name)
    if (!found) {
      const base = hexColor(colour)
      const shine = { r: base.r * glow, g: base.g * glow, b: base.b * glow, a: 1 }
      const look = solid < 1 ? { alphaMode: 'blend' as const, roughness: 0.15 } : { roughness: 0.8 }
      found = createMaterialAsset(
        app,
        pbrMaterialDefinition({ name, baseColor: base, alpha: solid, emissive: shine, metallic: 0, unlit, ...look }),
        [],
      )
      paints.set(name, found)
    }
    return found
  }

  const built = new Map<MeshData, AssetHandle<MeshAsset>>()
  const geometry = (data: MeshData) => {
    let found = built.get(data)
    if (!found) {
      const { positions, normals, colours, indices, uvs } = data
      const engine = app.lite.engine
      /* v8 ignore next -- tests run without a graphics card, so no mesh is ever uploaded in them */
      const mesh =
        app.isHeadless || !engine
          ? null
          : createMeshFromData(engine, 'own', positions, normals, indices, uvs, undefined, undefined, colours)
      found = app.assets.register(new MeshAsset('own', mesh, app.lite.scene, null, engine), { type: MESH_ASSET_TYPE })
      built.set(data, found)
    }
    return found
  }
  let leafy: AssetHandle<MaterialAsset> | null = null
  const ownColours = () =>
    (leafy ??= createMaterialAsset(
      app,
      pbrMaterialDefinition({
        name: 'own colours',
        baseColor: { r: 1, g: 1, b: 1, a: 1 },
        roughness: 0.85,
        metallic: 0,
        doubleSided: false,
      }),
      [],
    ))

  const skins: (AssetHandle<TextureAsset> | AssetHandle<MaterialAsset>)[] = []
  // One skin, or one picture read the same way, is held once however much it covers.
  const covered = new Map<Skin, AssetHandle<MaterialAsset>>()
  const held = [new Map<Picture, AssetHandle<TextureAsset>>(), new Map<Picture, AssetHandle<TextureAsset>>()] as const
  const covering = (skin: Skin) => {
    const made = covered.get(skin)
    if (made) return made
    const { colour, relief } = skin
    const name = `skin ${skins.length}`
    const texture = (slot: string, picture: Picture, srgb: boolean) => {
      const kept = held[srgb ? 0 : 1]
      const already = kept.get(picture)
      if (already) return already
      const { data, width, height } = picture
      const one = TextureAsset.fromPixels(app, `${name} ${slot}`, data, width, height, { srgb, filter: 'linear', wrap: 'repeat' })
      kept.set(picture, one)
      skins.push(one)
      return one
    }
    const colours = texture('colour', colour, true)
    // In the order of the slots below, which is how the engine matches them up.
    const textures = relief ? [colours, texture('relief', relief, false)] : [colours]
    const slots = ['baseColorTexture', 'normalTexture'] as const
    const material = createMaterialAsset(
      app,
      pbrMaterialDefinition({
        name,
        roughness: 0.85,
        metallic: 0,
        textures: Object.fromEntries(textures.map((each, n) => [slots[n], each.address])),
      }),
      textures,
    )
    skins.push(material)
    covered.set(skin, material)
    return material
  }

  let roots: Entity[] = []
  let uniqueSeq = 0
  const mixers = new Map<readonly AnimationGroup[], Mixer>()

  const disposeMixer = (mixer: Mixer) => {
    for (const group of mixer.claimed) {
      group.weight = 0
      stopAnimation(group)
      removeAnimationGroup(mixer.manager, group)
    }
  }

  type ModelState = {
    model: Model | null
    /** This copy's own parts that the clips move. */
    jointNodes: Map<number, LiteSceneNode>
    pendingPose: { clip: string; t: number } | null
    pendingAttachments: Map<string, Block>
    attached: Map<string, Block>
    coats: Coat[]
    paint: (() => void) | null
  }

  const ensureMixer = (comp: Model): Mixer | null => {
    const engine = app.lite.engine
    if (!engine || comp.animations.length === 0) return null
    let mixer = mixers.get(comp.animations)
    if (mixer) return mixer
    const manager = createAnimationManager({ engine })
    enableAnimationBlending(manager)
    const groups = new Map<string, AnimationGroup>()
    const claimed: AnimationGroup[] = []
    for (const group of comp.animations) {
      addAnimationGroup(manager, group)
      playAnimation(group)
      group.loopAnimation = false
      group.weight = 0
      groups.set(group.name, group)
      claimed.push(group)
    }
    mixer = { manager, groups, claimed }
    mixers.set(comp.animations, mixer)
    return mixer
  }

  const ensureJointNodes = (comp: Model, mixer: Mixer, jointNodes: Map<number, LiteSceneNode>) => {
    if (jointNodes.size > 0 || comp.nodes.size === 0) return
    for (const group of mixer.claimed) {
      for (const ta of group.targetedAnimations) {
        if (ta.nodeIndex === undefined || ta.targetName === undefined || jointNodes.has(ta.nodeIndex)) continue
        const node = comp.nodes.get(ta.targetName)
        if (node) jointNodes.set(ta.nodeIndex, node)
      }
    }
  }

  const applyPose = (state: ModelState, clip: string, t: number) => {
    state.pendingPose = { clip, t }
    const comp = state.model
    const mixer = comp && ensureMixer(comp)
    if (!comp || !mixer) return
    const target = mixer.groups.get(clip)
    if (!target) return
    for (const group of mixer.claimed) {
      setAnimationWeight(group, group === target ? 1 : 0)
    }
    target.currentTime = clamp01(t) * target.duration
    updateAnimationManager(mixer.manager, 0)
    ensureJointNodes(comp, mixer, state.jointNodes)
    syncJointNodes(target, state.jointNodes)
  }

  const flushAttachments = (state: ModelState) => {
    const comp = state.model
    if (!comp || comp.nodes.size === 0 || state.pendingAttachments.size === 0) return
    for (const [bone, child] of state.pendingAttachments.entries()) {
      if (child.entity.isDestroyed) {
        state.pendingAttachments.delete(bone)
        continue
      }
      if (comp.attachToNode(bone, child.entity)) {
        state.attached.set(bone, child)
        state.pendingAttachments.delete(bone)
      }
    }
  }

  const wrap = (entity: Entity, state?: ModelState): Block => ({
    entity,
    place: (x, y, z) => entity.transform.localPosition.set(x, y, z),
    turn: (degrees, tilt = 0, roll = 0) => {
      // Not as Euler angles: the engine would turn a tilted block about its tilted upright. This rolls it first, then tilts it, then turns it.
      const [yaw, pitch, bank] = [(degrees * Math.PI) / 360, (tilt * Math.PI) / 360, (roll * Math.PI) / 360]
      const [sy, cy, sx, cx, sz, cz] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch), Math.sin(bank), Math.cos(bank)]
      const [x, y, z, w] = [cy * sx, sy * cx, -sy * sx, cy * cx]
      entity.transform.localRotation.set(x * cz + y * sz, y * cz - x * sz, z * cz + w * sz, w * cz - z * sz)
    },
    lookAt: (x, y, z) => entity.transform.lookAt({ x, y, z }),
    scale: (x, y, z) => entity.transform.localScale.set(x, y, z),
    visible: shown => {
      entity.active = shown
    },
    pose: (clip, t) => {
      if (!state) return
      // A pose is only how something looks, so one that cannot be struck must not stop the game's step partway.
      try {
        flushAttachments(state)
        applyPose(state, clip, t)
      } catch (error) {
        failed(error)
      }
    },
    attach: (bone, child) => {
      if (!state || child.entity.isDestroyed) return false
      if (state.attached.get(bone) === child) return true
      state.pendingAttachments.set(bone, child)
      flushAttachments(state)
      return state.attached.get(bone) === child
    },
  })
  const make = (name: string, parent?: Block, state?: ModelState) => {
    const entity = app.world.createEntity(name, parent ? { parent: parent.entity } : {})
    if (!parent) roots = [...roots.filter(root => !root.isDestroyed), entity]
    return wrap(entity, state)
  }

  return {
    camera: eye,
    aim: (from, [x, y, z]) => {
      eye.transform.localPosition.set(...from)
      eye.transform.lookAt({ x, y, z })
    },
    aspect: () => {
      const canvas = app.renderer.surface
      return canvas ? canvas.width / canvas.height : 1
    },
    add: (shape, { colour, at = [0, 0, 0], size = [1, 1, 1], glow, solid, unlit, castShadows = true, receiveShadows = true, on }) => {
      const block = make(shape, on)
      block.place(...at)
      block.scale(...size)
      block.entity.addComponent(MeshRenderer, {
        mesh: meshes[shape],
        materials: [paint(colour, glow, solid, unlit)],
        castShadows,
        receiveShadows,
      })
      return block
    },
    surface: data => {
      const block = make('surface')
      const renderer = block.entity.addComponent(MeshRenderer, {
        mesh: geometry(data),
        materials: [ownColours()],
        castShadows: true,
        receiveShadows: true,
      })
      const dress = (mesh: MeshData, skin: Skin) => {
        renderer.mesh = geometry(mesh)
        renderer.materials = [covering(skin)]
      }
      return { ...block, dress }
    },
    scatter: (data, matrices, { far, beyond = 8, over = 2, castShadows = false } = {}) => {
      const count = matrices.length / 16
      const block = make('scatter')
      const drawn = block.entity.addComponent(InstancedMeshRenderer, {
        mesh: geometry(data),
        materials: [ownColours()],
        capacity: Math.max(1, count),
        castShadows,
        receiveShadows: true,
        lod: far ? { mesh: geometry(far), distance: beyond, band: over } : null,
      })
      drawn.setMatrices(matrices, count)
      return { moved: () => drawn.markDirty() }
    },
    ready: url =>
      app.assets.loadAsync<ModelAsset>(new URL(url, document.baseURI).href, { type: MODEL_ASSET_TYPE }).then(
        () => undefined,
        () => undefined,
      ),
    model: (url, { scale = 1, at = [0, 0, 0], turn = 0, on, unique = false, onLoad, instead }) => {
      const state: ModelState = {
        model: null,
        jointNodes: new Map(),
        pendingPose: null,
        pendingAttachments: new Map(),
        attached: new Map(),
        coats: [],
        paint: null,
      }
      const block = make('model', on, state)
      block.place(...at)
      block.turn(turn)
      // The asset service would look for a relative address in its own folder, not beside the page.
      const resolved = new URL(url, document.baseURI)
      if (unique) resolved.hash = `inst=${++uniqueSeq}`
      app.assets.loadAsync<ModelAsset>(resolved.href, { type: MODEL_ASSET_TYPE }).then(
        model => {
          if (block.entity.isDestroyed) return // the level changed while it loaded
          keep(model.value)
          const body = make('body', block)
          body.scale(scale, scale, scale)
          if (unique) state.coats = coatsOf(model.value)
          state.model = body.entity.addComponent(Model, { model, castShadows: true, receiveShadows: true })
          flushAttachments(state)
          if (state.pendingPose) applyPose(state, state.pendingPose.clip, state.pendingPose.t)
          state.paint?.()
          onLoad?.()
        },
        () => {
          if (!block.entity.isDestroyed) instead(block)
        },
      )
      return {
        ...block,
        swing: (part, [x, y], degrees) => swing(state.model?.nodes.get(part), x, y, degrees),
        turnPart: (part, axis, degrees) => {
          const has = () => (state.model?.nodes.size ?? 0) > 0
          const turn = () => turnPart(state.model?.nodes.get(part), axis, degrees)
          if (has()) return turn()
          const waiting = early.get(block) ?? { has, turns: new Map<string, () => void>() }
          waiting.turns.set(part, turn)
          early.set(block, waiting)
        },
        paint: (colours, glow, parts = Infinity) => {
          state.paint = () => {
            for (const [n, { material, own, shine, lit }] of state.coats.entries()) {
              const colour = n < parts && colours.length ? hexColor(colours[n % colours.length]!) : null
              const [r, g, b] = colour ? [colour.r, colour.g, colour.b] : own
              material.baseColorFactor = [r, g, b, own[3]]
              const by = n < parts ? glow : 0
              shine.splice(0, 3, lit[0] + r * by, lit[1] + g * by, lit[2] + b * by)
              markMaterialUboDirty(material)
            }
          }
          state.paint()
        },
        dim: share => {
          for (const { material, shine, lit } of state.coats) {
            shine.splice(0, 3, lit[0] * share, lit[1] * share, lit[2] * share)
            markMaterialUboDirty(material)
          }
        },
      }
    },
    group: on => make('group', on),
    frame: (width, depth) => {
      floor = [width, depth]
      shape = 0
      fit()
    },
    onPicture: (x, y, z) => {
      const canvas = app.renderer.surface
      if (!canvas || !camera.worldToScreen({ x, y, z }, point)) return null
      return [point.x / canvas.width, point.y / canvas.height]
    },
    setSky: colour => {
      camera.clearColor = hexColor(colour)
    },
    setSun: state => {
      sun.transform.localPosition.set(...state.at)
      sun.transform.lookAt({ x: 0, y: 0, z: 0 })
      sunlight.intensity = state.intensity
      sunlight.color = srgb(state.colour)
      if (state.skyColour !== undefined) fill.color = srgb(state.skyColour)
      if (state.skyIntensity !== undefined) fill.intensity = state.skyIntensity
      if (state.groundColour !== undefined) fill.groundColor = srgb(state.groundColour)
    },
    setCamera: (position, lookAt, fov) => {
      eye.transform.localPosition.set(position[0], position[1], position[2])
      eye.transform.lookAt({ x: lookAt[0], y: lookAt[1], z: lookAt[2] })
      if (fov !== undefined) camera.fov = fov
    },
    clear: () => {
      for (const mixer of mixers.values()) disposeMixer(mixer)
      mixers.clear()
      for (const root of roots) root.destroy()
      roots = []
      // The meshes of a game's own go with what was drawn from them.
      for (const mesh of built.values()) mesh.release()
      built.clear()
      for (const each of skins) each.release()
      skins.length = 0
      covered.clear()
      for (const kept of held) kept.clear()
    },
  }
}
