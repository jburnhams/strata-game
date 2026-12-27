import { useState } from 'react'

const nameOf = (game: string, playerId?: number) => `taught:${game}:${playerId ?? 'guest'}`

/** Whether this player has seen the game's tutorial on this device, and how to say they have. */
export function useTaught(game: string, playerId?: number): [taught: boolean, setTaught: () => void] {
  const name = nameOf(game, playerId)
  const [taught, setTaught] = useState(() => {
    try {
      return localStorage.getItem(name) !== null
    } catch {
      return false // a browser that keeps nothing shows it at each visit
    }
  })
  return [
    taught,
    () => {
      setTaught(true)
      try {
        localStorage.setItem(name, 'yes')
      } catch {
        // Nothing is kept, so it shows again next time.
      }
    },
  ]
}
