import { type Mesh, setSubtreeVisible } from '@babylonjs/lite'
import { type App, Camera, type RenderTexture, type TextureAsset } from '@ignifx/core'
import { bent, graded } from './blur'
import type { BlockScene } from './block-scene'
import { createScenery, type Scenery } from './scenery'

// Depth of field for any block scene: what is beyond a distance from the camera is shown out of focus, so that what is near,
// which is what a player can touch, stands out. A game calls `tick` each step while its camera is still, and `clear` when the
// camera moves.

type Place = readonly [x: number, y: number, z: number]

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

export type Backdrop = {
  /** Once a step while the camera is at rest, after `dt` seconds: what is more than `sharpTo` metres away goes out of focus.
   * With no `sharpTo` nothing is done. */
  readonly tick: (dt: number, sharpTo: number | undefined) => void
  /** Something far off looks different, so it is photographed again. Things that come and go are seen without being told of. */
  readonly changed: () => void
  /** All is sharp again, and as far as `furthest` is drawn. To be called as the camera sets off. */
  readonly clear: () => void
  /** A pane of thick glass, `wide` and `tall`, the middle of its foot at `at`, facing the viewer. What is out of focus behind it
   * is bent as seen through it. Calling what comes back takes it away. */
  readonly pane: (at: Place, wide: number, tall: number) => () => void
}

export type BackdropOptions = {
  /** How far the camera sees when nothing hangs before it. As far as it does when this is made, unless said. */
  readonly furthest?: number
  /** The `panel` of the scenery the game already has, to hang the photograph with. It makes its own unless given. */
  readonly panel?: Scenery['panel']
  /** Whether something is on the move that a photograph would leave behind. */
  readonly stirring?: () => boolean
  /** How brightly the lamps shine, all together, so that a change of light is seen. */
  readonly brightness?: () => number
}

export function createBackdrop(app: App, scene: BlockScene, options: BackdropOptions = {}): Backdrop {
  const eye = scene.camera
  const camera = eye.getComponent(Camera)!
  const furthest = options.furthest ?? camera.far
  const panel = options.panel ?? createScenery(app, scene).panel
  let clock = 0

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
  app.world.onEntityCreated.connect(changed) // such as a model that has loaded
  app.world.onEntityDestroyed.connect(changed)
  const stirred = () => {
    if (options.stirring?.()) return true
    const brightest = options.brightness?.() ?? 0
    return Math.abs(brightest - lit) > lit * 0.02 // a lamp that only flickers does not count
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
  function changed() {
    wanted = 2
    show()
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
  const photograph = async (canvas: { readonly width: number; readonly height: number }, fov: number, far: number, look: number) => {
    // The film is always the same size, so on a wider picture the lens takes in more above and below to reach the sides.
    const shape = Math.max(1, (canvas.width * PHOTO.tall) / (canvas.height * PHOTO.wide))
    const half = Math.tan((fov * Math.PI) / 360) * shape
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
    else shown = panel(hang, size, PHOTO.wide, PHOTO.tall, pixels)
    hang.transform.localScale.set(size[0], -size[1], 1)
    hang.transform.localPosition.set(0, 0, far) // a place given when it is made would be one in the room
    if (photos < PHOTO.over) return
    camera.far = far + 0.01 // nothing shows through it now
    if (wanted === 0) hide(far)
  }
  const tick = (dt: number, sharpTo: number | undefined) => {
    clock += dt
    const canvas = app.renderer.surface
    if (!canvas || sharpTo === undefined || photographing || spoilt === PHOTO.tries) return
    if (stirred() || canvas.width / canvas.height !== shapeThen) changed()
    if (clock - photographed < PHOTO.again || (photos >= PHOTO.over && wanted === 0)) return
    photographing = true
    photographed = clock
    wanted = Math.max(0, wanted - 1)
    lit = options.brightness?.() ?? 0
    shapeThen = canvas.width / canvas.height
    photograph(canvas, camera.fov, sharpTo, looks)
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
    tick,
    changed,
    clear: () => {
      looks += 1
      photos = 0
      photographed = Number.NEGATIVE_INFINITY
      putAway()
      camera.far = furthest
      show()
    },
    pane: (at, wide, tall) => {
      const pane = { at, wide, tall }
      panes.add(pane)
      changed()
      return () => {
        panes.delete(pane)
        changed()
      }
    },
  }
}
