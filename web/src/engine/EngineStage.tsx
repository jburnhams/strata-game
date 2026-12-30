import { type BlockScene, type BlockSceneOptions, openBlockScene } from './block-scene'
import type { App } from '@ignifx/core'
import { IgnifxStage } from 'strata-react/game'
import { useRef, useState } from 'react'
import { etchFetch } from './etch-fetch'
import { rendering } from './quality'

export type EngineStageProps = {
  /** Accessible name for the picture. */
  label: string
  /** Called once the scene is open. */
  onOpen: (scene: BlockScene, app: App) => void
  /** Called every frame with the seconds since the last. */
  onFrame: (dt: number) => void
  /** Optional sky, fixed camera, and lighting overrides. */
  sceneOptions?: BlockSceneOptions
  webgpuAvailable?: boolean
  className?: string
  /** Whether the picture is kept off the screen until effects have been over it, as a `Lens` needs. */
  postProcessing?: boolean
}

/** The engine's canvas in a page. It shows a notice where the browser has no WebGPU. */
export function EngineStage({ label, onOpen, onFrame, sceneOptions, webgpuAvailable, className, postProcessing }: EngineStageProps) {
  const frame = useRef(onFrame)
  frame.current = onFrame
  // Shadows are fixed when the canvas opens, so every stage asks for them unless the device is weak.
  const [settings] = useState(() => ({ rendering: rendering({ shadows: true, postProcessing }) }))
  return (
    <IgnifxStage
      label={label}
      settings={settings}
      fetch={etchFetch}
      webgpuAvailable={webgpuAvailable}
      // A cartoon's colours are a little richer than life.
      className={[className, sceneOptions?.cartoon && 'saturate-[1.25] contrast-[1.05]'].filter(Boolean).join(' ')}
      setup={app =>
        onOpen(
          openBlockScene(app, dt => frame.current(dt), sceneOptions),
          app,
        )
      }
    />
  )
}
