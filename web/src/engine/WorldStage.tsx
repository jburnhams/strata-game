import { type ReactNode, useMemo, useRef } from 'react'
import { IgnifxStage } from 'strata-react/game'
import { etchFetch } from './etch-fetch'
import { rendering } from './quality'
import { openWorldScene, type WorldPickHit, type WorldScene, type WorldSceneOptions } from './world-stage'

export type WorldStageProps = {
  /** Accessible label for the 3D world canvas. */
  label: string
  options: WorldSceneOptions
  /** Optional loading overlay shown while WebGPU initializes. */
  overlay?: ReactNode
  onReady: (scene: WorldScene) => void
  onFrame?: (dt: number) => void
  onPick?: (hit: WorldPickHit) => void
  onDrag?: (dx: number, dy: number) => void
  onZoom?: (deltaY: number) => void
  webgpuAvailable?: boolean
  className?: string
}

const CLICK_DRAG_PX = 5

/** Interactive WebGPU viewport hosting a `WorldScene` with drag-to-orbit/look, wheel zoom, and click picking. */
export function WorldStage({
  label,
  options,
  overlay,
  onReady,
  onFrame,
  onPick,
  onDrag,
  onZoom,
  webgpuAvailable,
  className,
}: WorldStageProps) {
  const readyRef = useRef(onReady)
  const frameRef = useRef(onFrame)
  const sceneRef = useRef<WorldScene | null>(null)
  const dragRef = useRef<{ x: number; y: number; moved: number } | null>(null)
  readyRef.current = onReady
  frameRef.current = onFrame

  const extensions = useMemo(() => [], [])
  const settings = useMemo(() => ({ rendering: rendering({ shadows: true }) }), [])

  return (
    <div
      className={className}
      onPointerDown={e => {
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId)
        } catch {
          // Synthetic pointers or environments without an active pointer ID fall back to pointerleave cleanup.
        }
        dragRef.current = { x: e.clientX, y: e.clientY, moved: 0 }
      }}
      onPointerMove={e => {
        const drag = dragRef.current
        if (!drag) return
        const dx = e.clientX - drag.x
        const dy = e.clientY - drag.y
        drag.x = e.clientX
        drag.y = e.clientY
        drag.moved += Math.hypot(dx, dy)
        onDrag?.(dx, dy)
      }}
      onPointerUp={e => {
        const drag = dragRef.current
        dragRef.current = null
        if (!drag || drag.moved > CLICK_DRAG_PX || !sceneRef.current || !onPick) return
        const rect = e.currentTarget.getBoundingClientRect()
        const normX = (e.clientX - rect.left) / Math.max(1, rect.width)
        const normY = (e.clientY - rect.top) / Math.max(1, rect.height)
        const hit = sceneRef.current.pickAt(normX, normY)
        if (hit) onPick(hit)
      }}
      onPointerCancel={() => {
        dragRef.current = null
      }}
      onPointerLeave={() => {
        dragRef.current = null
      }}
      onWheel={e => {
        onZoom?.(e.deltaY)
      }}
    >
      <IgnifxStage
        label={label}
        extensions={extensions}
        settings={settings}
        fetch={etchFetch}
        webgpuAvailable={webgpuAvailable}
        className="size-full rounded-none border-0"
        overlay={overlay}
        setup={app => {
          const opened = openWorldScene(app, dt => frameRef.current?.(dt), options)
          sceneRef.current = opened
          readyRef.current(opened)
          return () => opened.dispose()
        }}
      />
    </div>
  )
}
