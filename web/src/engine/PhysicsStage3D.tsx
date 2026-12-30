import { useMemo, useRef } from 'react'
import { createEtchFetch, IgnifxStage } from 'strata-react/game'
import { STATIC } from '../publish'
import { createPhysics3DExtensions, havokWasmUrl, openPhysicsScene3D, type PhysicsScene3D } from './physics-3d'
import { rendering } from './quality'

export type PhysicsStage3DProps = {
  /** Accessible name for the 3D stage. */
  label: string
  /** World gravity along Y in m/s^2. */
  gravityY: number
  /** Base URL for Etch assets proxy (for example `/api/etch`). */
  etchBaseUrl: string
  /** Optional default Etch visual look. */
  defaultLook?: string
  /** Whether sound output is muted. */
  muted?: boolean
  /** Optional raw Havok WASM bytes for headless tests. */
  wasmBinary?: ArrayBuffer
  /** Called once the 3D scene is ready; may return a cleanup callback. */
  onOpen: (scene: PhysicsScene3D) => (() => void) | void
  /** Called each frame after advancing kinematic drivers. */
  onFrame: (dt: number) => void
  /** Override WebGPU detection (used by tests and Storybook). */
  webgpuAvailable?: boolean
  className?: string
}

/** Mounts a Havok 3D WebGPU stage with Etch assets, shadows, and fallback handling. */
export function PhysicsStage3D({
  label,
  gravityY,
  etchBaseUrl,
  defaultLook,
  muted = false,
  wasmBinary,
  onOpen,
  onFrame,
  webgpuAvailable,
  className,
}: PhysicsStage3DProps) {
  const frameRef = useRef(onFrame)
  frameRef.current = onFrame
  const mutedRef = useRef(muted)
  mutedRef.current = muted

  const extensions = useMemo(
    () =>
      createPhysics3DExtensions({
        etchBaseUrl,
        defaultLook,
        isMuted: () => mutedRef.current,
        wasmBinary,
      }),
    [etchBaseUrl, defaultLook, wasmBinary],
  )
  const etchFetch = useMemo(() => createEtchFetch({ baseUrl: etchBaseUrl, bulk: !STATIC }), [etchBaseUrl])
  const settings = useMemo(
    () => ({
      rendering: rendering({ shadows: true }),
      physics: wasmBinary ? { gravity: { x: 0, y: gravityY, z: 0 } } : { gravity: { x: 0, y: gravityY, z: 0 }, havokWasm: havokWasmUrl },
    }),
    [gravityY, wasmBinary],
  )

  return (
    <IgnifxStage
      label={label}
      extensions={extensions}
      settings={settings}
      fetch={etchFetch}
      muted={muted}
      webgpuAvailable={webgpuAvailable}
      className={className}
      setup={app => {
        const scene = openPhysicsScene3D(app, { onFrame: dt => frameRef.current(dt) })
        const cleanup = onOpen(scene)
        return () => {
          cleanup?.()
          scene.dispose()
        }
      }}
    />
  )
}
