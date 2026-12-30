// 3D WebGPU theatre stage built solely through `../../engine`.
// Features an animated opening curtain, MST3K-style silhouette audience, rigged standing actors,
// bone-attached props, thrown tomatoes on wrong requests, rain, and spotlight accents.
import { useLayoutEffect, useMemo, useRef } from 'react'
import { etchModelUrl } from '../../api'
import { type Block, type BlockScene, type BlockSceneOptions, EngineStage, type Lens, openLens } from '../../engine'
import { type ModelMetaSummary, modelVariantOf } from './assets'
import type { StageActor, StagePose } from './director'

export type TheatreStage3DProps = {
  readonly label: string
  readonly pose: StagePose
  readonly metaByName: Readonly<Record<string, ModelMetaSummary>>
  readonly onFrame?: (dt: number) => void
  readonly webgpuAvailable?: boolean
}

const STAGE_SKY = '#241a2e'

const ACTOR_TINT_HEX: Record<string, string> = {
  bear: '#7b4d2b',
  frog: '#6e8b3a',
  duck: '#e8c43c',
  cat: '#d9843b',
  elephant: '#7f93a8',
  fox: '#c0602a',
  penguin: '#2c2e38',
  dragon: '#4f7a6c',
}

const FALLBACK_COLOUR: Record<'red' | 'blue', string> = {
  red: '#d32f2f',
  blue: '#1565c0',
}

/** World Z offset of the `theatre stage` GLB so its local `z = +0.65` curtain sits well ahead of standing actors at `z = 0`. */
export const STAGE_Z = 0.3
/** World Z of fallback curtain panels matching the `theatre stage` GLB curtain plane (`0.65 + STAGE_Z`). */
export const FALLBACK_CURTAIN_Z = 0.95

const CLOSED_CAMERA = { position: [0, 1.44, 6.7] as const, lookAt: [0, 1.06, 0] as const, fov: 38 }
const OPEN_CAMERA = { position: [0, 1.24, 4.9] as const, lookAt: [0, 1.04, 0] as const, fov: 32 }

/** Smoothly zooms from the closed establishing shot into the open stage as `curtain` goes from 0 to 1. */
export function stageCamera(curtain: number) {
  const t = Math.max(0, Math.min(1, curtain))
  const z = t * t * (3 - 2 * t)
  const lerp = (a: number, b: number) => a + (b - a) * z
  return {
    position: [
      lerp(CLOSED_CAMERA.position[0], OPEN_CAMERA.position[0]),
      lerp(CLOSED_CAMERA.position[1], OPEN_CAMERA.position[1]),
      lerp(CLOSED_CAMERA.position[2], OPEN_CAMERA.position[2]),
    ] as const,
    lookAt: [
      lerp(CLOSED_CAMERA.lookAt[0], OPEN_CAMERA.lookAt[0]),
      lerp(CLOSED_CAMERA.lookAt[1], OPEN_CAMERA.lookAt[1]),
      lerp(CLOSED_CAMERA.lookAt[2], OPEN_CAMERA.lookAt[2]),
    ] as const,
    fov: lerp(CLOSED_CAMERA.fov, OPEN_CAMERA.fov),
  }
}

const THEATRE_SCENE_OPTIONS: BlockSceneOptions = {
  sky: STAGE_SKY,
  camera: CLOSED_CAMERA,
  sunAt: [-3, 6, 5],
  skyIntensity: 1.05,
}

type StageHandles = {
  stage: Block
  curtainL: Block
  curtainR: Block
  useFallbackCurtain: boolean
  audience: Block
  spotlight: Block
  rainDrops: Block[]
  tomatoes: Block[]
  actors: Map<string, { root: Block; attached: Block | null; prop: Block | null }>
}

function buildFallbackActor(scene: BlockScene, on: Block, actor: StageActor): void {
  const colour = actor.tint ? FALLBACK_COLOUR[actor.tint] : (ACTOR_TINT_HEX[actor.concept] ?? '#90a4ae')
  scene.add('post', { colour, at: [0, 0.55, 0], size: [0.46, 0.72, 0.4], on })
  scene.add('ball', { colour, at: [0, 1.12, 0], size: [0.48, 0.46, 0.44], on })
  scene.add('ball', { colour: '#fafafa', at: [-0.1, 1.16, 0.2], size: [0.09, 0.09, 0.07], on })
  scene.add('ball', { colour: '#fafafa', at: [0.1, 1.16, 0.2], size: [0.09, 0.09, 0.07], on })
}

function buildFallbackStage(scene: BlockScene, on: Block): void {
  scene.add('box', { colour: '#5c3c24', at: [0, -0.1, -0.2], size: [5.4, 0.2, 2.8], on })
  scene.add('box', { colour: '#8d2433', at: [-2.45, 1.35, -0.5], size: [0.45, 2.8, 0.5], on })
  scene.add('box', { colour: '#8d2433', at: [2.45, 1.35, -0.5], size: [0.45, 2.8, 0.5], on })
  scene.add('box', { colour: '#6e1925', at: [0, 2.75, -0.5], size: [5.35, 0.45, 0.55], on })
}

