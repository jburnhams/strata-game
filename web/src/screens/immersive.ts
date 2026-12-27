// Full screen for a game: the picture takes the window and the controls float over it. A touch device held sideways
// starts that way; the toggle's choice is kept. A browser only hands over the whole screen from a tap, so where the
// layout starts by itself the first tap asks for it. An iPhone has no such thing and keeps the layout alone.
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'

const KEY = 'strata-game.fullscreen'

const media = (query: string) => (typeof matchMedia === 'function' ? matchMedia(query) : null)

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    changed => {
      const list = media(query)
      list?.addEventListener('change', changed)
      return () => list?.removeEventListener('change', changed)
    },
    () => media(query)?.matches ?? false,
  )
}

const enter = () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => undefined)
}

const leave = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined)
}

/** Whether the game should take the window, and the toggle for it. Never where `allowed` is false. */
export function useImmersive(allowed: boolean): { full: boolean; toggle: () => void } {
  const [chosen, setChosen] = useState(() => localStorage.getItem(KEY))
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
    localStorage.setItem(KEY, next)
    setChosen(next)
    if (next === 'on') enter()
    else leave()
  }, [full])

  return { full, toggle }
}
