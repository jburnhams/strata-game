import {
  addTask,
  buildFrameGraphTask,
  createDepthOfFieldPostProcessTask,
  createGeometryRendererTask,
  type DepthOfFieldPostProcessTask,
  GeometryTextureType,
  getFrameGraph,
  type Task,
} from '@babylonjs/lite'
import type { App } from '@ignifx/core'

// A lens over the finished picture, worked out for every pixel of every frame, so it copes with things and cameras that move.
// The engine offers no depth of field and no depth to its own shaders, so this adds Lite's passes to the frame graph beneath it:
// one that draws how far off everything is, then Lite's own depth of field. A trial: it goes over the whole picture, so it
// cannot yet be used with a finish (`PostProcessStack`), and the canvas must be opened with `postProcessing`.

export type Lens = {
  /** How many metres from the camera is sharp. */
  readonly focus: (metres: number) => void
}

/** A wider opening than any real camera's, as a stage a few metres deep has to read as out of focus. */
const F_STOP = 0.17

export function openLens(app: App, metres: number): Lens {
  let dof: DepthOfFieldPostProcessTask | null = null
  let focused = metres * 1000 // Lite works in millimetres
  let loaded = false
  let add = () => undefined as void
  const { engine, scene } = app.lite
  // With no graphics card there is no device, and nothing to draw with.
  if ((engine as { _device?: unknown } | null)?._device) {
    const source = getFrameGraph(scene)!
    const depth = createGeometryRendererTask(
      {
        name: 'strata:lens-depth',
        size: engine,
        textureDescriptions: [{ type: GeometryTextureType.VIEW_DEPTH, format: 'r16float' }],
      },
      engine,
      scene,
    )
    // The picture as the engine leaves it before it is put on the screen.
    const picture = (source as unknown as { _tasks: (Task & { sourceTexture?: unknown })[] })._tasks.find(t => t.name === 'ignifx:present')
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
      if (!loaded || !picture) return
      add = () => undefined
      addTask(scene, depth)
      buildFrameGraphTask(source, depth)
      dof = createDepthOfFieldPostProcessTask(
        {
          name: 'strata:lens',
          sourceTexture: picture.sourceTexture as never,
          targetTexture: engine.scRT,
          depthTexture: depth.geometryViewDepthTexture!,
          depthNotNormalized: true,
          camera: scene.camera!,
          fStop: F_STOP,
          focusDistance: focused,
          blurLevel: 0,
        },
        engine,
        scene,
      )
      addTask(scene, dof)
      buildFrameGraphTask(source, dof)
    }
  }
  return {
    focus: next => {
      add()
      if (next * 1000 === focused) return
      focused = next * 1000
      if (!dof) return
      dof.focusDistance = focused
      dof.updateUniforms()
    },
  }
}
