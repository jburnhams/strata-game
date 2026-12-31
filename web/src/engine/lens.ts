import {
  addTaskBefore,
  buildFrameGraphTask,
  createDepthOfFieldPostProcessTask,
  createGeometryRendererTask,
  createRenderTarget,
  type DepthOfFieldPostProcessTask,
  GeometryTextureType,
  getFrameGraph,
  type RenderTarget,
  type Task,
} from '@babylonjs/lite'
import type { App } from '@ignifx/core'
import { createGlass, type Pane } from './glass'

// A lens over the picture, worked out for every pixel of every frame, so it copes with things and cameras that move.
// The engine offers no depth of field and no depth to its own shaders, so this adds Lite's passes to the frame graph beneath it:
// one that draws how far off everything is, Lite's own depth of field, and one that puts the result back where the picture
// was. So whatever the engine does next, a finish and its glow or only putting it on the screen, is done to the blurred picture.
// The canvas must be opened with `postProcessing`, as without it there is no picture to read.

export type Lens = {
  /** How many metres from the camera is sharp, or nothing for all of it. */
  readonly focus: (metres: number | null) => void
  /** A pane of thick glass stands there on the picture, or none does. It bends only while some of the picture is soft. */
  readonly glass: (pane: Pane | null) => void
}

/** A wider opening than any real camera's, as a stage a few metres deep has to read as out of focus. */
const F_STOP = 0.17

/** What is read here of Lite that it does not say in its types. */
type Sized = RenderTarget & {
  readonly _descriptor: { readonly format: string; readonly size: unknown }
  readonly _colorTexture: GPUTexture
  readonly _width: number
  readonly _height: number
}
type Recorded = Task & { sourceTexture?: unknown; executionEnabled?: boolean }

export function openLens(app: App, metres: number | null): Lens {
  let focused = metres
  let dof: DepthOfFieldPostProcessTask | null = null
  let passes: Recorded[] = []
  let loaded = false
  let through: Pane | null = null
  let thick: ReturnType<typeof createGlass> | null = null
  let add = () => undefined as void
  const { engine, scene } = app.lite
  const apply = () => {
    for (const pass of passes) pass.executionEnabled = focused !== null
    if (!dof || focused === null) return
    dof.focusDistance = focused * 1000 // Lite works in millimetres
    dof.updateUniforms()
  }
  // With no graphics card there is no device, and nothing to draw with.
  if ((engine as { _device?: unknown } | null)?._device) {
    const graph = getFrameGraph(scene)!
    const depth = createGeometryRendererTask(
      {
        name: 'strata:lens-depth',
        size: engine!,
        textureDescriptions: [{ type: GeometryTextureType.VIEW_DEPTH, format: 'r16float' }],
      },
      engine!,
      scene,
    )
    // The engine's last step, which puts its picture on the screen; a finish's steps come after it in the list, as the engine
    // adds them at the end. Were it to add them elsewhere, they would be done to the sharp picture and the blur would be lost.
    const present = (graph as unknown as { _tasks: Recorded[] })._tasks.find(t => t.name === 'ignifx:present')
    // Its material code is loaded before the first draw, or that frame is empty.
    const ready = (depth as unknown as { _preload?: () => Promise<void> })._preload?.() ?? Promise.resolve()
    void ready.then(
      () => {
        loaded = true
      },
      // The picture just stays sharp all over.
      (error: unknown) => console.warn('The lens could not load', error),
    )
    // Added from the first frame after that, as before then the engine has not made the picture to read.
    add = () => {
      if (!loaded || !present) return
      add = () => undefined
      const picture = present.sourceTexture as Sized
      const { format, size } = picture._descriptor
      const lensed = createRenderTarget({ format, samples: 1, size } as never) as Sized
      dof = createDepthOfFieldPostProcessTask(
        {
          name: 'strata:lens',
          sourceTexture: picture,
          targetTexture: lensed,
          depthTexture: depth.geometryViewDepthTexture!,
          depthNotNormalized: true,
          camera: scene.camera!,
          fStop: F_STOP,
          focusDistance: (focused ?? 1) * 1000,
          blurLevel: 0,
        },
        engine!,
        scene,
      )
      // A plain copy, as a pass that wrote to the picture itself would have it made afresh under those that already hold it.
      const back: Recorded = {
        name: 'strata:lens-back',
        engine: engine!,
        scene,
        _passes: [],
        record: () => undefined,
        execute: () => {
          const encoder = (engine as unknown as { _currentEncoder: GPUCommandEncoder })._currentEncoder
          if (through) {
            thick ??= createGlass((engine as unknown as { _device: GPUDevice })._device, format as GPUTextureFormat)
            thick.draw(
              encoder,
              lensed._colorTexture,
              (depth.geometryViewDepthTexture as Sized)._colorTexture,
              picture._colorTexture,
              through,
            )
          } else
            encoder.copyTextureToTexture({ texture: lensed._colorTexture }, { texture: picture._colorTexture }, [
              lensed._width,
              lensed._height,
            ])
          return 0
        },
        dispose: () => undefined,
      } as never
      passes = [depth as Recorded, dof as unknown as Recorded, back]
      for (const pass of passes) {
        addTaskBefore(scene, pass, present)
        buildFrameGraphTask(graph, pass)
      }
      apply()
    }
  }
  return {
    focus: next => {
      add()
      if (next === focused) return
      focused = next
      apply()
    },
    glass: pane => {
      through = pane
    },
  }
}
