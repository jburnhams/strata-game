import {
  addAnimationGroup,
  type AnimationGroup,
  type AnimationManager,
  createAnimationManager,
  enableAnimationBlending,
  playAnimation,
  removeAnimationGroup,
  setAnimationWeight,
  stopAnimation,
  updateAnimationManager,
} from '@babylonjs/lite'
import {
  type App,
  type AssetHandle,
  Camera,
  createMaterialAsset,
  type Entity,
  Light,
  type LiteSceneNode,
  type MaterialAsset,
  MeshAsset,
  MeshRenderer,
  Model,
  MODEL_ASSET_TYPE,
  ModelAsset,
  pbrMaterialDefinition,
  Script,
  type ScriptCallbacks,
} from '@ignifx/core'

// A 3D scene of plain coloured shapes and of models from Etch, where a shape can stand in for a model that is missing.
// Units are metres, y is up, and a turn of 0 faces away from the camera with 90 to the right (unless `options.camera` moves it).

export type BlockShape = 'box' | 'ball' | 'post' | 'cone'

export type BlockSceneOptions = {
  /** Sky / clear colour hex (`#rrggbb`). */
  readonly sky?: string
  /** Fixed camera placement; disables `frame()` auto-repositioning when set. */
  readonly camera?: {
    readonly position: readonly [x: number, y: number, z: number]
    readonly lookAt: readonly [x: number, y: number, z: number]
    readonly fov?: number
  }
  /** Main directional light position. */
  readonly sunAt?: readonly [x: number, y: number, z: number]
  /** Hemispheric fill light intensity. */
  readonly skyIntensity?: number
}

export type BlockOptions = {
  readonly colour: string
  readonly at?: readonly [x: number, y: number, z: number]
  readonly size?: readonly [x: number, y: number, z: number]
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
  readonly scale: (x: number, y: number, z: number) => void
  readonly visible: (shown: boolean) => void
  /** Poses a loaded skeletal model's named clip at normalized time `t` in `[0, 1]`. */
  readonly pose: (clip: string, t: number) => void
  /** Attaches another block to a named bone/node on a loaded model; returns whether it bound immediately. */
  readonly attach: (bone: string, child: Block) => boolean
}

export type ModelBlock = Block & {
  /** Swings the named part of the model about a point in the model's own metres, anticlockwise as seen from its front. */
  readonly swing: (part: string, about: readonly [x: number, y: number], degrees: number) => void
}

