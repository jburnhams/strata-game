import { type Mesh, setSubtreeVisible } from '@babylonjs/lite'
import {
  type App,
  Camera,
  createRay,
  customEffect,
  LayerMask,
  type Light,
  PostProcessStack,
  type RenderTexture,
  Script,
  type ScriptCallbacks,
  SHADER_ASSET_TYPE,
  type ShaderAsset,
  type TextureAsset,
} from '@ignifx/core'
import { BoxCollider, CylinderCollider, Rigidbody, SphereCollider } from '@ignifx/physics'
import { bent, graded } from './blur'
import { type Block, type BlockScene, openBlockScene } from './block-scene'
import duskUrl from './dusk.post.wgsl?url&no-inline'
import icingUrl from './icing.post.wgsl?url&no-inline'
import luminousUrl from './luminous.post.wgsl?url&no-inline'
import paintUrl from './paint.post.wgsl?url&no-inline'
import { rendering } from './quality'
import { type Board, createScenery, type Lamp, type LampOptions } from './scenery'

export type { Board, Lamp, LampOptions }

// A room to look into, for games that happen in one place: lamps, things that fall over, a camera that moves between
// views, and the whole picture painted. It is a block scene with physics in it, so anything a block scene can draw can be
// made loose. Metres, y up; the viewer looks along z.

type Place = readonly [x: number, y: number, z: number]

export type View = {
  readonly from: Place
  readonly at: Place
  readonly fov: number
  /** Whatever is more than this many metres away is out of focus once the camera has come to rest there. */
  readonly sharpTo?: number
}

export type LooseOptions = {
  readonly at: Place
  readonly turn?: number
  /** What it is to bump into: a box, an upright cylinder or a ball, standing on `at`. */
  readonly shape: 'box' | 'post' | 'ball'
  readonly size: Place
  readonly mass: number
  /** 0 for a dead thump, 1 for a perfect ball. */
  readonly bounce?: number
  readonly grip?: number
  /** Told when it hits something, with how fast in metres a second. */
  readonly onLand?: (speed: number) => void
}

export type Loose = {
  /** Draw it on this. */
  readonly block: Block
  readonly where: () => Place
  readonly speed: () => number
  /** Adds to how fast it goes, in metres a second, and how fast it spins, in turns of a radian a second. */
  readonly push: (by: Place, spin?: Place) => void
  /** Puts it back as it was made. */
  readonly tidy: () => void
}

export type Room = BlockScene & {
  /** Looks from here, at once or over some seconds. */
  readonly look: (view: View, seconds?: number) => void
  /** Shakes the picture by this many metres, dying away. */
  readonly shake: (metres: number) => void
  /** Tips the picture this many degrees, until told otherwise. */
  readonly sway: (degrees: number) => void
  /** How fast time goes for everything in it, 1 for as usual. */
  readonly pace: (share: number) => void
  /** The picture's width over its height. */
  readonly shape: () => number
  readonly lamp: (options: LampOptions) => Lamp
  readonly loose: (options: LooseOptions) => Loose
  /** Something that loose things stop at. It is not drawn. One that is `clear` can be reached through to what is behind. */
  readonly solid: (at: Place, size: Place, clear?: boolean) => void
  readonly gravity: (metresPerSecondSquared: number) => void
  /** A flat picture in the room, drawn as on a canvas, `pixels` wide and high. It faces the viewer. */
  readonly board: (
    size: readonly [number, number],
    pixels: readonly [number, number],
    draw: (on: CanvasRenderingContext2D) => void,
    on?: Block,
  ) => Board
  /** An inward-facing equirectangular sky sphere: `u = az / 2π` (0 = North -Z, 0.25 = East -X, 0.5 = South +Z, 0.75 = West +X), `v = 0.5 - alt / π` (0 = Zenith, 1 = Nadir). */
  readonly skyDome: (radius: number, pixels: readonly [number, number], draw: (on: CanvasRenderingContext2D) => void) => Board
  /** A pane of thick glass, `wide` and `tall`, the middle of its foot at `at`, facing the viewer. What is out of focus behind it
   * is bent as seen through it. Calling what comes back takes it away. */
  readonly pane: (at: Place, wide: number, tall: number) => () => void
  /** The loose thing seen at a point of the picture, given in shares of its width and height. */
  readonly under: (left: number, top: number) => Loose | null
  /** The line into the room from a point of the picture, given the same way. */
  readonly sight: (left: number, top: number) => { readonly from: Place; readonly way: Place } | null
  /** Tells the finish about the light, so a luminous one can glow round the sun and warm a sunset. */
  readonly finishLight: (light: FinishLight) => void
}