function buildFallbackAudience(scene: BlockScene, on: Block): void {
  for (let i = -3; i <= 3; i += 1) {
    const x = i * 0.55
    const h = i % 2 === 0 ? 0.48 : 0.4
    scene.add('box', { colour: '#120e17', at: [x, 0.14, 0], size: [0.4, 0.34, 0.22], on })
    scene.add('ball', { colour: '#120e17', at: [x, h, 0], size: [0.22, 0.24, 0.2], on })
  }
}

function modelUrl(name: string, colour?: string): string {
  return etchModelUrl(name, modelVariantOf(name), '', colour ?? '')
}

function castSignature(actors: readonly StageActor[]): string {
  return actors
    .map(
      a =>
        `${a.key}:${a.concept}:${a.colour ?? ''}:${a.attached?.concept ?? ''}:${a.attached?.colour ?? ''}:${a.prop?.concept ?? ''}:${a.prop?.colour ?? ''}`,
    )
    .join('|')
}

function applyPose(scene: BlockScene, handles: StageHandles, pose: StagePose): void {
  const open = Math.max(0, Math.min(1, pose.curtain))
  const cam = stageCamera(open)
  scene.setCamera(cam.position, cam.lookAt, cam.fov)
  handles.stage.pose('open', open)
  handles.curtainL.place(-1.2 - open * 1.45, 1.3, FALLBACK_CURTAIN_Z)
  handles.curtainR.place(1.2 + open * 1.45, 1.3, FALLBACK_CURTAIN_Z)
  handles.curtainL.visible(handles.useFallbackCurtain && open < 0.99)
  handles.curtainR.visible(handles.useFallbackCurtain && open < 0.99)

  handles.audience.pose(pose.audienceClip, pose.audienceT)
  handles.spotlight.visible(pose.spotlight)

  for (const [i, drop] of handles.rainDrops.entries()) {
    drop.visible(pose.rain)
    const y = 2.6 - ((pose.audienceT * 2.2 + i * 0.17) % 1) * 2.8
    drop.place(-2.1 + (i % 7) * 0.7, y, -0.4 + Math.floor(i / 7) * 0.45)
  }

  for (const [i, tomato] of handles.tomatoes.entries()) {
    const flight = pose.tomatoes[i]!
    if (!flight.visible) {
      tomato.visible(false)
    } else {
      tomato.visible(true)
      tomato.place(flight.x, flight.y, flight.z)
      tomato.turn(flight.spin, flight.spin * 0.6)
    }
  }

  for (const actor of pose.actors) {
    const entry = handles.actors.get(actor.key)!
    entry.root.place(actor.x + pose.shakeX, actor.y, actor.z)
    entry.root.turn(actor.turn, actor.tilt)
    entry.root.scale(actor.scale, actor.scale, actor.scale)
    entry.root.pose(actor.clip, actor.clipT)
    if (entry.attached && actor.attached) {
      const bound = entry.root.attach(actor.attached.bone, entry.attached)
      if (bound) {
        if (actor.attached.bone === 'head') {
          if (actor.attached.concept === 'glasses') entry.attached.place(0, 0.14, 0.14)
          else entry.attached.place(0, 0.24, 0)
        } else {
          entry.attached.place(0, 0.05, 0.05)
        }
      } else if (actor.attached.bone === 'head') {
        entry.attached.place(0, actor.attached.concept === 'glasses' ? 1.18 : 1.42, actor.attached.concept === 'glasses' ? 0.18 : 0)
      } else {
        entry.attached.place(0.32, 0.92, 0.12)
      }
      entry.attached.turn(0, 0, actor.attached.tilt)
      entry.attached.scale(actor.attached.scale, actor.attached.scale, actor.attached.scale)
    }
    if (entry.prop && actor.prop) {
      entry.prop.visible(actor.prop.visible)
      entry.prop.place(actor.prop.x, actor.prop.y, actor.prop.z)
      entry.prop.turn(0, actor.prop.rotate)
      entry.prop.scale(actor.prop.scale, actor.prop.scale * actor.prop.scaleY, actor.prop.scale)
    }
  }
}

