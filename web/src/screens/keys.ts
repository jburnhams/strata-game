// A game's keyboard: it listens to the whole window, so that nothing has to be focused first.
import { useEffect, useEffectEvent } from 'react'

export function useKeys(onKey: (event: KeyboardEvent) => void) {
  const heard = useEffectEvent(onKey)
  useEffect(() => {
    const listen = (event: KeyboardEvent) => heard(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
}

/** Whether a button has this key for itself, as it does Enter and Space. */
export const forButton = (event: KeyboardEvent) =>
  event.target instanceof HTMLElement && event.target.closest('button') !== null && (event.key === 'Enter' || event.key === ' ')

/** Does what is listed for this key, a letter in either case. False when nothing is. */
export function doKey(keys: Partial<Record<string, () => void>>, event: KeyboardEvent): boolean {
  const does = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key]
  if (!does) return false
  event.preventDefault()
  does()
  return true
}
