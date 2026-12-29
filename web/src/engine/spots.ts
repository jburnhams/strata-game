// What can be pressed is a thing in the picture, and an unseen button lies over each so that keys and screen readers can press
// it too. A game says where its things are on each frame; this keeps the buttons on them.
import { useState } from 'react'
import type { Room } from './room'

/** Where a thing is, and how wide and tall it is. */
export type Spot = readonly [name: string, at: readonly [number, number, number], size: readonly [number, number]]

/** The look of an unseen button. */
export const SPOT = 'absolute touch-none rounded-surface border-transparent focus-visible:outline-warning'

export function useSpots() {
  const [made] = useState(() => {
    const elements = new Map<string, HTMLElement>()
    return {
      /** The `ref` of the button, or of a box of words, that goes with a thing. */
      ref: (name: string) => (element: HTMLElement | null) => {
        if (element) elements.set(name, element)
        else elements.delete(name)
      },
      /** Puts each over its thing. */
      place: (room: Room, spots: readonly Spot[]) => {
        for (const [name, [x, y, z], [wide, tall]] of spots) {
          const element = elements.get(name)
          if (!element) continue
          const [a, b] = [room.onPicture(x - wide / 2, y + tall / 2, z), room.onPicture(x + wide / 2, y - tall / 2, z)]
          if (!a || !b) continue
          const { style } = element
          // Which side of the screen +x is on depends on which side the camera looks from.
          style.left = `${Math.min(a[0], b[0]) * 100}%`
          style.top = `${a[1] * 100}%`
          if (element.tagName !== 'BUTTON') {
            // What is said stays in the picture, whoever says it.
            const [across, box] = [element.parentElement!.clientWidth, element.firstElementChild!.clientWidth]
            style.left = `${Math.max(12, Math.min(across - box - 12, a[0] * across))}px`
            continue
          }
          style.width = `${Math.abs(b[0] - a[0]) * 100}%`
          style.height = `${(b[1] - a[1]) * 100}%`
        }
      },
    }
  })
  return made
}
