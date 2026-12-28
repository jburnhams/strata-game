// For what a game does by itself after a moment, such as going on to the next level: someone who does something first stays.
import { useEffect, useEffectEvent } from 'react'

const CONTROLS = 'button:enabled, input:enabled, select:enabled, textarea:enabled, a[href], [role="slider"]'

/** While `waiting`, calls `onPress` when someone uses a control. A press on the picture, on a control that is switched off, or
 * a key that reaches no control does not count: a child goes on tapping and pressing arrows after the level is won. */
export function useUnlessPressed(waiting: boolean, onPress: () => void) {
  const pressed = useEffectEvent((event: Event) => {
    if (event.target instanceof Element && event.target.closest(CONTROLS)) onPress()
  })
  useEffect(() => {
    if (!waiting) return
    const listen = (event: Event) => pressed(event)
    window.addEventListener('pointerdown', listen, true)
    window.addEventListener('keydown', listen, true)
    return () => {
      window.removeEventListener('pointerdown', listen, true)
      window.removeEventListener('keydown', listen, true)
    }
  }, [waiting])
}
