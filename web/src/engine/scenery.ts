import {
  type App,
  createMaterialAsset,
  type Entity,
  Light,
  MeshAsset,
  MeshRenderer,
  pbrMaterialDefinition,
  TextureAsset,
} from '@ignifx/core'
import { type Block, type BlockScene, srgb } from './block-scene'
import { lowSpec } from './quality'

// Shared scenery primitives used by both `openRoom` and `openWorldScene`: point/spot lamps, canvas-drawn boards,
// textured panels, and equirectangular sky domes. Keeping one helper prevents drift between Turn the Day and Market World.

type Place = readonly [x: number, y: number, z: number]

export type LampOptions = {
  readonly at: Place
  readonly colour: string
  readonly strength: number
  /** Metres to where its light ends. */
  readonly reach?: number
  /** Shines in a cone this wide, in degrees, towards a point, and casts shadows unless told not to. Without it the
   * light goes everywhere. */
  readonly cone?: { readonly degrees: number; readonly towards: Place; readonly shadows?: boolean }
}

export type Lamp = {
  readonly place: (x: number, y: number, z: number) => void
  readonly shine: (strength: number) => void
  readonly remove: () => void
}

export type Board = {
  readonly block: Block
  readonly redraw: () => void
}

export type SceneryHooks = {
  readonly onBoardRedraw?: () => void
  readonly onLampAdd?: (light: Light) => void
  readonly onLampRemove?: (light: Light) => void
}

export type Scenery = {
  readonly lamp: (options: LampOptions) => Lamp
  /** A flat picture in the scene, drawn as on a canvas, `pixels` wide and high. It faces the viewer. */
  readonly board: (
    size: readonly [number, number],
    pixels: readonly [number, number],
    draw: (on: CanvasRenderingContext2D) => void,
    on?: Block,
  ) => Board
  /** An inward-facing equirectangular sky sphere: `u = az / 2π` (0 = North -Z, 0.25 = East -X, 0.5 = South +Z, 0.75 = West +X), `v = 0.5 - alt / π` (0 = Zenith, 1 = Nadir). */
  readonly skyDome: (radius: number, pixels: readonly [number, number], draw: (on: CanvasRenderingContext2D) => void) => Board
  /** Attaches a flat RGBA pixel panel (top row first) onto `entity`. */
  readonly panel: (entity: Entity, size: readonly [number, number], width: number, height: number, pixels: Uint8Array) => TextureAsset
}

export function createScenery(app: App, scene: BlockScene, hooks: SceneryHooks = {}): Scenery {
  const plane = MeshAsset.plane(app, { width: 1, height: 1 })

  const panel = (entity: Entity, size: readonly [number, number], width: number, height: number, pixels: Uint8Array) => {
    const picture = TextureAsset.fromPixels(app, 'board', pixels, width, height, { srgb: true, filter: 'linear', wrap: 'clamp' })
    const material = createMaterialAsset(
      app,
      pbrMaterialDefinition({
        name: 'board',
        unlit: true,
        alphaMode: 'blend',
        doubleSided: true,
        textures: { baseColorTexture: picture.address },
      }),
      [picture],
    )
    entity.transform.localScale.set(size[0], -size[1], 1) // a picture counts from the top, and one on a shape from the bottom
    entity.addComponent(MeshRenderer, { mesh: plane, materials: [material], castShadows: false, receiveShadows: false })
    return picture.value
  }

  const canvasPixels = (width: number, height: number, draw: (on: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const pen = canvas.getContext('2d', { willReadFrequently: true })
    return () => {
      if (!pen) return new Uint8Array(width * height * 4) // where there is no canvas, as in tests
      pen.clearRect(0, 0, width, height)
      draw(pen)
      return new Uint8Array(pen.getImageData(0, 0, width, height).data.buffer)
    }
  }

  const buildSkySphere = (radius: number, rings = 24, segs = 40) => {
    const verts = (rings + 1) * (segs + 1)
    const positions = new Float32Array(verts * 3)
    const normals = new Float32Array(verts * 3)
    const uvs = new Float32Array(verts * 2)
    const indices = new Uint32Array(rings * segs * 6)
    let p = 0
    let uv = 0
    for (let r = 0; r <= rings; r += 1) {
      const v = r / rings
      const alt = (0.5 - v) * Math.PI
      const ca = Math.cos(alt)
      const sa = Math.sin(alt)
      for (let s = 0; s <= segs; s += 1) {
        const u = s / segs
        const az = u * Math.PI * 2
        const nx = -Math.sin(az) * ca
        const ny = sa
        const nz = -Math.cos(az) * ca
        positions[p] = nx * radius
        positions[p + 1] = ny * radius
        positions[p + 2] = nz * radius
        normals[p] = -nx
        normals[p + 1] = -ny
        normals[p + 2] = -nz
        uvs[uv] = u
        uvs[uv + 1] = v
        p += 3
        uv += 2
      }
    }
    const stride = segs + 1
    let idx = 0
    for (let r = 0; r < rings; r += 1) {
      for (let s = 0; s < segs; s += 1) {
        const a = r * stride + s
        const b = a + stride
        indices[idx++] = a
        indices[idx++] = b
        indices[idx++] = a + 1
        indices[idx++] = a + 1
        indices[idx++] = b
        indices[idx++] = b + 1
      }
    }
    return MeshAsset.fromData(app, 'sky-dome', { positions, normals, uvs, indices })
  }

  return {
    lamp: ({ at, colour, strength, reach = 8, cone }) => {
      const entity = app.world.createEntity('lamp')
      entity.transform.localPosition.set(...at)
      const light = entity.addComponent(Light, { type: cone ? 'spot' : 'point', color: srgb(colour), intensity: strength, range: reach })
      if (cone) {
        entity.transform.lookAt({ x: cone.towards[0], y: cone.towards[1], z: cone.towards[2] })
        light.spotAngle = cone.degrees
        light.shadows.enabled = cone.shadows !== false && !lowSpec()
      }
      hooks.onLampAdd?.(light)
      return {
        place: (x, y, z) => entity.transform.localPosition.set(x, y, z),
        shine: value => {
          light.intensity = value
        },
        remove: () => {
          hooks.onLampRemove?.(light)
          entity.destroy()
        },
      }
    },
    board: (size, [width, height], draw, on) => {
      const block = scene.group(on)
      const pixels = canvasPixels(width, height, draw)
      const picture = panel(block.entity, size, width, height, pixels())
      const redraw = () => {
        picture.update(pixels())
        hooks.onBoardRedraw?.() // what is written on it is new, and it may hang far off
      }
      return { block, redraw }
    },
    skyDome: (radius, [width, height], draw) => {
      const block = scene.group()
      const pixels = canvasPixels(width, height, draw)
      const picture = TextureAsset.fromPixels(app, 'sky', pixels(), width, height, { srgb: true, filter: 'linear', wrap: 'clamp' })
      const material = createMaterialAsset(
        app,
        pbrMaterialDefinition({
          name: 'sky',
          unlit: true,
          doubleSided: true,
          textures: { baseColorTexture: picture.address },
        }),
        [picture],
      )
      block.entity.addComponent(MeshRenderer, {
        mesh: buildSkySphere(radius),
        materials: [material],
        castShadows: false,
        receiveShadows: false,
      })
      return { block, redraw: () => picture.value.update(pixels()) }
    },
    panel,
  }
}