export type RoomOptions = {
  readonly view: View
  /** The colour of what is not lit by any lamp. */
  readonly dusk?: string
  readonly duskStrength?: number
  /** How the whole picture is finished, so that each game has a look of its own. Painted unless said. */
  readonly finish?: Finish
  /** A light through the window: from where, and what colour. */
  readonly moon?: { readonly from: Place; readonly colour: string; readonly strength: number }
}

class Landing extends Script.define({}) implements ScriptCallbacks {
  static typeId = 'strata/Landing'
  onLand!: (speed: number) => void
  body!: Rigidbody
  // Havok tells of a hit once it has stopped things, so how hard it was is what the hit took away. A hit is told of once
  // for every corner that touched.
  private before: readonly [x: number, y: number, z: number] = [0, 0, 0]
  private told = true

  fixedUpdate(): void {
    const { x, y, z } = this.body.linearVelocity
    this.before = [x, y, z]
    this.told = false
  }

  onCollisionEnter(): void {
    if (this.told) return
    this.told = true
    const { x, y, z } = this.body.linearVelocity
    this.onLand(Math.hypot(x - this.before[0], y - this.before[1], z - this.before[2]))
  }
}

/** The finishes a room can be given: each game's own look over the same models. */
export const FINISHES = ['painted', 'icing', 'luminous', 'dusk'] as const
export type Finish = (typeof FINISHES)[number]

const FINISH_URL: Record<Finish, string> = { painted: paintUrl, icing: icingUrl, luminous: luminousUrl, dusk: duskUrl }

/** How much glow each finish wants round what is bright: a luminous picture blooms, a painted one barely. */
const FINISH_GLOW: Record<Finish, { readonly threshold: number; readonly weight: number; readonly kernel?: number }> = {
  painted: { threshold: 0.72, weight: 0.3 },
  icing: { threshold: 0.72, weight: 0.3 },
  luminous: { threshold: 0.7, weight: 0.36, kernel: 88 },
  dusk: { threshold: 0.78, weight: 0.45, kernel: 64 }, // the lamps have a halo
}

/** The light a finish is told of: where the sun is, how golden the hour, how dark the night. Finishes that do not care ignore it. */
export type FinishLight = {
  /** A unit vector towards the sun (or moon) in the world, or null when there is none worth drawing. */
  readonly towards: Place | null
  /** 0 at noon, 1 at a sunset. */
  readonly warmth: number
  /** 0 in daylight, 1 deep in the night. */
  readonly night: number
}

/** What the canvas has to be opened with, since it cannot be changed after. */
export const ROOM_FEATURES = { shadows: true, postProcessing: true }

/** How a room is drawn on this device. One at dusk keeps every dot, so it is drawn finer. */
export const roomRendering = (room: Pick<RoomOptions, 'finish'>) => rendering(ROOM_FEATURES, room.finish === 'dusk')

/** Which of the engine's layers holds what is there to stop things but not a finger. */
const CLEAR = 1
const REACHED = LayerMask.everything().without(CLEAR)

/** A photo of what is out of focus is this many pixels wide and tall. It comes in over as many photos, this many seconds apart,
 * and more are taken only while something is changing. A device that has failed at as many tries is left with a sharp picture. */
const PHOTO = { wide: 480, tall: 270, again: 0.12, over: 4, tries: 5 }

/** Each photo is taken this many metres further back than where things stop being sharp, and what lies between it and the next is
 * blurred this far, in pixels of the photo: barely at first, and more the further off, as through a lens. */
const BANDS = [
  { behind: 0, blur: 0 },
  { behind: 0.5, blur: 1 },
  { behind: 1.4, blur: 2 },
] as const

/** How far the camera sees when nothing is in the way, and how fast a thing has to go to spoil a photo. */
const FURTHEST = 200
const STIRRING = 0.05

const ease = (t: number) => t * t * (3 - 2 * t)
const mix = (a: Place, b: Place, t: number): Place => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

