import { useState } from 'react'

const read = (name: string) => {
  try {
    return localStorage.getItem(name) !== null
  } catch {
    return false // a browser that keeps nothing shows it at each visit
  }
}

/** Whether this player has seen the game's tutorial on this device, and how to say they have. */
export function useTaught(game: string, playerId?: number): [taught: boolean, setTaught: () => void] {
  const name = `taught:${game}:${playerId ?? 'guest'}`
  const [last, setLast] = useState('') // whoever has just seen it, for where nothing is kept
  return [
    last === name || read(name),
    () => {
      setLast(name)
      try {
        localStorage.setItem(name, 'yes')
      } catch {
        // Nothing is kept, so it shows again next time.
      }
    },
  ]
}
