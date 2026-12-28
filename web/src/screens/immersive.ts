// Every game has the window, and its controls float over the picture (`GamePage`). This is the whole screen, without the
// browser's own bars. A browser only hands that over from a tap, so a touch device held sideways asks for it at the first
// one. The toggle's choice is kept. An iPhone has no such thing, and no button for it.
import { useEffect, useRef, useSyncExternalStore } from 'react'

/** A panel that floats over the picture, which shows through it a little. */
export const FLOATING = 'rounded-surface border border-border bg-card/90 shadow-lg'

const KEY = 'strata-game.fullscreen'

const media = (query: string) => (typeof matchMedia === 'function' ? matchMedia(query) : null)

export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    changed => {
      const list = media(query)
      list?.addEventListener('change', changed)
      return () => list?.removeEventListener('change', changed)
    },
    () => media(query)?.matches ?? false,
  )
}

// Asking is slow: a choice made while the browser is still answering must win.
let wanted = false

const exit = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined)
}

const enter = () => {
  wanted = true
  if (document.fullscreenElement) return
  document.documentElement
    .requestFullscreen?.()
    .then(() => {
      if (!wanted) exit()
    })
    .catch(() => undefined)
}

const leave = () => {
  wanted = false
  exit()
}

/** Storage that the browser blocks throws; the choice is then only what was just chosen. */
function stored(value?: string): string | null {
  try {
    if (value) localStorage.setItem(KEY, value)
    return localStorage.getItem(KEY)
  } catch {
    return value ?? null
  }
}

const isOn = () => Boolean(document.fullscreenElement)
const onSwitch = (changed: () => void) => {
  document.addEventListener('fullscreenchange', changed)
  return () => document.removeEventListener('fullscreenchange', changed)
}

/** Whether the game has the whole screen, and the toggle for it. `can` is false where there is no such thing. */
export function useFullScreen(allowed: boolean): { on: boolean; can: boolean; toggle: () => void } {
  const on = useSyncExternalStore(onSwitch, isOn)
  const touch = useMedia('(pointer: coarse)')
  const sideways = useMedia('(orientation: landscape)')
  // Kept here too, for a browser that blocks storage.
  const choice = useRef<string | null>(null)
  useEffect(() => {
    const chosen = stored() ?? choice.current // storage first: another tab may have changed it
    if (!allowed || !touch || !(chosen === null ? sideways : chosen === 'on')) return
    // A lifted finger counts as a tap to the browser; a finger going down does not.
    document.addEventListener('pointerup', enter, { once: true })
    return () => document.removeEventListener('pointerup', enter)
  }, [allowed, touch, sideways])
  // The screen goes back when the game is left.
  useEffect(() => leave, [])
  const toggle = () => {
    choice.current = stored(on ? 'off' : 'on')
    if (on) leave()
    else enter()
  }
  return { on, can: allowed && 'requestFullscreen' in document.documentElement, toggle }
}
