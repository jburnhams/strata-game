import { type App, Camera, createRay, Vec3 } from '@ignifx/core'
import { type BlockScene, openBlockScene } from './block-scene'
import type { Vec3Tuple } from './frames'
import { type Board, createScenery, type Lamp, type LampOptions } from './scenery'

// Reusable world-explorer 3D scene built on `openBlockScene` + shared `createScenery` primitives:
// smooth camera glides, equirectangular sky dome & lamps (shared with Turn the Day), and deterministic ray-AABB picking.

export type WorldPickTarget = {
  readonly id: string
  readonly kind: 'building' | 'furniture' | 'item' | 'door'
  readonly center: Vec3Tuple
  readonly size: Vec3Tuple
}

export type WorldPickHit =
  | { readonly kind: 'target'; readonly target: WorldPickTarget; readonly distance: number; readonly point: Vec3Tuple }
  | { readonly kind: 'ground'; readonly point: Vec3Tuple }

export type WorldSceneOptions = {
  readonly initialFrom: Vec3Tuple
  readonly initialAt: Vec3Tuple
  readonly fov?: number
  readonly sky?: string
}

export type WorldScene = Omit<BlockScene, 'setCamera'> & {
  readonly setCamera: (from: Vec3Tuple, at: Vec3Tuple, fov?: number, smoothSeconds?: number) => void
  readonly cameraEye: () => Vec3Tuple
  readonly lamp: (options: LampOptions) => Lamp
  readonly board: (
    size: readonly [number, number],
    pixels: readonly [number, number],
    draw: (on: CanvasRenderingContext2D) => void,
  ) => Board
  readonly skyDome: (radius: number, pixels: readonly [number, number], draw: (on: CanvasRenderingContext2D) => void) => Board
  readonly registerPickTarget: (target: WorldPickTarget) => void
  readonly clearPickTargets: () => void
  readonly pickAt: (normX: number, normY: number) => WorldPickHit | null
  readonly dispose: () => void
}

const ease = (t: number) => t * t * (3 - 2 * t)
const mix = (a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/** Ray-AABB intersection returning entry distance `>= 0`, or `null` on miss. */
export function intersectRayAabb(origin: Vec3Tuple, dir: Vec3Tuple, center: Vec3Tuple, size: Vec3Tuple): number | null {
  let tMin = 0
  let tMax = Number.POSITIVE_INFINITY
  for (let axis = 0; axis < 3; axis++) {
    const o = origin[axis]!
    const d = dir[axis]!
    const half = size[axis]! * 0.5
    const lo = center[axis]! - half
    const hi = center[axis]! + half
    if (Math.abs(d) < 1e-8) {
      if (o < lo || o > hi) return null
      continue
    }
    const t1 = (lo - o) / d
    const t2 = (hi - o) / d
    tMin = Math.max(tMin, Math.min(t1, t2))
    tMax = Math.min(tMax, Math.max(t1, t2))
    if (tMin > tMax) return null
  }
  return tMin
}

/** Intersect a ray with horizontal ground plane `y = planeY`; returns hit point or `null`. */
export function intersectRayGround(origin: Vec3Tuple, dir: Vec3Tuple, planeY = 0): Vec3Tuple | null {
  if (Math.abs(dir[1]) < 1e-6) return null
  const t = (planeY - origin[1]) / dir[1]
  if (t < 0) return null
  return [origin[0] + dir[0] * t, planeY, origin[2] + dir[2] * t]
}

export function openWorldScene(app: App, onFrame: (dt: number) => void, options: WorldSceneOptions): WorldScene {
  const initialFov = options.fov ?? 45
  let startFrom: Vec3Tuple = options.initialFrom
  let startAt: Vec3Tuple = options.initialAt
  let startFov = initialFov
  let curAt: Vec3Tuple = options.initialAt
  let targetFrom: Vec3Tuple = options.initialFrom
  let targetAt: Vec3Tuple = options.initialAt
  let targetFov = initialFov
  let elapsed = 1
  let duration = 1
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  const scene = openBlockScene(
    app,
    dt => {
      if (elapsed < duration) {
        elapsed = Math.min(duration, elapsed + dt)
        const t = ease(elapsed / duration)
        const curFrom = mix(startFrom, targetFrom, t)
        curAt = mix(startAt, targetAt, t)
        const curFov = startFov + (targetFov - startFov) * t
        applyCamera(curFrom, curAt, curFov)
      }
      onFrame(dt)
    },
    {
      sky: options.sky ?? '#79b8e6',
      camera: { position: options.initialFrom, lookAt: options.initialAt, fov: initialFov },
    },
  )

  const scenery = createScenery(app, scene)
  const eye = scene.camera
  const camera = eye.getComponent(Camera)!
  const pickTargets: WorldPickTarget[] = []
  const ray = createRay()
  const vec = new Vec3()

  const applyCamera = (from: Vec3Tuple, at: Vec3Tuple, fov: number) => {
    eye.transform.localPosition.set(...from)
    eye.transform.lookAt({ x: at[0], y: at[1], z: at[2] })
    camera.fov = fov
  }

  return {
    ...scene,
    setCamera: (from, at, fov = targetFov, smoothSeconds = 0) => {
      const glide = calm ? 0 : smoothSeconds
      startFrom = [eye.transform.localPosition.x, eye.transform.localPosition.y, eye.transform.localPosition.z]
      startAt = curAt
      startFov = camera.fov
      targetFrom = from
      targetAt = at
      targetFov = fov
      duration = Math.max(glide, 0.001)
      elapsed = glide > 0 ? 0 : duration
      if (glide === 0) {
        curAt = at
        applyCamera(from, at, fov)
      }
    },
    cameraEye: () => [eye.transform.localPosition.x, eye.transform.localPosition.y, eye.transform.localPosition.z],
    lamp: scenery.lamp,
    board: scenery.board,
    skyDome: scenery.skyDome,
    registerPickTarget: target => {
      pickTargets.push(target)
    },
    clearPickTargets: () => {
      pickTargets.length = 0
    },
    pickAt: (normX, normY) => {
      const canvas = app.renderer.surface
      if (!canvas || !camera.screenToRay(normX * canvas.width, normY * canvas.height, ray)) return null
      const origin: Vec3Tuple = [ray.origin.x, ray.origin.y, ray.origin.z]
      vec.copyFrom(ray.direction).normalize()
      const dir: Vec3Tuple = [vec.x, vec.y, vec.z]
      let best: { target: WorldPickTarget; distance: number } | null = null
      for (const target of pickTargets) {
        const d = intersectRayAabb(origin, dir, target.center, target.size)
        if (d !== null && (!best || d < best.distance)) best = { target, distance: d }
      }
      if (best) {
        return {
          kind: 'target',
          target: best.target,
          distance: best.distance,
          point: [origin[0] + dir[0] * best.distance, origin[1] + dir[1] * best.distance, origin[2] + dir[2] * best.distance],
        }
      }
      const ground = intersectRayGround(origin, dir, 0)
      return ground ? { kind: 'ground', point: ground } : null
    },
    dispose: () => {
      pickTargets.length = 0
      scene.clear()
    },
  }
}