export type BlockScene = {
  readonly add: (shape: BlockShape, options: BlockOptions) => Block
  /** A `.glb` model that stands on `at`. It appears when it has loaded; the block can be moved straight away. */
  readonly model: (url: string, options: ModelOptions) => ModelBlock
  /** An unseen point that other blocks can sit on. */
  readonly group: () => Block
  /** Points the camera at a floor of this size, and keeps all of it in view as the canvas changes shape. */
  readonly frame: (width: number, depth: number) => void
  /** Updates the camera clear colour (`#rrggbb`). */
  readonly setSky: (colour: string) => void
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

function hexColor(hex: string) {
  return { r: channel(hex, 1), g: channel(hex, 3), b: channel(hex, 5), a: 1 }
}

const VIEW = 32 // degrees from the top of the picture to the bottom
const SLOPE = Math.PI / 4 // how far down the camera looks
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

type MixerState = {
  readonly manager: AnimationManager
  readonly groups: ReadonlyMap<string, AnimationGroup>
  readonly claimed: readonly AnimationGroup[]
  readonly jointNodes: Map<number, LiteSceneNode>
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
export function standBack(width: number, depth: number, aspect: number, height = 1.6): number {
  const reach = Math.tan((VIEW * Math.PI) / 360)
  const [up, along] = [Math.sin(SLOPE), Math.cos(SLOPE)]
  const near = (depth / 2) * along
  const front = ((depth / 2) * up) / reach + near
  const back = ((depth / 2) * up + height * along) / reach - near + height * up
  const sides = width / 2 / (reach * aspect) + near
  return Math.max(front, back, sides) * 1.05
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

export function openBlockScene(app: App, onFrame: (dt: number) => void, options: BlockSceneOptions = {}): BlockScene {
  app.registerComponents([FrameDriver])
  const eye = app.world.createEntity('camera')
  const fixedCamera = options.camera
  const camera = eye.addComponent(Camera, {
    fov: fixedCamera?.fov ?? VIEW,
    far: 200,
    clearColor: options.sky ? hexColor(options.sky) : DEFAULT_SKY,
  })
  if (fixedCamera) {
    eye.transform.localPosition.set(...fixedCamera.position)
    eye.transform.lookAt({ x: fixedCamera.lookAt[0], y: fixedCamera.lookAt[1], z: fixedCamera.lookAt[2] })
  }
  let floor = [1, 1] as readonly [width: number, depth: number]
  let shape = 0
  const fit = () => {
    if (fixedCamera) return
    const canvas = app.renderer.surface
    const next = canvas ? canvas.width / canvas.height : 1
    if (next === shape) return
    shape = next
    const away = standBack(...floor, shape)
    eye.transform.localPosition.set(0, away * Math.sin(SLOPE), -away * Math.cos(SLOPE))
    eye.transform.lookAt({ x: 0, y: 0, z: 0 })
  }
  eye.addComponent(FrameDriver).onFrame = dt => {
    fit()
    onFrame(dt)
  }
  const sun = app.world.createEntity('sun')
  const sunAt = options.sunAt ?? [-6, 12, -5]
  sun.transform.localPosition.set(...sunAt)
  sun.transform.lookAt({ x: 0, y: 0, z: 0 })
  sun.addComponent(Light, { type: 'directional', intensity: 2.6 }).shadows.enabled = true
  app.world.createEntity('sky light').addComponent(Light, { type: 'hemispheric', intensity: options.skyIntensity ?? 0.9 })

  const meshes: Record<BlockShape, AssetHandle<MeshAsset>> = {
    box: MeshAsset.box(app, { size: 1 }),
    ball: MeshAsset.sphere(app, { diameter: 1, segments: 20 }),
    post: MeshAsset.cylinder(app, { height: 1, diameter: 1 }),
    cone: MeshAsset.cylinder(app, { height: 1, diameterBottom: 1, diameterTop: 0 }),
  }
  const paints = new Map<string, AssetHandle<MaterialAsset>>()
  const paint = (colour: string) => {
    let found = paints.get(colour)
    if (!found) {
      found = createMaterialAsset(
        app,
        pbrMaterialDefinition({ name: colour, baseColor: hexColor(colour), metallic: 0, roughness: 0.8 }),
        [],
      )
      paints.set(colour, found)
    }
    return found
  }

  let roots: Entity[] = []
  let uniqueSeq = 0
  let mixers: MixerState[] = []

  const disposeMixer = (mixer: MixerState) => {
    for (const group of mixer.claimed) {
      group.weight = 0
      stopAnimation(group)
      removeAnimationGroup(mixer.manager, group)
    }
  }

  type ModelState = {
    model: Model | null
    mixer: MixerState | null
    pendingPose: { clip: string; t: number } | null
    pendingAttachments: Map<string, Block>
    attached: Map<string, Block>
  }

  const ensureMixer = (state: ModelState): MixerState | null => {
    if (state.mixer) return state.mixer
    const comp = state.model
    const engine = app.lite.engine
    if (!comp || !engine || comp.animations.length === 0) return null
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
    state.mixer = { manager, groups, claimed, jointNodes: new Map() }
    mixers.push(state.mixer)
    return state.mixer
  }

  const ensureJointNodes = (comp: Model, mixer: MixerState) => {
    if (mixer.jointNodes.size > 0 || comp.nodes.size === 0) return
    for (const group of mixer.claimed) {
      for (const ta of group.targetedAnimations) {
        if (ta.nodeIndex === undefined || ta.targetName === undefined || mixer.jointNodes.has(ta.nodeIndex)) continue
        const node = comp.nodes.get(ta.targetName)
        if (node) mixer.jointNodes.set(ta.nodeIndex, node)
      }
    }
  }

  const applyPose = (state: ModelState, clip: string, t: number) => {
    state.pendingPose = { clip, t }
    const mixer = ensureMixer(state)
    if (!mixer) return
    const target = mixer.groups.get(clip)
    if (!target) return
    for (const group of mixer.claimed) {
      setAnimationWeight(group, group === target ? 1 : 0)
    }
    target.currentTime = clamp01(t) * target.duration
    updateAnimationManager(mixer.manager, 0)
    ensureJointNodes(state.model!, mixer)
    syncJointNodes(target, mixer.jointNodes)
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
      if (roll !== 0) {
        entity.transform.localEulerAngles = { x: tilt, y: degrees, z: roll } // reading it gives a copy, so it has to be assigned
        return
      }
      // Not as Euler angles: the engine would turn a tilted block about its tilted upright.
      const [yaw, pitch] = [(degrees * Math.PI) / 360, (tilt * Math.PI) / 360]
      const [sy, cy, sx, cx] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
      entity.transform.localRotation.set(cy * sx, sy * cx, -sy * sx, cy * cx)
    },
    scale: (x, y, z) => entity.transform.localScale.set(x, y, z),
    visible: shown => {
      entity.active = shown
    },
    pose: (clip, t) => {
      if (!state) return
      flushAttachments(state)
      applyPose(state, clip, t)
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
    if (!parent) roots.push(entity)
    return wrap(entity, state)
  }

  return {
    add: (shape, { colour, at = [0, 0, 0], size = [1, 1, 1], on }) => {
      const block = make(shape, on)
      block.place(...at)
      block.scale(...size)
      block.entity.addComponent(MeshRenderer, { mesh: meshes[shape], materials: [paint(colour)] })
      return block
    },
    model: (url, { scale = 1, at = [0, 0, 0], turn = 0, on, unique = false, onLoad, instead }) => {
      const state: ModelState = {
        model: null,
        mixer: null,
        pendingPose: null,
        pendingAttachments: new Map(),
        attached: new Map(),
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
          const body = make('body', block)
          body.scale(scale, scale, scale)
          state.model = body.entity.addComponent(Model, { model, castShadows: true, receiveShadows: true })
          flushAttachments(state)
          if (state.pendingPose) applyPose(state, state.pendingPose.clip, state.pendingPose.t)
          onLoad?.()
        },
        () => {
          if (!block.entity.isDestroyed) instead(block)
        },
      )
      return {
        ...block,
        swing: (part, [x, y], degrees) => swing(state.model?.nodes.get(part), x, y, degrees),
      }
    },
    group: () => make('group'),
    frame: (width, depth) => {
      floor = [width, depth]
      shape = 0
      fit()
    },
    setSky: colour => {
      camera.clearColor = hexColor(colour)
    },
    clear: () => {
      for (const mixer of mixers) disposeMixer(mixer)
      mixers = []
      for (const root of roots) root.destroy()
      roots = []
    },
  }
}
