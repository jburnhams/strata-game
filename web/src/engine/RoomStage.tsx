import { physics } from '@ignifx/physics'
import { useMemo, useRef } from 'react'
import { IgnifxStage } from 'strata-react/game'
import { havokWasmUrl } from './physics-3d'
import { rendering } from './quality'
import { openRoom, type Room, ROOM_FEATURES, type RoomOptions } from './room'

export type RoomStageProps = {
  /** Accessible name for the picture. */
  label: string
  room: RoomOptions
  /** Models to have loaded before the room opens, so that it appears all at once. One that moves should be among them: the
   * renderer draws the first frames wrong if it meets its first skeleton while it is already running. */
  first?: readonly string[]
  /** Called once the room is open. */
  onOpen: (room: Room) => void
  /** Called every frame with the seconds since the last. */
  onFrame: (dt: number) => void
  webgpuAvailable?: boolean
  className?: string
}

/** A canvas with a `Room` in it. It shows a notice where the browser has no WebGPU. */
export function RoomStage({ label, room, first = [], onOpen, onFrame, webgpuAvailable, className }: RoomStageProps) {
  const frame = useRef(onFrame)
  frame.current = onFrame
  const extensions = useMemo(() => [physics()], [])
  const settings = useMemo(() => ({ rendering: rendering(ROOM_FEATURES), physics: { havokWasm: havokWasmUrl } }), [])
  return (
    <IgnifxStage
      label={label}
      extensions={extensions}
      settings={settings}
      webgpuAvailable={webgpuAvailable}
      className={className}
      setup={async app => {
        const opened = openRoom(app, dt => frame.current(dt), room)
        await Promise.all(first.map(url => opened.ready(url)))
        onOpen(opened)
      }}
    />
  )
}