export function TheatreStage3D({ label, pose, onFrame, webgpuAvailable }: TheatreStage3DProps) {
  const sceneRef = useRef<BlockScene | null>(null)
  const handlesRef = useRef<StageHandles | null>(null)
  const poseRef = useRef(pose)
  poseRef.current = pose
  const sig = useMemo(() => castSignature(pose.actors), [pose.actors])
  const builtSigRef = useRef<string>('')
  const lensRef = useRef<Lens | null>(null)
  /** Sharp where the curtain hangs until it is up, and then where the actors stand. */
  const focusAt = (curtain: number) => stageCamera(curtain).position[2] - (curtain < 1 ? FALLBACK_CURTAIN_Z : 0)

  const rebuild = (scene: BlockScene, currentPose: StagePose, nextSig: string) => {
    scene.clear()
    const stage = scene.model(modelUrl('theatre stage'), {
      at: [0, 0, STAGE_Z],
      onLoad: () => {
        // `block-scene` drops stale callbacks when `scene.clear()` destroys the block.
        handlesRef.current!.useFallbackCurtain = false
        handlesRef.current!.curtainL.visible(false)
        handlesRef.current!.curtainR.visible(false)
      },
      instead: on => buildFallbackStage(scene, on),
    })
    // Fallback curtain panels show only until/unless the real animated curtain GLB loads.
    const curtainL = scene.add('box', { colour: '#8f1d2c', at: [-1.2, 1.3, FALLBACK_CURTAIN_Z], size: [2.4, 2.6, 0.08] })
    const curtainR = scene.add('box', { colour: '#8f1d2c', at: [1.2, 1.3, FALLBACK_CURTAIN_Z], size: [2.4, 2.6, 0.08] })
    const audience = scene.model(modelUrl('theatre audience'), {
      at: [0, -0.35, 2.55],
      turn: 180,
      unique: true,
      instead: on => buildFallbackAudience(scene, on),
    })
    // Warm spotlight pool disc on the stage floor so it highlights without hiding the actors.
    const spotlight = scene.add('post', { colour: '#fff3a8', at: [0, 0.015, 0], size: [3.2, 0.03, 2.0] })
    spotlight.visible(false)

    const rainDrops = Array.from({ length: 14 }, () => scene.add('box', { colour: '#8fd3ff', size: [0.025, 0.28, 0.025] }))
    const tomatoes = Array.from({ length: 3 }, () =>
      scene.model(modelUrl('tomato'), {
        scale: 1.0,
        instead: on => {
          scene.add('ball', { colour: '#d32f2f', size: [0.22, 0.18, 0.22], on })
        },
      }),
    )

    const actors = new Map<string, { root: Block; attached: Block | null; prop: Block | null }>()
    for (const actor of currentPose.actors) {
      const root = scene.model(modelUrl(actor.concept, actor.colour), {
        at: [actor.x, actor.y, actor.z],
        scale: 1,
        unique: true,
        instead: on => buildFallbackActor(scene, on, actor),
      })
      const attached = actor.attached
        ? scene.model(modelUrl(actor.attached.concept, actor.attached.colour), {
            on: root,
            instead: on => {
              scene.add('box', {
                colour: actor.attached!.colour ? FALLBACK_COLOUR[actor.attached!.colour] : '#fbc02d',
                size: [0.26, 0.22, 0.26],
                on,
              })
            },
          })
        : null
      const prop = actor.prop
        ? scene.model(modelUrl(actor.prop.concept, actor.prop.colour), {
            at: [actor.prop.x, actor.prop.y, actor.prop.z],
            instead: on => {
              scene.add('box', {
                colour: actor.prop!.colour ? FALLBACK_COLOUR[actor.prop!.colour] : '#b0bec5',
                size: [0.45, 0.45, 0.45],
                on,
              })
            },
          })
        : null
      actors.set(actor.key, { root, attached, prop })
    }

    handlesRef.current = { stage, curtainL, curtainR, useFallbackCurtain: true, audience, spotlight, rainDrops, tomatoes, actors }
    builtSigRef.current = nextSig
    applyPose(scene, handlesRef.current, currentPose)
  }

  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    scene.setSky(pose.sepia ? '#6e5c45' : STAGE_SKY)
  }, [pose.sepia])

  useLayoutEffect(() => {
    const scene = sceneRef.current
    if (!scene) return
    if (builtSigRef.current !== sig) {
      rebuild(scene, poseRef.current, sig)
    } else {
      applyPose(scene, handlesRef.current!, pose)
    }
  }, [sig, pose])

  return (
    <div className="relative size-full overflow-hidden">
      <EngineStage
        label={label}
        sceneOptions={THEATRE_SCENE_OPTIONS}
        webgpuAvailable={webgpuAvailable}
        className="absolute inset-0 size-full min-h-0 rounded-none border-0"
        postProcessing
        onOpen={(scene, app) => {
          sceneRef.current = scene
          lensRef.current = openLens(app, focusAt(poseRef.current.curtain))
          scene.setSky(poseRef.current.sepia ? '#6e5c45' : STAGE_SKY)
          rebuild(scene, poseRef.current, sig)
        }}
        onFrame={dt => {
          applyPose(sceneRef.current!, handlesRef.current!, poseRef.current)
          lensRef.current!.focus(focusAt(poseRef.current.curtain))
          onFrame?.(dt)
        }}
      />
    </div>
  )
}