export function openRoom(app: App, onFrame: (dt: number) => void, options: RoomOptions): Room {
  app.registerComponents([Landing])
  let gravity: number | null = null
  const late: (() => void)[] = []
  let [from, to, taken, over] = [options.view, options.view, 1, 1]
  let shaking = 0
  let tipped = 0
  // Someone who has asked their device for less movement gets a picture that keeps still. Things in it still fall.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let level = true
  let clock = 0

  const scene = openBlockScene(
    app,
    dt => {
      if (gravity !== null) {
        app.physics.gravity = { x: 0, y: gravity, z: 0 } // the world to pull on is only there once the engine has started
        gravity = null
      }
      for (const push of late.splice(0)) push()
      try {
        onFrame(dt)
      } finally {
        moveCamera(dt) // the camera still gets where it was going, however the game's step went
      }
    },
    {
      sky: '#0b0a12',
      camera: { position: options.view.from, lookAt: options.view.at, fov: options.view.fov },
      sunAt: options.moon?.from,
      sunIntensity: options.moon?.strength,
      sunColour: options.moon?.colour,
      skyIntensity: options.duskStrength,
      skyColour: options.dusk,
    },
  )
  const eye = scene.camera
  const camera = eye.getComponent(Camera)!
  const moveCamera = (dt: number) => {
    clock += dt
    if (taken >= over) defocus()
    if (taken < over || shaking !== 0 || tipped !== 0 || !level) {
      level = tipped === 0
      taken = Math.min(over, taken + dt)
      shaking = shaking > 0.001 ? shaking * Math.exp(-6 * dt) : 0
      const t = ease(taken / over)
      const [x, y, z] = mix(from.from, to.from, t)
      const [ax, ay, az] = mix(from.at, to.at, t)
      const [dx, dy] = [Math.sin(clock * 71) * shaking, Math.sin(clock * 53 + 1) * shaking]
      eye.transform.localPosition.set(x + dx, y + dy, z)
      eye.transform.lookAt({ x: ax + dx, y: ay + dy, z: az })
      if (!level) {
        const { x: rx, y: ry, z: rz, w } = eye.transform.localRotation
        const [s, c] = [Math.sin((tipped * Math.PI) / 360), Math.cos((tipped * Math.PI) / 360)]
        eye.transform.localRotation.set(rx * c + ry * s, ry * c - rx * s, rz * c + w * s, w * c - rz * s) // about the way it looks
      }
      camera.fov = from.fov + (to.fov - from.fov) * t
    }
    tellFinish()
  }

  // The paint goes on when its shader has loaded. Without it the room is only less pretty.
  const finish: Finish = options.finish ?? 'painted'
  let stack: PostProcessStack | null = null
  let light: FinishLight = { towards: null, warmth: 0, night: 0 }
  let told = ''
  const tellFinish = () => {
    if (!stack || finish !== 'luminous') return
    const [sunX, sunY, sunSeen] = onScreen(light.towards)
    const values = { sunX, sunY, sunSeen, warmth: light.warmth, night: light.night }
    const key = Object.values(values)
      .map(v => v.toFixed(3))
      .join()
    if (key === told) return // the same as last frame: nothing to send
    told = key
    stack.custom[0]!.values = values
  }
  /** Where a direction in the world falls on the picture, in shares of its width and height, and how plainly it is seen there. */
  const onScreen = (towards: Place | null): [x: number, y: number, seen: number] => {
    if (!towards) return [0.5, -1, 0]
    const f = eye.transform.forward
    const r = eye.transform.right
    const u = eye.transform.up
    const [dx, dy, dz] = towards
    const ahead = dx * f.x + dy * f.y + dz * f.z
    if (ahead <= 0.02) return [0.5, -1, 0]
    const half = Math.tan((camera.fov * Math.PI) / 360)
    const aspect = app.renderer.surface ? app.renderer.surface.width / app.renderer.surface.height : 16 / 9
    const x = 0.5 + (dx * r.x + dy * r.y + dz * r.z) / ahead / (2 * half * aspect)
    const y = 0.5 - (dx * u.x + dy * u.y + dz * u.z) / ahead / (2 * half)
    // Seen fully when on the picture, fading out over a picture's width beyond its edge.
    const out = Math.max(0, Math.abs(x - 0.5) - 0.5, Math.abs(y - 0.5) - 0.5)
    return [x, y, Math.max(0, 1 - out * 1.5) * Math.min(1, ahead * 4)]
  }
  app.assets.loadAsync<ShaderAsset>(new URL(FINISH_URL[finish], document.baseURI).href, { type: SHADER_ASSET_TYPE }).then(
    shader => {
      if (eye.isDestroyed) return
      stack = eye.addComponent(PostProcessStack, { custom: [customEffect({ shader, values: {}, order: 5 })] })
      const glow = FINISH_GLOW[finish]
      stack.bloom.enabled = true
      stack.bloom.threshold = glow.threshold
      stack.bloom.weight = glow.weight
      if (glow.kernel) stack.bloom.kernel = glow.kernel
      told = ''
    },
    () => undefined,
  )

  const loose = new Map<object | undefined, Loose>()
  const ray = createRay()
  const lamps = new Set<Light>()
  const arrived = (): void => {
    wanted = 2
    show()
  }
  const scenery = createScenery(app, scene, {
    onBoardRedraw: arrived,
    onLampAdd: light => lamps.add(light),
    onLampRemove: light => lamps.delete(light),
  })

  // What is far off is photographed through a camera that sees nothing near, blurred, and hung behind what is near. So the edges
  // of what is near stay crisp, which blurring the finished picture cannot do, and it is the same on any device. While it hangs
  // there the camera sees no further, so all that is behind it costs nothing until something there moves or the light changes. There is one
  // camera and one film for as long as the room is there, as the engine draws everything anew when things come and go, and one
  // made or thrown away in the middle of that spoils the frame.
  const second = app.world.createEntity('second eye', { parent: eye })
  const lenses = BANDS.map((_, n) =>
    (n === 0 ? second : app.world.createEntity(`further eye ${n}`, { parent: eye })).addComponent(Camera, { priority: -1 }),
  )
  const panes = new Set<{ readonly at: Place; readonly wide: number; readonly tall: number }>()
  const hang = app.world.createEntity('backdrop', { parent: second })
  const putAway = () => hang.transform.localPosition.set(0, 0, -1) // behind the camera, as to hide it would be a coming and going
  let films: RenderTexture[] = []
  let shown: TextureAsset | null = null
  let looks = 0 // how many views there have been, to know a photo of one that is gone
  let photos = 0 // how many there are of this one
  let spoilt = 0 // and how many have come to nothing, one after another
  let photographing = false
  let photographed = Number.NEGATIVE_INFINITY
  let wanted = 0 // more photos, as something has changed. A thing that has only just come may miss the first
  let shapeThen = 0 // of the picture, for it
  let lit = 0 // how brightly the lamps shone for it
  app.world.onEntityCreated.connect(arrived) // such as a model that has loaded
  app.world.onEntityDestroyed.connect(arrived)
  const brightness = () => [...lamps].reduce((sum, { intensity }) => sum + intensity, 0)
  const stirring = () => {
    for (const [thing, { speed }] of loose) if (!(thing as { isDestroyed: boolean }).isDestroyed && speed() > STIRRING) return true
    return Math.abs(brightness() - lit) > lit * 0.02 // a lamp that only flickers does not count
  }
  // While nothing stirs behind the photograph, all that is wholly behind it is taken out of the picture, and out of the shadows,
  // which would draw it again for each lamp. The lamps are in front, so none of those shadows fall on what is near.
  const hidden = new Set<Mesh>()
  const hide = (far: number) => {
    const { x, y, z } = eye.transform.position
    const { x: fx, y: fy, z: fz } = eye.transform.forward
    for (const mesh of app.lite.scene.meshes) {
      const { boundMin: low, boundMax: high, worldMatrix: m } = mesh
      if (!low || !high || mesh.skeleton || mesh.visible === false) continue // a body's bones may take it anywhere
      // How far off the nearest corner of the box round it is, along the way the camera looks.
      let near = -(x * fx + y * fy + z * fz) + m[12]! * fx + m[13]! * fy + m[14]! * fz
      for (const side of [0, 1, 2] as const) {
        const along = m[side * 4]! * fx + m[side * 4 + 1]! * fy + m[side * 4 + 2]! * fz
        near += Math.min(along * low[side], along * high[side])
      }
      if (near <= far + 0.02) continue // the photograph itself is at just that distance
      setSubtreeVisible(mesh, false)
      hidden.add(mesh)
    }
  }
  const show = () => {
    for (const mesh of hidden) setSubtreeVisible(mesh, true)
    hidden.clear()
  }
  /** Where a pane falls on the photo, in its pixels. `half` is the tangent of half the angle the photo takes in from top to bottom. */
  const inPhoto = ({ at: [x, y, z], wide, tall }: { at: Place; wide: number; tall: number }, half: number) => {
    const { position: from, forward: f, right: r, up: u } = eye.transform
    const on = (px: number, py: number): [number, number] => {
      const [dx, dy, dz] = [px - from.x, py - from.y, z - from.z]
      const away = 2 * half * (dx * f.x + dy * f.y + dz * f.z)
      return [
        (0.5 + (dx * r.x + dy * r.y + dz * r.z) / away / (PHOTO.wide / PHOTO.tall)) * PHOTO.wide,
        (0.5 - (dx * u.x + dy * u.y + dz * u.z) / away) * PHOTO.tall,
      ]
    }
    const [a, b] = [on(x - wide / 2, y + tall), on(x + wide / 2, y)]
    return [Math.min(a[0], b[0]), a[1], Math.max(a[0], b[0]), b[1]] as const
  }
  const photograph = async (canvas: { readonly width: number; readonly height: number }, far: number, look: number) => {
    // The film is always the same size, so on a wider picture the lens takes in more above and below to reach the sides.
    const shape = Math.max(1, (canvas.width * PHOTO.tall) / (canvas.height * PHOTO.wide))
    const half = Math.tan((to.fov * Math.PI) / 360) * shape
    while (films.length < lenses.length) films.push(app.renderer.createRenderTexture(PHOTO.wide, PHOTO.tall))
    // All are asked for at once, so that they are of one moment: a thing that moved between them would be taken for depth.
    const shots = lenses.map((lens, n) => {
      lens.fov = (Math.atan(half) * 360) / Math.PI
      lens.near = far + 0.02 + BANDS[n]!.behind
      return app.renderer.renderToTexture(lens, films[n]!)
    })
    // All are waited for even when one fails, as the films are thrown away then, and none may still be being drawn on.
    for (const shot of await Promise.allSettled(shots)) if (shot.status === 'rejected') throw shot.reason
    const layers = (await Promise.all(films.map(film => film.readPixels()))).map(({ data }) => data)
    if (layers[0]![3] === 0) throw new Error('Nothing was drawn on the film.')
    spoilt = 0
    if (look !== looks) return
    photos += 1
    const radii = BANDS.map(({ blur }) => blur)
    const pixels = graded(layers, PHOTO.wide, PHOTO.tall, radii, Math.min(1, photos / PHOTO.over))
    for (const pane of panes) bent(pixels, PHOTO.wide, PHOTO.tall, inPhoto(pane, half))
    const tall = 2 * far * half
    const size = [(tall * PHOTO.wide) / PHOTO.tall, tall] as const
    if (shown) shown.update(pixels)
    else shown = scenery.panel(hang, size, PHOTO.wide, PHOTO.tall, pixels)
    hang.transform.localScale.set(size[0], -size[1], 1)
    hang.transform.localPosition.set(0, 0, far) // a place given when it is made would be one in the room
    if (photos < PHOTO.over) return
    camera.far = far + 0.01 // nothing shows through it now
    if (wanted === 0) hide(far)
  }
  const defocus = () => {
    const canvas = app.renderer.surface
    if (!canvas || to.sharpTo === undefined || photographing || spoilt === PHOTO.tries) return
    if (stirring() || canvas.width / canvas.height !== shapeThen) arrived()
    if (clock - photographed < PHOTO.again || (photos >= PHOTO.over && wanted === 0)) return
    photographing = true
    photographed = clock
    wanted = Math.max(0, wanted - 1)
    lit = brightness()
    shapeThen = canvas.width / canvas.height
    photograph(canvas, to.sharpTo, looks)
      .catch(() => {
        // This device cannot, or the film was made at a bad moment and spoils the whole frame: another is tried next time.
        spoilt += 1
        for (const film of films) film.dispose()
        films = []
      })
      .finally(() => {
        photographing = false
      })
  }

  return {
    ...scene,
    look: (view, over_ = 0) => {
      const seconds = calm ? 0 : over_ // it cuts and does not slide
      looks += 1
      photos = 0
      photographed = Number.NEGATIVE_INFINITY
      putAway()
      camera.far = FURTHEST
      show()
      from =
        taken >= over
          ? to
          : { from: mix(from.from, to.from, ease(taken / over)), at: mix(from.at, to.at, ease(taken / over)), fov: camera.fov }
      to = view
      over = Math.max(seconds, 0.001)
      taken = seconds > 0 ? 0 : over
      if (seconds === 0) {
        eye.transform.localPosition.set(...view.from)
        eye.transform.lookAt({ x: view.at[0], y: view.at[1], z: view.at[2] })
        camera.fov = view.fov
      }
    },
    pace: share => {
      app.time.timeScale = share
    },
    shape: () => {
      const canvas = app.renderer.surface
      return canvas ? canvas.width / canvas.height : 16 / 9
    },
    sway: degrees => {
      tipped = calm ? 0 : degrees
    },
    shake: metres => {
      if (calm) return
      shaking = Math.max(shaking, metres)
    },
    lamp: scenery.lamp,
    loose: ({ at, turn = 0, shape, size, mass, bounce = 0.2, grip = 0.6, onLand }) => {
      const block = scene.group()
      block.place(...at)
      block.turn(turn)
      const { entity } = block
      const inlineMaterial = { friction: grip, staticFriction: grip, restitution: bounce }
      const center = { x: 0, y: size[1] / 2, z: 0 }
      if (shape === 'ball') entity.addComponent(SphereCollider, { radius: size[1] / 2, center, inlineMaterial })
      else if (shape === 'post') entity.addComponent(CylinderCollider, { radius: size[0] / 2, height: size[1], center, inlineMaterial })
      else entity.addComponent(BoxCollider, { size: { x: size[0], y: size[1], z: size[2] }, center, inlineMaterial })
      const body = entity.addComponent(Rigidbody, { mass, collisionEvents: onLand ? 'auto' : undefined })
      if (onLand) Object.assign(entity.addComponent(Landing), { onLand, body })
      const home = { x: at[0], y: at[1], z: at[2] }
      const { x: fx, y: fy, z: fz, w: fw } = entity.transform.localRotation // it is not a plain object, so `...` copies nothing
      const facing = { x: fx, y: fy, z: fz, w: fw }
      const made: Loose = {
        block,
        where: () => [entity.transform.position.x, entity.transform.position.y, entity.transform.position.z],
        speed: () => {
          const v = body.linearVelocity
          return Math.hypot(v.x, v.y, v.z)
        },
        push: ([x, y, z], spin = [0, 0, 0]) => {
          if (!body.lite.body) {
            late.push(() => block.entity.isDestroyed || made.push([x, y, z], spin)) // it only becomes solid at the next step
            return
          }
          const [v, w] = [body.linearVelocity, body.angularVelocity]
          body.linearVelocity = { x: v.x + x, y: v.y + y, z: v.z + z }
          body.angularVelocity = { x: w.x + spin[0], y: w.y + spin[1], z: w.z + spin[2] }
        },
        tidy: () => {
          body.teleport(home, facing)
          body.linearVelocity = { x: 0, y: 0, z: 0 }
          body.angularVelocity = { x: 0, y: 0, z: 0 }
        },
      }
      for (const [old, { block: it }] of loose) if (it.entity.isDestroyed) loose.delete(old) // an echo tumbles out and is mopped up, many times over
      loose.set(entity, made)
      return made
    },
    solid: (at, size, clear = false) => {
      const entity = app.world.createEntity('solid')
      if (clear) entity.layer = CLEAR
      entity.transform.localPosition.set(...at)
      entity.addComponent(BoxCollider, { size: { x: size[0], y: size[1], z: size[2] } })
    },
    gravity: value => {
      gravity = value
    },
    board: scenery.board,
    skyDome: scenery.skyDome,
    finishLight: next => {
      light = next
    },
    pane: (at, wide, tall) => {
      const pane = { at, wide, tall }
      panes.add(pane)
      arrived()
      return () => {
        panes.delete(pane)
        arrived()
      }
    },
    sight: (left, top) => {
      const canvas = app.renderer.surface
      if (!canvas || !camera.screenToRay(left * canvas.width, top * canvas.height, ray)) return null
      const { origin: o, direction: d } = ray
      return { from: [o.x, o.y, o.z], way: [d.x, d.y, d.z] }
    },
    under: (left, top) => {
      const canvas = app.renderer.surface
      if (!canvas || !camera.screenToRay(left * canvas.width, top * canvas.height, ray)) return null
      return loose.get(app.physics.raycast(ray.origin, ray.direction, 30, { layerMask: REACHED })?.entity) ?? null
    },
  }
}
