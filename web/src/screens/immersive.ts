// Full screen for a game: the picture takes the window and the controls float over it. A touch device held sideways
// starts that way; the toggle's choice is kept. A browser only hands over the whole screen from a tap, so where the
// layout starts by itself the first tap asks for it. An iPhone has no such thing and keeps the layout alone.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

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

/** Storage that the browser blocks throws; the choice then lasts as long as the game is open. */
function stored(value?: string): string | null {
  try {
    if (value) localStorage.setItem(KEY, value)
    return localStorage.getItem(KEY)
  } catch {
    return value ?? null
  }
}

/** Whether the game should take the window, and the toggle for it. Never where `allowed` is false. */
export function useImmersive(allowed: boolean): { full: boolean; toggle: () => void } {
  const [chosen, setChosen] = useState(() => stored())
  const touch = useMedia('(pointer: coarse)')
  const sideways = useMedia('(orientation: landscape)')
  const full = allowed && (chosen === null ? touch && sideways : chosen === 'on')

  useEffect(() => {
    if (!full || !touch) return
    // A lifted finger counts as a tap to the browser; a finger going down does not.
    document.addEventListener('pointerup', enter, { once: true })
    return () => document.removeEventListener('pointerup', enter)
  }, [full, touch])

  // The screen goes back when the game is left.
  useEffect(() => leave, [])

  const toggle = useCallback(() => {
    const next = full ? 'off' : 'on'
    stored(next)
    setChosen(next)
    if (next === 'on') enter()
    else leave()
  }, [full])

  return { full, toggle }
}

const isOn = () => Boolean(document.fullscreenElement)
const onSwitch = (changed: () => void) => {
  document.addEventListener('fullscreenchange', changed)
  return () => document.removeEventListener('fullscreenchange', changed)
}

/** For a game that always has the window: whether it has the whole screen too, and the toggle for that. A touch device held
 * sideways asks for it at the first tap, unless it has been turned down. `can` is false where there is no such thing. */
export function useFullScreen(allowed: boolean): { on: boolean; can: boolean; toggle: () => void } {
  const on = useSyncExternalStore(onSwitch, isOn)
  const touch = useMedia('(pointer: coarse)')
  const sideways = useMedia('(orientation: landscape)')
  useEffect(() => {
    const chosen = stored()
    if (!allowed || !touch || !(chosen === null ? sideways : chosen === 'on')) return
    // A lifted finger counts as a tap to the browser; a finger going down does not.
    document.addEventListener('pointerup', enter, { once: true })
    return () => document.removeEventListener('pointerup', enter)
  }, [allowed, touch, sideways])
  // The screen goes back when the game is left.
  useEffect(() => leave, [])
  const toggle = () => {
    stored(on ? 'off' : 'on')
    if (on) leave()
    else enter()
  }
  return { on, can: allowed && 'requestFullscreen' in document.documentElement, toggle }
}
