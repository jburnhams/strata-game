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
  ModelAsset,
  pbrMaterialDefinition,
  Script,
  type ScriptCallbacks,
} from '@ignifx/core'

// A 3D scene of plain coloured shapes and of models from Etch, where a shape can stand in for a model that is missing.
// Units are metres, y is up, and a turn of 0 faces away from the camera with 90 to the right.

export type BlockShape = 'box' | 'ball' | 'post' | 'cone'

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
  /** Draws plain shapes on this block if the model cannot be loaded, so a game never has a hole in it. */
  readonly instead: (on: Block) => void
}

export type Block = {
  readonly entity: Entity
  readonly place: (x: number, y: number, z: number) => void
  /** Faces it this way, then leans it forwards by `tilt` the way it faces. */
  readonly turn: (degrees: number, tilt?: number) => void
  readonly scale: (x: number, y: number, z: number) => void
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

const VIEW = 32 // degrees from the top of the picture to the bottom
const SLOPE = Math.PI / 4 // how far down the camera looks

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

export function openBlockScene(app: App, onFrame: (dt: number) => void): BlockScene {
  app.registerComponents([FrameDriver])
  const eye = app.world.createEntity('camera')
  eye.addComponent(Camera, { fov: VIEW, far: 200, clearColor: { r: 0.5, g: 0.78, b: 0.88, a: 1 } })
  let floor = [1, 1] as readonly [width: number, depth: number]
  let shape = 0
  const fit = () => {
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
  sun.transform.localPosition.set(-6, 12, -5)
  sun.transform.lookAt({ x: 0, y: 0, z: 0 })
  sun.addComponent(Light, { type: 'directional', intensity: 2.6 }).shadows.enabled = true
  app.world.createEntity('sky light').addComponent(Light, { type: 'hemispheric', intensity: 0.9 })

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
      const baseColor = { r: channel(colour, 1), g: channel(colour, 3), b: channel(colour, 5), a: 1 }
      found = createMaterialAsset(app, pbrMaterialDefinition({ name: colour, baseColor, metallic: 0, roughness: 0.8 }), [])
      paints.set(colour, found)
    }
    return found
  }

  let roots: Entity[] = []
  const wrap = (entity: Entity): Block => ({
    entity,
    place: (x, y, z) => entity.transform.localPosition.set(x, y, z),
    turn: (degrees, tilt = 0) => {
      // Not as Euler angles: the engine would turn a tilted block about its tilted upright.
      const [yaw, pitch] = [(degrees * Math.PI) / 360, (tilt * Math.PI) / 360]
      const [sy, cy, sx, cx] = [Math.sin(yaw), Math.cos(yaw), Math.sin(pitch), Math.cos(pitch)]
      entity.transform.localRotation.set(cy * sx, sy * cx, -sy * sx, cy * cx)
    },
    scale: (x, y, z) => entity.transform.localScale.set(x, y, z),
  })
  const make = (name: string, parent?: Block) => {
    const entity = app.world.createEntity(name, parent ? { parent: parent.entity } : {})
    if (!parent) roots.push(entity)
    return wrap(entity)
  }

  return {
    add: (shape, { colour, at = [0, 0, 0], size = [1, 1, 1], on }) => {
      const block = make(shape, on)
      block.place(...at)
      block.scale(...size)
      block.entity.addComponent(MeshRenderer, { mesh: meshes[shape], materials: [paint(colour)] })
      return block
    },
    model: (url, { scale = 1, at = [0, 0, 0], turn = 0, on, instead }) => {
      const block = make('model', on)
      block.place(...at)
      block.turn(turn)
      let loaded: Model | undefined
      // The asset service would look for a relative address in its own folder, not beside the page.
      app.assets.loadAsync<ModelAsset>(new URL(url, document.baseURI).href).then(
        model => {
          if (block.entity.isDestroyed) return // the level changed while it loaded
          const body = make('body', block)
          body.scale(scale, scale, scale)
          loaded = body.entity.addComponent(Model, { model, castShadows: true, receiveShadows: true })
        },
        () => {
          if (!block.entity.isDestroyed) instead(block)
        },
      )
      return {
        ...block,
        swing: (part, [x, y], degrees) => swing(loaded?.nodes.get(part), x, y, degrees),
      }
    },
    group: () => make('group'),
    frame: (width, depth) => {
      floor = [width, depth]
      shape = 0
      fit()
    },
    clear: () => {
      for (const root of roots) root.destroy()
      roots = []
    },
  }
}
